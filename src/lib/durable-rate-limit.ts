import { createHash } from "node:crypto";
import { createRateLimit } from "./rate-limit";
import { reportError } from "./report-error";

// A rate limit that holds across servers, for the routes that can be called in a loop. The count
// lives in the database (`take_rate_limit`, supabase/migrations/20261211120000_rate_limits.sql),
// because each request may reach a different short-lived server. Server side only: the function
// answers to nobody but the service role, and the secret key never leaves the server.
//
// Without the secret key set, or when the database can't be reached, it counts in this server's
// own memory instead (see rate-limit.ts), which slows a loop down but does not strictly stop it.
// A reminder route that fails shut whenever the database is down would be worse than a loose limit.
//
// What is counted is hashed first, so a phone's push address is never stored.

type Options = { name: string; max: number; windowSeconds: number };

const DATABASE_TIMEOUT_MS = 2000;

export const createDurableRateLimit = ({ name, max, windowSeconds }: Options) => {
  const fallback = createRateLimit({ max, windowMs: windowSeconds * 1000 });
  let reportedMissing = false;

  return {
    async allow(value: string): Promise<boolean> {
      const key = `${name}:${createHash("sha256").update(value).digest("hex").slice(0, 32)}`;
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const secret = process.env.SUPABASE_SECRET_KEY;
      if (!url || !secret) {
        // Once per server, not on every call: it stays missing until someone sets it and deploys.
        if (!reportedMissing) {
          reportedMissing = true;
          const missing = url ? "SUPABASE_SECRET_KEY" : "NEXT_PUBLIC_SUPABASE_URL";
          reportError("rate_limit_not_configured", new Error(`${missing} is not set`), { limit: name });
        }
        return fallback.allow(key);
      }

      try {
        const response = await fetch(`${url}/rest/v1/rpc/take_rate_limit`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: secret, Authorization: `Bearer ${secret}` },
          body: JSON.stringify({ p_key: key, p_max: max, p_window_seconds: windowSeconds }),
          signal: AbortSignal.timeout(DATABASE_TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        const allowed: unknown = await response.json();
        if (typeof allowed !== "boolean") throw new Error("unexpected answer");
        return allowed;
      } catch (error) {
        // Not the key or the address, only what went wrong.
        reportError("rate_limit_database_unavailable", error, { limit: name });
        return fallback.allow(key);
      }
    },
  };
};

// The caller's address as the platform reports it: the first one in X-Forwarded-For, which is the
// client when the request came through the platform's proxy.
export const clientAddress = (request: Request): string =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

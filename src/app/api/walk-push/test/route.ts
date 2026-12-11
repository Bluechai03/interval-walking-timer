import { parseSubscription, sendPush } from "@/lib/push-delivery";
import { createDurableRateLimit } from "@/lib/durable-rate-limit";
import { reportError } from "@/lib/report-error";

export const runtime = "nodejs";

// One test per phone every few seconds, counted in the database so it holds across servers.
const limit = createDurableRateLimit({ name: "push-test", max: 1, windowSeconds: 5 });

// Sends one notification to the phone that asked, now, so the walker can tell whether
// reminders reach this phone before a walk depends on them. Only a fixed message goes out.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { subscription?: unknown } | null;

  const sub = parseSubscription(body?.subscription);
  if (!sub) return Response.json({ error: "Missing subscription" }, { status: 400 });
  if (!(await limit.allow(sub.endpoint))) return Response.json({ result: "too-many" }, { status: 429 });

  try {
    const sent = await sendPush(sub, {
      title: "Strut reminders work",
      body: "This is a test. Your walk's reminders arrive like this.",
      // Its own tag each time: with the walk's shared tag, a test would replace the one before it,
      // and a replaced notification can look like one that never came.
      tag: `test-${Date.now()}`,
    });
    // An expired address means no reminder can reach this phone.
    return Response.json({ result: sent.result });
  } catch (error) {
    // The walker sees "failed"; this is the only trace of why. Never the address or keys.
    reportError("push_test_failed", error, { status: (error as { statusCode?: number }).statusCode });
    return Response.json({ result: "failed" }, { status: 502 });
  }
}

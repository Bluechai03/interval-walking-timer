import { parseSubscription, sendPush } from "@/lib/push-delivery";
import { isPushServiceEndpoint } from "@/lib/push-endpoint";
import { createRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// One test per phone every few seconds. It is kept in this server instance's memory, so it
// slows a loop down and does not strictly stop it.
const limit = createRateLimit({ max: 1, windowMs: 5000 });

// Sends one notification to the phone that asked, now, so the walker can tell whether
// reminders reach this phone before a walk depends on them. Only a fixed message goes out.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { subscription?: unknown } | null;

  const sub = parseSubscription(body?.subscription);
  // Only addresses of real push services, so this can't be used to make the server call
  // any web address it is given.
  if (!sub || !isPushServiceEndpoint(sub.endpoint)) {
    return Response.json({ error: "Missing subscription" }, { status: 400 });
  }
  if (!limit.allow(sub.endpoint)) return Response.json({ result: "too-many" }, { status: 429 });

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
  } catch {
    return Response.json({ result: "failed" }, { status: 502 });
  }
}

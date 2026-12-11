import { sleep } from "workflow";
import type { PushSubscription } from "web-push";
import { pushServiceHost, sendPush } from "@/lib/push-delivery";
import { logEvent } from "@/lib/report-error";
import type { PushCue } from "@/lib/push-cues";

// One run per walk. It sleeps until each phase change (no compute while asleep),
// then sends that phase's notification. Cancelled from /api/walk-push/cancel.
export async function walkPushes(subscription: PushSubscription, cues: PushCue[]) {
  "use workflow";

  let waited = 0;
  for (const cue of cues) {
    await sleep(`${cue.delaySeconds - waited}s`);
    waited = cue.delaySeconds;
    await sendCue(subscription, cue);
  }
}

async function sendCue(subscription: PushSubscription, cue: PushCue) {
  "use step";

  // Its own tag for every cue. With one shared tag, an iPhone can replace the cue still
  // sitting in Notification Center without showing a banner for the new one.
  const sent = await sendPush(subscription, { title: cue.title, body: cue.body, tag: `phase-${crypto.randomUUID()}` });
  if (sent.result === "expired") {
    // The phone has unsubscribed or the subscription expired: retrying won't help, so carry on. The
    // walker is not told, so this line is the only trace: the push service's host and the status, never
    // the address or the keys.
    logEvent("push_address_expired", { host: pushServiceHost(subscription.endpoint), status: sent.status });
  }
  // Any other failure is thrown by sendPush, and the workflow retries it.
}

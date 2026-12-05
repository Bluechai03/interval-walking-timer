import { sleep } from "workflow";
import type { PushSubscription } from "web-push";
import { sendPush } from "@/lib/push-delivery";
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
  const { result } = await sendPush(subscription, { title: cue.title, body: cue.body, tag: `phase-${crypto.randomUUID()}` });
  // The phone has unsubscribed or the subscription expired: retrying won't help, so carry on.
  // Any other failure is thrown by sendPush, and the workflow retries it.
  if (result === "expired") return;
}

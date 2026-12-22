import type { PushSubscription } from "web-push";
import { isPushServiceEndpoint } from "./push-endpoint";

// Sending a reminder to a phone through its push service. The routes and the workflow all
// go through here, so the VAPID setup, the time to live and what counts as a gone address
// are written once. Server side only.

// A subscription as the phone sends it, if it is one: the address of a real push service (Apple,
// Google, Mozilla or Microsoft) and the two keys. The server sends to this address, so it must not
// be any web address it is handed. Anything else is null.
//
// The address comes back in one standard spelling, without anything after a "#": that part is never sent
// to the push service, so the same phone could otherwise pass for many and slip past the rate limits.
export const parseSubscription = (input: unknown): PushSubscription | null => {
  const sub = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null | undefined;
  if (typeof sub?.endpoint !== "string" || !isPushServiceEndpoint(sub.endpoint)) return null;
  const { p256dh, auth } = sub.keys ?? {};
  if (typeof p256dh !== "string" || p256dh === "" || typeof auth !== "string" || auth === "") return null;
  const endpoint = new URL(sub.endpoint);
  endpoint.hash = "";
  return { endpoint: endpoint.href, keys: { p256dh, auth } };
};

export type Reminder = { title: string; body: string; tag: string };

// Whether the push service took it, or says the phone's address is gone (a 404 or 410): no
// reminder can reach it. Any other failure is thrown, for the caller to decide what to do.
export type SendResult = { result: "sent" } | { result: "expired"; status: number };

export const sendPush = async (subscription: PushSubscription, reminder: Reminder): Promise<SendResult> => {
  // Loaded here, not at the top, because a workflow step must not pull it in when it is bundled.
  const { default: webpush } = await import("web-push");
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  try {
    await webpush.sendNotification(subscription, JSON.stringify(reminder), { TTL: 60, urgency: "high" });
    return { result: "sent" };
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return { result: "expired", status };
    throw error;
  }
};

// Which push service an address belongs to, for the log: the host and nothing else, since the rest
// of the address identifies a phone.
export const pushServiceHost = (endpoint: string): string => {
  try {
    return new URL(endpoint).host;
  } catch {
    return "unknown";
  }
};

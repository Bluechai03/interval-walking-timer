import { beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.hoisted(() => vi.fn());
const setVapidDetails = vi.hoisted(() => vi.fn());

vi.mock("web-push", () => ({ default: { sendNotification, setVapidDetails } }));

import { parseSubscription, pushServiceHost, sendPush } from "./push-delivery";

const subscription = { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: "p", auth: "a" } };
const reminder = { title: "Walk fast · 3 min", body: "Round 1 of 2", tag: "phase-1" };

beforeEach(() => {
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({ statusCode: 201 });
  setVapidDetails.mockReset();
  vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private");
});

describe("parseSubscription", () => {
  it("keeps an https address with both keys, and drops anything else sent along with it", () => {
    expect(parseSubscription({ ...subscription, expirationTime: null, extra: "x" })).toEqual(subscription);
  });

  it("keeps the address of each push service phones use", () => {
    for (const endpoint of [
      "https://web.push.apple.com/abc",
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://db5p.notify.windows.com/?token=abc",
    ]) {
      expect(parseSubscription({ endpoint, keys: subscription.keys })?.endpoint, endpoint).toBe(endpoint);
    }
  });

  it("gives one phone one address, however it is written, so it can't be counted as many phones", () => {
    for (const endpoint of [
      "https://web.push.apple.com/abc#1",
      "https://web.push.apple.com/abc#",
      "https://WEB.push.apple.com/abc",
      "https://web.push.apple.com:443/abc",
      "https://web.push.apple.com/x/../abc",
    ]) {
      expect(parseSubscription({ endpoint, keys: subscription.keys }), endpoint).toEqual(subscription);
    }
  });

  it("is null for an address that is not a push service, however it is dressed up", () => {
    for (const endpoint of [
      "https://example.com/push",
      "https://web.push.apple.com.evil.example/abc",
      "https://web.push.apple.com@evil.example/abc",
      "https://user:pass@web.push.apple.com/abc",
      "https://web.push.apple.com:8443/abc",
    ]) {
      expect(parseSubscription({ endpoint, keys: subscription.keys }), endpoint).toBeNull();
    }
  });

  it("is null for anything that is not a subscription", () => {
    for (const bad of [
      undefined,
      null,
      "https://web.push.apple.com/abc",
      {},
      { endpoint: "http://web.push.apple.com/abc", keys: subscription.keys },
      { endpoint: 5, keys: subscription.keys },
      { endpoint: subscription.endpoint },
      { endpoint: subscription.endpoint, keys: { p256dh: "p" } },
      { endpoint: subscription.endpoint, keys: { p256dh: "", auth: "a" } },
      { endpoint: subscription.endpoint, keys: { p256dh: 1, auth: "a" } },
    ]) {
      expect(parseSubscription(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("sendPush", () => {
  it("sends the reminder as JSON, with a short time to live and high urgency, after setting up VAPID", async () => {
    expect(await sendPush(subscription, reminder)).toEqual({ result: "sent" });
    expect(setVapidDetails).toHaveBeenCalledWith("mailto:test@example.com", "public", "private");
    expect(sendNotification).toHaveBeenCalledWith(subscription, JSON.stringify(reminder), { TTL: 60, urgency: "high" });
  });

  it("reports an address the push service says is gone, with the status it gave", async () => {
    for (const statusCode of [404, 410]) {
      sendNotification.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode }));
      expect(await sendPush(subscription, reminder)).toEqual({ result: "expired", status: statusCode });
    }
  });

  it("throws any other failure, for the caller to decide what to do", async () => {
    sendNotification.mockRejectedValueOnce(Object.assign(new Error("busy"), { statusCode: 503 }));
    await expect(sendPush(subscription, reminder)).rejects.toThrow("busy");
  });

  it("throws when the server's push keys are not set up, and sends nothing", async () => {
    setVapidDetails.mockImplementationOnce(() => {
      throw new Error("No key");
    });
    await expect(sendPush(subscription, reminder)).rejects.toThrow("No key");
    expect(sendNotification).not.toHaveBeenCalled();
  });
});

describe("pushServiceHost", () => {
  it("is the push service's host and nothing that identifies a phone", () => {
    expect(pushServiceHost("https://web.push.apple.com/QAbc123/secret-part?x=1")).toBe("web.push.apple.com");
  });

  it("is unknown for something that is not an address", () => {
    expect(pushServiceHost("not an address")).toBe("unknown");
  });
});

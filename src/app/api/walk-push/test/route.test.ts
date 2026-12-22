import { beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.hoisted(() => vi.fn());
const setVapidDetails = vi.hoisted(() => vi.fn());

vi.mock("web-push", () => ({ default: { sendNotification, setVapidDetails } }));

import { POST } from "./route";

const post = (body: object) =>
  POST(new Request("http://localhost/api/walk-push/test", { method: "POST", body: JSON.stringify(body) }));

const subscription = { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: "p", auth: "a" } };

// Each test is a new minute, so the limit on one test per phone every few seconds never carries over.
let now = Date.parse("2026-11-27T09:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  now += 60_000;
  vi.setSystemTime(now);
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({ statusCode: 201 });
  setVapidDetails.mockReset();
  vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private");
});

describe("POST /api/walk-push/test", () => {
  it("sends one fixed notification to the phone that asked", async () => {
    const response = await post({ subscription });
    expect(await response.json()).toEqual({ result: "sent" });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(sendNotification.mock.calls[0][0]).toEqual(subscription);
    expect(JSON.parse(sendNotification.mock.calls[0][1]).title).toBe("Strut reminders work");
  });

  it("gives each test its own tag, so one never replaces another in the tray", async () => {
    await post({ subscription });
    vi.setSystemTime(now + 6000);
    await post({ subscription });
    const [first, second] = sendNotification.mock.calls.map(([, payload]) => JSON.parse(payload).tag);
    expect(first).toMatch(/^test-\d+$/);
    expect(second).toMatch(/^test-\d+$/);
    expect(first).not.toBe(second);
  });

  it("says the address is gone when the push service reports 404 or 410", async () => {
    for (const statusCode of [404, 410]) {
      sendNotification.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode }));
      // A different phone each time, so the limit on one test per phone doesn't apply.
      const response = await post({ subscription: { ...subscription, endpoint: `https://web.push.apple.com/${statusCode}` } });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ result: "expired" });
    }
  });

  it("logs why a test failed, without the address or the keys", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sendNotification.mockRejectedValueOnce(Object.assign(new Error("push failed for https://web.push.apple.com/abc"), { statusCode: 503 }));
    await post({ subscription: { ...subscription, endpoint: "https://web.push.apple.com/logged" } });
    const line = JSON.parse(log.mock.calls[0][0] as string);
    expect(line).toMatchObject({ event: "push_test_failed", status: 503 });
    expect(JSON.stringify(line)).not.toContain("web.push.apple.com");
    expect(JSON.stringify(line)).not.toContain("p256dh");
    log.mockRestore();
  });

  it("reports any other failure as a failure, not as an expired address", async () => {
    sendNotification.mockRejectedValueOnce(Object.assign(new Error("busy"), { statusCode: 503 }));
    const response = await post({ subscription });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ result: "failed" });
  });

  it("reports a failure when the server has no push keys set", async () => {
    setVapidDetails.mockImplementationOnce(() => {
      throw new Error("No key");
    });
    const response = await post({ subscription });
    expect(await response.json()).toEqual({ result: "failed" });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("refuses a request with no subscription, or an address that is not https", async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ subscription: { ...subscription, endpoint: "http://web.push.apple.com/abc" } })).status).toBe(400);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("refuses an address that is not a push service, so it can't be used to make the server call any address", async () => {
    for (const endpoint of ["https://example.com/push", "https://web.push.apple.com.evil.example/abc"]) {
      const response = await post({ subscription: { ...subscription, endpoint } });
      expect(response.status, endpoint).toBe(400);
    }
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends to the push services phones use", async () => {
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
    ]) {
      const response = await post({ subscription: { ...subscription, endpoint } });
      expect(await response.json(), endpoint).toEqual({ result: "sent" });
    }
  });

  it("lets one phone test once every few seconds, and says to wait without sending again", async () => {
    expect((await post({ subscription })).status).toBe(200);
    const again = await post({ subscription });
    expect(again.status).toBe(429);
    expect(await again.json()).toEqual({ result: "too-many" });
    expect(sendNotification).toHaveBeenCalledTimes(1);

    vi.setSystemTime(now + 6000);
    expect((await post({ subscription })).status).toBe(200);
    expect(sendNotification).toHaveBeenCalledTimes(2);
  });

  it("counts a phone once, whatever is added after a # in its address", async () => {
    const endpoint = "https://web.push.apple.com/same-phone";
    expect((await post({ subscription: { ...subscription, endpoint: `${endpoint}#1` } })).status).toBe(200);
    expect((await post({ subscription: { ...subscription, endpoint: `${endpoint}#2` } })).status).toBe(429);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it("refuses a network address that tests too often, whatever phones it names, and lets others through", async () => {
    const from = (ip: string, n: number) =>
      POST(
        new Request("http://localhost/api/walk-push/test", {
          method: "POST",
          headers: { "x-forwarded-for": ip },
          body: JSON.stringify({ subscription: { ...subscription, endpoint: `https://web.push.apple.com/n${n}` } }),
        }),
      );
    for (let i = 0; i < 60; i++) expect((await from("198.51.100.9", i)).status).toBe(200);
    sendNotification.mockClear();
    expect((await from("198.51.100.9", 60)).status).toBe(429);
    expect(sendNotification).not.toHaveBeenCalled();
    expect((await from("198.51.100.10", 61)).status).toBe(200);
  });

  it("counts each phone on its own", async () => {
    await post({ subscription });
    const other = await post({ subscription: { ...subscription, endpoint: "https://web.push.apple.com/other" } });
    expect(other.status).toBe(200);
  });
});

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSetting, setSetting } from "./settings";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

// Where a test reminder stands: not asked for yet, going out, accepted by the push
// service, no push subscription on this phone, the server refused this phone's address,
// the push service says the address is gone, tried too soon after the last, the walker
// left the app before it was answered, or failed.
export type TestResult =
  | "idle"
  | "sending"
  | "sent"
  | "no-subscription"
  | "refused"
  | "expired"
  | "too-many"
  | "left"
  | "failed";

// A test that has not been answered by now is given up on, so the button never stays stuck.
const TEST_TIMEOUT_MS = 15_000;

// What the server's answer means for the walker. A 400 is its own result: the address was
// no use, and a lost signal is not the cause.
const testResultOf = (status: number, body: { result?: string } | null): TestResult => {
  if (status === 400) return "refused";
  if (status === 429) return "too-many";
  if (body?.result === "sent") return "sent";
  if (body?.result === "expired") return "expired";
  return "failed";
};

// "install": an iPhone browser tab, where reminders only work from the Home Screen.
export type ReminderLinkState = "unsupported" | "install" | "denied" | "off" | "on";

const isIphoneBrowserTab = () => {
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  return iphone && !installed;
};

const keyToBytes = (base64: string) => {
  const padded = base64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

const canPush = () =>
  typeof window !== "undefined" &&
  PUBLIC_KEY !== "" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

// The Reminder link: what lets the server reach this phone. The walker's permission, the
// phone's subscription, the opening question, and a test reminder to check it works. It knows
// nothing about any walk: a walk's reminders are scheduled by useWalkReminders, which is told
// whether reminders are on.
export const useReminderLink = () => {
  const [state, setState] = useState<ReminderLinkState>("unsupported");
  // Whether the opening dialog has been answered (either way) on this phone.
  const [asked, setAsked] = useState(true);
  const [testResult, setTestResult] = useState<TestResult>("idle");
  // This phone's push subscription, looked up ahead of time so a test can go out the moment
  // it is tapped. undefined: not looked up yet. null: the phone has none.
  const knownSubscription = useRef<ReturnType<PushSubscription["toJSON"]> | null | undefined>(undefined);

  useEffect(() => {
    if (!canPush()) {
      if (typeof window !== "undefined" && isIphoneBrowserTab()) {
        void Promise.resolve().then(() => setState("install"));
      }
      return;
    }
    const enabled = getSetting("phasePushEnabled");
    const wasAsked = getSetting("phasePushAsked");
    const initial: ReminderLinkState =
      Notification.permission === "denied" ? "denied" : enabled && Notification.permission === "granted" ? "on" : "off";
    void Promise.resolve().then(() => {
      setState(initial);
      setAsked(wasAsked);
    });
  }, []);

  const dismissAsk = useCallback(() => {
    setSetting("phasePushAsked", true);
    setAsked(true);
  }, []);

  const enable = useCallback(async () => {
    if (!canPush()) return;
    dismissAsk();
    setTestResult("idle");
    knownSubscription.current = undefined;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
    const reg = await navigator.serviceWorker.ready;
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(PUBLIC_KEY) });
    setSetting("phasePushEnabled", true);
    setState("on");
  }, [dismissAsk]);

  const disable = useCallback(async () => {
    // A result from before the walker turned reminders off and on says nothing about the new link.
    setTestResult("idle");
    knownSubscription.current = undefined;
    setSetting("phasePushEnabled", false);
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    setState("off");
  }, []);

  // Look up the subscription while the card is on screen, so a test needs nothing to finish
  // between the tap and the request. iOS puts a page to sleep within moments of leaving it.
  useEffect(() => {
    if (state !== "on" || !canPush()) return;
    let stale = false;
    void navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((subscription) => {
        if (!stale) knownSubscription.current = subscription ? subscription.toJSON() : null;
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [state]);

  // The walker leaves the app to see the banner. If they come back and the test is still
  // going, say what happened, and let them try again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") setTestResult((now) => (now === "sending" ? "left" : now));
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Sends one reminder to this phone now, so a walker can tell whether reminders reach it
  // before a walk depends on them. With the subscription already known, the request is sent
  // before anything is awaited, and it is marked to carry on if the page is put to sleep.
  const sendTest = useCallback(async () => {
    if (!canPush()) return;
    setTestResult("sending");
    const controller = new AbortController();
    const giveUp = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);
    try {
      let subscription = knownSubscription.current;
      if (subscription === undefined) {
        const reg = await navigator.serviceWorker.ready;
        subscription = (await reg.pushManager.getSubscription())?.toJSON() ?? null;
        knownSubscription.current = subscription;
      }
      if (subscription === null) return setTestResult("no-subscription");
      const response = await fetch("/api/walk-push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription }),
        keepalive: true,
        signal: controller.signal,
      });
      const body = (await response.json().catch(() => null)) as { result?: string } | null;
      setTestResult(testResultOf(response.status, body));
    } catch {
      setTestResult("failed");
    } finally {
      clearTimeout(giveUp);
    }
  }, []);

  return { state, shouldAsk: state === "off" && !asked, enable, disable, dismissAsk, testResult, sendTest };
};

"use client";

import { useEffect, useRef, useState } from "react";
import type { PlanConfig } from "./plan";
import { pushRunRecord } from "./records";
import { DEFAULT_WALKER, type WalkerDetails } from "./walker-details";

const rememberRun = (run: { runId: string; token: string } | null) => (run?.runId && run?.token ? pushRunRecord.write(run) : pushRunRecord.clear());
const savedRun = () => pushRunRecord.read();

// What the phone tells the server when a walk starts. The server schedules the reminders
// from it, in the words of the walker's Activity.
export const pushStartBody = (
  subscription: unknown,
  latest: { config: PlanConfig; elapsedSeconds: number; walker?: WalkerDetails },
) => ({
  subscription,
  config: latest.config,
  elapsedSeconds: latest.elapsedSeconds,
  activity: latest.walker?.activity,
  // Left out when the walker has not set an age, so the reminders carry no heart rate guide.
  age: latest.walker?.age ?? undefined,
});

type Options = {
  // Reminders are on, from the Reminder link. Nothing is scheduled while they are off.
  remindersOn: boolean;
  config: PlanConfig;
  // The reminders' words and heart rate guide depend on the walker. A walker with nothing set if left out.
  walker?: WalkerDetails;
  elapsedSeconds: number;
  // False until the timer has picked up a walk saved before a reload.
  ready: boolean;
  running: boolean;
  done: boolean;
};

// A walk's reminders. The server schedules them when the walk starts or resumes, and they are
// cancelled on pause or reset. This lives on the screens that run a walk, never on Settings,
// because on a screen with no walk running it clears whatever run is saved.
export const useWalkReminders = ({ remindersOn, config, walker = DEFAULT_WALKER, elapsedSeconds, ready, running, done }: Options) => {
  // True when the server could not schedule this walk's reminders.
  const [failed, setFailed] = useState(false);
  // True when reminders are on but this phone has no subscription, so nothing could be scheduled.
  const [noLink, setNoLink] = useState(false);
  // Counts the walker's tries to fix the Reminder link, so scheduling runs again.
  const [attempt, setAttempt] = useState(0);
  const run = useRef<{ runId: string; token: string } | null>(null);
  const latest = useRef({ config, elapsedSeconds, walker });
  useEffect(() => {
    latest.current = { config, elapsedSeconds, walker };
  });

  const enabled = remindersOn && ready;

  useEffect(() => {
    if (!enabled) return;
    const cancel = () => {
      const saved = run.current ?? savedRun();
      run.current = null;
      rememberRun(null);
      if (!saved) return;
      void fetch("/api/walk-push/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: saved.runId, token: saved.token }),
        keepalive: true,
      });
    };

    if (!running) {
      // After the last phase the final reminder is already on its way, so the
      // run is simply forgotten, and the next walk can set up its own.
      if (done) {
        run.current = null;
        rememberRun(null);
      } else cancel();
      return;
    }

    // After a reload the earlier run is still counting down: keep it.
    const existing = run.current ?? savedRun();
    if (existing) {
      run.current = existing;
      return;
    }

    let stale = false;
    void (async () => {
      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.getSubscription();
      if (stale) return;
      if (!subscription) {
        setNoLink(true);
        return;
      }
      setNoLink(false);
      setFailed(false);
      const response = await fetch("/api/walk-push/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pushStartBody(subscription.toJSON(), latest.current)),
      }).catch(() => null);
      if (!stale) setFailed(!response?.ok);
      const body = (await response?.json().catch(() => null)) as { runId: string; token: string } | null;
      if (!body?.runId) return;
      if (!body?.token) return;
      if (stale) {
        // Paused before the server answered: stop the run we just made.
        void fetch("/api/walk-push/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runId: body.runId, token: body.token }),
        });
        return;
      }
      run.current = body;
      rememberRun(body);
    })();

    return () => {
      stale = true;
    };
  }, [enabled, running, done, attempt]);

  return {
    failed,
    // The Reminder link is not working: reminders are on, but there is nothing to send them to.
    linkLost: remindersOn && noLink,
    // Schedules again, once the walker has fixed the Reminder link.
    retry: () => setAttempt((count) => count + 1),
  };
};

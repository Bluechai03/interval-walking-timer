"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Why sound is locked: on arrival, before anything on this page has been tapped (a Crew walk can
// begin with no tap here, and a solo walk carries on by itself after a reload), or after iOS locked it again on a trip to Shortcuts.
export type SoundLock = "arrival" | "shortcuts";

type Options = {
  muted: boolean;
  // Unlocks sound with a touch.
  prime: () => void;
  // Whether sound is allowed without one.
  unlock: () => Promise<boolean>;
  // Ask as soon as the screen is up. A Crew walk needs it, and so does a solo walk picked up after a reload; otherwise the Start tap has already unlocked sound.
  onArrival: boolean;
};

// Sound needs a tap on this phone. When it is locked, the first touch anywhere unlocks it.
// One rule for every walk: it used to be written twice, once for the Watch and once for a Crew.
//
//   locked           why sound is locked, or null when it is not
//   leaveForShortcut call just before opening a Shortcut, so coming back is checked
export const useSoundUnlock = ({ muted, prime, unlock, onArrival }: Options) => {
  const [locked, setLocked] = useState<SoundLock | null>(null);
  const leftForShortcut = useRef(false);

  useEffect(() => {
    if (!onArrival || muted) return;
    let active = true;
    void unlock().then((allowed) => {
      if (active && !allowed) setLocked((now) => now ?? "arrival");
    });
    return () => {
      active = false;
    };
  }, [onArrival, muted, unlock]);

  // iOS often keeps sound locked after a trip to Shortcuts.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !leftForShortcut.current) return;
      leftForShortcut.current = false;
      if (muted) return;
      void unlock().then((allowed) => {
        if (!allowed) setLocked("shortcuts");
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [muted, unlock]);

  useEffect(() => {
    if (!locked) return;
    const onTouch = () => {
      prime();
      setLocked(null);
    };
    document.addEventListener("pointerdown", onTouch, { once: true });
    return () => document.removeEventListener("pointerdown", onTouch);
  }, [locked, prime]);

  const leaveForShortcut = useCallback(() => {
    leftForShortcut.current = true;
  }, []);

  return { locked, leaveForShortcut };
};

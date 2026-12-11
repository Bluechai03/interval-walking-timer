"use client";

import { useCallback, useEffect, useRef } from "react";
import { DEFAULT_WALKER, type WalkerDetails } from "./walker-details";
import { createAudioContext, playCountdown, playCue, playTick } from "./cues";
import type { Phase } from "./plan";

// One audio context for the whole app. A phone only allows sound after a tap, so
// a tap anywhere earlier (such as joining a room) unlocks it for the walk that
// follows on another screen.
let shared: AudioContext | null = null;
const sharedContext = (): AudioContext | null => (shared ??= createAudioContext());

export const primeAudio = () => {
  void sharedContext()?.resume();
};

// Seconds left in a phase when a countdown cue is spoken. A phase gets the cues it is longer than.
const COUNTDOWN_SECONDS = [15, 5];
// A countdown cue that comes more than this late, such as after a throttled tab catches up, is
// dropped: a late "5 seconds" is worse than none.
const COUNTDOWN_LATE_SECONDS = 2;

type Options = {
  plan: Phase[];
  phaseIndex: number;
  running: boolean;
  started: boolean;
  done: boolean;
  secondsLeft?: number;
  muted?: boolean;
  // Quiet mode: no countdown cues, neither the words nor their vibration. Phase cues are not affected.
  quiet?: boolean;
  /** Seconds of "get ready" left; a tick plays for each. */
  getReadyLeft?: number;
  // What the walker is told depends on them: their Activity's words and their age's heart rate
  // guide. A walker with nothing set if left out.
  walker?: WalkerDetails;
};

// Plays a sound, vibration and spoken cue whenever the phase changes, with a
// spoken countdown cues shortly before.
export const useCues = ({ plan, phaseIndex, running, started, done, secondsLeft, muted = false, quiet = false, getReadyLeft = 0, walker = DEFAULT_WALKER }: Options) => {
  const audioContext = useRef<AudioContext | null>(shared);
  const lastCued = useRef<string | null>(null);
  // The countdown cues already given, as "phase:seconds", so none plays twice.
  const countdownGiven = useRef(new Set<string>());

  // Browsers only allow audio after a user gesture, so call this from the
  // start button's click handler.
  const prime = useCallback(() => {
    audioContext.current = sharedContext();
    void audioContext.current?.resume();
  }, []);

  // Resolves true if sound is allowed without a tap (it often isn't after
  // coming back from another app). Gives up after a moment.
  const unlock = useCallback(async (): Promise<boolean> => {
    audioContext.current = sharedContext();
    const ctx = audioContext.current;
    if (!ctx) return false;
    if (ctx.state === "running") return true;
    const allowed = ctx.resume().then(() => ctx.state === "running");
    const gaveUp = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 300));
    return Promise.race([allowed.catch(() => false), gaveUp]);
  }, []);

  useEffect(() => {
    if (getReadyLeft > 0) playTick((audioContext.current ??= shared), muted);
    // Muting mid-countdown must not replay a tick, so muted is read but not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getReadyLeft]);

  // Coming back from another app can leave audio suspended.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && started) void audioContext.current?.resume();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [started]);

  useEffect(() => {
    if (!started) {
      lastCued.current = null;
      return;
    }
    // Stay quiet while paused, and don't repeat a cue on resume.
    if (!running && !done) return;

    const key = done ? "done" : String(phaseIndex);
    if (lastCued.current === key) return;
    lastCued.current = key;

    playCue(done ? "done" : plan[phaseIndex].type, (audioContext.current ??= shared), muted, walker);
    // Muting mid-phase must not replay the cue, so muted is read but not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, phaseIndex, running, started, done]);

  useEffect(() => {
    if (!started) countdownGiven.current.clear();
    if (!running || done || secondsLeft === undefined) return;
    // The cue whose time it is: the nearest one at or above the seconds left, for a phase long enough to have it.
    const cueAt = COUNTDOWN_SECONDS.filter(
      (seconds) => secondsLeft <= seconds && plan[phaseIndex].durationInSeconds > seconds,
    ).at(-1);
    if (cueAt === undefined) return;
    const key = `${phaseIndex}:${cueAt}`;
    if (countdownGiven.current.has(key)) return;
    // Mark every cue up to this one as given, so a late catch-up plays only the latest, and never two at once.
    for (const seconds of COUNTDOWN_SECONDS) if (seconds >= cueAt) countdownGiven.current.add(`${phaseIndex}:${seconds}`);
    if (cueAt - secondsLeft > COUNTDOWN_LATE_SECONDS) return;
    // Marked as given above, so switching quiet mode off mid-phase does not play a cue that has gone by.
    if (quiet) return;
    playCountdown(cueAt, plan[phaseIndex + 1]?.type ?? "done", muted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, phaseIndex, running, started, done, secondsLeft]);

  return { prime, unlock };
};

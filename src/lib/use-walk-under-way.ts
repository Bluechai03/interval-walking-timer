"use client";

import { useSetting } from "@/lib/settings";
import { elapsedSecondsOf } from "./timer";
import type { Phase } from "./plan";
import { useCues } from "./use-cues";
import { useReminderLink } from "./use-reminder-link";
import { useSoundUnlock } from "./use-sound-unlock";
import { useWakeLock } from "./use-wake-lock";
import { useWalkReminders } from "./use-walk-reminders";
import { useWatchWorkout, type WatchSetup } from "./use-watch-workout";

type Options = {
  plan: Phase[];
  config: { fastSeconds: number; slowSeconds: number; rounds: number };
  walker: Parameters<typeof useCues>[0]["walker"];
  // Where the walk is, from the solo timer or from the Crew's clock.
  position: { phaseIndex: number; secondsLeft: number; getReadyLeft: number; running: boolean; done: boolean };
  // False until the walker has begun. A Crew walk has begun as soon as the screen is up.
  started: boolean;
  // False while the plan is still loading.
  ready?: boolean;
  watchSetup: WatchSetup;
  // Ask whether sound is allowed as soon as the screen is up, for a walk that can begin with no tap here.
  unlockSoundOnArrival: boolean;
};

// Everything that goes along with a walk under way, for the solo timer and for a Crew walk alike:
// the cues, the reminders, the wake lock, the Apple Watch workout and unlocking sound.
// The screens decide where the walk's position comes from; the rules for the rest live here.
// Cues and reminders wait for the Get ready countdown to end.
export const useWalkUnderWay = ({ plan, config, walker, position, started, ready = true, watchSetup, unlockSoundOnArrival }: Options) => {
  const { phaseIndex, secondsLeft, getReadyLeft, running, done } = position;
  const [muted, setMuted] = useSetting("muted");
  const [quiet, setQuiet] = useSetting("quiet");
  const counting = getReadyLeft > 0;

  const { prime, unlock } = useCues({
    plan,
    phaseIndex,
    running: running && !counting,
    started: started && !counting,
    done,
    secondsLeft,
    muted,
    quiet,
    getReadyLeft,
    walker,
  });

  const reminderLink = useReminderLink();
  const walkReminders = useWalkReminders({
    remindersOn: reminderLink.state === "on",
    config,
    walker,
    elapsedSeconds: elapsedSecondsOf(plan, position),
    ready,
    running: running && !counting,
    done,
  });
  // With reminders on, the phone can lock and still cue the walker.
  useWakeLock(running && reminderLink.state !== "on");

  const sound = useSoundUnlock({ muted, prime, unlock, onArrival: unlockSoundOnArrival });
  const watch = useWatchWorkout(watchSetup, { running, done, onLeaveForShortcut: sound.leaveForShortcut });

  return { counting, muted, setMuted, quiet, setQuiet, prime, soundLocked: sound.locked, reminderLink, walkReminders, watch };
};

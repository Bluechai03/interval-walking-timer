import { totalSeconds, type Phase } from "./plan";

export type TimerPosition = {
  phaseIndex: number;
  secondsLeft: number;
  /** Portion of the current phase still to go, from 1 (just started) to 0. */
  fractionLeft: number;
  done: boolean;
};

export const getPosition = (plan: Phase[], elapsedMs: number): TimerPosition => {
  let remaining = Math.max(0, elapsedMs);

  for (let i = 0; i < plan.length; i++) {
    const durationMs = plan[i].durationInSeconds * 1000;
    if (remaining < durationMs) {
      return {
        phaseIndex: i,
        secondsLeft: Math.ceil((durationMs - remaining) / 1000),
        fractionLeft: (durationMs - remaining) / durationMs,
        done: false,
      };
    }
    remaining -= durationMs;
  }

  return { phaseIndex: plan.length - 1, secondsLeft: 0, fractionLeft: 0, done: true };
};

/** Whole seconds of "get ready" left. Negative elapsed time is the countdown before the walk. */
export const countdownLeft = (elapsedMs: number): number =>
  elapsedMs < 0 ? Math.ceil(-elapsedMs / 1000) : 0;

/** Whole seconds of the walk that have gone by. A walker who joins part-way through starts above zero, and a finished walk has gone by all of it. */
export const elapsedSecondsOf = (plan: Phase[], position: Pick<TimerPosition, "phaseIndex" | "secondsLeft" | "done">): number => {
  if (position.done) return totalSeconds(plan);
  const before = plan.slice(0, position.phaseIndex).reduce((sum, phase) => sum + phase.durationInSeconds, 0);
  return before + plan[position.phaseIndex].durationInSeconds - position.secondsLeft;
};

import { parseWhole } from "./phone-store";
import type { Phase } from "./plan";

// How hard a phase should feel comes first: the original interval walking studies set no
// heart rate targets, they set effort (see effortWords). A heart rate guide is shown for fast
// phases only, and only once the walker has set their age, because without it there is
// nothing to work from. Slow phases have no number: the slow target the app used to show was
// below what walking at any pace produces.
export const AGE_LIMITS = { min: 10, max: 90 } as const;

// A whole age in range, or null for anything else, including nothing saved.
export const parseAge = (raw: string | null): number | null => {
  const age = parseWhole(raw, AGE_LIMITS.min, AGE_LIMITS.max, -1);
  return age === -1 ? null : age;
};

// The fast phase's band, as shares of the estimated maximum heart rate.
const FAST_BAND = { min: 0.7, max: 0.8 } as const;

// Tanaka, Monahan and Seals (2001): 208 - 0.7 x age. It fits older walkers better than
// 220 - age, but is still off by about 10 beats a minute for an individual.
const maxHeartRate = (age: number): number => 208 - 0.7 * age;

// Rounded to 5, so the display doesn't claim more precision than the formula has.
const roundToFive = (value: number): number => Math.round(value / 5) * 5;

export type HeartRateTarget = { min: number; max: number; average: number };

// The heart rate guide for a phase, or null when there is none to show: for every slow phase,
// and for a walker who hasn't set their age.
export const heartRateTarget = (type: Phase["type"], age: number | null): HeartRateTarget | null => {
  if (type !== "fast" || age === null) return null;
  const peak = maxHeartRate(age);
  const min = roundToFive(peak * FAST_BAND.min);
  const max = roundToFive(peak * FAST_BAND.max);
  return { min, max, average: roundToFive((min + max) / 2) };
};

// How the pace should feel, for walkers without a tracker: the talk test.
const EFFORT: Record<Phase["type"], string> = {
  fast: "Brisk: short sentences only",
  slow: "Easy: you can chat",
};

export const effortWords = (type: Phase["type"]): string => EFFORT[type];

// Said under a fast phase's heart rate guide: the heart takes time to catch up with effort.
export const LAG_NOTE = "Heart rate lags, so go by effort first.";

// Said under a slow phase, which has no number to aim for.
export const SETTLE_NOTE = "Let your heart rate settle.";

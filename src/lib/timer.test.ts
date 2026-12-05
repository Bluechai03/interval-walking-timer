import { describe, expect, it } from "vitest";
import type { Phase } from "./plan";
import { countdownLeft, elapsedSecondsOf, getPosition } from "./timer";

const plan: Phase[] = [
  { type: "fast", durationInSeconds: 10 },
  { type: "slow", durationInSeconds: 20 },
];

describe("getPosition", () => {
  it("rounds seconds left up and reports the fraction left", () => {
    const position = getPosition(plan, 2500);
    expect(position.phaseIndex).toBe(0);
    expect(position.secondsLeft).toBe(8);
    expect(position.fractionLeft).toBeCloseTo(0.75);
  });

  it("moves to the next phase exactly at the boundary", () => {
    expect(getPosition(plan, 10_000)).toMatchObject({
      phaseIndex: 1,
      secondsLeft: 20,
      fractionLeft: 1,
      done: false,
    });
  });

  it("is still in the first phase just before the boundary", () => {
    expect(getPosition(plan, 9_999)).toMatchObject({
      phaseIndex: 0,
      secondsLeft: 1,
    });
  });

  it("is done once the total time has passed", () => {
    expect(getPosition(plan, 30_000)).toEqual({
      phaseIndex: 1,
      secondsLeft: 0,
      fractionLeft: 0,
      done: true,
    });
    expect(getPosition(plan, 99_000).done).toBe(true);
  });

  it("treats negative elapsed time as the start", () => {
    expect(getPosition(plan, -500)).toMatchObject({
      phaseIndex: 0,
      secondsLeft: 10,
    });
  });
});

describe("countdownLeft", () => {
  it("counts down whole seconds while elapsed time is negative", () => {
    expect(countdownLeft(-5000)).toBe(5);
    expect(countdownLeft(-4001)).toBe(5);
    expect(countdownLeft(-1)).toBe(1);
  });

  it("leaves the walk on its first phase during the countdown", () => {
    expect(getPosition(plan, -3000).phaseIndex).toBe(0);
    expect(getPosition(plan, -3000).secondsLeft).toBe(10);
  });
});

describe("elapsedSecondsOf", () => {
  it("counts the phases before this one and the part gone of this one", () => {
    expect(elapsedSecondsOf(plan, getPosition(plan, 0))).toBe(0);
    // A late joiner, two seconds into the slow phase.
    expect(elapsedSecondsOf(plan, getPosition(plan, 12_000))).toBe(12);
  });

  it("is the whole walk once it is done", () => {
    expect(elapsedSecondsOf(plan, getPosition(plan, 99_000))).toBe(30);
  });
});

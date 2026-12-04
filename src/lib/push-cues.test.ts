import { describe, expect, it } from "vitest";
import { buildPlan } from "./plan";
import { pushCues } from "./push-cues";

const plan = buildPlan({ fastSeconds: 180, slowSeconds: 120, rounds: 2 });

describe("pushCues", () => {
  it("makes one cue per phase change after the start, then one for the end", () => {
    const cues = pushCues(plan, 0);
    expect(cues.map((c) => c.delaySeconds)).toEqual([180, 300, 480, 600]);
    expect(cues).toHaveLength(plan.length);
  });

  it("puts the pace and its length in the title, then how hard it should feel and the round", () => {
    const [first] = pushCues(plan, 0);
    expect(first.title).toBe("Walk slow · 2 min");
    expect(first.body).toBe("Easy: you can chat\nRound 1 of 2");
  });

  it("puts the pace in the words of the walker's Activity", () => {
    const [slow, fast] = pushCues(plan, 0, { activity: "elliptical", age: null });
    expect(slow.title).toBe("Ease off · 2 min");
    expect(fast.title).toBe("Push harder · 3 min");
  });

  it("only schedules what is left after a pause, counted from now", () => {
    const cues = pushCues(plan, 200);
    expect(cues.map((c) => c.delaySeconds)).toEqual([100, 280, 400]);
    expect(cues[0].title).toBe("Walk fast · 3 min");
  });

  it("schedules nothing once the walk is over", () => {
    expect(pushCues(plan, 600)).toEqual([]);
  });

  it("ends with workout words on the elliptical, and walking words by default", () => {
    const plan = buildPlan({ fastSeconds: 60, slowSeconds: 60, rounds: 1 });
    const last = (activity?: "elliptical") => pushCues(plan, 0, activity ? { activity, age: null } : undefined).at(-1)!;
    expect(last().title).toBe("Walk done");
    expect(last().body).toBe("Well done, 2 min walked");
    expect(last("elliptical").title).toBe("Workout done");
    expect(last("elliptical").body).toBe("Well done, 2 min in total");
  });

  it("adds the heart rate guide to a fast phase only when an age is set", () => {
    const fastCue = (age: number | null) => pushCues(plan, 0, { activity: "walk", age })[1];
    expect(fastCue(null).title).toBe("Walk fast · 3 min");
    expect(fastCue(null).body).toBe("Brisk: short sentences only\nRound 2 of 2");
    expect(fastCue(23).body).toBe("Brisk: short sentences only\nAbout 135–155 bpm\nRound 2 of 2");
    expect(fastCue(60).body).not.toBe(fastCue(23).body);
  });

  it("never gives a slow phase a number, even with an age", () => {
    const [slow] = pushCues(plan, 0, { activity: "walk", age: 23 });
    expect(slow.body).toBe("Easy: you can chat\nRound 1 of 2");
  });
});

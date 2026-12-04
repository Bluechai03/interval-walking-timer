import { describe, expect, it } from "vitest";
import { ACTIVITY_IDS, activityWords } from "./activity";
import { spokenCue } from "./cues";
import { phaseGuidance } from "./phase-guidance";
import { buildPlan } from "./plan";
import { pushCues } from "./push-cues";
import type { WalkerDetails } from "./walker-details";

const walkerWith = (activity: WalkerDetails["activity"], age: number | null): WalkerDetails => ({ activity, age });

describe("phaseGuidance", () => {
  it("says the pace in the words of the walker's Activity", () => {
    for (const activity of ACTIVITY_IDS) {
      const words = activityWords(activity);
      expect(phaseGuidance("fast", walkerWith(activity, null)).pace).toBe(words.fast);
      expect(phaseGuidance("slow", walkerWith(activity, null)).pace).toBe(words.slow);
    }
  });

  it("says how hard it should feel in the same words for every Activity, since the talk test works on a bike too", () => {
    for (const activity of ACTIVITY_IDS) {
      expect(phaseGuidance("fast", walkerWith(activity, null)).effort).toBe("Brisk: short sentences only");
      expect(phaseGuidance("slow", walkerWith(activity, null)).effort).toBe("Easy: you can chat");
    }
  });

  it("gives a fast phase a rounded heart rate guide, and a note that it lags, once age is set", () => {
    expect(phaseGuidance("fast", walkerWith("walk", 23))).toEqual({
      pace: "Walk fast",
      effort: "Brisk: short sentences only",
      guide: { min: 135, max: 155, average: 145 },
      note: "Heart rate lags, so go by effort first.",
    });
  });

  it("gives a fast phase no guide and no note while no age is set", () => {
    const { guide, note } = phaseGuidance("fast", walkerWith("walk", null));
    expect(guide).toBeNull();
    expect(note).toBeNull();
  });

  it("never gives a slow phase a number, and says to let the heart rate settle", () => {
    for (const age of [null, 23, 70]) {
      const { guide, note } = phaseGuidance("slow", walkerWith("walk", age));
      expect(guide, `age ${age}`).toBeNull();
      expect(note, `age ${age}`).toBe("Let your heart rate settle.");
    }
  });
});

// The spoken cue, the reminders and the walk screen all take their words from phaseGuidance.
// This is what keeps them saying the same thing: nothing checked that before.
describe("the surfaces agree", () => {
  const plan = buildPlan({ fastSeconds: 180, slowSeconds: 120, rounds: 2 });

  it.each(ACTIVITY_IDS.flatMap((activity) => [null, 23].map((age) => [activity, age] as const)))(
    "for %s with age %s, the spoken cue and the reminders use the phase guidance's pace, effort and guide",
    (activity, age) => {
      const walker = walkerWith(activity, age);
      // Reminders arrive for the phase that is about to start: slow, then fast, then slow, then done.
      const reminders = pushCues(plan, 0, walker);
      for (const [index, type] of (["slow", "fast", "slow"] as const).entries()) {
        const { pace, effort, guide } = phaseGuidance(type, walker);
        const spoken = spokenCue(type, walker);
        expect(spoken.startsWith(`${pace}. ${effort}.`), spoken).toBe(true);
        expect(spoken.includes("About"), spoken).toBe(guide !== null);

        const { title, body } = reminders[index];
        expect(title.startsWith(`${pace} · `), title).toBe(true);
        expect(body.split("\n")[0]).toBe(effort);
        expect(body.includes("bpm"), body).toBe(guide !== null);
        if (guide) expect(body).toContain(`About ${guide.min}–${guide.max} bpm`);
        if (guide) expect(spoken).toContain(`About ${guide.average}.`);
      }
    },
  );
});

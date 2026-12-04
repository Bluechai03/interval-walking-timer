import { activityWords } from "./activity";
import { effortWords, heartRateTarget, LAG_NOTE, SETTLE_NOTE, type HeartRateTarget } from "./heart-rate";
import type { Phase } from "./plan";
import type { WalkerDetails } from "./walker-details";

export type PhaseGuidance = {
  // What to do, in the words of the walker's Activity: "Walk fast", "Push harder", "Pedal easy".
  pace: string;
  // How hard it should feel, the same for every Activity: the talk test works on a bike too.
  effort: string;
  // The heart rate guide: for fast phases only, and only once the walker has set their age.
  guide: HeartRateTarget | null;
  // The line under it: that heart rate lags when there is a guide, or to let it settle in a slow phase.
  note: string | null;
};

// What a walker is told about a phase. The spoken cue, the reminders and the walk screen all
// take it from here and only decide how to present it (say it, send it, draw it), so a change to
// the words or the rules is made once and the three cannot drift apart.
export const phaseGuidance = (type: Phase["type"], walker: WalkerDetails): PhaseGuidance => {
  const guide = heartRateTarget(type, walker.age);
  return {
    pace: activityWords(walker.activity)[type],
    effort: effortWords(type),
    guide,
    note: guide ? LAG_NOTE : type === "slow" ? SETTLE_NOTE : null,
  };
};

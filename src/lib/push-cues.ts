import { activityWords } from "./activity";
import { phaseGuidance } from "./phase-guidance";
import { totalSeconds, type Phase } from "./plan";
import { DEFAULT_WALKER, type WalkerDetails } from "./walker-details";

export type PushCue = { delaySeconds: number; title: string; body: string };

const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;

// Most important first when glanced at mid-walk: pace and length in the title, then how hard
// it should feel, the heart rate guide when there is one, then the round. The notifications for the rest of a walk: one at each phase change and one
// at the end. delaySeconds counts from now, so a resumed walk only gets what
// is left. The page plays its own cue at Start, so none is made for that.
export const pushCues = (plan: Phase[], elapsedSeconds: number, walker: WalkerDetails = DEFAULT_WALKER): PushCue[] => {
  const words = activityWords(walker.activity);
  const cues: PushCue[] = [];
  const rounds = Math.ceil(plan.length / 2);
  let phaseEnd = 0;

  plan.forEach((phase, i) => {
    phaseEnd += phase.durationInSeconds;
    if (phaseEnd <= elapsedSeconds) return;
    const delaySeconds = phaseEnd - elapsedSeconds;
    const next = plan[i + 1];

    if (!next) {
      cues.push({
        delaySeconds,
        title: words.doneTitle,
        body: words.doneBody(minutes(totalSeconds(plan))),
      });
      return;
    }

    const round = Math.floor((i + 1) / 2) + 1;
    const { pace, effort, guide } = phaseGuidance(next.type, walker);
    cues.push({
      delaySeconds,
      title: `${pace} · ${minutes(next.durationInSeconds)}`,
      body: [effort, guide && `About ${guide.min}–${guide.max} bpm`, `Round ${round} of ${rounds}`]
        .filter(Boolean)
        .join("\n"),
    });
  });

  return cues;
};

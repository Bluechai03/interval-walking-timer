import { activityWords } from "./activity";
import { effortWords, heartRateTarget } from "./heart-rate";
import { totalSeconds, type Phase } from "./plan";
import { DEFAULT_WALKER, type WalkerDetails } from "./walker-details";

export type PushCue = { delaySeconds: number; title: string; body: string };

const PACE = { fast: "Fast pace", slow: "Easy pace" } as const;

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
    const guide = heartRateTarget(next.type, walker.age);
    cues.push({
      delaySeconds,
      title: `${PACE[next.type]} · ${minutes(next.durationInSeconds)}`,
      body: [effortWords(next.type), guide && `About ${guide.min}–${guide.max} bpm`, `Round ${round} of ${rounds}`]
        .filter(Boolean)
        .join("\n"),
    });
  });

  return cues;
};

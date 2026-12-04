import { HeartIcon } from "@phosphor-icons/react";
import { effortWords, heartRateTarget, LAG_NOTE, SETTLE_NOTE } from "@/lib/heart-rate";
import type { Phase } from "@/lib/plan";

type Props = {
  type: Phase["type"];
  // Pulse only while the timer is running.
  pulsing: boolean;
  // Null: not set, so there is no heart rate guide.
  age?: number | null;
};

// The heart's rhythm when there is no guide to follow. It claims no number: it is only a
// little quicker in a fast phase.
const PULSE_SECONDS = { fast: 0.5, slow: 0.9 } as const;

// How hard the phase should feel comes first. A fast phase adds a heart rate guide once the
// walker has set their age, with a note that heart rate lags; a slow phase has no number.
// Inherits the phase field's text color so it reads on both backgrounds.
export function HeartRate({ type, pulsing, age = null }: Props) {
  const guide = heartRateTarget(type, age);
  const beat = guide ? 60 / guide.average : PULSE_SECONDS[type];

  return (
    <div className="flex items-center gap-3">
      <HeartIcon
        weight="fill"
        size={28}
        aria-hidden="true"
        className="heartbeat shrink-0"
        style={pulsing ? { animation: `heartbeat ${beat}s ease-in-out infinite` } : undefined}
      />
      <p className="text-lg leading-tight">
        <span className="font-semibold">{effortWords(type)}</span>
        {guide ? (
          <>
            <span className="block text-base">
              About {guide.min}–{guide.max} bpm, for age {age}
            </span>
            <span className="block text-base">{LAG_NOTE}</span>
          </>
        ) : type === "slow" ? (
          <span className="block text-base">{SETTLE_NOTE}</span>
        ) : null}
      </p>
    </div>
  );
}

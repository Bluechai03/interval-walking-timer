import { HeartIcon } from "@phosphor-icons/react";
import { phaseGuidance } from "@/lib/phase-guidance";
import type { Phase } from "@/lib/plan";
import { DEFAULT_WALKER, type WalkerDetails } from "@/lib/walker-details";

type Props = {
  type: Phase["type"];
  // Pulse only while the timer is running.
  pulsing: boolean;
  // A walker with nothing set if left out: no heart rate guide.
  walker?: WalkerDetails;
};

// The heart's rhythm when there is no guide to follow. It claims no number: it is only a
// little quicker in a fast phase.
const PULSE_SECONDS = { fast: 0.5, slow: 0.9 } as const;

// How hard the phase should feel comes first, then the phase guidance's heart rate guide and
// its note when it has them. Inherits the phase field's text color so it reads on both backgrounds.
export function HeartRate({ type, pulsing, walker = DEFAULT_WALKER }: Props) {
  const { effort, guide, note } = phaseGuidance(type, walker);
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
        <span className="font-semibold">{effort}</span>
        {guide && (
          <span className="block text-base">
            About {guide.min}–{guide.max} bpm, for age {walker.age}
          </span>
        )}
        {note && <span className="block text-base">{note}</span>}
      </p>
    </div>
  );
}

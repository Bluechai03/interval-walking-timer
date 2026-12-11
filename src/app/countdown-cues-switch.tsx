"use client";

type Props = {
  // Quiet mode: the countdown cues are off.
  quiet: boolean;
  onChange: (quiet: boolean) => void;
  // Mute is on, so the countdown cues have no sound whatever this says.
  muted: boolean;
};

// Turns the spoken countdown cues on and off, in Settings and during a walk. It says what it does
// ("Countdown cues") rather than "Quiet mode", which sounds like Mute. The switch stays usable while
// Mute is on, so the walker's own choice is not hidden. The track is 28px tall inside a 44px button.
export function CountdownCuesSwitch({ quiet, onChange, muted }: Props) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-col">
        <span id="countdown-cues-label" className="text-base font-medium">Countdown cues</span>
        {muted && <span className="text-sm text-page-quiet">Muted right now</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={!quiet}
        aria-labelledby="countdown-cues-label"
        onClick={() => onChange(!quiet)}
        className="flex h-11 w-14 shrink-0 items-center justify-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-page-ink"
      >
        <span
          aria-hidden="true"
          className={`relative block h-7 w-12 rounded-full border-2 border-page-ink transition-colors ${quiet ? "bg-transparent" : "bg-page-ink"}`}
        >
          <span
            className={`absolute top-0.5 left-0.5 size-5 rounded-full transition-transform ${
              quiet ? "bg-page-ink" : "translate-x-5 bg-page"
            }`}
          />
        </span>
      </button>
    </div>
  );
}

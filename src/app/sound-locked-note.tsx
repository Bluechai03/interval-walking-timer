import type { SoundLock } from "@/lib/use-sound-unlock";

// The one message for locked sound, for the solo timer and a Crew walk. After a trip to Shortcuts it
// also says why.
export function SoundLockedNote({ reason, className }: { reason: SoundLock | null; className: string }) {
  if (!reason) return null;
  return (
    <p role="status" className={className}>
      Tap anywhere to turn sound on.{reason === "shortcuts" && " iOS keeps it off after a trip to Shortcuts."}
    </p>
  );
}

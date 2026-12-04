import Link from "next/link";

// Heart rate guides need the walker's age. The Age field is in Settings, so this sits on the
// ready screen, where Settings can still be reached, and goes once an age is set.
export function AgePrompt() {
  return (
    <p className="px-4 text-sm text-page-quiet sm:px-0">
      <Link href="/settings#age" className="font-semibold underline underline-offset-4 active:opacity-60">
        Add your age
      </Link>{" "}
      for a heart rate guide in fast phases.
    </p>
  );
}

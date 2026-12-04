import { type ActivityId, DEFAULT_ACTIVITY, parseActivity } from "./activity";
import { parseAge } from "./heart-rate";

// The facts about the walker that change what a walk tells them: their age (kept on their
// phone, and null until they set it) and the Activity that applies to the walk they are in.
// It is read once and handed on as one value, so a new fact is added here and reaches the
// spoken cue, the reminders and the walk screen without touching each of them.
export type WalkerDetails = { age: number | null; activity: ActivityId };

// What a walk says for a walker who has set nothing: walking, and no heart rate guide.
export const DEFAULT_WALKER: WalkerDetails = { age: null, activity: DEFAULT_ACTIVITY };

// What the phone sends the server when a walk starts. Anything that does not fit means the
// default, so an old or odd value never breaks a walk. Pure, so the server can use it too.
export const parseWalkerDetails = (input: { activity?: unknown; age?: unknown }): WalkerDetails => ({
  activity: parseActivity(input.activity),
  age: parseAge(input.age == null ? null : String(input.age)),
});

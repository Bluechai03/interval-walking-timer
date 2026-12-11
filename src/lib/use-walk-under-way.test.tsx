import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPlan } from "./plan";
import { forgetMemory } from "./phone-store";
import { setSetting } from "./settings";
import { useWalkUnderWay } from "./use-walk-under-way";

const useCues = vi.hoisted(() => vi.fn(() => ({ prime: () => {}, unlock: () => Promise.resolve(true) })));
const link = vi.hoisted(() => ({ state: "off" }));
const useReminderLink = vi.hoisted(() => vi.fn(() => link));
const useWalkReminders = vi.hoisted(() => vi.fn(() => ({ failed: false, linkLost: false, retry: () => {} })));
const useWakeLock = vi.hoisted(() => vi.fn());

vi.mock("./use-cues", () => ({ useCues }));
vi.mock("./use-reminder-link", () => ({ useReminderLink }));
vi.mock("./use-walk-reminders", () => ({ useWalkReminders }));
vi.mock("./use-wake-lock", () => ({ useWakeLock }));

const config = { fastSeconds: 10, slowSeconds: 20, rounds: 1 };
const plan = buildPlan(config);
const watchSetup = { on: false, delaySeconds: 6, canEnd: false, blockedInBrowser: false, ios: false, standalone: true, startShortcut: "", endShortcut: "" };
const walker = { activity: "walking", age: null } as never;

type Position = { phaseIndex: number; secondsLeft: number; getReadyLeft: number; running: boolean; done: boolean };
const walk = (position: Partial<Position> = {}, over: { started?: boolean; arrival?: boolean } = {}) =>
  renderHook(() =>
    useWalkUnderWay({
      plan,
      config,
      walker,
      position: { phaseIndex: 0, secondsLeft: 10, getReadyLeft: 0, running: true, done: false, ...position },
      started: over.started ?? true,
      watchSetup,
      unlockSoundOnArrival: over.arrival ?? false,
    }),
  );
const lastCall = (fn: { mock: { calls: unknown[][] } }) => fn.mock.calls.at(-1)![0] as Record<string, unknown>;

beforeEach(() => {
  forgetMemory();
  localStorage.clear();
  link.state = "off";
  vi.clearAllMocks();
});

describe("useWalkUnderWay", () => {
  it("holds the cues and reminders back while the countdown runs", () => {
    const { result } = walk({ getReadyLeft: 3 });
    expect(result.current.counting).toBe(true);
    expect(lastCall(useCues)).toMatchObject({ running: false, started: false });
    expect(lastCall(useWalkReminders)).toMatchObject({ running: false });
  });

  it("lets them go once the countdown is over", () => {
    const { result } = walk();
    expect(result.current.counting).toBe(false);
    expect(lastCall(useCues)).toMatchObject({ running: true, started: true });
    expect(lastCall(useWalkReminders)).toMatchObject({ running: true, remindersOn: false });
  });

  it("passes on whether the walker has begun", () => {
    walk({ running: false }, { started: false });
    expect(lastCall(useCues)).toMatchObject({ started: false });
  });

  it("keeps the screen awake unless reminders can cue a locked phone", () => {
    walk();
    expect(useWakeLock).toHaveBeenLastCalledWith(true);
    link.state = "on";
    walk();
    expect(useWakeLock).toHaveBeenLastCalledWith(false);
    expect(lastCall(useWalkReminders)).toMatchObject({ remindersOn: true });
  });

  it("tells the reminders how far into the walk a late joiner is", () => {
    walk({ phaseIndex: 1, secondsLeft: 8 });
    expect(lastCall(useWalkReminders)).toMatchObject({ elapsedSeconds: 22 });
  });

  it("reads quiet mode and hands it to the cues", () => {
    expect(walk().result.current.quiet).toBe(false);
    setSetting("quiet", true);
    expect(walk().result.current.quiet).toBe(true);
    expect(lastCall(useCues)).toMatchObject({ quiet: true });
  });

  it("reads the mute setting", () => {
    setSetting("muted", true);
    expect(walk().result.current.muted).toBe(true);
    expect(lastCall(useCues)).toMatchObject({ muted: true });
  });

  it("asks for a touch on arrival only when told to, and sound is locked", async () => {
    useCues.mockReturnValue({ prime: () => {}, unlock: () => Promise.resolve(false) });
    const { result } = walk({}, { arrival: true });
    await vi.waitFor(() => expect(result.current.soundLocked).toBe("arrival"));
    useCues.mockReturnValue({ prime: () => {}, unlock: () => Promise.resolve(true) });
  });
});

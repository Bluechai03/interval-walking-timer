import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetMemory } from "@/lib/phone-store";
import { setSetting } from "@/lib/settings";
import { Timer } from "./timer";

const prime = vi.hoisted(() => vi.fn());
const watchStart = vi.hoisted(() => vi.fn(() => true));
const watchEnd = vi.hoisted(() => vi.fn());
const watchState = vi.hoisted(() => ({ ios: false, standalone: true, start: "", end: "" }));
const underWay = vi.hoisted(() => vi.fn());
const linkOff = { state: "off", shouldAsk: false, enable: () => {}, disable: () => {}, dismissAsk: () => {}, testResult: "idle", sendTest: () => {} };

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {} }) }));
vi.mock("@/lib/use-ios", () => ({ useIos: () => watchState.ios }));
vi.mock("@/lib/use-standalone", () => ({ useStandalone: () => watchState.standalone }));
vi.mock("@/lib/use-watch-shortcuts", () => ({
  useWatchShortcuts: () => ({ startShortcut: watchState.start, endShortcut: watchState.end }),
}));
vi.mock("@/lib/use-walk-under-way", () => ({
  useWalkUnderWay: (options: { position: { getReadyLeft: number } }) => {
    underWay(options);
    return {
      counting: options.position.getReadyLeft > 0,
      muted: false,
      setMuted: () => {},
      prime,
      soundLocked: null,
      reminderLink: linkOff,
      walkReminders: { failed: false, linkLost: false, retry: () => {} },
      watch: { started: false, start: watchStart, end: watchEnd },
    };
  },
}));

const lastOptions = () => underWay.mock.calls.at(-1)![0] as { position: { getReadyLeft: number } };

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  forgetMemory();
  Object.assign(watchState, { ios: false, standalone: true, start: "", end: "" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const start = () => fireEvent.click(screen.getByRole("button", { name: "Start" }));

describe("Timer", () => {
  it("counts down the Get ready setting before the walk", () => {
    setSetting("getReady", 8);
    render(<Timer />);
    start();
    expect(lastOptions().position.getReadyLeft).toBe(8);
  });

  it("counts down the Watch delay instead when the Watch workout is on", () => {
    setSetting("getReady", 8);
    Object.assign(watchState, { ios: true, start: "Strut Outdoor", end: "Strut End" });
    render(<Timer />);
    start();
    expect(lastOptions().position.getReadyLeft).toBe(6);
  });

  it("unlocks sound and starts the Watch on the first Start", () => {
    render(<Timer />);
    start();
    expect(prime).toHaveBeenCalledTimes(1);
    expect(watchStart).toHaveBeenCalledTimes(1);
  });

  // The page came back with no tap, and sound needs one.
  it("asks for sound on arrival when a reload picks up a running walk, until Start is tapped", () => {
    const asks = () => (underWay.mock.calls.at(-1)![0] as { unlockSoundOnArrival: boolean }).unlockSoundOnArrival;
    const first = render(<Timer />);
    start();
    act(() => vi.advanceTimersByTime(10_000));
    expect(asks()).toBe(false);
    first.unmount();

    render(<Timer />);
    expect(asks()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(asks()).toBe(false);
  });

  it("does not ask for sound when a reload picks up a paused walk", () => {
    const first = render(<Timer />);
    start();
    act(() => vi.advanceTimersByTime(10_000));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    first.unmount();

    render(<Timer />);
    expect(screen.getByRole("button", { name: "Resume" })).toBeTruthy();
    expect(underWay.mock.calls.at(-1)![0]).toMatchObject({ unlockSoundOnArrival: false });
  });

  it("does not start the Watch again on Resume", () => {
    render(<Timer />);
    start();
    act(() => vi.advanceTimersByTime(10_000));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(prime).toHaveBeenCalledTimes(2);
    expect(watchStart).toHaveBeenCalledTimes(1);
  });

  it("ends the Watch workout when the walk is cancelled", () => {
    render(<Timer />);
    start();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(watchEnd).toHaveBeenCalledTimes(1);
  });
});

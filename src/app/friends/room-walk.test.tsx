import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Room } from "@/lib/rooms";
import { RoomWalk } from "./room-walk";
import { forgetMemory } from "@/lib/phone-store";
import { setSetting } from "@/lib/settings";

const offset = vi.hoisted(() => ({ value: 0 as number | null, approximate: false }));
const push = vi.hoisted(() => vi.fn());
const leaveRoom = vi.hoisted(() => vi.fn());
const watchState = vi.hoisted(() => ({ ios: false, standalone: true, start: "", end: "" }));
const openShortcut = vi.hoisted(() => vi.fn());
const useCues = vi.hoisted(() => vi.fn(() => ({ prime: () => {}, unlock: () => Promise.resolve(true) })));
const linkOff = { state: "off", shouldAsk: false, enable: () => {}, disable: () => {}, dismissAsk: () => {}, testResult: "idle", sendTest: () => {} };
const useReminderLink = vi.hoisted(() => vi.fn(() => linkOff));
const retry = vi.hoisted(() => vi.fn());
const useWalkReminders = vi.hoisted(() => vi.fn(() => ({ failed: false, linkLost: false, retry })));

vi.mock("@/lib/use-server-offset", () => ({
  useOffsetOrFallback: () => ({ offset: offset.value, approximate: offset.approximate }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/rooms", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rooms")>()),
  leaveRoom,
}));
vi.mock("@/lib/use-ios", () => ({ useIos: () => watchState.ios }));
vi.mock("@/lib/use-standalone", () => ({ useStandalone: () => watchState.standalone }));
vi.mock("@/lib/use-watch-shortcuts", () => ({
  useWatchShortcuts: () => ({ startShortcut: watchState.start, endShortcut: watchState.end }),
}));
vi.mock("@/lib/watch-workout", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/watch-workout")>()),
  openShortcut,
}));
vi.mock("@/lib/use-cues", () => ({ useCues, primeAudio: () => {} }));
vi.mock("@/lib/use-reminder-link", () => ({ useReminderLink }));
vi.mock("@/lib/use-walk-reminders", () => ({ useWalkReminders }));
vi.mock("@/lib/use-wake-lock", () => ({ useWakeLock: () => {} }));

const NOW = Date.parse("2026-11-17T10:00:00Z");
const room = (startOffsetSeconds: number, over: Partial<Room> = {}): Room => ({
  id: "r1",
  code: "BCDF",
  host_id: "host",
  status: "walking",
  fast_seconds: 60,
  slow_seconds: 60,
  rounds: 2,
  get_ready_seconds: 5,
  activity: "walk",
  start_at: new Date(NOW + startOffsetSeconds * 1000).toISOString(),
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  offset.value = 0;
  offset.approximate = false;
  localStorage.clear();
  forgetMemory();
  Object.assign(watchState, { ios: false, standalone: true, start: "", end: "" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("RoomWalk", () => {
  it("waits until the server's clock has been read", () => {
    offset.value = null;
    render(<RoomWalk room={room(5)} roomId="r1" />);
    expect(screen.getByText("One moment…")).toBeTruthy();
  });

  it("says so when it had to use the phone's own clock", () => {
    offset.value = 0;
    offset.approximate = true;
    render(<RoomWalk room={room(5)} roomId="r1" />);
    expect(screen.getByText(/couldn't check the clock/)).toBeTruthy();
  });

  it("says it is reconnecting, and that the walk keeps counting, when the live connection is down", () => {
    render(<RoomWalk room={room(5)} roomId="r1" connected={false} />);
    expect(screen.getByText(/Reconnecting/)).toBeTruthy();
    expect(screen.getByText(/keeps counting/)).toBeTruthy();
    cleanup();
    render(<RoomWalk room={room(5)} roomId="r1" />);
    expect(screen.queryByText(/Reconnecting/)).toBeNull();
  });

  it("counts everyone in, then starts the first phase together", () => {
    render(<RoomWalk room={room(5)} roomId="r1" />);
    expect(screen.getByText("Get ready")).toBeTruthy();
    expect(screen.getByRole("timer").getAttribute("aria-label")).toContain("5 seconds");
    act(() => vi.advanceTimersByTime(5_000));
    expect(screen.getByText("Walk fast")).toBeTruthy();
  });

  it("has no Start, Pause or Reset: the host's start moment is the only clock", () => {
    render(<RoomWalk room={room(5)} roomId="r1" />);
    for (const name of ["Start", "Pause", "Resume", "Reset"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.getByRole("button", { name: "Leave this walk" })).toBeTruthy();
  });

  it("puts someone who joins late in the right phase", () => {
    // Started 70 seconds ago: ten seconds into the first slow phase.
    render(<RoomWalk room={room(-70)} roomId="r1" />);
    expect(screen.getByText("Walk slow")).toBeTruthy();
    expect(screen.getByRole("timer").getAttribute("aria-label")).toContain("0:50");
  });

  it("schedules reminders from the room's plan and clock", () => {
    render(<RoomWalk room={room(-70)} roomId="r1" />);
    expect(useWalkReminders).toHaveBeenCalledWith(
      expect.objectContaining({
        config: { fastSeconds: 60, slowSeconds: 60, rounds: 2 },
        elapsedSeconds: 70,
        running: true,
        done: false,
      }),
    );
  });

  it("gives a Crew member their own heart rate guide from their own age, in a fast phase", () => {
    setSetting("age", 23);
    render(<RoomWalk room={room(-10)} roomId="r1" />);
    expect(screen.getByText("About 135–155 bpm, for age 23")).toBeTruthy();
    expect(screen.getByText("Heart rate lags, so go by effort first.")).toBeTruthy();
  });

  it("shows no heart rate guide until the member has set an age", () => {
    render(<RoomWalk room={room(-10)} roomId="r1" />);
    expect(screen.getByText("Brisk: short sentences only")).toBeTruthy();
    expect(screen.queryByText(/bpm/)).toBeNull();
  });

  it("takes the host's Activity for everyone, whatever the member has chosen for themselves", () => {
    setSetting("activity", "bike");
    render(<RoomWalk room={room(-10, { activity: "elliptical" })} roomId="r1" />);
    expect(screen.getByText("Push harder")).toBeTruthy();
    expect(screen.queryByText("Pedal hard")).toBeNull();
  });

  it("hands the member's own age and the host's Activity on to the cues and the reminders", () => {
    setSetting("age", 41);
    setSetting("activity", "bike");
    render(<RoomWalk room={room(-10, { activity: "elliptical" })} roomId="r1" />);
    const walker = { age: 41, activity: "elliptical" };
    expect(useCues).toHaveBeenLastCalledWith(expect.objectContaining({ walker }));
    expect(useWalkReminders).toHaveBeenLastCalledWith(expect.objectContaining({ walker }));
  });

  it("schedules a walk's reminders only when the Reminder link says reminders are on", () => {
    render(<RoomWalk room={room(-70)} roomId="r1" />);
    expect(useWalkReminders).toHaveBeenLastCalledWith(expect.objectContaining({ remindersOn: false }));
    cleanup();
    useReminderLink.mockReturnValue({ ...linkOff, state: "on" });
    render(<RoomWalk room={room(-70)} roomId="r1" />);
    expect(useWalkReminders).toHaveBeenLastCalledWith(expect.objectContaining({ remindersOn: true }));
    useReminderLink.mockReturnValue(linkOff);
  });

  it("offers to fix reminders when the Reminder link is not working, and schedules again once it is fixed", async () => {
    const enable = vi.fn(async () => {});
    useReminderLink.mockReturnValue({ ...linkOff, state: "on", enable });
    useWalkReminders.mockReturnValue({ failed: false, linkLost: true, retry });
    render(<RoomWalk room={room(-70)} roomId="r1" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Fix reminders" }));
    });
    expect(enable).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledTimes(1);
    useReminderLink.mockReturnValue(linkOff);
    useWalkReminders.mockReturnValue({ failed: false, linkLost: false, retry });
  });

  it("never covers the countdown with the reminders pop-up", () => {
    useReminderLink.mockReturnValueOnce({ ...linkOff, shouldAsk: true });
    render(<RoomWalk room={room(5)} roomId="r1" />);
    expect(screen.queryByText("Want a nudge at each change?")).toBeNull();
    expect(screen.getByText("Lock-screen reminders")).toBeTruthy();
  });

  it("says the walk is complete, and offers to leave", async () => {
    render(<RoomWalk room={room(-500)} roomId="r1" />);
    expect(screen.getByText("Walk complete")).toBeTruthy();
    leaveRoom.mockResolvedValue({ ok: true, value: null });
    // Fake timers are on, so let the leave finish by hand, not with waitFor.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave the crew" }));
    });
    expect(push).toHaveBeenCalledWith("/friends");
    expect(leaveRoom).toHaveBeenCalledWith("r1");
  });
});

describe("RoomWalk, the host leaving", () => {
  it("asks the host first, and says the walk carries on", () => {
    render(<RoomWalk room={room(-30)} roomId="r1" isHost />);
    fireEvent.click(screen.getByRole("button", { name: "Leave this walk" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Leave the walk?");
    expect(dialog.textContent).toContain("carries on for everyone else");
    expect(leaveRoom).not.toHaveBeenCalled();
  });

  it("stays in the walk if the host changes their mind", () => {
    render(<RoomWalk room={room(-30)} roomId="r1" isHost />);
    fireEvent.click(screen.getByRole("button", { name: "Leave this walk" }));
    fireEvent.click(screen.getByRole("button", { name: "Stay in the walk" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(leaveRoom).not.toHaveBeenCalled();
  });

  it("leaves once the host confirms", async () => {
    leaveRoom.mockResolvedValue({ ok: true, value: null });
    render(<RoomWalk room={room(-30)} roomId="r1" isHost />);
    fireEvent.click(screen.getByRole("button", { name: "Leave this walk" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave the walk" }));
    });
    expect(leaveRoom).toHaveBeenCalledWith("r1");
    expect(push).toHaveBeenCalledWith("/friends");
  });

  it("does not ask a guest", async () => {
    leaveRoom.mockResolvedValue({ ok: true, value: null });
    render(<RoomWalk room={room(-30)} roomId="r1" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave this walk" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(leaveRoom).toHaveBeenCalledWith("r1");
  });

  it("does not ask the host once the walk is over", async () => {
    leaveRoom.mockResolvedValue({ ok: true, value: null });
    render(<RoomWalk room={room(-500)} roomId="r1" isHost />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave the crew" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(leaveRoom).toHaveBeenCalledWith("r1");
  });
});

describe("RoomWalk, the Apple Watch", () => {
  const START_URL = "shortcuts://run-shortcut?name=Strut%20Outdoor";
  const END_URL = "shortcuts://run-shortcut?name=Strut%20End";
  const watchOn = () => Object.assign(watchState, { ios: true, start: "Strut Outdoor", end: "Strut End" });

  it("opens the Shortcut by itself, one Watch delay before the walk begins", () => {
    watchOn();
    render(<RoomWalk room={room(10)} roomId="r1" />);
    act(() => vi.advanceTimersByTime(3_900));
    expect(openShortcut).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(openShortcut).toHaveBeenCalledTimes(1);
    expect(openShortcut).toHaveBeenCalledWith(START_URL);
  });

  it("says so when the walk begins sooner than the Watch can start", () => {
    watchOn();
    // The Watch delay is 6 seconds.
    render(<RoomWalk room={room(4)} roomId="r1" />);
    expect(screen.getByText(/Your Watch takes 6 seconds to start/)).toBeTruthy();
  });

  it("says nothing when there is time, or when someone joins after the start", () => {
    watchOn();
    render(<RoomWalk room={room(10)} roomId="r1" />);
    expect(screen.queryByText(/Your Watch takes/)).toBeNull();
    cleanup();
    render(<RoomWalk room={room(-30)} roomId="r1" />);
    expect(screen.queryByText(/Your Watch takes/)).toBeNull();
  });

  it("always offers a Start my Watch button, and the tap opens the Shortcut at once", () => {
    watchOn();
    render(<RoomWalk room={room(10)} roomId="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Start my Watch" }));
    expect(openShortcut).toHaveBeenCalledWith(START_URL);
    // Done: the button goes, and the automatic launch doesn't happen a second time.
    expect(screen.queryByRole("button", { name: "Start my Watch" })).toBeNull();
    act(() => vi.advanceTimersByTime(10_000));
    expect(openShortcut).toHaveBeenCalledTimes(1);
  });

  it("leaves someone who joins after the start to the button, since the Watch would be late", () => {
    watchOn();
    render(<RoomWalk room={room(-30)} roomId="r1" />);
    act(() => vi.advanceTimersByTime(10_000));
    expect(openShortcut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Start my Watch" }));
    expect(openShortcut).toHaveBeenCalledWith(START_URL);
  });

  it("in a browser tab, says so and neither launches nor offers the Watch", () => {
    watchOn();
    watchState.standalone = false;
    render(<RoomWalk room={room(10)} roomId="r1" />);
    expect(screen.getByText(/only starts from the Strut app on your Home Screen/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start my Watch" })).toBeNull();
    act(() => vi.advanceTimersByTime(20_000));
    expect(openShortcut).not.toHaveBeenCalled();
  });

  it("ends the workout too when someone leaves the walk early", async () => {
    watchOn();
    localStorage.setItem("watch-workout", "started");
    leaveRoom.mockResolvedValue({ ok: true, value: null });
    render(<RoomWalk room={room(-30)} roomId="r1" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave this walk" }));
    });
    expect(leaveRoom).toHaveBeenCalledWith("r1");
    expect(openShortcut).toHaveBeenCalledWith(END_URL);
  });

});


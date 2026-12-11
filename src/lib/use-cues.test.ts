import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playCountdown, playCue } from "./cues";
import type { Phase } from "./plan";
import { useCues } from "./use-cues";

vi.mock("./cues", () => ({
  createAudioContext: () => null,
  playCue: vi.fn(),
  playCountdown: vi.fn(),
}));

const plan: Phase[] = [
  { type: "fast", durationInSeconds: 10 },
  { type: "slow", durationInSeconds: 10 },
];

type State = Parameters<typeof useCues>[0];

const idle: State = {
  plan,
  phaseIndex: 0,
  running: false,
  started: false,
  done: false,
};

const setup = (initial: State = idle) =>
  renderHook((props: State) => useCues(props), { initialProps: initial });

beforeEach(() => {
  vi.mocked(playCue).mockClear();
  vi.mocked(playCountdown).mockClear();
});

describe("useCues", () => {
  it("announces the first phase on start", () => {
    const { rerender } = setup();
    rerender({ ...idle, running: true, started: true });
    expect(playCue).toHaveBeenCalledTimes(1);
    expect(playCue).toHaveBeenLastCalledWith("fast", null, false, { age: null, activity: "walk" });
  });

  it("cues once per phase change and not on repeated renders", () => {
    const { rerender } = setup();
    const running = { ...idle, running: true, started: true };
    rerender(running);
    rerender(running);
    rerender({ ...running, phaseIndex: 1 });
    rerender({ ...running, phaseIndex: 1 });
    expect(playCue).toHaveBeenCalledTimes(2);
    expect(playCue).toHaveBeenLastCalledWith("slow", null, false, { age: null, activity: "walk" });
  });

  it("stays quiet while paused and on resume", () => {
    const { rerender } = setup();
    const running = { ...idle, running: true, started: true };
    rerender(running);
    rerender({ ...running, running: false }); // pause
    rerender(running); // resume, same phase
    expect(playCue).toHaveBeenCalledTimes(1);
  });

  it("does not cue a phase change that happens while paused", () => {
    const { rerender } = setup();
    const running = { ...idle, running: true, started: true };
    rerender(running);
    rerender({ ...running, running: false, phaseIndex: 1 });
    expect(playCue).toHaveBeenCalledTimes(1);
  });

  it("announces done once", () => {
    const { rerender } = setup();
    const running = { ...idle, running: true, started: true };
    rerender(running);
    const done = { ...running, running: false, phaseIndex: 1, done: true };
    rerender(done);
    rerender(done);
    expect(playCue).toHaveBeenCalledTimes(2);
    expect(playCue).toHaveBeenLastCalledWith("done", null, false, { age: null, activity: "walk" });
  });

  it("announces the first phase again after a reset", () => {
    const { rerender } = setup();
    const running = { ...idle, running: true, started: true };
    rerender(running);
    rerender(idle); // reset
    rerender(running);
    expect(playCue).toHaveBeenCalledTimes(2);
    expect(playCue).toHaveBeenLastCalledWith("fast", null, false, { age: null, activity: "walk" });
  });
});

describe("useCues countdown cues", () => {
  const longPlan: Phase[] = [
    { type: "fast", durationInSeconds: 180 },
    { type: "slow", durationInSeconds: 180 },
  ];
  const running: State = {
    plan: longPlan,
    phaseIndex: 0,
    running: true,
    started: true,
    done: false,
    secondsLeft: 60,
  };
  const setupLong = (initial: State = running) => renderHook((props: State) => useCues(props), { initialProps: initial });
  const at = (secondsLeft: number, over: Partial<State> = {}): State => ({ ...running, secondsLeft, ...over });

  it("speaks one cue at 15 seconds left and one at 5, each once", () => {
    const { rerender } = setupLong();
    rerender(at(16));
    expect(playCountdown).not.toHaveBeenCalled();
    rerender(at(15));
    rerender(at(15));
    rerender(at(14));
    expect(playCountdown).toHaveBeenCalledTimes(1);
    expect(playCountdown).toHaveBeenLastCalledWith(15, "slow", false);
    rerender(at(6));
    rerender(at(5));
    rerender(at(4));
    expect(playCountdown).toHaveBeenCalledTimes(2);
    expect(playCountdown).toHaveBeenLastCalledWith(5, "slow", false);
  });

  it("says what comes next, and \"done\" before the last phase ends", () => {
    const { rerender } = setupLong(at(60, { phaseIndex: 1 }));
    rerender(at(15, { phaseIndex: 1 }));
    expect(playCountdown).toHaveBeenLastCalledWith(15, "done", false);
  });

  it("cues again in the next phase", () => {
    const { rerender } = setupLong();
    rerender(at(15));
    rerender(at(5));
    rerender(at(180, { phaseIndex: 1 }));
    rerender(at(15, { phaseIndex: 1 }));
    rerender(at(5, { phaseIndex: 1 }));
    expect(playCountdown).toHaveBeenCalledTimes(4);
  });

  it("does not repeat on resume from a pause", () => {
    const { rerender } = setupLong();
    rerender(at(14));
    rerender(at(14, { running: false }));
    rerender(at(14));
    expect(playCountdown).toHaveBeenCalledTimes(1);
  });

  it("skips a cue in a phase that is not longer than it", () => {
    const phase = (durationInSeconds: number): Phase[] => [{ type: "fast", durationInSeconds }, { type: "slow", durationInSeconds }];
    // 15 seconds long: no 15-second cue, but the 5-second one.
    const fifteen = setupLong(at(15, { plan: phase(15) }));
    fifteen.rerender(at(14, { plan: phase(15) }));
    expect(playCountdown).not.toHaveBeenCalled();
    fifteen.rerender(at(5, { plan: phase(15) }));
    expect(playCountdown).toHaveBeenCalledTimes(1);
    expect(playCountdown).toHaveBeenLastCalledWith(5, "slow", false);
    // 5 seconds long: neither.
    vi.mocked(playCountdown).mockClear();
    const five = setupLong(at(5, { plan: phase(5) }));
    five.rerender(at(4, { plan: phase(5) }));
    expect(playCountdown).not.toHaveBeenCalled();
  });

  it("drops a cue that comes far too late, but plays the one whose time it is", () => {
    const { rerender } = setupLong();
    // A throttled tab catches up from 40 seconds left to 12: the 15 is long gone.
    rerender(at(40));
    rerender(at(12));
    expect(playCountdown).not.toHaveBeenCalled();
    rerender(at(5));
    expect(playCountdown).toHaveBeenCalledTimes(1);
  });

  it("plays only the latest cue when a catch-up passes both", () => {
    const { rerender } = setupLong();
    rerender(at(40));
    rerender(at(4));
    expect(playCountdown).toHaveBeenCalledTimes(1);
    expect(playCountdown).toHaveBeenLastCalledWith(5, "slow", false);
  });

  it("plays none of them in quiet mode, but still the phase cue", () => {
    const { rerender } = setupLong(at(60, { quiet: true }));
    rerender(at(15, { quiet: true }));
    rerender(at(5, { quiet: true }));
    expect(playCountdown).not.toHaveBeenCalled();
    expect(playCue).toHaveBeenCalledTimes(1);
  });

  it("does not play a cue that went by in quiet mode when it is switched off", () => {
    const { rerender } = setupLong(at(60, { quiet: true }));
    rerender(at(14, { quiet: true }));
    rerender(at(13));
    expect(playCountdown).not.toHaveBeenCalled();
    rerender(at(5));
    expect(playCountdown).toHaveBeenCalledTimes(1);
  });

  it("passes the mute setting along", () => {
    const { rerender } = setupLong(at(60, { muted: true }));
    rerender(at(15, { muted: true }));
    expect(playCountdown).toHaveBeenLastCalledWith(15, "slow", true);
  });
});

describe("useCues phase cue", () => {
  it("passes the mute setting to the phase cue", () => {
    const longPlan: Phase[] = [
      { type: "fast", durationInSeconds: 60 },
      { type: "slow", durationInSeconds: 60 },
    ];
    const running = { ...idle, plan: longPlan, running: true, started: true, muted: true };
    const { rerender } = setup({ ...idle, plan: longPlan, muted: true });
    rerender({ ...running, secondsLeft: 60 });
    expect(playCue).toHaveBeenLastCalledWith("fast", null, true, { age: null, activity: "walk" });
  });

  it("passes the activity along, so the end is spoken in its words", () => {
    setup({ ...idle, running: true, started: true, walker: { age: null, activity: "elliptical" } });
    expect(playCue).toHaveBeenLastCalledWith("fast", null, false, { age: null, activity: "elliptical" });
  });

  it("passes the walker's age along, for the spoken heart rate", () => {
    setup({ ...idle, running: true, started: true, walker: { age: 58, activity: "walk" } });
    expect(playCue).toHaveBeenLastCalledWith("fast", null, false, { age: 58, activity: "walk" });
  });
});

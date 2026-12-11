import { afterEach, describe, expect, it, vi } from "vitest";
import { playCountdown, playCue, spokenCountdown, spokenCue } from "./cues";

describe("spokenCue", () => {
  it("says the pace and how hard it should feel, with no number when no age is set", () => {
    expect(spokenCue("fast")).toBe("Walk fast. Brisk: short sentences only.");
    expect(spokenCue("slow")).toBe("Walk slow. Easy: you can chat.");
  });

  it("adds the heart rate guide to a fast phase once an age is set", () => {
    expect(spokenCue("fast", { activity: "walk", age: 23 })).toBe("Walk fast. Brisk: short sentences only. About 145.");
  });

  it("says the pace in the words of the walker's Activity", () => {
    expect(spokenCue("fast", { activity: "elliptical", age: null })).toBe("Push harder. Brisk: short sentences only.");
    expect(spokenCue("slow", { activity: "bike", age: null })).toBe("Pedal easy. Easy: you can chat.");
  });

  it("never gives a slow phase a number", () => {
    expect(spokenCue("slow", { activity: "walk", age: 23 })).toBe("Walk slow. Easy: you can chat.");
  });
});

describe("playCue speech", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("speaks with the most natural English voice the device has", () => {
    const spoken: { text: string; voice: { name: string } | null }[] = [];
    class FakeUtterance {
      voice: { name: string } | null = null;
      constructor(public text: string) {}
    }
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("speechSynthesis", {
      cancel: () => {},
      getVoices: () => [
        { name: "Zarvox", lang: "en-US", localService: true },
        { name: "Ava (Premium)", lang: "en-US", localService: true },
      ],
      speak: (u: FakeUtterance) => spoken.push(u),
    });

    playCue("fast", null);

    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe("Walk fast. Brisk: short sentences only.");
    expect(spoken[0].voice?.name).toBe("Ava (Premium)");
  });
});

describe("playCue when muted", () => {
  afterEach(() => vi.unstubAllGlobals());

  const setup = () => {
    const spoken: string[] = [];
    const vibrate = vi.fn();
    const createOscillator = vi.fn();
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    vi.stubGlobal("speechSynthesis", {
      cancel: () => {},
      getVoices: () => [],
      speak: (u: { text: string }) => spoken.push(u.text),
    });
    vi.stubGlobal("navigator", { vibrate });
    const ctx = { currentTime: 0, resume: vi.fn(), createOscillator, createGain: vi.fn() } as unknown as AudioContext;
    return { spoken, vibrate, createOscillator, ctx };
  };

  it("makes no beep and speaks nothing, but still vibrates", () => {
    const { spoken, vibrate, createOscillator, ctx } = setup();
    playCue("fast", ctx, true);
    expect(createOscillator).not.toHaveBeenCalled();
    expect(spoken).toEqual([]);
    expect(vibrate).toHaveBeenCalledWith(300);
  });

  it("keeps the countdown cues silent too, but still vibrates", () => {
    const { spoken, vibrate } = setup();
    playCountdown(15, "slow", true);
    expect(spoken).toEqual([]);
    expect(vibrate).toHaveBeenCalledWith(100);
  });
});

describe("countdown cues", () => {
  it("say how long is left and what comes next", () => {
    expect(spokenCountdown(15, "slow")).toBe("15 seconds, then slow");
    expect(spokenCountdown(5, "fast")).toBe("5 seconds, then fast");
    expect(spokenCountdown(5, "done")).toBe("5 seconds, then done");
  });

  const stub = (speaking: boolean) => {
    const spoken: string[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    vi.stubGlobal("speechSynthesis", { speaking, cancel: () => {}, getVoices: () => [], speak: (u: { text: string }) => spoken.push(u.text) });
    vi.stubGlobal("navigator", { vibrate: vi.fn() });
    return spoken;
  };

  it("are spoken when nothing else is being said", () => {
    const spoken = stub(false);
    playCountdown(15, "slow");
    expect(spoken).toEqual(["15 seconds, then slow"]);
  });

  it("never talk over the phase cue", () => {
    const spoken = stub(true);
    playCountdown(15, "slow");
    expect(spoken).toEqual([]);
  });
});

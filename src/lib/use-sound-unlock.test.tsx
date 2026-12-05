import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSoundUnlock } from "./use-sound-unlock";

const prime = vi.fn();
const unlock = vi.fn(async () => true);

const setup = (over: { muted?: boolean; onArrival?: boolean } = {}) =>
  renderHook(() => useSoundUnlock({ muted: false, onArrival: false, prime, unlock, ...over }));

const touch = () => document.dispatchEvent(new Event("pointerdown"));
const comeBack = () => {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
};

afterEach(() => {
  vi.clearAllMocks();
  unlock.mockResolvedValue(true);
});

describe("on arrival", () => {
  it("stays quiet when sound is allowed", async () => {
    const { result } = setup({ onArrival: true });
    await act(async () => {});
    expect(unlock).toHaveBeenCalled();
    expect(result.current.locked).toBeNull();
  });

  it("asks for a touch when sound is locked, and unlocks on the first one", async () => {
    unlock.mockResolvedValue(false);
    const { result } = setup({ onArrival: true });
    await act(async () => {});
    expect(result.current.locked).toBe("arrival");
    act(touch);
    expect(prime).toHaveBeenCalledTimes(1);
    expect(result.current.locked).toBeNull();
  });

  it("does not ask when muted, or when the screen has its own tap", async () => {
    setup({ onArrival: true, muted: true });
    setup({ onArrival: false });
    await act(async () => {});
    expect(unlock).not.toHaveBeenCalled();
  });
});

describe("after Shortcuts", () => {
  it("asks for a touch when iOS keeps sound locked, and says why", async () => {
    unlock.mockResolvedValue(false);
    const { result } = setup();
    act(() => result.current.leaveForShortcut());
    await act(async () => comeBack());
    expect(result.current.locked).toBe("shortcuts");
    act(touch);
    expect(prime).toHaveBeenCalled();
    expect(result.current.locked).toBeNull();
  });

  it("does nothing on return when sound still works", async () => {
    const { result } = setup();
    act(() => result.current.leaveForShortcut());
    await act(async () => comeBack());
    expect(result.current.locked).toBeNull();
  });

  it("does nothing when the walker never left for a Shortcut", async () => {
    setup();
    await act(async () => comeBack());
    expect(unlock).not.toHaveBeenCalled();
  });
});

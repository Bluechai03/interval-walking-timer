import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { forgetMemory } from "./phone-store";
import { setSetting } from "./settings";
import { useWalkerDetails } from "./use-walker-details";

beforeEach(() => {
  localStorage.clear();
  forgetMemory();
});

describe("useWalkerDetails", () => {
  it("is walking with no age until the walker sets something", () => {
    const { result } = renderHook(() => useWalkerDetails());
    expect(result.current).toEqual({ age: null, activity: "walk" });
  });

  it("reads the walker's own age and Activity, and follows a change", () => {
    setSetting("age", 41);
    setSetting("activity", "bike");
    const { result } = renderHook(() => useWalkerDetails());
    expect(result.current).toEqual({ age: 41, activity: "bike" });
    act(() => setSetting("age", 60));
    expect(result.current.age).toBe(60);
  });

  it("takes the Crew host's Activity over the walker's own, and keeps the walker's own age", () => {
    setSetting("age", 41);
    setSetting("activity", "bike");
    const { result } = renderHook(() => useWalkerDetails({ crewActivity: "elliptical" }));
    expect(result.current).toEqual({ age: 41, activity: "elliptical" });
  });

  it("hands on the same object while nothing changes, so effects that depend on it do not rerun", () => {
    const { result, rerender } = renderHook(() => useWalkerDetails());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});

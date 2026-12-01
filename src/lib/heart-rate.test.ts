import { describe, expect, it } from "vitest";
import { AGE_LIMITS, effortWords, heartRateTarget, parseAge } from "./heart-rate";

describe("heartRateTarget", () => {
  it("is a guide for fast phases only, never for a slow phase", () => {
    expect(heartRateTarget("slow", 23)).toBeNull();
    expect(heartRateTarget("slow", 60)).toBeNull();
    expect(heartRateTarget("fast", 23)).not.toBeNull();
  });

  it("is nothing without an age, since there is nothing to work from", () => {
    expect(heartRateTarget("fast", null)).toBeNull();
  });

  it("uses 70 to 80 percent of the Tanaka estimate, rounded to the nearest 5", () => {
    // 208 - 0.7 x 23 = 191.9, so 134.3 to 153.5
    expect(heartRateTarget("fast", 23)).toEqual({ min: 135, max: 155, average: 145 });
    // 208 - 0.7 x 70 = 159, so 111.3 to 127.2
    expect(heartRateTarget("fast", 70)).toEqual({ min: 110, max: 125, average: 120 });
  });

  it("fits older walkers better than 220 minus age would", () => {
    // 220 - 70 = 150 would give 105 to 120.
    expect(heartRateTarget("fast", 70)!.min).toBeGreaterThan(105);
  });

  it("lowers the guide for an older walker, and keeps the average inside the band", () => {
    expect(heartRateTarget("fast", 60)!.average).toBeLessThan(heartRateTarget("fast", 23)!.average);
    for (let age = AGE_LIMITS.min; age <= AGE_LIMITS.max; age++) {
      const { min, max, average } = heartRateTarget("fast", age)!;
      expect(average, `age ${age}`).toBeGreaterThanOrEqual(min);
      expect(average, `age ${age}`).toBeLessThanOrEqual(max);
      expect(min % 5, `age ${age}`).toBe(0);
      expect(max % 5, `age ${age}`).toBe(0);
    }
  });
});

describe("effortWords", () => {
  it("describes fast as brisk and slow as easy, in a few words", () => {
    expect(effortWords("fast")).toBe("Brisk: short sentences only");
    expect(effortWords("slow")).toBe("Easy: you can chat");
  });
});

describe("parseAge", () => {
  it("keeps a good age", () => {
    expect(parseAge("58")).toBe(58);
    expect(parseAge("10")).toBe(10);
    expect(parseAge("90")).toBe(90);
  });

  it("is null when nothing is saved or what is saved doesn't fit, so no guide is shown", () => {
    expect(parseAge(null)).toBeNull();
    for (const bad of ["", "abc", "5", "120", "40.5", " "]) expect(parseAge(bad), bad).toBeNull();
  });
});

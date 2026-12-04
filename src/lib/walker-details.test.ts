import { describe, expect, it } from "vitest";
import { DEFAULT_WALKER, parseWalkerDetails } from "./walker-details";

describe("walker details", () => {
  it("is walking with no age for a walker who has set nothing", () => {
    expect(DEFAULT_WALKER).toEqual({ age: null, activity: "walk" });
    expect(parseWalkerDetails({})).toEqual(DEFAULT_WALKER);
  });

  it("keeps an activity and an age that fit", () => {
    expect(parseWalkerDetails({ activity: "bike", age: 58 })).toEqual({ age: 58, activity: "bike" });
  });

  it("takes the age as a number or as text, since the phone sends a number and a form sends text", () => {
    expect(parseWalkerDetails({ age: "41" }).age).toBe(41);
    expect(parseWalkerDetails({ age: 41 }).age).toBe(41);
  });

  it("falls back for anything that does not fit, and never throws", () => {
    expect(parseWalkerDetails({ activity: "<script>", age: "abc" })).toEqual(DEFAULT_WALKER);
    expect(parseWalkerDetails({ activity: 5, age: 3 })).toEqual(DEFAULT_WALKER);
    expect(parseWalkerDetails({ activity: null, age: null })).toEqual(DEFAULT_WALKER);
    expect(parseWalkerDetails({ age: 120 }).age).toBeNull();
  });
});

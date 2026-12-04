import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HeartRate } from "./heart-rate";

afterEach(cleanup);

const heart = (container: HTMLElement) => container.querySelector("svg") as SVGElement;

describe("HeartRate", () => {
  it("shows how hard a fast phase should feel and nothing else when no age is set", () => {
    const { container } = render(<HeartRate type="fast" pulsing walker={{ age: null, activity: "walk" }} />);
    expect(screen.getByText("Brisk: short sentences only")).toBeTruthy();
    expect(container.textContent).not.toMatch(/bpm|catches|lags/);
  });

  it("adds a rounded guide and the note that heart rate lags to a fast phase once age is set", () => {
    render(<HeartRate type="fast" pulsing walker={{ age: 23, activity: "walk" }} />);
    expect(screen.getByText("Brisk: short sentences only")).toBeTruthy();
    expect(screen.getByText("About 135–155 bpm, for age 23")).toBeTruthy();
    expect(screen.getByText("Heart rate lags, so go by effort first.")).toBeTruthy();
  });

  it("gives a slow phase no number even with an age, and says to let the heart settle", () => {
    const { container } = render(<HeartRate type="slow" pulsing walker={{ age: 23, activity: "walk" }} />);
    expect(screen.getByText("Easy: you can chat")).toBeTruthy();
    expect(screen.getByText("Let your heart rate settle.")).toBeTruthy();
    expect(container.textContent).not.toMatch(/bpm/);
  });

  it("has no link to the age field, which is not on this screen", () => {
    const { container } = render(<HeartRate type="fast" pulsing walker={{ age: 23, activity: "walk" }} />);
    expect(container.querySelector("a")).toBeNull();
  });

  it("pulses at the guide's middle when there is one, and at a fixed rhythm that claims no number when there is not", () => {
    const withGuide = render(<HeartRate type="fast" pulsing walker={{ age: 23, activity: "walk" }} />);
    expect(heart(withGuide.container).style.animation).toContain(`${60 / 145}s`);
    cleanup();
    const fast = render(<HeartRate type="fast" pulsing walker={{ age: null, activity: "walk" }} />);
    expect(heart(fast.container).style.animation).toContain("0.5s");
    cleanup();
    const slow = render(<HeartRate type="slow" pulsing walker={{ age: null, activity: "walk" }} />);
    expect(heart(slow.container).style.animation).toContain("0.9s");
  });

  it("holds still when the timer is not running", () => {
    const { container } = render(<HeartRate type="fast" pulsing={false} walker={{ age: 23, activity: "walk" }} />);
    expect(heart(container).style.animation).toBe("");
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AgePrompt } from "./age-prompt";

afterEach(cleanup);

describe("AgePrompt", () => {
  it("asks for the age and links to the Age field in Settings", () => {
    render(<AgePrompt />);
    expect(screen.getByRole("link", { name: "Add your age" }).getAttribute("href")).toBe("/settings#age");
    expect(screen.getByText(/for a heart rate guide in fast phases/)).toBeTruthy();
  });
});

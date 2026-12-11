import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CountdownCuesSwitch } from "./countdown-cues-switch";

afterEach(cleanup);

describe("CountdownCuesSwitch", () => {
  it("is on unless quiet mode is on, and a tap flips it", () => {
    const onChange = vi.fn();
    const { rerender } = render(<CountdownCuesSwitch quiet={false} onChange={onChange} muted={false} />);
    const control = screen.getByRole("switch", { name: "Countdown cues" });
    expect(control.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(control);
    expect(onChange).toHaveBeenLastCalledWith(true);
    rerender(<CountdownCuesSwitch quiet onChange={onChange} muted={false} />);
    expect(screen.getByRole("switch", { name: "Countdown cues" }).getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("switch", { name: "Countdown cues" }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("says so while muted, and stays usable", () => {
    const onChange = vi.fn();
    render(<CountdownCuesSwitch quiet={false} onChange={onChange} muted />);
    expect(screen.getByText("Muted right now")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Countdown cues" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

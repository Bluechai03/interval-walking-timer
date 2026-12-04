import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// A walk's reminders clear whatever run is saved whenever no walk is running on the screen that
// holds them, so on Settings, which is open between walks and can be open beside one, they
// could cancel a walk that is under way. Settings only gets the Reminder link.
describe("Settings screen", () => {
  it("does not create a walk's reminders", () => {
    const source = readFileSync(resolve(__dirname, "settings-screen.tsx"), "utf8");
    expect(source).not.toContain("useWalkReminders");
    expect(source).toContain("useReminderLink");
  });
});

# Settings

The walker sets once what they are doing, how long the countdown is, their age for a heart rate guide, and whether they want countdown cues. The next walk follows it.

## Sub-features

- `settings-activity` changes the words of a walk for the elliptical or a bike.
- `settings-get-ready` sets the countdown, from 0 to 30 seconds.
- `settings-age` adds a heart rate guide to fast phases.
- `settings-range` says what is allowed and keeps the last good value.
- `settings-cues` switches the countdown cues.
- `settings-locked` can't change the workout while a walk is under way.

## How to get to it (user POV)

- Choose `Settings` in the bar at the bottom.
- Choose `Add your age` on the `Workout` screen, shown until an age is set.

## Driving it with control.mjs

Preconditions:

- `$C --phone settings fresh` has just run.

- **Open from the age link.** Run `$C --phone settings click "Add your age"`, `$C --phone settings see "Your workout"` and `$C --phone settings shot settings/before`.
- **Out of range.** Run `$C --phone settings fill "Age" 5` and `$C --phone settings see "Age can be 10 to 90."`. Run `$C --phone settings saved`: there is no `age`.
- **Set everything.** Run `$C --phone settings fill "Age" 30`, `$C --phone settings gone "Age can be 10 to 90."`, `$C --phone settings select "Activity" "Bike"`, `$C --phone settings fill "Get ready" 2`, `$C --phone settings click "Countdown cues"` and `$C --phone settings shot settings/after`. Run `$C --phone settings saved`: `age` is 30, `activity` is `bike`, `get-ready-seconds` is 2 and `quiet` is 1.
- **The walk follows.** Run `$C --phone settings click "Workout"`, `$C --phone settings gone "Add your age"`, `$C --phone settings click "Start"`, `$C --phone settings see "Pedal hard" 5`, `$C --phone settings see "About 130–150 bpm, for age 30"`, `$C --phone settings heard` and `$C --phone settings shot settings/on-a-walk`. There were two ticks, then `Pedal hard. Brisk: short sentences only. About 140.`
- **Locked during a walk.** Run `$C --phone settings open /settings`, `$C --phone settings see "End the walk to change these."` and `$C --phone settings shot settings/locked`. `Activity`, `Get ready` and `Age` are `disabled` in the accessibility tree.
- **Stop.** Run `$C --phone settings open /`, `$C --phone settings click "Done"`, `$C --phone settings click "Yes, end"` and `$C --phone settings see "Ready to go"`.

## Gotchas

- The bar at the bottom is hidden during a walk, so `open /settings` stands for typing the address.
- `Reminders` says to add Strut to the Home Screen, because this is a browser tab. Turning reminders on needs a real iPhone, and so does the Apple Watch section.

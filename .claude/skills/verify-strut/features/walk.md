# Walk

The walker taps Start, gets a short countdown, and then sees what to do now and how long is left, phase after phase, until the walk is complete.

## Sub-features

- `walk-get-ready` counts down before the first phase, and can be cancelled.
- `walk-pause` stops and carries on from the same second.
- `walk-reload` picks the walk up if the phone drops the page.
- `walk-change` moves from fast to slow by itself.
- `walk-finish` shows what was walked, and can go again.
- `walk-end-early` asks once before it ends the walk.
- `walk-screen-on` keeps the screen awake only while the timer runs.

## How to get to it (user POV)

- Choose `Start` on the `Workout` screen.

## Driving it with control.mjs

Preconditions:

- `$C --phone walk fresh` has just run.
- The shortest plan is set: `$C --phone walk click "Change plan"`, `$C --phone walk fill "Fast" 1`, `$C --phone walk fill "Slow" 1`, `$C --phone walk fill "Rounds" 1`, `$C --phone walk click "Done"` and `$C --phone walk see "2 min in all"`.

- **Before.** Run `$C --phone walk shot walk/before` and `$C --phone walk screen-lock`. `held` is 0.
- **Cancel.** Run `$C --phone walk click "Start"`, `$C --phone walk see "Get ready"`, `$C --phone walk see "1 round of 1:00 fast and 1:00 slow"`, `$C --phone walk click "Cancel"` and `$C --phone walk see "Ready to go"`.
- **Start.** Run `$C --phone walk click "Start"`, `$C --phone walk see "Walk fast"` and `$C --phone walk screen-lock`. `held` is 1.
- **Pause.** Run `$C --phone walk click "Pause"`, `$C --phone walk walk`, `sleep 3` and `$C --phone walk walk`. `timer` is the same both times. Run `$C --phone walk screen-lock`: `held` is 0.
- **Resume.** Run `$C --phone walk click "Resume"`, `sleep 3` and `$C --phone walk walk`. `timer` is about 3 seconds lower than when paused.
- **Reload.** Run `$C --phone walk reload` and `$C --phone walk walk`. It still says `Walk fast` and the timer kept counting.
- **Phase change.** Run `$C --phone walk see "Walk slow" 70`, `$C --phone walk see "Easy: you can chat"` and `$C --phone walk shot walk/slow`. The screen is blue.
- **Finish.** Run `$C --phone walk see "Walk complete" 70`, `$C --phone walk see "1 min fast · 1 min slow · 1 round"` and `$C --phone walk shot walk/finished`. The screen is green, the time is 2:00 and `screenLock` in the `.json` is 0.
- **Go again.** Run `$C --phone walk click "Go again"` and `$C --phone walk see "Ready to go"`.
- **End early.** Run `$C --phone walk click "Start"`, `$C --phone walk see "Walk fast"`, `$C --phone walk click "Done"`, `$C --phone walk shot walk/asks-first`, `$C --phone walk click "Yes, end"` and `$C --phone walk see "Ready to go"`. Run `$C --phone walk saved`: there is no `walk-state`.

## Gotchas

- During the countdown the button is `Cancel`. `Pause` and `Done` come with the first phase.
- The finished walk stays on the screen until `Go again`.

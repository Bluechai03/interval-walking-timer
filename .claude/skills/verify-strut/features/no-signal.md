# No signal

The timer opens and runs with no connection, once Strut has been opened before. Crew explains that it needs a signal.

## Sub-features

- `no-signal-timer` opens the timer and runs a walk.
- `no-signal-settings` opens the settings.
- `no-signal-crew` says why Crew can't open and leads back to the timer.

## How to get to it (user POV)

- Open Strut with a signal once, lose the signal, and open it again.

## Driving it with control.mjs

Preconditions:

- `$C --phone nosignal fresh` has just run, and `$C --phone nosignal ready-offline` printed `ok`.

- **Lose the signal.** Run `$C --phone nosignal signal off`, `$C --phone nosignal reload`, `$C --phone nosignal see "Ready to go"` and `$C --phone nosignal shot no-signal/timer`. The page looks as it does with a signal.
- **Walk.** Run `$C --phone nosignal click "Start"`, `$C --phone nosignal see "Walk fast"`, `$C --phone nosignal click "Done"` and `$C --phone nosignal click "Yes, end"`.
- **Settings.** Run `$C --phone nosignal open /settings` and `$C --phone nosignal see "Your workout"`.
- **Crew.** Run `$C --phone nosignal open /friends`, `$C --phone nosignal see "No signal right now"` and `$C --phone nosignal shot no-signal/crew`.
- **Back.** Run `$C --phone nosignal click "Back to the timer"`, `$C --phone nosignal see "Ready to go"` and `$C --phone nosignal signal on`.

## Gotchas

- The app saves itself for later in the background after the first visit. `ready-offline` waits for that. Without it, a reload can fail for a reason a walker would rarely meet.
- A weak signal, slow but not gone, can't be driven here. Report it as unchecked.

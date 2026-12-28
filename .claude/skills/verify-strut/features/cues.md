# Cues

The walker can follow a walk without looking: a beep, a vibration and spoken words at each change, and a spoken warning at 15 and 5 seconds left.

## Sub-features

- `cues-ticks` beeps for each second of the get ready countdown.
- `cues-phase` says the pace and the effort when a phase starts.
- `cues-countdown` says how long is left and what comes next.
- `cues-countdown-off` drops only the countdown cues.
- `cues-sound-off` drops every beep and word but keeps vibration.

## How to get to it (user POV)

- Cues play by themselves on a walk.
- Switch `Countdown cues` during a walk, or in `Settings`.
- Choose `Sound on` or `Sound off` on the `Workout` screen, before or during a walk.

## Driving it with control.mjs

Preconditions:

- `$C --phone cues fresh` has just run.
- The shortest plan is set: `$C --phone cues click "Change plan"`, `$C --phone cues fill "Fast" 1`, `$C --phone cues fill "Slow" 1`, `$C --phone cues fill "Rounds" 2` and `$C --phone cues click "Done"`.

- **Start and first change.** Run `$C --phone cues click "Start"`, `$C --phone cues see "Walk fast"`, `$C --phone cues see "Walk slow" 70` and `$C --phone cues heard`. In order: five 600 Hz beeps, an 880 Hz beep with `Walk fast. Brisk: short sentences only.`, `15 seconds, then slow` at `0:15 left`, `5 seconds, then slow` at `0:05 left`, and a 440 Hz beep with `Walk slow. Easy: you can chat.`
- **Countdown cues off.** Run `$C --phone cues click "Countdown cues"`, `$C --phone cues shot cues/countdown-off`, `$C --phone cues see "Round 2 of 2" 70` and `$C --phone cues heard`. Since the last change there is no `15 seconds` or `5 seconds` line, and the next phase still has its 880 Hz beep and words.
- **Sound off.** Run `$C --phone cues click "Countdown cues"`, `$C --phone cues click "Sound on"`, `$C --phone cues see "Muted right now"`, `$C --phone cues see "Walk slow" 70`, `$C --phone cues heard` and `$C --phone cues shot cues/sound-off`. Since the sound went off there are only vibrations.
- **Stop.** Run `$C --phone cues click "Done"` and `$C --phone cues click "Yes, end"`.

## Gotchas

- `heard` holds everything since `fresh`. Read the times, not only the words.
- After a reload in the middle of a phase, the phase's words are spoken again but no beep plays until the walker taps Pause and Resume.
- The switch in `Settings` is a second entry point. It is covered in [Settings](./settings.md).

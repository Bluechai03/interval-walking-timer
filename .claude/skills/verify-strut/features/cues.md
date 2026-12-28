# Cues

The walker can follow a walk without looking: a beep, a vibration and spoken words at each change, and a spoken warning at 15 and 5 seconds left.

## Sub-features

- `cues-ticks` beeps for each second of the get ready countdown.
- `cues-phase` says the pace and the effort when a phase starts.
- `cues-countdown` says how long is left and what comes next.
- `cues-countdown-off` drops only the countdown cues.
- `cues-after-reload` asks for a tap when a reload has locked sound, and beeps again after it.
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
- **After a reload.** Run `$C --phone cues click "Sound off"`, `$C --phone cues reload`, `$C --phone cues see "Tap anywhere to turn sound on."` and `$C --phone cues shot cues/sound-locked`. The note is in view, right above the buttons. Then one tap: `$C --phone cues click "Countdown cues"` and `$C --phone cues gone "Tap anywhere to turn sound on."`. Run `$C --phone cues see "Walk complete" 70` and `$C --phone cues heard`. The finish has two 660 Hz beeps with `sound: running`, then `Walk complete`.
- **Stop.** Run `$C --phone cues click "Go again"`.

## Gotchas

- `heard` holds everything since `fresh`. Read the times, not only the words.
- After a reload in the middle of a phase, the phase's words are spoken again. The first tap anywhere brings the beeps back.
- The switch in `Settings` is a second entry point. It is covered in [Settings](./settings.md).

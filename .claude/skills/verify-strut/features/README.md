# Strut verification map

The maintained list of what a walker can do in Strut and how to prove each one. Read this first, then follow the file for the feature. Words such as phase, cue and Crew are defined in [`GLOSSARY.md`](../../../../GLOSSARY.md).

## Baseline preconditions

- `C=.claude/skills/verify-strut/scripts/control.mjs`, run from the repo root.
- `$C launch` printed `Ready`, and `$C doctor` has no `FAIL` line.
- The run was started by you. Never drive someone else's, and never the live site.
- Each file uses its own phones and begins with `fresh`, so files don't affect each other and can run at the same time. The database starts empty and is deleted by `cleanup`.

## Driving conventions

- Commands are literal. Names and text are matched exactly.
- Wait for a state with `see` or `gone`. Use a fixed sleep only to show that a paused timer stands still.
- For a phase change or the finish, give `see` more seconds than are left on the timer.

## Proof and skip reporting

- Save `$C shot <feature>/<name>` before and after the action that matters, and look at the pictures.
- Name the sub-feature and the entry point you used. A second entry point is not proven by the first.
- Report a step you couldn't do with the command you tried and what was missing.

## Feature entry contract

Each file has a title, one paragraph on what the walker gets, and four sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with control.mjs` and `Gotchas`. Keep code details out.

## Features

- [Change the plan](./change-plan.md): ready-made plans, the number tiles and values out of range.
- [Walk](./walk.md): start, cancel, pause, resume, pick up after a reload, finish and end early.
- [Cues](./cues.md): what is heard at each change, countdown cues off, and sound off.
- [Settings](./settings.md): activity, get ready and age, and what they change on a walk.
- [Crew](./crew.md): several phones walking together, joining, removing and ending. Needs a launch without `--solo`.
- [No signal](./no-signal.md): the timer without a connection, and what Crew says.

Not mapped, because a real iPhone is needed: reminders and the Apple Watch workout.

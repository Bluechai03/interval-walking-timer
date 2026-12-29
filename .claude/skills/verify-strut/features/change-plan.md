# Change the plan

A walker picks how long to walk fast and slow and for how many rounds, from a ready-made plan or number by number. The phone remembers it.

## Sub-features

- `plan-default` starts a new walker on 3 minutes fast, 3 minutes slow, 5 rounds.
- `plan-preset` sets a ready-made plan in one tap.
- `plan-tiles` changes one number with minus, plus or typing.
- `plan-range` says what is allowed and keeps the last good value.
- `plan-saved` keeps the plan after a reload.

## How to get to it (user POV)

- Choose `Change plan` on the `Workout` screen, before a walk starts.

## Driving it with control.mjs

Preconditions:

- `$C --phone plan fresh` has just run.

- **Default.** Look at the screen. Run `$C --phone plan see "30 min in all"` and `$C --phone plan shot change-plan/before`. It shows 3 min fast, 3 min slow and 5 rounds.
- **Ready-made plan.** Run `$C --phone plan click "Change plan"` and `$C --phone plan click "Gentle"`. Run `$C --phone plan saved`: `plan-config` holds 60, 120 and 8.
- **Buttons.** Run `$C --phone plan click "Less rounds"` and `$C --phone plan click "More fast"`. Run `$C --phone plan saved`: `plan-config` holds 120, 120 and 7.
- **Out of range.** Run `$C --phone plan fill "Fast" 0`, `$C --phone plan see "Fast can be 1 to 60 min."` and `$C --phone plan shot change-plan/out-of-range`. Run `$C --phone plan saved`: fast is still 120.
- **Typing.** Run `$C --phone plan fill "Fast" 4` and `$C --phone plan gone "Fast can be 1 to 60 min."`.
- **Close and keep.** Run `$C --phone plan click "Done"`, `$C --phone plan see "42 min in all"`, `$C --phone plan reload` and `$C --phone plan see "42 min in all"`. Run `$C --phone plan shot change-plan/after`: 4 min fast, 2 min slow, 7 rounds.

## Gotchas

- Minutes are saved as seconds.
- `Done` closes the plan here. During a walk, a button with the same name ends the walk.
- Closing with Escape or by tapping outside the sheet can't be driven by the script. Report it as unchecked.

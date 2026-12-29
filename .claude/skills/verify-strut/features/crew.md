# Crew

Friends walk together, each on their own phone. The host starts a crew, the others join with a link or four letters, and everyone follows the same plan at the same second.

## Sub-features

- `crew-name` picks a name with no account.
- `crew-start` makes a crew with a join code.
- `crew-join-link` joins from the host's link.
- `crew-join-code` joins by typing the code.
- `crew-name-taken` keeps names unique in a crew.
- `crew-remove` lets the host take someone out for good.
- `crew-in-step` starts the walk on every phone at the same moment.
- `crew-leave` lets one person go while the rest carry on.
- `crew-end` lets the host end it for everyone before the walk, after asking.
- `crew-delete-data` removes a person's name and crews.

## How to get to it (user POV)

- Choose `Crew` in the bar at the bottom.
- Open the host's link or scan the QR code.

## Driving it with control.mjs

Preconditions:

- The run was launched without `--solo`.
- `$C --phone hana fresh`, `$C --phone gus fresh` and `$C --phone lena fresh` have just run. Hana is the host.

- **Pick a name.** Run `$C --phone hana click "Crew"`, `$C --phone hana fill "Your name" "Hana"`, `$C --phone hana click "Save my name"` and `$C --phone hana see "Hi, Hana"`.
- **Start a crew.** Run `$C --phone hana click "Start a crew"`, `$C --phone hana see "Here now (1)"`, `CODE=$($C --phone hana join-code)` and `$C --phone hana shot crew/new`. Run `$C database`: one crew has that code, status `open` and Hana as host.
- **Join from the link.** Run `$C --phone gus open "/friends/join/$CODE"`, `$C --phone gus fill "Your name" "Gus"`, `$C --phone gus click "Save my name"`, `$C --phone gus click "Join as Gus"` and `$C --phone gus see "Waiting for the host to start the walk."`. Then `$C --phone hana see "Here now (2)"`.
- **Name taken.** Run `$C --phone lena open /friends`, `$C --phone lena fill "Your name" "Gus"`, `$C --phone lena click "Save my name"`, `$C --phone lena fill "Got a code from a friend?" "$CODE"`, `$C --phone lena click "Join the crew"` and `$C --phone lena see "Someone in that crew already goes by that name. Try a different one."`.
- **Join with the code.** Run `$C --phone lena click "Change my name"`, `$C --phone lena fill "Your name" "Lena"`, `$C --phone lena click "Save my name"`, `$C --phone lena fill "Got a code from a friend?" "$CODE"`, `$C --phone lena click "Join the crew"` and `$C --phone hana see "Here now (3)"`.
- **Remove.** Run `$C --phone hana click "Remove Lena"`, `$C --phone hana see "Here now (2)"` and `$C --phone lena see "This crew isn't available to you. It may have closed, or you may need to join it with the code first."`. Lena tries again: `$C --phone lena open "/friends/join/$CODE"`, `$C --phone lena click "Join as Lena"` and `$C --phone lena see "The host has taken you out of that crew."`.
- **Walk in step.** Run `$C --phone hana click "Start the walk"`, `$C --phone gus see "Get ready"`, `$C --phone hana see "Walk fast" 15`, `$C --phone gus see "Walk fast" 5`, then `$C --phone hana walk & $C --phone gus walk & wait`. The two timers are at most 1 second apart. Run `$C --phone hana shot crew/walk-host` and `$C --phone gus shot crew/walk-guest`. Run `$C database`: the status is `walking` and `start_at` is set.
- **Leave.** Run `$C --phone gus click "Leave this walk"` and `$C --phone gus see "Hi, Gus"`. Run `$C --phone hana walk`: Hana's walk carries on.
- **End for everyone.** Gus hosts a second crew. Run `$C --phone gus click "Start a crew"`, `$C --phone gus see "Here now (1)"`, `$C --phone gus click "End the walk"`, `$C --phone gus shot crew/end-asks`, `$C --phone gus click "End the walk"` and `$C --phone gus see "Hi, Gus"`. Run `$C database`: Gus's crew is `closed`.
- **Delete my data.** Run `$C --phone gus click "Delete my data"`, `$C --phone gus click "Delete my data"` and `$C --phone gus see "All done. Your name and your crews are deleted."`. Run `$C database`: Gus is in no crew, and the crew Gus hosted is gone.

## Gotchas

- People, walks and screens call it a crew. The database calls it a room.
- A crew's countdown is at least 10 seconds, whatever `Get ready` says.
- A phone that goes quiet stays in `Here now` for up to 30 seconds.
- The database allows 30 new guests an hour from one address. A phone becomes a guest when it saves its first name. `cleanup` and `launch` start the count again.
- The QR code is checked by looking at it. The link under it is the same address.
- A phone with a wrong clock can't be driven here. `pnpm test:e2e` covers it.

# Only the phone that started a reminders run can cancel it

`/api/walk-push/cancel` used to cancel any run it was given an id for, without checking who was asking. Now `start` gives the phone a token along with the run id, and `cancel` refuses a run id without its matching token.

## Options

- **A. A signed token from the server.** `start` makes the token from the run id with an HMAC and a secret only the server knows. `cancel` makes it again from the run id it is given and compares the two.
- **B. A secret from the phone.** The phone makes a random secret, such as a UUID, and sends it to `start`. The server stores it next to the run and compares it on cancel.

## Decision

A: an HMAC (SHA-256) of the run id, keyed with `CANCEL_TOKEN_SECRET`. `cancel` compares tokens with `timingSafeEqual`.

## Why

- Nothing has to be stored. B needs a place on the server to keep each run's secret, plus a way to clean it up.
- It works on any server. The routes run on short-lived servers, and each one can make the token again from the run id and the secret.
- Fewer moving parts: one small module (`src/lib/cancel-token.ts`), no new table or migration.
- `cancel` checks the rate limit before the token, so guessing tokens counts against the limit.

## Consequences

- A new secret has to be set on Vercel, server only (not `NEXT_PUBLIC_`). Without it, `start` and `cancel` both fail with a server error rather than letting a cancel through.
- Phones that saved a run before tokens existed keep it, so a resumed walk doesn't schedule a second run. They can't cancel it, so it sends its remaining reminders and ends with its walk.
- Changing the secret makes every saved token stop working, so phones mid-walk at that moment can't cancel their run either.
- It doesn't protect against a script running inside Strut, which could read the token where the phone keeps it. A Content-Security-Policy is the answer to that, and is its own change.

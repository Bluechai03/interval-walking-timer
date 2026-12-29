# Security in Strut

What is protected, how, and what is not yet. Each line says where to check it.

## Guests, not accounts

Walking with friends needs no sign-up. A guest signs in anonymously with Supabase (`src/lib/use-auth.ts`), which gives each phone its own identity, so the database can still tell people apart. Nothing is asked for beyond a name.

## The database

- Every table that holds people's data has row level security on: `profiles`, `rooms`, `room_members`. A person reads only their own profile, and only the rooms they are a member of and those rooms' members.
- People never write to the room tables directly. Joining, starting, leaving and removing go through functions (`create_room`, `join_room`, `start_room` and others) that run as `security definer` with an empty `search_path`, so they cannot be redirected to another schema, and each checks who is asking.
- Grants are explicit. Hosted Supabase no longer grants new tables to anyone, and the test script removes the image's default grants so a missing one fails the tests instead of passing by accident.
- `delete_my_data()` removes a person's rows.
- The rules are tested in `supabase/tests/*.sql` (about 650 lines: strangers see no rooms or members, a removed member loses access, rejoining changes nothing, only the host can start). `scripts/test-db.sh` applies every migration to Supabase's Postgres image and runs them; the `database` CI job does this on every pull request.

## The server routes

- `/api/walk-push/start` accepts a push subscription and a plan. It checks both: the subscription must be a real push service's address (Apple, Google, Mozilla or Microsoft), the plan goes through the same limits as the app, and a walk longer than 4 hours is refused.
- Each of the three routes is rate limited, because each call can schedule or cancel work on the server. `start`: 30 a phone and 120 an address every 10 minutes (a pause and a resume each start again, so a real walk stays far below it). `test`: one a phone every 5 seconds and 60 an address every 10 minutes. `cancel`: 120 an address every 10 minutes. Over the limit is a 429. "An address" here is the caller's network (IP) address.
- `start` now returns an HMAC generated token with its runId, this token is required when a run is cancelled. `cancel` first checks for the runId, rate limit then verifies the token passed, it returns 403 if it's missing or wrong. It requires `CANCEL_TOKEN_SECRET` set in the server in order to verify the token. Phones that saved a run before tokens keep it, but can't cancel it; it ends with its walk.
- A phone is counted by its push address in one standard spelling, without anything after a `#` (`parseSubscription`), so the same phone can't pass for many that way. A caller can still make up phones, which is what the limit per network address is for.
- The counts live in the database (`take_rate_limit`, `src/lib/durable-rate-limit.ts`), so they hold across the short-lived servers the routes run on. The function can only be called with the service role: the table has no policies and no grants, and the tests check that the publishable key can neither call it nor read the table. What is counted is hashed, so a phone's push address is not stored. It is a fixed window, so a burst at the edge of two windows can get through twice over.
- It needs `SUPABASE_SECRET_KEY` set on the server (not `NEXT_PUBLIC_`, never sent to the browser). Without it, or when the database can't be reached, the routes count in the server's own memory instead and log why (`rate_limit_not_configured` once per server and route limit, or `rate_limit_database_unavailable`), which slows a loop down but does not strictly stop it. A reminder route that refused everyone whenever the database is down would be worse than a loose limit.
- Delivery goes through one module (`src/lib/push-delivery.ts`). Expired addresses are logged with the push service's host and status, never the address or keys.

## Dependencies

- CI runs `pnpm audit --prod --audit-level=high` on every pull request and on main, and fails on a high or critical advisory in anything that ships. Moderate and low ones show in the log but don't block a merge.
- Dependabot opens a weekly pull request for updates, so a fix arrives as a change the checks can run on.
- Patched versions of packages that come in through other packages are pinned in `pnpm-workspace.yaml`. Remove a pin when the package that needs it updates past the fix.
- Advisories remain in tools that only run on a developer's machine (the linter, test runner and CSS tooling). They are not part of what ships, and are not checked by CI.

## Monitoring

- Every server-side failure is one JSON line in Vercel's logs with an `event` name (`src/lib/report-error.ts`). Search the logs for `"level":"error"` to see failures, or for an event such as `request_error`, `push_test_failed` or `rate_limit_database_unavailable`. `push_address_expired` is a warning: a phone's reminder address stopped working.
- Next's `onRequestError` hook (`src/instrumentation.ts`) logs any error that escapes a page, route or action, with the route's pattern (`/friends/[code]`), never the URL, headers or body.
- What reaches a log is scrubbed: web addresses and long token-like strings are blanked in an error's message, and a phone's push address and keys are never logged, only the push service's host and a status. The tests check this. Next also prints its own copy of an uncaught error's message, which this does not control, so an error message must never be built from a person's data.
- `GET /api/health` returns 200 when the app is up and the database answers (it calls `ping`, a function that touches the database and nothing else), and 503 when the database does not, with `{ status, database, time }` and nothing else. Point any uptime checker at it. It is not set up to be watched yet.

## Headers

Every response carries `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (no camera, microphone, location or payment) and `Strict-Transport-Security` (`next.config.ts`).

## Not done yet

- **A Content-Security-Policy.** It needs the page's own scripts allowed with a nonce, and is its own change.
- **Alerts.** Errors are logged and `/api/health` exists, but nothing watches either and tells anyone. That needs an uptime checker pointed at `/api/health` and an alert on error lines in the logs, both set up by hand.

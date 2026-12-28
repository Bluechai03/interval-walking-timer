---
name: verify-strut
description: Drive the Strut interval walking timer in phone-sized browsers against a throwaway local database, and save proof of what it does. Use to check a change in the real app, reproduce a bug a walker would see, test a Crew with several phones, or take screenshots of Strut.
---

# Verify Strut

Strut is a Next.js web app for phones. The solo timer at `/` and the settings at `/settings` keep everything on the phone. Crew at `/friends` lets several phones walk together, and needs Supabase.

**Never drive the live site.** It has real people's crews in it. This skill builds the app from the checkout and gives it a new, empty Supabase in Docker, so nothing it does reaches the real database.

One script does everything. Run it from the repo root:

```bash
C=.claude/skills/verify-strut/scripts/control.mjs
$C            # lists the commands
```

Read [the feature map](features/README.md) before you drive, and follow the file for the feature you are checking.

## Launch

```bash
$C launch          # everything, needs Docker
$C launch --solo   # no database: the timer and settings work, Crew is switched off
```

This installs packages if `node_modules` is missing, starts the database and applies the migrations, makes a production build, serves it on a free port of `127.0.0.1`, and opens it in Chromium at iPhone 14 size. It's ready when it prints `Ready at http://127.0.0.1:<port>`; the page has loaded by then. The first launch on a computer also downloads the Supabase images.

- Use `--solo` only when the change can't affect Crew. Its result says nothing about Crew.
- If Docker is installed but not running, start it first. On Claude Code on the web: `nohup dockerd > /tmp/dockerd.log 2>&1 &`.
- The database has its own name and ports, so a local Supabase that is already running for this repo is left alone.
- Keys in `.env` files are blanked for the build, and the browser can't reach any other computer.
- One run per checkout, because two builds would overwrite each other's `.next`. A second `launch` refuses. For runs side by side, use a git worktree for each.
- Don't run `pnpm build`, `pnpm dev` or `pnpm test:e2e` in the same checkout while a run is up.
- After changing code, run `cleanup` and `launch` again. The running app is a fixed build.
- If no browser is found, run `pnpm exec playwright install chromium`. Claude Code on the web already has one, and the script uses it.

## Doctor

```bash
$C doctor
```

Read-only. Run it after launch and whenever something looks off. It checks that the processes are the ones this run started, the port serves this app and this build, the code hasn't changed since launch, the build holds no hosted database's address, the local database answers, and no page has logged an error. Any `FAIL` line exits with code 1: clean up and launch again before trusting a result. A `note` line is a request the database refused. Some are expected, such as joining with a name that is taken, so check that each one matches something you did. If `pages have no errors` still fails on a fresh run, that is a bug in the app to report.

## Drive

Each command acts on one phone. `--phone <name>` before the command picks it, and a new name is a new phone with nothing saved. Without it, the phone is `me`. Phones are separate, so commands for different phones can run at the same time.

| Command | What it does |
| --- | --- |
| `fresh` | Swaps this phone for a new one with nothing saved, and opens `/` |
| `open [path]` | Opens a page, such as `/friends` |
| `reload` | Reloads, as when a phone drops the page from memory |
| `click "<name>"` | Taps a button, link or switch by its exact name. With a dialog open, only what is in the dialog |
| `fill "<label>" "<text>"` | Replaces what is in a field |
| `select "<label>" "<option>"` | Chooses from a list |
| `see "<text>" [seconds]`, `gone "<text>" [seconds]` | Waits until the exact text is shown, or is no longer shown. `see` also says when the text is there but scrolled out of view. Gives up after 10 seconds unless you say otherwise |
| `walk` | Prints the walk on the screen: what it says, the timer and every line. `null` when there is none |
| `join-code` | Prints the crew's join code from the screen |
| `heard` | Prints every beep (in Hz), spoken line and vibration, with what the timer said at that moment. A beep with `sound: suspended` is silent unless a tap follows |
| `screen-lock` | Prints `held: 1` while the app asks the phone to stay awake |
| `saved` | Prints what the app keeps on the phone, with the sign-in hidden |
| `ready-offline` | Waits until the app has saved itself for use with no connection |
| `signal off`, `signal on` | Cuts or restores the phone's connection |
| `database` | Prints the crews and their members from the local database |
| `shot <feature>/<name>` | Saves evidence |

A failed command prints `FAIL` and exits with code 1. When the app gains a control these commands can't reach, add a command to the script instead of driving the page another way.

## Evidence

Everything goes to `.verify/evidence/<run>/`, which git ignores. `launch`, `doctor` and `cleanup` print the full path.

- `transcript.jsonl` has every driving command, its phone and its result, in order. It is written for you.
- `shot` adds a `.png`, an `.aria.txt` with the accessibility tree, and a `.json` with the walk, cues, saved values, screen lock and errors. The picture is what the phone shows, which can be scrolled down after a tap.
- `app.log` is the server's output.

A proof has to:

- Use the buttons and fields as a walker would. Don't write to the phone's storage or the database, and don't change the clock.
- Show the state before and after the action, not only the last screen.
- Check what is behind the screen too: `saved` for a setting, `heard` for a cue, `database` for a Crew.
- Look at the `.png` itself. A passing command says nothing about how the screen looks.

Walks run in real time. The shortest plan is 1 minute fast, 1 minute slow, 1 round, so a whole walk takes about 2 minutes. Drive another phone while you wait.

The screen lock is the only stand-in, because a headless browser has no screen to keep on. Beeps, speech and vibration are real calls that are also noted down.

Say these are unchecked, because they need a real iPhone:

- Sound coming out of the speaker, and which voice speaks. This is Chromium at iPhone size, not Safari.
- Vibration. An iPhone doesn't vibrate for a web page, so a vibration in `heard` is for other phones.
- Reminders on the lock screen. They need the Home Screen app, a push service and the server's keys. Here every phone is a browser tab with reminders unavailable.
- The Apple Watch workout, which runs through the iPhone's Shortcuts.
- A real screen staying on.

## Cleanup

```bash
$C cleanup
```

Stops the server, browser and database this run started, and deletes that database and the run's temporary files. It never stops a process by name. The evidence stays. Run it after every run, failed ones included; it's safe to run twice. If you started Docker yourself, stop it after cleanup.

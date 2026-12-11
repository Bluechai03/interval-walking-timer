# Strut

A timer for Japanese interval walking: alternating fast and slow walking so the walker gets the benefit of hard effort with recovery in between.

## Structure of a walk

**Interval walking**:
The training method as a whole: repeated rounds of fast and slow walking, classically 3 minutes each for 5 rounds.
_Avoid_: Interval (for a single phase), IWT

**Plan**:
The configured sequence of phases the walker intends to do: how long each fast and slow phase lasts and how many rounds.
_Avoid_: Program, routine, workout

**Phase**:
One continuous stretch of walking at a single pace, either fast or slow.
_Avoid_: Mode, interval, segment, set

**Round**:
One fast phase followed by one slow phase.
_Avoid_: Set, rep, cycle

**Walk**:
One run through a plan, from Start until the last phase ends.
_Avoid_: Session, workout, exercise

**Activity**:
What the walker is doing: walking, the elliptical or a bike. It only changes the words they read and hear, such as "Walk fast" or "Push harder". The plan, the timer and the rooms work the same. Walking unless the walker picks something else, and in a room the host picks it for everyone.
_Avoid_: Exercise type, mode, workout type

**Walker details**:
The facts about the walker that change what a walk tells them: their age, kept on their phone, and the Activity that applies to the walk they are in, which is their own, or the host's in a Crew. Age stays personal: in a Crew it is not shared.
_Avoid_: Profile, Account

## Announcements

**Phase guidance**:
What a walker is told about a phase: the Activity's words for the pace, the Effort, and the Target heart rate with its note when there is one. The spoken cue, the reminders and the walk screen all give it, each in its own way.
_Avoid_: Instructions, Coaching

**Cue**:
Anything the app does to tell the walker something without them looking at the screen: a beep, a vibration, or spoken words.
_Avoid_: Alert, notification, alarm

**Phase cue**:
The cue at the start of a phase, or at the end of the walk. It says the pace and the effort, and the target heart rate when one is shown.
_Avoid_: Transition cue

**Countdown cue**:
A spoken cue partway through a phase that says how many seconds remain and what comes next. Each phase has one at 15 seconds left and one at 5 seconds left, skipped if the phase is not longer than that.
_Avoid_: Warning, reminder

**Quiet mode**:
A setting that turns off countdown cues, their words and their vibration, while keeping phase cues with their beeps and vibration. Off by default, remembered between walks, and can be changed during a walk. Not the same as Mute, which silences every cue's sound.
_Avoid_: Silent mode

**Mute**:
A switch that silences the beep and the spoken words of every cue, while vibration still plays on phones that have it. Off by default, remembered between walks, and can be switched during a walk. Not the same as Quiet mode, which only drops the countdown cues.
_Avoid_: Silent mode, sound off

## Reminders

**Reminder**:
A note the server sends to the walker's phone at each phase change, so the app can be in the background and the screen can sleep. Not a Cue, which the app plays itself while it is open. A walk's reminders are scheduled when it starts and cancelled when it is paused or reset.
_Avoid_: Notification, Push, Alert

**Reminder link**:
What lets the server reach the walker's phone: the walker's permission and the phone's subscription for reminders. If it stops working, reminders fail until the walker switches them off and on again.
_Avoid_: Subscription, Endpoint, Token

**Test reminder**:
One reminder sent right away, so the walker can check that the Reminder link works.
_Avoid_: Test notification

## Rates

**Heart rate**:
The walker's heartbeats per minute, written in bpm. It takes about a minute to catch up with a change in effort.
_Avoid_: Pulse, bpm (on its own)

**Target heart rate**:
A guide to the heart rate in a fast phase, shown once the walker has set their age: a range written like 135–155 bpm, rounded to the nearest 5, and its middle when it is spoken. An estimate, not a number to hit at once. Slow phases have none.
_Avoid_: Goal bpm, goal heart rate, Zone

**Effort**:
How hard a phase should feel, in plain words: brisk (short sentences only) for a fast phase, easy (you can chat) for a slow one. The walker goes by effort first, and heart rate is a check on it.
_Avoid_: Intensity, Level, Zone

**Cadence**:
The walker's steps per minute, written as steps/min.
_Avoid_: bpm, pace, step rate

**Tempo**:
A song's beats per minute, used when matching music to a phase.
_Avoid_: bpm (on its own), speed

## Kept on the phone

**Setting**:
A choice the walker made, kept on their phone: the plan, the activity, their age, the countdown, the Watch switch and shortcut names, mute, and whether reminders are on. Every setting is listed in one place (`src/lib/settings.ts`) with its saved name and its default; a saved value that doesn't fit falls back to the default.
_Avoid_: Preference, option, config

**Saved record**:
Something the app wrote down about a walk, kept on the phone for a limited time and then forgotten: the walk in progress, a Crew's walk, the server clock offset and the reminders run. Unlike a setting, it goes stale.
_Avoid_: Cache, session, state

**Phone store**:
The one module that saves settings and saved records safely on the phone. It keeps a copy in memory in case storage is blocked, and tells every screen when a value changes, including from another tab.

## Walking with friends

**Crew**:
A shared walk that several people take at the same time. (In the database and the code it is still called a room, so a person never needs to read that word.) One host creates it, everyone follows the host's plan on the same clock, and it closes a few hours after the walk ends. Holds up to 8 people.
_Avoid_: Room, club, squad, lobby, group, party, session

**Host**:
The member who creates a crew, sets its plan, starts the walk and can remove people. Anyone can host.
_Avoid_: Owner, leader, admin

**Member**:
Anyone in a crew, including the host.
_Avoid_: Player, participant, user

**Guest**:
Everyone who uses a crew: a person with a name and no account, whose name and walks stay on their phone. Later, a guest may be able to keep their walks by signing in.
_Avoid_: Anonymous user, visitor

**Join code**:
The four letters shown on the host's screen that let someone join a crew, along with a link. It stops working when the crew closes.
_Avoid_: Room ID, Crew ID, PIN, invite code

**Nickname**:
The name a guest picks, 2 to 16 characters and unique within the crew.
_Avoid_: Username, handle

## Starting a walk

**Get ready**:
The countdown, 5 seconds by default, between tapping Start and the first phase. Can be set to 0 for none.
_Avoid_: Pre-roll, warm-up

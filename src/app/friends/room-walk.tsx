"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseActivity } from "@/lib/activity";
import { buildPlan } from "@/lib/plan";
import { leaveRoom, type Room } from "@/lib/rooms";
import { primeAudio, useCues } from "@/lib/use-cues";
import { useSetting } from "@/lib/settings";
import { useReminderLink } from "@/lib/use-reminder-link";
import { useWalkerDetails } from "@/lib/use-walker-details";
import { useWalkReminders } from "@/lib/use-walk-reminders";
import { useRoomTimer } from "@/lib/use-room-timer";
import { useOffsetOrFallback } from "@/lib/use-server-offset";
import { useWakeLock } from "@/lib/use-wake-lock";
import { useWatchSetup, useWatchWorkout } from "@/lib/use-watch-workout";
import { PhaseNotifications } from "../phase-notifications";
import { ConfirmDialog } from "./confirm-dialog";
import { WalkDisplay } from "../walk-display";
import { LINK, PRIMARY, SECONDARY } from "./styles";

// A walk everyone in the room is taking together. It follows the host's start
// moment on the server's clock, so it needs no Start, Pause or Reset of its own.
export function RoomWalk({
  room,
  roomId,
  isHost = false,
  connected = true,
}: {
  room: Room;
  roomId: string;
  isHost?: boolean;
  // False while the live connection is down. The walk keeps counting without it.
  connected?: boolean;
}) {
  const { offset, approximate } = useOffsetOrFallback();
  if (offset === null || room.start_at === null) {
    return <p className="text-page-quiet">One moment…</p>;
  }
  return (
    <Walking room={room} roomId={roomId} startAt={room.start_at} offset={offset} approximate={approximate} isHost={isHost} connected={connected} />
  );
}

function Walking({
  room,
  roomId,
  startAt,
  offset,
  approximate,
  isHost,
  connected,
}: {
  room: Room;
  roomId: string;
  startAt: string;
  isHost: boolean;
  offset: number;
  // We couldn't read the server's clock, so this phone's own is standing in.
  approximate: boolean;
  connected: boolean;
}) {
  const router = useRouter();
  const config = useMemo(
    () => ({ fastSeconds: room.fast_seconds, slowSeconds: room.slow_seconds, rounds: room.rounds }),
    [room.fast_seconds, room.slow_seconds, room.rounds],
  );
  const plan = useMemo(() => buildPlan(config), [config]);
  const activity = parseActivity(room.activity);
  // The host picks the Activity for everyone; the member's age is their own.
  const walker = useWalkerDetails({ crewActivity: activity });
  const timer = useRoomTimer(plan, startAt, offset);
  const { phaseIndex, secondsLeft, fractionLeft, done, running, getReadyLeft, elapsedSeconds } = timer;
  const counting = getReadyLeft > 0;
  const [muted, setMuted] = useSetting("muted");
  const [leaving, setLeaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const { prime, unlock } = useCues({
    plan,
    phaseIndex,
    running: running && !counting,
    started: !counting,
    done,
    secondsLeft,
    muted,
    getReadyLeft,
    walker,
  });

  // Reminders follow the room's clock, so a late joiner's match everyone else's.
  const reminderLink = useReminderLink();
  const walkReminders = useWalkReminders({
    remindersOn: reminderLink.state === "on",
    config: { ...config },
    walker,
    elapsedSeconds,
    ready: true,
    running: running && !counting,
    done,
  });
  useWakeLock(running && reminderLink.state !== "on");

  // The Apple Watch workout, through the walker's Shortcuts.
  const watchSetup = useWatchSetup();
  const watch = useWatchWorkout(watchSetup, { running, done, muted, prime, unlock });

  // Try to open the Shortcut by itself, one Watch delay before the walk begins, so
  // the workout and the walk start on the same beat. iOS may refuse a launch nobody
  // tapped for, which is why the button below is always there too. Someone who joins
  // after the start would be late, so they use the button.
  const autoLaunched = useRef(false);
  const startWatch = watch.start;
  useEffect(() => {
    if (!watchSetup.on || watch.started || autoLaunched.current) return;
    const untilStartMs = Date.parse(startAt) - (Date.now() + offset);
    if (untilStartMs <= 0) return;
    const wait = Math.max(0, untilStartMs - watchSetup.delaySeconds * 1000);
    const id = setTimeout(() => {
      autoLaunched.current = true;
      startWatch();
    }, wait);
    return () => clearTimeout(id);
  }, [watchSetup.on, watchSetup.delaySeconds, watch.started, startAt, offset, startWatch]);

  // Sound needs a tap on this phone. Joining or starting usually gave it; if
  // not, the first touch anywhere does.
  const [soundLocked, setSoundLocked] = useState(false);
  useEffect(() => {
    if (muted) return;
    let active = true;
    void unlock().then((allowed) => {
      if (active && !allowed) setSoundLocked(true);
    });
    return () => {
      active = false;
    };
  }, [muted, unlock]);
  useEffect(() => {
    if (!soundLocked) return;
    const onTouch = () => {
      primeAudio();
      setSoundLocked(false);
    };
    document.addEventListener("pointerdown", onTouch, { once: true });
    return () => document.removeEventListener("pointerdown", onTouch);
  }, [soundLocked]);

  const leave = async () => {
    setLeaving(true);
    await leaveRoom(roomId);
    router.push("/friends");
    // Leaving early ends the Watch workout too, as Reset does in the solo timer.
    watch.end();
  };

  // Once the walk is done, leaving changes nothing for anyone, so no need to ask.
  const askFirst = isHost && !done;

  return (
    <div className="flex flex-col gap-3">
      <WalkDisplay
        plan={plan}
        rounds={room.rounds}
        fastSeconds={room.fast_seconds}
        slowSeconds={room.slow_seconds}
        phaseIndex={phaseIndex}
        secondsLeft={secondsLeft}
        fractionLeft={fractionLeft}
        done={done}
        counting={counting}
        getReadyLeft={getReadyLeft}
        running={running}
        muted={muted}
        onToggleMute={() => setMuted(!muted)}
        walker={walker}
      />

      {!connected && (
        <p role="status" className="text-sm text-page-quiet">
          Reconnecting… Your walk keeps counting, and you stay in step with your friends.
        </p>
      )}

      {approximate && (
        <p className="text-sm text-page-quiet">
          We couldn&apos;t check the clock, so your timer may be a second or two off from your friends&apos;.
        </p>
      )}

      {watch.soundLocked ? (
        <p className="text-sm text-page-quiet">
          Tap anywhere to turn sound on. iOS keeps it off after a trip to Shortcuts.
        </p>
      ) : (
        soundLocked && <p className="text-sm text-page-quiet">Tap anywhere to turn sound on.</p>
      )}

      {watchSetup.blockedInBrowser && !done && (
        <p className="text-sm text-page-quiet">
          Your Watch workout only starts from the Strut app on your Home Screen, so it won&apos;t
          start from this browser tab. Open Strut from your Home Screen next time.
        </p>
      )}

      {watchSetup.on && !watch.started && !done && (
        <div className="flex flex-col gap-2">
          <button className={PRIMARY} onClick={() => watch.start()}>
            Start my Watch
          </button>
          <p className="text-sm text-page-quiet">
            Opens your Shortcut to start the workout. Strut tries to do this for you as the
            countdown runs, so tap it if your Watch hasn&apos;t started.
          </p>
        </div>
      )}

      <PhaseNotifications
        state={reminderLink.state}
        walking={!done}
        failed={walkReminders.failed}
        linkLost={walkReminders.linkLost}
        onFix={() => void reminderLink.enable().then(walkReminders.retry)}
        // No pop-up over a shared countdown: the card below is enough.
        shouldAsk={false}
        onEnable={() => void reminderLink.enable()}
        onDisable={() => void reminderLink.disable()}
        onDismissAsk={reminderLink.dismissAsk}
      />

      {done ? (
        <div className="flex flex-col gap-3">
          {watchSetup.canEnd && (
            // The automatic end can be blocked by iOS, so the walker can always tap it.
            <button className={SECONDARY} onClick={() => watch.end(true)}>
              End Watch workout
            </button>
          )}
          <button className={SECONDARY} disabled={leaving} onClick={() => void leave()}>
            Leave the crew
          </button>
          <Link href="/" className={`${LINK} self-center`}>
            Back to the timer
          </Link>
        </div>
      ) : (
        <button
          className={`${LINK} self-center`}
          disabled={leaving}
          onClick={() => (askFirst ? setConfirming(true) : void leave())}
        >
          Leave this walk
        </button>
      )}
      {confirming && (
        <ConfirmDialog
          title="Leave the walk?"
          body="The walk carries on for everyone else. You can rejoin with the join code."
          cancelLabel="Stay in the walk"
          confirmLabel="Leave the walk"
          busy={leaving}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void leave()}
        />
      )}
    </div>
  );
}

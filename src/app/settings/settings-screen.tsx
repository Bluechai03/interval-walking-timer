"use client";

import { useSetting } from "@/lib/settings";
import { useReminderLink } from "@/lib/use-reminder-link";
import { useWalkInProgress } from "@/lib/use-walk-in-progress";
import { useWatchSetup } from "@/lib/use-watch-workout";
import { BottomTabs } from "../bottom-tabs";
import { CountdownCuesSwitch } from "../countdown-cues-switch";
import { PhaseNotifications } from "../phase-notifications";
import { PlanSettings } from "../plan-settings";
import { WatchWorkoutSetting } from "../watch-workout-setting";

// Everything that is set once and left: the activity, the countdown, the age for
// the heart rate, the lock-screen reminders and the Apple Watch.
export function SettingsScreen() {
  const [getReadySeconds, setGetReadySeconds] = useSetting("getReady");
  const [activity, setActivity] = useSetting("activity");
  const [age, setAge] = useSetting("age");
  const [quiet, setQuiet] = useSetting("quiet");
  const [muted] = useSetting("muted");
  const watchSetup = useWatchSetup();
  const walkInProgress = useWalkInProgress();
  // Only the Reminder link: no walk runs on this screen, so a walk's reminders are not created here.
  const reminderLink = useReminderLink();

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-8 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="px-4 sm:px-0">
        <h1 className="font-condensed text-[2rem] leading-none">Settings</h1>
      </header>

      <PlanSettings
        disabled={walkInProgress}
        activity={activity}
        onActivityChange={setActivity}
        age={age}
        onAgeChange={setAge}
        getReadySeconds={getReadySeconds}
        getReadyFromWatch={watchSetup.on}
        onGetReadyChange={setGetReadySeconds}
      />

      <section aria-labelledby="cues-heading" className="flex flex-col gap-3 px-4 sm:px-0">
        <h2 id="cues-heading" className="border-b-2 border-page-ink pb-2 text-xl font-semibold">
          Cues
        </h2>
        <CountdownCuesSwitch quiet={quiet} onChange={setQuiet} muted={muted} />
        <p className="text-sm text-page-quiet">
          Speaks &quot;15 seconds, then slow&quot; and &quot;5 seconds, then slow&quot; before each change. The cue at
          the start of each phase always plays.
        </p>
      </section>

      <section aria-labelledby="reminders-heading" className="flex flex-col gap-3">
        <h2 id="reminders-heading" className="mx-4 border-b-2 border-page-ink pb-2 text-xl font-semibold sm:mx-0">
          Reminders
        </h2>
        <PhaseNotifications
          state={reminderLink.state}
          failed={false}
          shouldAsk={false}
          onEnable={() => void reminderLink.enable()}
          onDisable={() => void reminderLink.disable()}
          onDismissAsk={reminderLink.dismissAsk}
          onTest={() => void reminderLink.sendTest()}
          testResult={reminderLink.testResult}
        />
      </section>

      <WatchWorkoutSetting />

      <BottomTabs />
    </main>
  );
}

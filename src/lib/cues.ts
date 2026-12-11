import { activityWords } from "./activity";
import { phaseGuidance } from "./phase-guidance";
import { pickVoice } from "./pick-voice";
import type { Phase } from "./plan";
import { DEFAULT_WALKER, type WalkerDetails } from "./walker-details";

export type Cue = Phase["type"] | "done";

const CUE_TONE_HZ: Record<Cue, number> = {
  fast: 880,
  slow: 440,
  done: 660,
};

// What is spoken: the pace in the words of the walker's Activity and how hard it should feel,
// then the heart rate guide when there is one (fast phases, once the walker has set their age),
// or that the walk is complete.
export const spokenCue = (cue: Cue, walker: WalkerDetails = DEFAULT_WALKER): string => {
  if (cue === "done") return activityWords(walker.activity).done;
  const { pace, effort, guide } = phaseGuidance(cue, walker);
  return `${pace}. ${effort}.${guide ? ` About ${guide.average}.` : ""}`;
};

const BEEP_SECONDS = 0.25;

export const createAudioContext = (): AudioContext | null =>
  typeof AudioContext === "undefined" ? null : new AudioContext();

const beep = (ctx: AudioContext, frequency: number, startOffset = 0) => {
  const start = ctx.currentTime + startOffset;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.4, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + BEEP_SECONDS);

  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + BEEP_SECONDS);
};

// Speaks a line in the most natural voice the device has, cutting off any
// line still being spoken.
const speak = (text: string) => {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(speechSynthesis.getVoices());
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
};

// Muting drops the beep and the spoken words; vibration still plays.
export const playCue = (cue: Cue, ctx: AudioContext | null, muted = false, walker: WalkerDetails = DEFAULT_WALKER) => {
  if (ctx && !muted) {
    void ctx.resume();
    const frequency = CUE_TONE_HZ[cue];
    beep(ctx, frequency);
    if (cue === "done") beep(ctx, frequency, 0.35);
  }

  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(cue === "done" ? [200, 100, 200] : 300);
  }

  if (!muted) speak(spokenCue(cue, walker));
};

// What a countdown cue says: how long is left and what comes next, as "15 seconds, then slow".
export const spokenCountdown = (secondsLeft: number, next: Cue): string => `${secondsLeft} seconds, then ${next}`;

// A countdown cue: a short vibration and the spoken words, so the walker can get ready for the change.
// It never cuts off the phase cue, which can still be speaking in a short phase; a countdown cue
// that waited for it would come late, and a late "5 seconds" is worse than none.
export const playCountdown = (secondsLeft: number, next: Cue, muted = false) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(100);
  }

  if (muted) return;
  if (typeof speechSynthesis !== "undefined" && speechSynthesis.speaking) return;
  speak(spokenCountdown(secondsLeft, next));
};

// One short tick for each second of the "get ready" countdown.
export const playTick = (ctx: AudioContext | null, muted = false) => {
  if (ctx && !muted) {
    void ctx.resume();
    beep(ctx, 600);
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(40);
};

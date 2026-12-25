export type SoundTone = "chime" | "ping" | "pulse";

export const SOUND_TONES: { id: SoundTone; label: string; description: string }[] = [
  { id: "chime", label: "Chime", description: "Gentle two-note bell" },
  { id: "ping", label: "Ping", description: "Crisp single tone" },
  { id: "pulse", label: "Pulse", description: "Soft double tap" },
];

let audioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    audioCtx = new Ctx();
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Bind a one-time user gesture listener so Web Audio playback is unlocked
 * before automatic background refreshes arrive.
 */
export function initAudioUnlock(): () => void {
  if (typeof window === "undefined" || unlockBound) return () => {};
  unlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    unlockBound = false;
  };

  window.addEventListener("pointerdown", unlock, { passive: true, once: true });
  window.addEventListener("keydown", unlock, { passive: true, once: true });

  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    unlockBound = false;
  };
}

function scheduleNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = "sine",
) {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  // Smooth attack and exponential release so tones never click
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), start + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * Synthesize and play a subtle minimalist notification tone using the Web Audio API.
 * Safe to call anywhere; silently skips when muted, unsupported, or blocked by autoplay.
 */
export function playNotificationSound(tone: SoundTone = "chime", volumePercent = 65): void {
  const level = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (level <= 0.01) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const run = () => {
    try {
      const peak = 0.22 * level;
      if (tone === "ping") {
        // Crisp single tone (A5 with delicate harmonic)
        scheduleNote(ctx, 880, 0, 0.34, peak, "sine");
        scheduleNote(ctx, 1760, 0, 0.16, peak * 0.18, "sine");
      } else if (tone === "pulse") {
        // Soft modern double tap (D5 -> F#5)
        scheduleNote(ctx, 587.33, 0, 0.16, peak * 0.85, "triangle");
        scheduleNote(ctx, 739.99, 0.11, 0.26, peak, "sine");
      } else {
        // Gentle two-note harmonic bell (E5 -> B5)
        scheduleNote(ctx, 659.25, 0, 0.38, peak * 0.9, "sine");
        scheduleNote(ctx, 987.77, 0.095, 0.48, peak * 0.8, "sine");
      }
    } catch {
      // Ignore synthesis errors gracefully
    }
  };

  if (ctx.state === "suspended") {
    void ctx.resume().then(run).catch(() => {});
  } else {
    run();
  }
}

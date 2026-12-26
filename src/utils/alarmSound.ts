/**
 * Calm chimes made with the Web Audio API: soft attacks, long natural tails and
 * a little room echo. No audio files, so they work offline.
 */
export type AlarmTone =
  | 'crystal'
  | 'horizon'
  | 'celestial'
  | 'pulse'
  | 'marimba'
  | 'zen';

/** [frequency, start in seconds, length in seconds, level] */
type Note = [number, number, number, number];

interface Voice {
  /** Harmonics as [multiple of the note, level, share of the length]. */
  partials: [number, number, number][];
  attack: number;
  notes: Note[];
}

const bell: Voice['partials'] = [[1, 1, 1], [2, 0.18, 0.6], [3, 0.05, 0.35]];
const warm: Voice['partials'] = [[1, 1, 1], [1.003, 0.5, 1], [2, 0.1, 0.5]];
const wood: Voice['partials'] = [[1, 1, 1], [4, 0.09, 0.12]];
const bowl: Voice['partials'] = [[1, 1, 1], [1.004, 0.6, 1], [2.76, 0.12, 0.55]];

const VOICES: Record<AlarmTone, Voice> = {
  // Slow rising C major ninth.
  crystal: { partials: bell, attack: 0.04, notes: [[523.25, 0, 2.6, 0.13], [659.25, 0.34, 2.5, 0.11], [783.99, 0.68, 2.5, 0.1], [987.77, 1.05, 2.8, 0.08], [1174.66, 1.5, 3, 0.06]] },
  // A wide, gentle F chord that swells like sunrise.
  horizon: { partials: warm, attack: 0.55, notes: [[174.61, 0, 4, 0.07], [261.63, 0.15, 3.9, 0.06], [329.63, 0.4, 3.7, 0.055], [440, 0.8, 3.3, 0.05], [523.25, 1.3, 2.9, 0.04]] },
  // A little pentatonic music box.
  celestial: { partials: bell, attack: 0.02, notes: [[659.25, 0, 1.8, 0.1], [783.99, 0.38, 1.8, 0.09], [880, 0.76, 1.8, 0.09], [1046.5, 1.14, 2.2, 0.07], [783.99, 1.72, 2.4, 0.08]] },
  // Two soft taps, twice.
  pulse: { partials: warm, attack: 0.03, notes: [[587.33, 0, 0.8, 0.11], [783.99, 0.24, 1.1, 0.1], [587.33, 1.3, 0.8, 0.09], [783.99, 1.54, 1.5, 0.085]] },
  // Rounded wooden notes, unhurried.
  marimba: { partials: wood, attack: 0.012, notes: [[392, 0, 1, 0.14], [493.88, 0.3, 1, 0.12], [587.33, 0.6, 1, 0.12], [493.88, 0.9, 1, 0.1], [783.99, 1.35, 1.6, 0.11]] },
  // Two strokes of a singing bowl.
  zen: { partials: bowl, attack: 0.09, notes: [[220, 0, 4.6, 0.12], [329.63, 1.8, 3.6, 0.07]] },
};

/** Time between repeats while an alarm rings. */
const REPEAT_MS = 5400;

let activeAudioCtx: AudioContext | null = null;
let loopInterval: number | null = null;
let ringing: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!activeAudioCtx || activeAudioCtx.state === 'closed') {
    activeAudioCtx = new Ctx();
  }
  if (activeAudioCtx.state === 'suspended') {
    void activeAudioCtx.resume().catch(() => {});
  }
  return activeAudioCtx;
}

/** A level control feeding the speakers, directly and through a soft echo. */
function output(ctx: AudioContext, level: number): GainNode {
  const bus = ctx.createGain();
  bus.gain.value = level;
  const mellow = ctx.createBiquadFilter();
  mellow.type = 'lowpass';
  mellow.frequency.value = 3800;
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.23;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.3;
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  bus.connect(mellow);
  mellow.connect(ctx.destination);
  mellow.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(ctx.destination);
  return bus;
}

function phrase(ctx: AudioContext, bus: GainNode, tone: AlarmTone) {
  const voice = VOICES[tone] ?? VOICES.crystal;
  const from = ctx.currentTime + 0.05;
  for (const [freq, at, length, level] of voice.notes) {
    for (const [multiple, share, tail] of voice.partials) {
      const start = from + at;
      const end = start + Math.max(voice.attack + 0.1, length * tail);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq * multiple;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(level * share, start + voice.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(end + 0.05);
    }
  }
}

/** One playing of a tone, as heard from the settings. */
export function playAlarmPhrase(tone: AlarmTone = 'crystal') {
  const ctx = getAudioContext();
  if (ctx) phrase(ctx, output(ctx, 1.8), tone);
}

/** Repeats until stopped, starting quietly and reaching full level on the fourth time. */
export function startAlarmLoop(tone: AlarmTone) {
  stopAlarmLoop();
  const ctx = getAudioContext();
  if (!ctx) return;
  const bus = output(ctx, 1.2);
  ringing = bus;
  let times = 0;
  phrase(ctx, bus, tone);
  loopInterval = window.setInterval(() => {
    times += 1;
    bus.gain.value = Math.min(3, 1.2 + times * 0.6);
    phrase(ctx, bus, tone);
  }, REPEAT_MS);
}

export function stopAlarmLoop() {
  if (loopInterval !== null) {
    window.clearInterval(loopInterval);
    loopInterval = null;
  }
  if (ringing && activeAudioCtx) {
    // Fade out what is still sounding instead of letting it finish.
    ringing.gain.setTargetAtTime(0, activeAudioCtx.currentTime, 0.08);
    ringing = null;
  }
}

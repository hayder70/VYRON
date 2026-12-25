/**
 * Pure Web Audio API harmonic chime synthesizer for VYRON Alarm.
 * Zero external audio files required — works offline and inside downloaded ZIP.
 */
export type AlarmTone =
  | 'crystal'
  | 'horizon'
  | 'celestial'
  | 'pulse'
  | 'marimba'
  | 'zen';

let activeAudioCtx: AudioContext | null = null;
let loopInterval: number | null = null;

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
    void activeAudioCtx.resume();
  }
  return activeAudioCtx;
}

function playBellNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
  shimmer = true,
) {
  const now = ctx.currentTime + startOffset;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);

  if (shimmer) {
    const overtone = ctx.createOscillator();
    const overGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.exponentialRampToValueAtTime(volume * 0.28, now + 0.015);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.58);

    overtone.connect(overGain);
    overGain.connect(ctx.destination);
    overtone.start(now);
    overtone.stop(now + duration * 0.65);
  }
}

export function playAlarmPhrase(tone: AlarmTone = 'crystal') {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (tone === 'crystal') {
    // Shimmering crystalline glass-bell arpeggio (Cmaj9)
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1046.5];
    notes.forEach((f, i) => {
      playBellNote(ctx, f, i * 0.22, 1.85, 0.14 - i * 0.01, 'sine', true);
    });
    playBellNote(ctx, 261.63, 0, 2.5, 0.08, 'sine', false);
    return;
  }

  if (tone === 'horizon') {
    // Airy futuristic warm chord swell (Fmaj9) + floating chime ping
    const chord = [174.61, 261.63, 329.63, 392.0, 440.0];
    chord.forEach((f) => {
      playBellNote(ctx, f, 0, 2.8, 0.06, 'sine', false);
    });
    playBellNote(ctx, 698.46, 0.45, 2.1, 0.11, 'sine', true);
    playBellNote(ctx, 880.0, 0.85, 2.2, 0.1, 'sine', true);
    playBellNote(ctx, 1046.5, 1.35, 2.0, 0.085, 'sine', true);
    return;
  }

  if (tone === 'pulse') {
    // Crisp futuristic timer double-triplet chime
    const pulses = [
      { f: 880.0, t: 0.0 },
      { f: 1174.66, t: 0.13 },
      { f: 1318.51, t: 0.26 },
      { f: 880.0, t: 0.62 },
      { f: 1174.66, t: 0.75 },
      { f: 1318.51, t: 0.88 },
    ];
    pulses.forEach((p) => {
      playBellNote(ctx, p.f, p.t, 0.28, 0.14, 'triangle', true);
    });
    return;
  }

  if (tone === 'marimba') {
    // Warm wooden acoustic marimba cadence
    const keys = [392.0, 493.88, 587.33, 783.99, 659.25, 783.99, 987.77];
    keys.forEach((f, i) => {
      playBellNote(ctx, f, i * 0.14, 0.55, 0.15, 'sine', false);
      playBellNote(ctx, f * 3, i * 0.14, 0.1, 0.035, 'triangle', false);
    });
    return;
  }

  if (tone === 'zen') {
    // Deep meditative singing bowl gong
    playBellNote(ctx, 220.0, 0, 3.2, 0.18, 'sine', false);
    playBellNote(ctx, 440.0, 0.02, 2.8, 0.08, 'sine', false);
    playBellNote(ctx, 659.25, 0.08, 2.2, 0.055, 'sine', false);
    playBellNote(ctx, 528.0, 0.9, 2.4, 0.09, 'sine', true);
    return;
  }

  // Celestial cascading celesta melody
  const melody = [
    { f: 440.0, t: 0.0, d: 1.4 },
    { f: 554.37, t: 0.2, d: 1.4 },
    { f: 659.25, t: 0.4, d: 1.6 },
    { f: 880.0, t: 0.65, d: 2.1 },
    { f: 830.61, t: 1.05, d: 1.4 },
    { f: 659.25, t: 1.3, d: 1.9 },
  ];
  melody.forEach((n) => {
    playBellNote(ctx, n.f, n.t, n.d, 0.13, 'sine', true);
  });
  playBellNote(ctx, 220.0, 0, 2.6, 0.075, 'sine', false);
}

export function startAlarmLoop(tone: AlarmTone) {
  stopAlarmLoop();
  playAlarmPhrase(tone);
  loopInterval = window.setInterval(() => {
    playAlarmPhrase(tone);
  }, 3200);
}

export function stopAlarmLoop() {
  if (loopInterval !== null) {
    window.clearInterval(loopInterval);
    loopInterval = null;
  }
}

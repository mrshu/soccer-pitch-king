// All-synthesized WebAudio SFX — zero downloads, short and cheerful.

import { save } from './save.js';

let ctx = null;
let master = null;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = save.muted ? 0 : 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Call from the first user gesture (iOS requires it).
export function unlockAudio() { ensureCtx(); }

export function setMuted(m) {
  save.muted = m;
  if (master) master.gain.value = m ? 0 : 0.9;
}
export function isMuted() { return save.muted; }

function env(gainNode, t0, attack, peak, decay) {
  const g = gainNode.gain;
  g.setValueAtTime(0.0001, t0);
  g.exponentialRampToValueAtTime(peak, t0 + attack);
  g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

function noiseBuffer(seconds = 1) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function playNoise({ dur = 0.2, filterType = 'lowpass', freq = 800, q = 1, peak = 0.5, attack = 0.005, sweepTo = null }) {
  if (!ensureCtx()) return;
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.1);
  const filt = ctx.createBiquadFilter();
  filt.type = filterType;
  filt.frequency.setValueAtTime(freq, t0);
  if (sweepTo) filt.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  filt.Q.value = q;
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  src.connect(filt).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.15);
}

function playTone({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, peak = 0.4, attack = 0.005, t = 0 }) {
  if (!ensureCtx()) return;
  const t0 = ctx.currentTime + t;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + attack + dur + 0.05);
}

export const sfx = {
  tap()   { playTone({ type: 'triangle', f0: 620, f1: 880, dur: 0.07, peak: 0.25 }); },

  kick(power = 1) {
    playNoise({ dur: 0.12, freq: 300 + 500 * power, sweepTo: 120, peak: 0.55 + 0.3 * power });
    playTone({ type: 'sine', f0: 140, f1: 60, dur: 0.12, peak: 0.6 });
  },

  whoosh() {
    playNoise({ dur: 0.45, filterType: 'bandpass', freq: 400, sweepTo: 2400, q: 2, peak: 0.18, attack: 0.08 });
  },

  bounce() {
    playTone({ type: 'sine', f0: 220, f1: 120, dur: 0.08, peak: 0.25 });
  },

  post() {
    playTone({ type: 'square', f0: 660, f1: 640, dur: 0.25, peak: 0.3 });
    playTone({ type: 'sine', f0: 1320, f1: 1250, dur: 0.35, peak: 0.15 });
  },

  defender() { // funny boing
    playTone({ type: 'sawtooth', f0: 300, f1: 90, dur: 0.22, peak: 0.3 });
  },

  saveBall() { // keeper catch thud + squeak
    playNoise({ dur: 0.15, freq: 500, sweepTo: 150, peak: 0.5 });
    playTone({ type: 'triangle', f0: 900, f1: 1400, dur: 0.12, peak: 0.15, t: 0.06 });
  },

  miss() {
    playTone({ type: 'triangle', f0: 320, f1: 180, dur: 0.3, peak: 0.25 });
  },

  cheer(big = false) {
    // Crowd swell: filtered noise, longer/louder for big goals.
    playNoise({ dur: big ? 1.6 : 1.0, filterType: 'bandpass', freq: 900, sweepTo: 1600, q: 0.7, peak: big ? 0.5 : 0.35, attack: 0.15 });
    playNoise({ dur: big ? 1.4 : 0.9, filterType: 'highpass', freq: 3000, peak: 0.12, attack: 0.2 });
  },

  goalJingle(king = false) {
    const base = king
      ? [523, 659, 784, 1047, 1319, 1568]   // C E G C E G — royal fanfare
      : [523, 659, 784, 1047];
    base.forEach((f, i) => playTone({ type: 'square', f0: f, dur: 0.14, peak: 0.16, t: i * 0.09 }));
    if (king) playTone({ type: 'triangle', f0: 2093, dur: 0.5, peak: 0.12, t: base.length * 0.09 });
  },

  unlock() {
    [660, 880, 1320].forEach((f, i) => playTone({ type: 'triangle', f0: f, dur: 0.12, peak: 0.2, t: i * 0.08 }));
  },
};

#!/usr/bin/env node
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(HERE, '../assets/audio');
mkdirSync(OUT_DIR, { recursive: true });

const SR = 44100;
const DURATION = 32.5;
const BPM = 120;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const S16 = BEAT / 4;
const S8 = BEAT / 2;
const S32 = S16 / 2;
const TOTAL = Math.round(SR * DURATION);

const PAD_L = new Float32Array(TOTAL);
const PAD_R = new Float32Array(TOTAL);
const BASS_L = new Float32Array(TOTAL);
const BASS_R = new Float32Array(TOTAL);
const PLUCK_L = new Float32Array(TOTAL);
const PLUCK_R = new Float32Array(TOTAL);
const DRUM_L = new Float32Array(TOTAL);
const DRUM_R = new Float32Array(TOTAL);
const TEXT_L = new Float32Array(TOTAL);
const TEXT_R = new Float32Array(TOTAL);
const KICKS = [];
const TICKS = [];

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

let seed = 0x5eed1234;
function rnd() {
  seed ^= seed << 13; seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5; seed >>>= 0;
  return seed / 4294967296;
}
function noise() {
  return rnd() * 2 - 1;
}

function midiOf(note) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Nota inválida: ${note}`);
  let value = SEMITONES[m[1]];
  if (m[2] === '#') value += 1;
  if (m[2] === 'b') value -= 1;
  return value + (Number(m[3]) + 1) * 12;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function noteName(midi) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function hzOf(note) {
  return 440 * 2 ** ((midiOf(note) - 69) / 12);
}

function panL(p) {
  return Math.cos(((p + 1) * Math.PI) / 4);
}
function panR(p) {
  return Math.sin(((p + 1) * Math.PI) / 4);
}

function blep(t, dt) {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

function adsr(t, dur, a, d, s, r) {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < dur) return s;
  const rt = t - dur;
  if (rt < r) return s * (1 - rt / r);
  return 0;
}

function addSample(buf, idx, value) {
  if (idx >= 0 && idx < TOTAL) buf[idx] += value;
}

function addStereo(bufL, bufR, idx, value, pan) {
  if (idx < 0 || idx >= TOTAL) return;
  bufL[idx] += value * panL(pan);
  bufR[idx] += value * panR(pan);
}

function addSaw(bufL, bufR, t, dur, note, gain, pan, detune, a, d, s, r) {
  const start = Math.round(t * SR);
  const len = Math.round((dur + r) * SR);
  const f = hzOf(note) * 2 ** (detune / 1200);
  let phase = 0;
  let hpIn = 0;
  let hpOut = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const inc = f / SR;
    phase += inc;
    if (phase >= 1) phase -= 1;
    let v = 2 * phase - 1;
    v -= blep(phase, inc);
    const hp = v - hpIn + 0.993 * hpOut;
    hpIn = v;
    hpOut = hp;
    const env = adsr(ti, dur, a, d, s, r);
    addStereo(bufL, bufR, start + i, hp * env * gain, pan);
  }
}

function addSine(bufL, bufR, t, dur, note, gain, pan, a, d, s, r) {
  const start = Math.round(t * SR);
  const len = Math.round((dur + r) * SR);
  const f = hzOf(note);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    phase += f / SR;
    if (phase >= 1) phase -= 1;
    const env = adsr(ti, dur, a, d, s, r);
    addStereo(bufL, bufR, start + i, Math.sin(2 * Math.PI * phase) * env * gain, pan);
  }
}

function addPad(t, dur, notes, gain, opts = {}) {
  const detunes = [-7, 0, 7];
  const pans = [-0.55, 0, 0.55];
  const a = opts.a ?? 0.35;
  const d = opts.d ?? 0.15;
  const s = opts.s ?? 0.8;
  const r = opts.r ?? 0.6;
  for (const note of notes) {
    for (let v = 0; v < 3; v++) {
      addSaw(PAD_L, PAD_R, t, dur, note, gain, pans[v], detunes[v], a, d, s, r);
    }
  }
}

function addBass(t, dur, root, gain, opts = {}) {
  const a = opts.a ?? 0.02;
  const d = opts.d ?? 0.1;
  const s = opts.s ?? 0.85;
  const r = opts.r ?? 0.18;
  addSine(BASS_L, BASS_R, t, dur, root, 0.11 * gain, 0, a, d, s, r);
  addSine(BASS_L, BASS_R, t, dur, noteName(midiOf(root) + 12), 0.028 * gain, 0, a, d, s, r);
  addSaw(BASS_L, BASS_R, t, dur, root, 0.03 * gain, 0, 0, a, d, s, r);
}

function addPluck(t, note, gate, gain, pan, opts = {}) {
  const start = Math.round(t * SR);
  const decay = opts.decay ?? 0.55;
  const ring = opts.ring ?? 0.75;
  const len = Math.round((gate + ring) * SR);
  const f = hzOf(note);
  const ratio = opts.ratio ?? 2;
  const modIndex = opts.modIndex ?? 1.05;
  const attack = opts.attack ?? 0.004;
  let carrier = 0;
  let modulator = 0;
  let lp = 0;
  const lpAlpha = 1 - Math.exp((-2 * Math.PI * 6200) / SR);
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const env = Math.exp(-ti / decay) * Math.min(1, ti / attack);
    const modEnv = Math.exp(-ti / 0.075);
    const mod = Math.sin(2 * Math.PI * modulator) * modIndex * modEnv;
    carrier += f / SR;
    modulator += (f * ratio) / SR;
    let v = Math.sin(2 * Math.PI * carrier + mod);
    v += Math.sin(2 * Math.PI * f * 3 * ti) * 0.07 * Math.exp(-ti / 0.03);
    lp += lpAlpha * (v - lp);
    addStereo(PLUCK_L, PLUCK_R, start + i, lp * env * gain, pan);
  }
}

function addPluckWithShimmer(t, note, gate, gain, pan, opts = {}) {
  addPluck(t, note, gate, gain, pan, opts);
  const upper = noteName(midiOf(note) + 12);
  addPluck(t + 0.008, upper, gate, gain * 0.16, -pan, {
    decay: (opts.decay ?? 0.55) * 0.55,
    ring: (opts.ring ?? 0.75) * 0.6,
    ratio: 2,
    modIndex: 0.7,
  });
}

function playPhrase(start, spec, gain, pan) {
  let t = start;
  for (const [note, beats] of spec) {
    const dur = beats * BEAT;
    if (note) addPluckWithShimmer(t, note, dur * 0.95, gain, pan);
    t += dur;
  }
}

function kick(t, gain = 0.18) {
  KICKS.push(t);
  const start = Math.round(t * SR);
  const len = Math.round(0.45 * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const f = 44 + 95 * Math.exp(-ti * 34);
    phase += f / SR;
    let v = Math.sin(2 * Math.PI * phase) * Math.exp(-ti / 0.17);
    if (ti < 0.009) v += Math.sin(2 * Math.PI * 1500 * ti) * 0.1 * (1 - ti / 0.009);
    addSample(DRUM_L, start + i, v * gain * 0.707);
    addSample(DRUM_R, start + i, v * gain * 0.707);
  }
}

function clap(t, gain = 0.05) {
  const start = Math.round(t * SR);
  const len = Math.round(0.24 * SR);
  let hp = 0;
  let prev = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const white = noise();
    hp = 0.9 * (hp + white - prev);
    prev = white;
    lp += 0.34 * (hp - lp);
    const burst = ti < 0.012 ? 1 : ti < 0.024 ? 0.6 : ti < 0.038 ? 0.4 : 0;
    const env = (burst + 0.35 * Math.exp(-ti / 0.11)) * Math.exp(-ti / 0.15);
    const body = Math.sin(2 * Math.PI * 185 * ti) * 0.18 * Math.exp(-ti / 0.06);
    const v = lp * env + body;
    addStereo(DRUM_L, DRUM_R, start + i, v * gain, 0.05);
  }
}

function hat(t, gain = 0.014) {
  const start = Math.round(t * SR);
  const len = Math.round(0.07 * SR);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const white = noise();
    hp = 0.965 * (hp + white - prev);
    prev = white;
    const v = hp * Math.exp(-ti / 0.03);
    addStereo(DRUM_L, DRUM_R, start + i, v * gain, 0.3);
  }
}

function shaker(t, gain = 0.012) {
  const start = Math.round(t * SR);
  const len = Math.round(0.1 * SR);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const white = noise();
    hp = 0.955 * (hp + white - prev);
    prev = white;
    const env = (1 - Math.exp(-ti / 0.012)) * Math.exp(-ti / 0.055);
    const v = hp * env;
    addStereo(DRUM_L, DRUM_R, start + i, v * gain, -0.25);
  }
}

function tom(t, note, gain = 0.09) {
  const start = Math.round(t * SR);
  const len = Math.round(0.35 * SR);
  const f0 = hzOf(note);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const f = f0 * (1.5 - 0.5 * Math.min(1, ti / 0.14));
    phase += f / SR;
    const v = Math.sin(2 * Math.PI * phase) * Math.exp(-ti / 0.16);
    addStereo(DRUM_L, DRUM_R, start + i, v * gain, 0.05);
  }
}

function click(t, gain = 0.014, pan = 0) {
  TICKS.push(t);
  const start = Math.round(t * SR);
  const len = Math.round(0.04 * SR);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const white = noise();
    hp = 0.85 * (hp + white - prev);
    prev = white;
    const v = hp * Math.exp(-ti / 0.012) + Math.sin(2 * Math.PI * 1900 * ti) * 0.2 * Math.exp(-ti / 0.008);
    addStereo(DRUM_L, DRUM_R, start + i, v * gain, pan);
  }
}

function fill(t0, t1, gain) {
  const steps = Math.max(1, Math.round((t1 - t0) / S32));
  for (let i = 0; i < steps; i++) {
    const p = i / steps;
    clap(t0 + i * S32, gain * (0.4 + 0.9 * p));
  }
}

function swell(t, dur, gain) {
  const start = Math.round(t * SR);
  const len = Math.round(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const cutoff = 350 * 8 ** p;
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
    lp += alpha * (noise() - lp);
    const env = p ** 2.2;
    const v = lp * env;
    addStereo(TEXT_L, TEXT_R, start + i, v * gain, 0);
  }
}

function air(t, dur, gain) {
  const start = Math.round(t * SR);
  const len = Math.round(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const cutoff = 180 + 1400 * p;
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
    lp += alpha * (noise() - lp);
    const env = Math.min(1, p * 1.8) * (1 - p) ** 0.8;
    addStereo(TEXT_L, TEXT_R, start + i, lp * env * gain, 0);
  }
}

function groove(start, end, opts) {
  for (let b = start; b < end - 0.01; b += BAR) {
    const barEnd = Math.min(b + BAR, end);
    kick(b, opts.kick);
    if (b + BEAT * 2 < barEnd - 0.01) {
      kick(b + BEAT * 2, opts.kick * 0.85);
      clap(b + BEAT * 2, opts.clap);
    }
    if (opts.extra && b + BEAT * 3 < barEnd - 0.01) kick(b + BEAT * 3, opts.kick * 0.55);
    for (let t = b + S8; t < barEnd - 0.01; t += S8) hat(t, opts.hat);
    if (opts.shaker) {
      for (let t = b; t < barEnd - 0.01; t += S16) shaker(t, opts.shaker);
    }
    if (opts.tom && b + BEAT * 2.5 < barEnd - 0.01) tom(b + BEAT * 2.5, 'A2', 0.07);
  }
}

const CHORDS = [
  { t: 0.0, d: 4.0, root: 'D2', fifth: 'A2', minor: true, notes: ['D3', 'F3', 'A3'] },
  { t: 4.0, d: 4.0, root: 'Bb1', fifth: 'F2', minor: false, notes: ['D3', 'F3', 'Bb3'] },
  { t: 8.0, d: 4.0, root: 'F2', fifth: 'C3', minor: false, notes: ['C3', 'F3', 'A3'] },
  { t: 12.0, d: 4.0, root: 'C2', fifth: 'G2', minor: false, notes: ['C3', 'E3', 'G3'] },
  { t: 16.0, d: 4.0, root: 'D2', fifth: 'A2', minor: true, notes: ['D3', 'F3', 'A3'] },
  { t: 20.0, d: 4.0, root: 'Bb1', fifth: 'F2', minor: false, notes: ['D3', 'F3', 'Bb3'] },
  { t: 24.0, d: 2.0, root: 'G1', fifth: 'D2', minor: true, notes: ['D3', 'G3', 'Bb3'] },
  { t: 26.0, d: 2.0, root: 'C2', fifth: 'G2', minor: false, notes: ['C3', 'E3', 'G3'] },
  { t: 28.0, d: 4.5, root: 'F2', fifth: 'C3', minor: false, notes: ['C3', 'F3', 'A3'], pad: { a: 0.18, r: 2.0, gain: 0.027 } },
];

for (const chord of CHORDS) {
  const padOpts = chord.pad ?? {};
  addPad(chord.t, chord.d, chord.notes, padOpts.gain ?? 0.028, padOpts);
  let pulse = 0;
  for (let t = chord.t; t < chord.t + chord.d - 0.01; t += 1.0, pulse++) {
    const note = pulse % 2 === 0 ? chord.root : chord.fifth;
    const dur = Math.min(0.9, chord.t + chord.d - t - 0.02);
    if (dur > 0.05) addBass(t, dur, note, pulse % 2 === 0 ? 1 : 0.85, { a: 0.02, d: 0.08, s: 0.8, r: 0.16 });
  }
}

function addArp(start, end, chord, step, gain) {
  const base = midiOf(chord.root) + 24;
  const pattern = chord.minor ? [0, 7, 12, 7, 3, 7, 12, 7] : [0, 7, 12, 7, 4, 7, 12, 7];
  let i = 0;
  for (let t = start; t < end - 0.01; t += step, i++) {
    const note = noteName(base + pattern[i % pattern.length]);
    addPluck(t, note, step * 0.9, gain, i % 2 ? 0.35 : -0.35, { decay: 0.22, ring: 0.3, modIndex: 0.55 });
  }
}

for (const chord of CHORDS) {
  if (chord.t >= 8.0 && chord.t < 28.0) addArp(chord.t, chord.t + chord.d, chord, S8, 0.01);
}

const THEME_BARS = [
  [['A4', 2], ['D5', 1], ['F5', 1]],
  [['D5', 1], ['E5', 1], ['C5', 1], ['A4', 1]],
  [['Bb4', 2], ['D5', 1], ['F5', 1]],
  [['F5', 1], ['G5', 1], ['D5', 2]],
  [['C5', 2], ['F5', 1], ['A5', 1]],
  [['F5', 1], ['G5', 1], ['E5', 2]],
  [['E5', 2], ['G5', 1], ['C6', 1]],
  [['C6', 1], ['B5', 1], ['G5', 1], ['A4', 1]],
];
const THEME_A = THEME_BARS.slice(0, 4).flat();
const THEME = THEME_BARS.flat();

const CODA = [
  ['D5', 2], ['G5', 1], ['Bb5', 1],
  ['C6', 2], ['G5', 1], ['E5', 1],
  ['F5', 2], ['A5', 1], ['C6', 1],
  ['A5', 1.5], ['G5', 0.5], ['F5', 2],
];

function playTheme(start, spec, gain, pan, opts = {}) {
  let t = start;
  for (const [note, beats] of spec) {
    const dur = beats * BEAT;
    addPluck(t, note, dur * 0.92, gain, pan, { decay: opts.decay ?? 0.7, ring: opts.ring ?? 1.0, modIndex: 0.9, ratio: 2, attack: 0.005 });
    if (opts.shimmer) {
      addPluck(t + 0.008, noteName(midiOf(note) + 12), dur * 0.92, gain * 0.06, -pan, { decay: 0.32, ring: 0.4, modIndex: 0.5 });
    }
    if (opts.octave) {
      addPluck(t, noteName(midiOf(note) - 12), dur * 0.92, gain * 0.12, -pan, { decay: 0.8, ring: 1.0, modIndex: 0.6 });
    }
    t += dur;
  }
}

playTheme(0.0, THEME, 0.1, 0.04, { shimmer: true });
playTheme(16.0, THEME_A, 0.1, 0.04, { shimmer: true, octave: true });
playTheme(24.0, CODA, 0.1, 0.04, { shimmer: true, octave: true });

air(0.0, 8.0, 0.02);
swell(3.0, 1.0, 0.032);
swell(15.0, 1.0, 0.028);
swell(23.0, 1.0, 0.032);
swell(27.0, 1.0, 0.04);

function crash(t, gain = 0.03) {
  const start = Math.round(t * SR);
  const len = Math.round(0.8 * SR);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const ti = i / SR;
    const white = noise();
    hp = 0.94 * (hp + white - prev);
    prev = white;
    const env = Math.exp(-ti / 0.3);
    addStereo(DRUM_L, DRUM_R, start + i, hp * env * gain, 0);
  }
}

groove(4.0, 28.0, { kick: 0.15, clap: 0.04, hat: 0.012 });
for (let t = 16.0; t < 28.0 - 0.01; t += S16) shaker(t, 0.007);
fill(27.0, 28.0, 0.03);
tom(27.0, 'G2', 0.06);
tom(27.25, 'F2', 0.065);
tom(27.5, 'E2', 0.07);
tom(27.75, 'D2', 0.075);

crash(4.0, 0.02);
crash(16.0, 0.026);
crash(24.0, 0.03);
crash(28.0, 0.035);
kick(28.0, 0.13);
tom(28.0, 'F2', 0.08);
kick(30.0, 0.07);

function biquadCoeffs(cutoff, q) {
  const w0 = (2 * Math.PI * Math.min(cutoff, SR * 0.45)) / SR;
  const cosw = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = (1 - cosw) / 2;
  const b1 = 1 - cosw;
  const b2 = (1 - cosw) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw;
  const a2 = 1 - alpha;
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function applyLowpass(bufL, bufR, coeffs) {
  let x1L = 0;
  let x2L = 0;
  let y1L = 0;
  let y2L = 0;
  let x1R = 0;
  let x2R = 0;
  let y1R = 0;
  let y2R = 0;
  for (let i = 0; i < TOTAL; i++) {
    const xL = bufL[i];
    const yL = coeffs[0] * xL + coeffs[1] * x1L + coeffs[2] * x2L - coeffs[3] * y1L - coeffs[4] * y2L;
    x2L = x1L; x1L = xL; y2L = y1L; y1L = yL; bufL[i] = yL;
    const xR = bufR[i];
    const yR = coeffs[0] * xR + coeffs[1] * x1R + coeffs[2] * x2R - coeffs[3] * y1R - coeffs[4] * y2R;
    x2R = x1R; x1R = xR; y2R = y1R; y1R = yR; bufR[i] = yR;
  }
}

const PAD_CUTOFF = [
  [0.0, 500], [4.0, 1200], [8.0, 1600], [12.0, 1700], [16.0, 1500],
  [20.0, 1700], [24.0, 2200], [28.0, 1800], [32.5, 1000],
];

function cutoffAt(t) {
  for (let i = 0; i < PAD_CUTOFF.length - 1; i++) {
    const [t0, c0] = PAD_CUTOFF[i];
    const [t1, c1] = PAD_CUTOFF[i + 1];
    if (t >= t0 && t <= t1) {
      const p = (t - t0) / (t1 - t0);
      return c0 + (c1 - c0) * p;
    }
  }
  return PAD_CUTOFF[PAD_CUTOFF.length - 1][1];
}

{
  let x1L = 0, x2L = 0, y1L = 0, y2L = 0;
  let x1R = 0, x2R = 0, y1R = 0, y2R = 0;
  let c = biquadCoeffs(cutoffAt(0), 0.7);
  for (let i = 0; i < TOTAL; i++) {
    if (i % 64 === 0) c = biquadCoeffs(cutoffAt(i / SR), 0.7);
    const xL = PAD_L[i];
    const yL = c[0] * xL + c[1] * x1L + c[2] * x2L - c[3] * y1L - c[4] * y2L;
    x2L = x1L; x1L = xL; y2L = y1L; y1L = yL; PAD_L[i] = yL;
    const xR = PAD_R[i];
    const yR = c[0] * xR + c[1] * x1R + c[2] * x2R - c[3] * y1R - c[4] * y2R;
    x2R = x1R; x1R = xR; y2R = y1R; y1R = yR; PAD_R[i] = yR;
  }
}

applyLowpass(BASS_L, BASS_R, biquadCoeffs(380, 0.7));

const SIDECHAIN = new Float32Array(TOTAL).fill(1);
for (const t of KICKS) {
  const start = Math.round(t * SR);
  const atk = Math.round(0.008 * SR);
  const hold = Math.round(0.015 * SR);
  const rel = Math.round(0.22 * SR);
  for (let i = 0; i < atk + hold + rel; i++) {
    const idx = start + i;
    if (idx >= TOTAL) break;
    let g;
    if (i < atk) g = 1 - 0.16 * (i / atk);
    else if (i < atk + hold) g = 0.84;
    else g = 1 - 0.16 * (1 - (i - atk - hold) / rel);
    if (g < SIDECHAIN[idx]) SIDECHAIN[idx] = g;
  }
}
for (let i = 0; i < TOTAL; i++) {
  PAD_L[i] *= SIDECHAIN[i];
  PAD_R[i] *= SIDECHAIN[i];
}

{
  const d = Math.round(0.375 * SR);
  const bufL = new Float32Array(d);
  const bufR = new Float32Array(d);
  let idx = 0;
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < TOTAL; i++) {
    const outL = bufL[idx];
    const outR = bufR[idx];
    lpL += 0.5 * (outL - lpL);
    lpR += 0.5 * (outR - lpR);
    bufL[idx] = PLUCK_L[i] + lpR * 0.26;
    bufR[idx] = PLUCK_R[i] + lpL * 0.26;
    PLUCK_L[i] += lpL * 0.12;
    PLUCK_R[i] += lpR * 0.12;
    idx++;
    if (idx >= d) idx = 0;
  }
}

const SEND = new Float32Array(TOTAL);
const PAD_MIX = 1.05;
const BASS_MIX = 0.85;
const PLUCK_MIX = 0.95;
const DRUM_MIX = 1.0;
const TEXT_MIX = 1.2;
for (let i = 0; i < TOTAL; i++) {
  const pad = (PAD_L[i] + PAD_R[i]) * 0.5 * PAD_MIX;
  const pluck = (PLUCK_L[i] + PLUCK_R[i]) * 0.5 * PLUCK_MIX;
  const text = (TEXT_L[i] + TEXT_R[i]) * 0.5 * TEXT_MIX;
  SEND[i] = pad * 0.34 + pluck * 0.42 + text * 0.18;
}

class Comb {
  constructor(size) {
    this.buf = new Float32Array(size);
    this.index = 0;
    this.store = 0;
  }
  process(input, feedback, damp) {
    const output = this.buf[this.index];
    this.store = output * (1 - damp) + this.store * damp;
    this.buf[this.index] = input + this.store * feedback;
    this.index++;
    if (this.index >= this.buf.length) this.index = 0;
    return output;
  }
}

class Allpass {
  constructor(size) {
    this.buf = new Float32Array(size);
    this.index = 0;
  }
  process(input, feedback) {
    const buffered = this.buf[this.index];
    const output = -input + buffered;
    this.buf[this.index] = input + buffered * feedback;
    this.index++;
    if (this.index >= this.buf.length) this.index = 0;
    return output;
  }
}

const MIX_L = new Float32Array(TOTAL);
const MIX_R = new Float32Array(TOTAL);
const REV_L = new Float32Array(TOTAL);
const REV_R = new Float32Array(TOTAL);
for (let i = 0; i < TOTAL; i++) {
  MIX_L[i] = PAD_L[i] * PAD_MIX + BASS_L[i] * BASS_MIX + PLUCK_L[i] * PLUCK_MIX + DRUM_L[i] * DRUM_MIX + TEXT_L[i] * TEXT_MIX;
  MIX_R[i] = PAD_R[i] * PAD_MIX + BASS_R[i] * BASS_MIX + PLUCK_R[i] * PLUCK_MIX + DRUM_R[i] * DRUM_MIX + TEXT_R[i] * TEXT_MIX;
}

{
  const combTunings = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const allpassTunings = [556, 441, 341, 225];
  const spread = 23;
  const combsL = combTunings.map((n) => new Comb(n));
  const combsR = combTunings.map((n) => new Comb(n + spread));
  const apsL = allpassTunings.map((n) => new Allpass(n));
  const apsR = allpassTunings.map((n) => new Allpass(n + spread));
  const preDelay = Math.round(0.02 * SR);
  let hpLIn = 0, hpLOut = 0, hpRIn = 0, hpROut = 0;
  let lpL = 0, lpR = 0;
  for (let i = 0; i < TOTAL; i++) {
    const input = i >= preDelay ? SEND[i - preDelay] * 0.5 : 0;
    let sumL = 0;
    let sumR = 0;
    for (let j = 0; j < combsL.length; j++) {
      sumL += combsL[j].process(input, 0.78, 0.3);
      sumR += combsR[j].process(input, 0.78, 0.3);
    }
    for (let j = 0; j < apsL.length; j++) {
      sumL = apsL[j].process(sumL, 0.5);
      sumR = apsR[j].process(sumR, 0.5);
    }
    lpL += 0.62 * (sumL - lpL);
    lpR += 0.62 * (sumR - lpR);
    const hpL = lpL - hpLIn + 0.985 * hpLOut;
    hpLIn = lpL;
    hpLOut = hpL;
    const hpR = lpR - hpRIn + 0.985 * hpROut;
    hpRIn = lpR;
    hpROut = hpR;
    REV_L[i] = hpL * 0.34;
    REV_R[i] = hpR * 0.34;
  }
  const revTrim = rms(REV_L) / rms(REV_R);
  for (let i = 0; i < TOTAL; i++) {
    MIX_L[i] += REV_L[i];
    MIX_R[i] += REV_R[i] * revTrim;
  }
}

{
  let hpLIn = 0, hpLOut = 0, hpRIn = 0, hpROut = 0;
  const fadeIn = Math.round(0.12 * SR);
  const fadeOut = Math.round(31.8 * SR);
  for (let i = 0; i < TOTAL; i++) {
    let l = MIX_L[i];
    let r = MIX_R[i];
    const hL = l - hpLIn + 0.997 * hpLOut;
    hpLIn = l;
    hpLOut = hL;
    l = hL;
    const hR = r - hpRIn + 0.997 * hpROut;
    hpRIn = r;
    hpROut = hR;
    r = hR;
    let gain = 1;
    if (i < fadeIn) gain *= i / fadeIn;
    if (i > fadeOut) gain *= Math.max(0, 1 - (i - fadeOut) / (TOTAL - fadeOut)) ** 1.25;
    MIX_L[i] = l * gain;
    MIX_R[i] = r * gain;
  }
}

function rms(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

function peakOf(buf) {
  let p = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > p) p = a;
  }
  return p;
}

let peak = Math.max(peakOf(MIX_L), peakOf(MIX_R));
if (peak > 0) {
  const scale = 0.85 / peak;
  for (let i = 0; i < TOTAL; i++) {
    MIX_L[i] *= scale;
    MIX_R[i] *= scale;
  }
}

function writeWav(path) {
  const dataBytes = TOTAL * 4;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataBytes, 40);
  let offset = 44;
  for (let i = 0; i < TOTAL; i++) {
    const ditherL = (rnd() - rnd()) / 32768;
    const ditherR = (rnd() - rnd()) / 32768;
    const l = Math.max(-1, Math.min(1, MIX_L[i] + ditherL));
    const r = Math.max(-1, Math.min(1, MIX_R[i] + ditherR));
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    offset += 2;
    buffer.writeInt16LE(Math.round(r * 32767), offset);
    offset += 2;
  }
  writeFileSync(path, buffer);
}

const rawPath = resolve(OUT_DIR, 'hero-theme-raw.wav');
writeWav(rawPath);
console.log(`raw: ${rawPath}`);
console.log(`stems rms pad ${rms(PAD_L).toFixed(4)} bass ${rms(BASS_L).toFixed(4)} pluck ${rms(PLUCK_L).toFixed(4)} drum ${rms(DRUM_L).toFixed(4)} text ${rms(TEXT_L).toFixed(4)}`);
console.log(`mix peak ${peakOf(MIX_L).toFixed(3)} rms ${rms(MIX_L).toFixed(4)}`);
const lr = (l, r) => (20 * Math.log10(rms(r) / rms(l))).toFixed(2);
console.log(`balance pad ${lr(PAD_L, PAD_R)} bass ${lr(BASS_L, BASS_R)} pluck ${lr(PLUCK_L, PLUCK_R)} drum ${lr(DRUM_L, DRUM_R)} text ${lr(TEXT_L, TEXT_R)} mix ${lr(MIX_L, MIX_R)}`);

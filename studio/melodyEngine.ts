// Browser-side pitch detection, MIDI note editing, vocal pitch shifting, and chord/beat guide synthesis.

export type MelodyNote = {
  id: string;
  start: number; // seconds relative to clip start
  duration: number; // seconds
  midi: number; // editable target MIDI note (integer)
  origMidi: number; // detected original MIDI note (-1 if manually added)
  origStart: number;
  origDuration: number;
};

export type GrooveStyle = "ballad" | "halftime" | "rock" | "chords" | "none";
export type MixMode = "tuned" | "midi" | "voice";

export type KeyInfo = {
  root: number; // 0=C .. 11=B
  minor: boolean;
  label: string; // e.g. "C minor"
};

export type ChordChoice = {
  label: string; // e.g. "Cm", "Ab", "Gm7"
  root: number; // 0..11
  intervals: number[]; // semitones above root
};

export type ProgressionChoice = {
  id: string;
  name: string;
  chords: ChordChoice[];
  score: number;
};

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];

export function midiToName(midi: number): string {
  const m = Math.round(midi);
  const name = NOTE_NAMES[((m % 12) + 12) % 12];
  const oct = Math.floor(m / 12) - 1;
  return `${name}${oct}`;
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function scalePitchClasses(root: number, minor: boolean): number[] {
  const intervals = minor ? MINOR_SCALE : MAJOR_SCALE;
  return intervals.map((i) => (root + i) % 12);
}

export function snapMidiToKey(midi: number, root: number, minor: boolean): number {
  const scale = scalePitchClasses(root, minor);
  const pc = ((midi % 12) + 12) % 12;
  if (scale.includes(pc)) return midi;
  // Find nearest scale tone (tie-break downward for natural vocal gravity)
  for (let d = 1; d <= 6; d++) {
    if (scale.includes(((pc - d) % 12 + 12) % 12)) return midi - d;
    if (scale.includes((pc + d) % 12)) return midi + d;
  }
  return midi;
}

export function keyOptions(): KeyInfo[] {
  const out: KeyInfo[] = [];
  for (let r = 0; r < 12; r++) {
    out.push({ root: r, minor: true, label: `${NOTE_NAMES[r]} minor` });
    out.push({ root: r, minor: false, label: `${NOTE_NAMES[r]} major` });
  }
  return out;
}

export function diatonicChords(root: number, minor: boolean): ChordChoice[] {
  if (minor) {
    return [
      { label: `${NOTE_NAMES[root]}m`, root, intervals: [0, 3, 7] },
      { label: `${NOTE_NAMES[root]}m7`, root, intervals: [0, 3, 7, 10] },
      { label: `${NOTE_NAMES[(root + 3) % 12]}`, root: (root + 3) % 12, intervals: [0, 4, 7] },
      { label: `${NOTE_NAMES[(root + 5) % 12]}m`, root: (root + 5) % 12, intervals: [0, 3, 7] },
      { label: `${NOTE_NAMES[(root + 5) % 12]}m7`, root: (root + 5) % 12, intervals: [0, 3, 7, 10] },
      { label: `${NOTE_NAMES[(root + 7) % 12]}m7`, root: (root + 7) % 12, intervals: [0, 3, 7, 10] },
      { label: `${NOTE_NAMES[(root + 7) % 12]}7`, root: (root + 7) % 12, intervals: [0, 4, 7, 10] },
      { label: `${NOTE_NAMES[(root + 8) % 12]}`, root: (root + 8) % 12, intervals: [0, 4, 7] },
      { label: `${NOTE_NAMES[(root + 10) % 12]}`, root: (root + 10) % 12, intervals: [0, 4, 7] },
    ];
  }
  return [
    { label: `${NOTE_NAMES[root]}`, root, intervals: [0, 4, 7] },
    { label: `${NOTE_NAMES[(root + 2) % 12]}m`, root: (root + 2) % 12, intervals: [0, 3, 7] },
    { label: `${NOTE_NAMES[(root + 4) % 12]}m`, root: (root + 4) % 12, intervals: [0, 3, 7] },
    { label: `${NOTE_NAMES[(root + 5) % 12]}`, root: (root + 5) % 12, intervals: [0, 4, 7] },
    { label: `${NOTE_NAMES[(root + 7) % 12]}`, root: (root + 7) % 12, intervals: [0, 4, 7] },
    { label: `${NOTE_NAMES[(root + 7) % 12]}7`, root: (root + 7) % 12, intervals: [0, 4, 7, 10] },
    { label: `${NOTE_NAMES[(root + 9) % 12]}m`, root: (root + 9) % 12, intervals: [0, 3, 7] },
    { label: `${NOTE_NAMES[(root + 10) % 12]}`, root: (root + 10) % 12, intervals: [0, 4, 7] },
  ];
}

function makeChord(keyRoot: number, offset: number, qual: "m" | "m7" | "maj" | "7"): ChordChoice {
  const r = (keyRoot + offset + 12) % 12;
  if (qual === "m") return { label: `${NOTE_NAMES[r]}m`, root: r, intervals: [0, 3, 7] };
  if (qual === "m7") return { label: `${NOTE_NAMES[r]}m7`, root: r, intervals: [0, 3, 7, 10] };
  if (qual === "7") return { label: `${NOTE_NAMES[r]}7`, root: r, intervals: [0, 4, 7, 10] };
  return { label: `${NOTE_NAMES[r]}`, root: r, intervals: [0, 4, 7] };
}

type ProgTemplate = {
  id: string;
  name: string;
  slots: [number, "m" | "m7" | "maj" | "7"][];
};

const MINOR_PROGRESSIONS: ProgTemplate[] = [
  { id: "m-dark-blues", name: "Dark Blues", slots: [[0, "m"], [8, "maj"], [7, "m7"], [0, "m"]] },
  { id: "m-classic", name: "Classic Minor", slots: [[0, "m"], [5, "m"], [7, "m7"], [0, "m"]] },
  { id: "m-outlaw", name: "Outlaw Walkdown", slots: [[0, "m"], [10, "maj"], [8, "maj"], [7, "7"]] },
  { id: "m-epic", name: "Rock Anthem", slots: [[0, "m"], [8, "maj"], [3, "maj"], [10, "maj"]] },
  { id: "m-moody", name: "Moody Ballad", slots: [[0, "m"], [10, "maj"], [8, "maj"], [10, "maj"]] },
  { id: "m-soul", name: "Slow Soul", slots: [[0, "m"], [5, "m"], [8, "maj"], [7, "7"]] },
  { id: "m-blues-turn", name: "Minor Blues", slots: [[0, "m7"], [5, "m7"], [0, "m7"], [7, "7"]] },
  { id: "m-folk", name: "Melancholy", slots: [[0, "m"], [3, "maj"], [10, "maj"], [5, "m"]] },
  { id: "m-lift", name: "Lifting Chorus", slots: [[8, "maj"], [10, "maj"], [0, "m"], [0, "m"]] },
  { id: "m-grunge", name: "Dark Grunge", slots: [[0, "m"], [3, "maj"], [8, "maj"], [7, "7"]] },
];

const MAJOR_PROGRESSIONS: ProgTemplate[] = [
  { id: "M-pop", name: "Pop / Rock", slots: [[0, "maj"], [7, "maj"], [9, "m"], [5, "maj"]] },
  { id: "M-country", name: "Classic Country", slots: [[0, "maj"], [5, "maj"], [7, "maj"], [0, "maj"]] },
  { id: "M-southern", name: "Southern Rock", slots: [[0, "maj"], [10, "maj"], [5, "maj"], [0, "maj"]] },
  { id: "M-ballad", name: "50s Ballad", slots: [[0, "maj"], [9, "m"], [5, "maj"], [7, "maj"]] },
  { id: "M-emotional", name: "Emotional", slots: [[9, "m"], [5, "maj"], [0, "maj"], [7, "maj"]] },
  { id: "M-soul", name: "Soul / Folk", slots: [[0, "maj"], [7, "maj"], [5, "maj"], [0, "maj"]] },
  { id: "M-anthem", name: "Big Chorus", slots: [[0, "maj"], [5, "maj"], [9, "m"], [7, "maj"]] },
  { id: "M-blues", name: "Major Blues", slots: [[0, "maj"], [5, "maj"], [0, "maj"], [7, "7"]] },
  { id: "M-acoustic", name: "Warm Acoustic", slots: [[0, "maj"], [4, "m"], [5, "maj"], [7, "maj"]] },
  { id: "M-indie", name: "Indie Drive", slots: [[0, "maj"], [2, "m"], [5, "maj"], [7, "maj"]] },
];

export function rankProgressions(
  notes: MelodyNote[],
  key: KeyInfo,
  clipDur: number,
  topN = 5,
): ProgressionChoice[] {
  const templates = key.minor ? MINOR_PROGRESSIONS : MAJOR_PROGRESSIONS;
  const startOffset = notes.length ? Math.min(...notes.map((n) => n.start)) : 0;
  const activeDur = Math.max(1, clipDur - startOffset);
  const slotDur = activeDur / 4;

  // Build per-slot pitch-class weights from melody notes
  const slotPcs = [0, 1, 2, 3].map((s) => {
    const t0 = startOffset + s * slotDur;
    const t1 = t0 + slotDur;
    const pcs = new Float32Array(12);
    for (const n of notes) {
      const ov = Math.min(n.start + n.duration, t1) - Math.max(n.start, t0);
      if (ov > 0) pcs[((n.midi % 12) + 12) % 12] += ov;
    }
    return pcs;
  });

  const scored: ProgressionChoice[] = templates.map((tpl) => {
    const chords = tpl.slots.map(([off, qual]) => makeChord(key.root, off, qual));
    let score = 0;
    for (let s = 0; s < 4; s++) {
      const ch = chords[s];
      const pcs = slotPcs[s];
      const tones = new Set(ch.intervals.map((iv) => (ch.root + iv) % 12));
      const norm = 3 / ch.intervals.length;
      for (let pc = 0; pc < 12; pc++) {
        if (pcs[pc] <= 0) continue;
        if (pc === ch.root) score += pcs[pc] * 2.6 * norm;
        else if (tones.has(pc)) score += pcs[pc] * 2.0 * norm;
        else score -= pcs[pc] * 0.45;
      }
    }
    return { id: tpl.id, name: tpl.name, chords, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topN);
}

// Extract mono Float32Array slice from AudioBuffer
export function getMonoSlice(buf: AudioBuffer, startSec: number, endSec: number): Float32Array {
  const sr = buf.sampleRate;
  const s0 = Math.max(0, Math.floor(startSec * sr));
  const s1 = Math.min(buf.length, Math.round(endSec * sr));
  const len = Math.max(0, s1 - s0);
  const out = new Float32Array(len);
  const ch = Math.min(buf.numberOfChannels, 2);
  for (let c = 0; c < ch; c++) {
    const data = buf.getChannelData(c);
    const scale = 1 / ch;
    for (let i = 0; i < len; i++) out[i] += data[s0 + i] * scale;
  }
  return out;
}

// Fast YIN fundamental frequency detector for a single mono frame
function yinPitch(frame: Float32Array, sr: number, fMin = 70, fMax = 660): number {
  const maxLag = Math.min(Math.floor(frame.length / 2), Math.floor(sr / fMin));
  const minLag = Math.max(2, Math.floor(sr / fMax));
  if (maxLag <= minLag) return 0;

  const diff = new Float32Array(maxLag);
  for (let tau = 1; tau < maxLag; tau++) {
    let sum = 0;
    for (let i = 0; i < maxLag; i++) {
      const d = frame[i] - frame[i + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }

  const cmnd = new Float32Array(maxLag);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau < maxLag; tau++) {
    running += diff[tau];
    cmnd[tau] = running > 1e-12 ? (diff[tau] * tau) / running : 1;
  }

  const threshold = 0.18;
  let tau = -1;
  for (let t = minLag; t < maxLag - 1; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 < maxLag - 1 && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    // Fallback to global minimum if clearly periodic (<0.30)
    let best = 0.30;
    for (let t = minLag; t < maxLag - 1; t++) {
      if (cmnd[t] < best) {
        best = cmnd[t];
        tau = t;
      }
    }
  }
  if (tau <= 0) return 0;

  // Parabolic interpolation around tau
  const a = cmnd[tau - 1];
  const b = cmnd[tau];
  const c = cmnd[tau + 1];
  const denom = 2 * (2 * b - a - c);
  const refined = Math.abs(denom) > 1e-9 ? tau + (a - c) / denom : tau;
  return sr / refined;
}

export function extractNotes(
  buf: AudioBuffer,
  startSec: number,
  endSec: number,
): MelodyNote[] {
  const mono = getMonoSlice(buf, startSec, endSec);
  const sr = buf.sampleRate;
  if (mono.length < sr * 0.15) return [];

  // Downsample to ~16 kHz for super fast YIN in the browser (<40ms for 15s audio!)
  const dec = Math.max(1, Math.floor(sr / 16000));
  const dsSr = sr / dec;
  const dsLen = Math.floor(mono.length / dec);
  const ds = new Float32Array(dsLen);
  for (let i = 0; i < dsLen; i++) {
    let acc = 0;
    for (let k = 0; k < dec; k++) acc += mono[i * dec + k];
    ds[i] = acc / dec;
  }

  const hopSec = 0.02;
  const hop = Math.max(1, Math.round(dsSr * hopSec));
  const win = Math.round(dsSr * 0.055);
  const nFrames = Math.max(0, Math.floor((dsLen - win) / hop));
  if (nFrames === 0) return [];

  const rmsArr = new Float32Array(nFrames);
  let maxRms = 0;
  for (let f = 0; f < nFrames; f++) {
    const off = f * hop;
    let sum = 0;
    for (let i = 0; i < win; i++) sum += ds[off + i] * ds[off + i];
    const r = Math.sqrt(sum / win);
    rmsArr[f] = r;
    if (r > maxRms) maxRms = r;
  }
  const rmsGate = Math.max(0.012, maxRms * 0.12);

  const rawMidi = new Float32Array(nFrames);
  const frameBuf = new Float32Array(win);
  for (let f = 0; f < nFrames; f++) {
    if (rmsArr[f] < rmsGate) {
      rawMidi[f] = 0;
      continue;
    }
    const off = f * hop;
    for (let i = 0; i < win; i++) frameBuf[i] = ds[off + i];
    const hz = yinPitch(frameBuf, dsSr, 70, 660);
    if (hz > 0) {
      rawMidi[f] = 69 + 12 * Math.log2(hz / 440);
    }
  }

  // 5-frame median smoothing on voiced frames to suppress consonant pitch spikes
  const smooth = new Float32Array(nFrames);
  for (let f = 0; f < nFrames; f++) {
    if (rawMidi[f] <= 0) continue;
    const vals: number[] = [];
    for (let k = Math.max(0, f - 2); k <= Math.min(nFrames - 1, f + 2); k++) {
      if (rawMidi[k] > 0) vals.push(rawMidi[k]);
    }
    if (vals.length >= 2) {
      vals.sort((a, b) => a - b);
      smooth[f] = vals[Math.floor(vals.length / 2)];
    }
  }

  // Segment into discrete notes
  const notes: MelodyNote[] = [];
  let curStart = -1;
  let curPitches: number[] = [];
  let idSeq = 1;

  function flush(endFrame: number) {
    if (curStart < 0) return;
    const dur = (endFrame - curStart) * hopSec;
    if (dur >= 0.11 && curPitches.length >= 4) {
      const sorted = [...curPitches].sort((a, b) => a - b);
      const med = Math.round(sorted[Math.floor(sorted.length / 2)]);
      const st = +(curStart * hopSec).toFixed(3);
      const d = +dur.toFixed(3);
      notes.push({
        id: `n${idSeq++}`,
        start: st,
        duration: d,
        midi: med,
        origMidi: med,
        origStart: st,
        origDuration: d,
      });
    }
    curStart = -1;
    curPitches = [];
  }

  for (let f = 0; f < nFrames; f++) {
    const m = smooth[f];
    if (m <= 0) {
      flush(f);
      continue;
    }
    if (curStart < 0) {
      curStart = f;
      curPitches = [m];
    } else {
      const avg = curPitches.reduce((a, b) => a + b, 0) / curPitches.length;
      if (Math.abs(m - avg) > 0.72) {
        flush(f);
        curStart = f;
        curPitches = [m];
      } else {
        curPitches.push(m);
      }
    }
  }
  flush(nFrames);

  // Merge adjacent identical-pitch notes separated by tiny <65ms consonant gaps
  const merged: MelodyNote[] = [];
  for (const n of notes) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.midi === n.midi &&
      n.start - (prev.start + prev.duration) < 0.065
    ) {
      prev.duration = +(n.start + n.duration - prev.start).toFixed(3);
      prev.origDuration = prev.duration;
    } else {
      merged.push(n);
    }
  }
  return merged;
}

export function estimateKey(notes: MelodyNote[]): KeyInfo {
  if (!notes.length) return { root: 0, minor: true, label: "C minor" };
  const weights = new Float32Array(12);
  for (const n of notes) {
    weights[((n.midi % 12) + 12) % 12] += n.duration;
  }
  // Emphasize the ending note slightly as a tonal anchor
  const lastPc = ((notes[notes.length - 1].midi % 12) + 12) % 12;
  weights[lastPc] += 0.45;

  let best: KeyInfo = { root: 0, minor: true, label: "C minor" };
  let bestScore = -1e9;
  for (let root = 0; root < 12; root++) {
    for (const minor of [true, false]) {
      const scale = new Set(scalePitchClasses(root, minor));
      let score = 0;
      for (let pc = 0; pc < 12; pc++) {
        score += scale.has(pc) ? weights[pc] * 2.0 : -weights[pc] * 1.5;
      }
      // Bonus for tonic & dominant presence
      score += weights[root] * 0.9 + weights[(root + 7) % 12] * 0.5;
      // Bonus if last note is tonic, b7, or 5th
      if (lastPc === root) score += 0.7;
      else if (lastPc === (root + 7) % 12 || (minor && lastPc === (root + 10) % 12)) {
        score += 0.3;
      }
      if (score > bestScore) {
        bestScore = score;
        best = {
          root,
          minor,
          label: `${NOTE_NAMES[root]} ${minor ? "minor" : "major"}`,
        };
      }
    }
  }
  return best;
}

export function estimateBpm(notes: MelodyNote[], clipDur: number): number {
  if (notes.length < 2) return 80;
  // Look for natural phrase boundary (largest internal silence gap > 0.25s)
  let bestGap = 0;
  let splitIdx = -1;
  for (let i = 1; i < notes.length; i++) {
    const gap = notes[i].start - (notes[i - 1].start + notes[i - 1].duration);
    if (gap > bestGap) {
      bestGap = gap;
      splitIdx = i;
    }
  }

  let barSec = clipDur / 2;
  if (bestGap >= 0.25 && splitIdx > 0) {
    const phraseSpan = notes[splitIdx].start - notes[0].start;
    if (phraseSpan >= 1.8 && phraseSpan <= 6.0) {
      barSec = phraseSpan;
    }
  } else {
    const activeSpan =
      notes[notes.length - 1].start + notes[notes.length - 1].duration - notes[0].start;
    if (activeSpan > 1.5) barSec = activeSpan / 2;
  }

  let bpm = (60 * 4) / Math.max(1.2, barSec);
  // Keep in comfortable musical tempo band (58..135 BPM)
  while (bpm < 56) bpm *= 2;
  while (bpm > 136) bpm /= 2;
  return Math.round(bpm);
}

export function suggestChords(
  notes: MelodyNote[],
  key: KeyInfo,
  clipDur: number,
  slots = 4,
): ChordChoice[] {
  if (slots === 4) {
    const top = rankProgressions(notes, key, clipDur, 1);
    if (top.length) return top[0].chords;
  }
  const palette = diatonicChords(key.root, key.minor);
  return Array.from({ length: slots }, (_, i) => palette[i % palette.length]);
}

// Time-preserving Hann overlap-add grain pitch shifter (clean for +-7 semitones, zero deps)
function pitchShiftSegment(input: Float32Array, sr: number, semitones: number): Float32Array {
  if (Math.abs(semitones) < 0.05 || input.length < 256) return input.slice();
  const ratio = Math.pow(2, semitones / 12);
  const grain = Math.max(512, Math.round(sr * 0.038));
  const hopOut = Math.floor(grain / 2);
  const out = new Float32Array(input.length);
  const norm = new Float32Array(input.length);

  const win = new Float32Array(grain);
  for (let i = 0; i < grain; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grain - 1)));
  }

  for (let pos = 0; pos < input.length; pos += hopOut) {
    // Center read window around pos so timing stays 100% locked
    const readSpan = grain * ratio;
    const readStart = pos + grain * 0.5 - readSpan * 0.5;
    for (let i = 0; i < grain; i++) {
      const oIdx = pos + i;
      if (oIdx >= input.length) break;
      const srcPos = readStart + i * ratio;
      const s0 = Math.floor(srcPos);
      if (s0 >= 0 && s0 + 1 < input.length) {
        const frac = srcPos - s0;
        const sample = input[s0] * (1 - frac) + input[s0 + 1] * frac;
        const w = win[i];
        out[oIdx] += sample * w;
        norm[oIdx] += w;
      }
    }
  }
  for (let i = 0; i < out.length; i++) {
    if (norm[i] > 1e-4) out[i] /= norm[i];
    else out[i] = input[i];
  }
  return out;
}

function synthKick(sr: number): Float32Array {
  const n = Math.round(sr * 0.42);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const freq = 115 * Math.exp(-t * 28) + 46;
    phase += (2 * Math.PI * freq) / sr;
    const env = Math.exp(-t * 9.5) * Math.min(1, t / 0.004);
    out[i] = Math.sin(phase) * env;
  }
  return out;
}

function synthSnare(sr: number, soft = false): Float32Array {
  const n = Math.round(sr * 0.34);
  const out = new Float32Array(n);
  // Deterministic PRNG so preview and export match identically
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 1073741823.5) - 1;
  };
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const body = Math.sin(2 * Math.PI * (165 * Math.exp(-t * 12) + 125) * t) * Math.exp(-t * 16);
    lp = lp * 0.82 + rand() * 0.18;
    const nEnv = Math.exp(-t * (soft ? 11 : 14));
    out[i] = (0.45 * body + 0.75 * lp * nEnv) * Math.min(1, t / 0.005);
  }
  return out;
}

function synthHat(sr: number): Float32Array {
  const n = Math.round(sr * 0.08);
  const out = new Float32Array(n);
  let seed = 7331;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    seed = (seed * 16807) % 2147483647;
    const r = seed / 1073741823.5 - 1;
    const hp = r - prev * 0.85;
    prev = r;
    out[i] = hp * Math.exp(-(i / sr) * 48) * 0.25;
  }
  return out;
}

function addChordPad(
  dst: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  chord: ChordChoice,
  gain = 0.5,
) {
  const idx = Math.round(startSec * sr);
  const n = Math.round(durSec * sr);
  if (n <= 0 || idx >= dst.length) return;
  // Bass root in C2..B2 range (MIDI 36..47), chord voicing in C3..B3 range (MIDI 48..63)
  const bassMidi = 36 + chord.root;
  const bassHz = midiToHz(bassMidi);
  const freqs = chord.intervals.map((iv) => midiToHz(48 + chord.root + iv));
  const fadeOut = Math.max(1, Math.round(sr * 0.055));

  for (let i = 0; i < n; i++) {
    const o = idx + i;
    if (o < 0 || o >= dst.length) continue;
    const t = i / sr;
    const bEnv = Math.min(1, t / 0.022) * Math.exp(-t * 0.9);
    let s = 0.42 * (Math.sin(2 * Math.PI * bassHz * t) + 0.32 * Math.sin(4 * Math.PI * bassHz * t)) * bEnv;
    for (let k = 0; k < freqs.length; k++) {
      const delay = k * 0.016;
      if (t >= delay) {
        const tt = t - delay;
        const cEnv = Math.min(1, tt / 0.035) * Math.exp(-tt * 0.55);
        s += 0.14 * (Math.sin(2 * Math.PI * freqs[k] * tt) + 0.22 * Math.sin(4 * Math.PI * freqs[k] * tt)) * cEnv;
      }
    }
    const tailFade = i > n - fadeOut ? (n - i) / fadeOut : 1;
    dst[o] += s * tailFade * gain;
  }
}

function addLeadNote(
  dst: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  gain = 0.55,
) {
  const idx = Math.round(startSec * sr);
  const n = Math.round(durSec * sr);
  if (n <= 0 || idx >= dst.length) return;
  const f = midiToHz(midi);
  const att = Math.min(0.025, durSec * 0.2);
  const rel = Math.min(0.045, durSec * 0.25);
  for (let i = 0; i < n; i++) {
    const o = idx + i;
    if (o < 0 || o >= dst.length) continue;
    const t = i / sr;
    const env = Math.min(1, t / Math.max(att, 1e-4)) * Math.min(1, (durSec - t) / Math.max(rel, 1e-4));
    const sig =
      0.56 * Math.sin(2 * Math.PI * f * t) +
      0.28 * Math.sin(4 * Math.PI * f * t) +
      0.14 * Math.sin(6 * Math.PI * f * t) +
      0.06 * Math.sin(8 * Math.PI * f * t);
    dst[o] += sig * Math.max(0, env) * gain;
  }
}

function addHit(dst: Float32Array, startIdx: number, hit: Float32Array, gain: number) {
  for (let i = 0; i < hit.length; i++) {
    const o = startIdx + i;
    if (o >= 0 && o < dst.length) dst[o] += hit[i] * gain;
  }
}

export type RenderGuideOptions = {
  sourceBuf?: AudioBuffer;
  startSec: number;
  endSec: number;
  notes: MelodyNote[];
  chords: ChordChoice[];
  bpm: number;
  groove: GrooveStyle;
  mixMode: MixMode;
  repeats: number;
  backingLevel: number; // 0..1
};

export function renderGuidedMono(opts: RenderGuideOptions): { samples: Float32Array; sampleRate: number } {
  const sr = opts.sourceBuf?.sampleRate ?? 48000;
  const clipDur = Math.max(1, opts.endSec - opts.startSec);
  const firstNoteStart = opts.notes.length
    ? Math.min(...opts.notes.map((n) => n.start))
    : 0;
  // Preserve natural breathing room: align cycle to whole beat multiples close to active vocal length
  const beat = 60 / Math.max(40, Math.min(200, opts.bpm));
  const rawActive = Math.max(1, clipDur - firstNoteStart);
  const beatsInCycle = Math.max(4, Math.round(rawActive / beat));
  const cycle = Math.max(rawActive, beatsInCycle * beat);
  const leadIn = opts.sourceBuf ? Math.max(0.25, Math.min(0.6, firstNoteStart)) : 0.35;
  const tail = 0.45;
  const repeats = Math.max(1, Math.min(4, opts.repeats));
  const totalSec = leadIn + repeats * cycle + tail;
  const nTotal = Math.round(totalSec * sr);

  // Build single-cycle vocal track (either tuned to edited notes, raw voice, or silent for midi-only)
  const vCycleLen = Math.round(cycle * sr);
  const vocalCycle = new Float32Array(vCycleLen);
  const extraLeadCycle = new Float32Array(vCycleLen);

  if (opts.sourceBuf && opts.mixMode !== "midi") {
    const rawMono = getMonoSlice(opts.sourceBuf, opts.startSec, opts.endSec);
    // Normalize raw voice cleanly
    let peak = 0;
    for (let i = 0; i < rawMono.length; i++) peak = Math.max(peak, Math.abs(rawMono[i]));
    const normGain = peak > 1e-4 ? 0.78 / peak : 1;
    const normRaw = new Float32Array(rawMono.length);
    for (let i = 0; i < rawMono.length; i++) normRaw[i] = rawMono[i] * normGain;

    // Copy original voice aligned so firstNoteStart lands at t=0 of vocalCycle
    const trimOff = Math.round(firstNoteStart * sr);
    const copyLen = Math.min(normRaw.length - trimOff, vCycleLen);
    for (let i = 0; i < copyLen; i++) vocalCycle[i] = normRaw[trimOff + i];

    if (opts.mixMode === "tuned") {
      // Replace any moved/re-pitched vocal note with pitch-shifted audio, and zero out deleted notes
      const fade = Math.round(sr * 0.015);
      for (const n of opts.notes) {
        if (n.origMidi < 0) {
          // Manually added MIDI note -> synthesize clean vocal-range lead note!
          addLeadNote(extraLeadCycle, sr, Math.max(0, n.start - firstNoteStart), n.duration, n.midi, 0.58);
          continue;
        }
        const deltaSemi = n.midi - n.origMidi;
        const deltaTime = n.start - n.origStart;
        if (Math.abs(deltaSemi) < 0.05 && Math.abs(deltaTime) < 0.025) continue;

        const origS0 = Math.max(0, Math.round(n.origStart * sr));
        const origS1 = Math.min(normRaw.length, Math.round((n.origStart + n.origDuration) * sr));
        if (origS1 - origS0 < 128) continue;

        // Clear original slot smoothly
        const clearS0 = Math.max(0, origS0 - trimOff);
        const clearS1 = Math.min(vCycleLen, origS1 - trimOff);
        for (let i = clearS0; i < clearS1; i++) {
          const edge = Math.min(i - clearS0, clearS1 - 1 - i);
          const m = edge < fade ? 1 - edge / fade : 0;
          vocalCycle[i] *= m;
        }

        // Pitch-shift original vocal segment and place at target start
        const seg = normRaw.subarray(origS0, origS1);
        const shifted = pitchShiftSegment(seg, sr, deltaSemi);
        const dstS0 = Math.max(0, Math.round((n.start - firstNoteStart) * sr));
        for (let i = 0; i < shifted.length; i++) {
          const o = dstS0 + i;
          if (o < 0 || o >= vCycleLen) continue;
          const edge = Math.min(i, shifted.length - 1 - i);
          const env = edge < fade ? edge / fade : 1;
          vocalCycle[o] += shifted[i] * env;
        }
        // Subtle reinforcement tone on shifted notes so ACE-Step locks onto the corrected pitch
        addLeadNote(extraLeadCycle, sr, Math.max(0, n.start - firstNoteStart), n.duration, n.midi, 0.22);
      }
    }

    // Edge fades on vocalCycle
    const ef = Math.round(sr * 0.015);
    for (let i = 0; i < ef && i < vCycleLen; i++) {
      vocalCycle[i] *= i / ef;
      vocalCycle[vCycleLen - 1 - i] *= i / ef;
    }
  } else {
    // Pure MIDI melody mode
    for (const n of opts.notes) {
      addLeadNote(extraLeadCycle, sr, Math.max(0, n.start - firstNoteStart), n.duration, n.midi, 0.72);
    }
  }

  const acc = new Float32Array(nTotal);
  const voice = new Float32Array(nTotal);
  const kick = synthKick(sr);
  const snare = synthSnare(sr, opts.groove === "halftime");
  const hat = synthHat(sr);
  const chords = opts.chords.length ? opts.chords : [{ label: "Cm", root: 0, intervals: [0, 3, 7] }];

  // Subtle lead-in chord swell
  if (opts.groove !== "none") {
    addChordPad(acc, sr, 0, leadIn + 0.08, chords[0], 0.22);
  }

  for (let rep = 0; rep < repeats; rep++) {
    const baseT = leadIn + rep * cycle;
    const baseIdx = Math.round(baseT * sr);
    for (let i = 0; i < vCycleLen && baseIdx + i < nTotal; i++) {
      voice[baseIdx + i] += vocalCycle[i] * 0.85 + extraLeadCycle[i] * 0.82;
    }

    if (opts.groove !== "none") {
      const chDur = cycle / chords.length;
      for (let ci = 0; ci < chords.length; ci++) {
        addChordPad(acc, sr, baseT + ci * chDur, chDur + 0.06, chords[ci], 0.54);
      }

      if (opts.groove !== "chords") {
        const nBeats = Math.round(cycle / beat);
        for (let b = 0; b < nBeats; b++) {
          const bIdx = Math.round((baseT + b * beat) * sr);
          const inBar = b % 4;
          if (opts.groove === "ballad") {
            if (inBar === 0 || inBar === 2) addHit(acc, bIdx, kick, 0.42);
            else addHit(acc, bIdx, snare, 0.28);
          } else if (opts.groove === "halftime") {
            if (inBar === 0) addHit(acc, bIdx, kick, 0.45);
            else if (inBar === 2) addHit(acc, bIdx, snare, 0.30);
          } else if (opts.groove === "rock") {
            if (inBar === 0 || inBar === 2) addHit(acc, bIdx, kick, 0.46);
            else addHit(acc, bIdx, snare, 0.34);
            addHit(acc, bIdx, hat, 0.22);
            addHit(acc, bIdx + Math.round(beat * 0.5 * sr), hat, 0.16);
          }
        }
      }
    }
  }

  // Gentle tail chord ring-out
  if (opts.groove !== "none") {
    addChordPad(acc, sr, leadIn + repeats * cycle, tail, chords[0], 0.30);
  }

  const out = new Float32Array(nTotal);
  const bg = opts.groove === "none" ? 0 : Math.max(0, Math.min(1, opts.backingLevel)) * 0.65;
  let maxPeak = 0;
  for (let i = 0; i < nTotal; i++) {
    const s = voice[i] + acc[i] * bg;
    out[i] = s;
    const a = Math.abs(s);
    if (a > maxPeak) maxPeak = a;
  }
  if (maxPeak > 0.92) {
    const scale = 0.92 / maxPeak;
    for (let i = 0; i < nTotal; i++) out[i] *= scale;
  }
  return { samples: out, sampleRate: sr };
}

export function monoToStereoWavFile(samples: Float32Array, sr: number, prefix = "MelodyGuide"): File {
  const n = 2;
  const frames = samples.length;
  const data = new ArrayBuffer(44 + frames * n * 2);
  const v = new DataView(data);
  const tag = (at: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  const u = (i: number, x: number) => v.setUint32(i, x, true);
  tag(0, "RIFF");
  u(4, data.byteLength - 8);
  tag(8, "WAVEfmt ");
  u(16, 16);
  v.setUint16(20, 1, true);
  v.setUint16(22, n, true);
  u(24, sr);
  u(28, sr * n * 2);
  v.setUint16(32, n * 2, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  u(40, data.byteLength - 44);
  for (let i = 0; i < frames; i++) {
    const pcm = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
    const off = 44 + i * 4;
    v.setInt16(off, pcm, true);
    v.setInt16(off + 2, pcm, true);
  }
  return new File([data], `${prefix}-${Date.now()}.wav`, { type: "audio/wav" });
}

// Render a seamless looping 2-bar chord + drum backing track for "Sing Over Backing"
export function renderBackingLoopMono(
  chords: ChordChoice[],
  bpm: number,
  groove: GrooveStyle,
  sr = 48000,
): { samples: Float32Array; sampleRate: number } {
  const beat = 60 / Math.max(40, Math.min(200, bpm));
  const cycle = 8 * beat; // 2 bars of 4/4 (4 chord slots of 2 beats each)
  const nTotal = Math.round(cycle * sr);
  const acc = new Float32Array(nTotal);
  const list = chords.length ? chords : [{ label: "Cm", root: 0, intervals: [0, 3, 7] }];
  const chDur = cycle / list.length;

  for (let ci = 0; ci < list.length; ci++) {
    addChordPad(acc, sr, ci * chDur, chDur + 0.04, list[ci], 0.56);
  }
  if (groove !== "chords" && groove !== "none") {
    const kick = synthKick(sr);
    const snare = synthSnare(sr, groove === "halftime");
    const hat = synthHat(sr);
    for (let b = 0; b < 8; b++) {
      const bIdx = Math.round(b * beat * sr);
      const inBar = b % 4;
      if (groove === "ballad") {
        if (inBar === 0 || inBar === 2) addHit(acc, bIdx, kick, 0.44);
        else addHit(acc, bIdx, snare, 0.28);
      } else if (groove === "halftime") {
        if (inBar === 0) addHit(acc, bIdx, kick, 0.46);
        else if (inBar === 2) addHit(acc, bIdx, snare, 0.30);
      } else if (groove === "rock") {
        if (inBar === 0 || inBar === 2) addHit(acc, bIdx, kick, 0.46);
        else addHit(acc, bIdx, snare, 0.34);
        addHit(acc, bIdx, hat, 0.22);
        addHit(acc, bIdx + Math.round(beat * 0.5 * sr), hat, 0.16);
      }
    }
  }
  let peak = 0;
  for (let i = 0; i < nTotal; i++) peak = Math.max(peak, Math.abs(acc[i]));
  if (peak > 0.85) {
    const sc = 0.85 / peak;
    for (let i = 0; i < nTotal; i++) acc[i] *= sc;
  }
  return { samples: acc, sampleRate: sr };
}

// Standard MIDI File (.mid) Export (Type 0, 480 TPQN, zero dependencies)
function writeVlq(val: number, out: number[]) {
  let v = Math.max(0, Math.round(val));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.push((v & 0x7f) | 0x80);
    v >>= 7;
  }
  for (let i = bytes.length - 1; i >= 0; i--) out.push(bytes[i]);
}

export function exportMidiFile(notes: MelodyNote[], bpm: number, name = "Melody"): File {
  const tpqn = 480;
  const tempoUs = Math.round(60_000_000 / Math.max(40, Math.min(200, bpm)));
  const secToTick = (s: number) => Math.max(0, Math.round((s * bpm * tpqn) / 60));

  type Ev = { tick: number; order: number; bytes: number[] };
  const events: Ev[] = [
    {
      tick: 0,
      order: 0,
      bytes: [0xff, 0x51, 0x03, (tempoUs >> 16) & 0xff, (tempoUs >> 8) & 0xff, tempoUs & 0xff],
    },
  ];
  for (const n of notes) {
    const pitch = Math.max(0, Math.min(127, Math.round(n.midi)));
    const t0 = secToTick(n.start);
    const t1 = Math.max(t0 + 12, secToTick(n.start + n.duration));
    events.push({ tick: t0, order: 2, bytes: [0x90, pitch, 100] });
    events.push({ tick: t1, order: 1, bytes: [0x80, pitch, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);

  const track: number[] = [];
  let prevTick = 0;
  for (const ev of events) {
    writeVlq(ev.tick - prevTick, track);
    prevTick = ev.tick;
    for (const b of ev.bytes) track.push(b);
  }
  // End of track
  track.push(0x00, 0xff, 0x2f, 0x00);

  const header = [
    0x4d, 0x54, 0x68, 0x64, // MThd
    0x00, 0x00, 0x00, 0x06, // header length
    0x00, 0x00, // format 0
    0x00, 0x01, // 1 track
    (tpqn >> 8) & 0xff, tpqn & 0xff,
    0x4d, 0x54, 0x72, 0x6b, // MTrk
    (track.length >> 24) & 0xff,
    (track.length >> 16) & 0xff,
    (track.length >> 8) & 0xff,
    track.length & 0xff,
  ];
  const bytes = new Uint8Array(header.length + track.length);
  bytes.set(header, 0);
  bytes.set(track, header.length);
  return new File([bytes], `${name}-${Date.now()}.mid`, { type: "audio/midi" });
}

// Standard MIDI File (.mid) Import (Type 0 & Type 1)
export function parseMidiFile(buffer: ArrayBuffer): { notes: MelodyNote[]; bpm: number } {
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 14 || String.fromCharCode(...bytes.slice(0, 4)) !== "MThd") {
    throw new Error("Not a valid .mid file.");
  }
  const nTracks = v.getUint16(10, false);
  const division = v.getUint16(12, false);
  const tpqn = division & 0x7fff || 480;

  let tempoUs = 500_000; // default 120 BPM
  let offset = 8 + v.getUint32(4, false);
  type RawNote = { startTick: number; endTick: number; midi: number };
  const rawNotes: RawNote[] = [];

  for (let tr = 0; tr < nTracks && offset + 8 <= bytes.length; tr++) {
    const chunkId = String.fromCharCode(...bytes.slice(offset, offset + 4));
    const len = v.getUint32(offset + 4, false);
    const end = Math.min(bytes.length, offset + 8 + len);
    let p = offset + 8;
    offset = end;
    if (chunkId !== "MTrk") continue;

    let tick = 0;
    let status = 0;
    const active = new Map<number, number>();

    while (p < end) {
      // Read VLQ delta
      let delta = 0;
      while (p < end) {
        const b = bytes[p++];
        delta = (delta << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      tick += delta;
      if (p >= end) break;

      let b = bytes[p];
      if (b & 0x80) {
        status = b;
        p++;
      }
      const type = status & 0xf0;
      if (status === 0xff) {
        const metaType = bytes[p++];
        let mLen = 0;
        while (p < end) {
          const mb = bytes[p++];
          mLen = (mLen << 7) | (mb & 0x7f);
          if ((mb & 0x80) === 0) break;
        }
        if (metaType === 0x51 && mLen === 3 && p + 3 <= end) {
          tempoUs = (bytes[p] << 16) | (bytes[p + 1] << 8) | bytes[p + 2];
        }
        p += mLen;
      } else if (status === 0xf0 || status === 0xf7) {
        let sLen = 0;
        while (p < end) {
          const sb = bytes[p++];
          sLen = (sLen << 7) | (sb & 0x7f);
          if ((sb & 0x80) === 0) break;
        }
        p += sLen;
      } else if (type === 0x90 || type === 0x80) {
        const note = bytes[p++];
        const vel = bytes[p++];
        if (type === 0x90 && vel > 0) {
          active.set(note, tick);
        } else if (active.has(note)) {
          const st = active.get(note)!;
          active.delete(note);
          if (tick > st) rawNotes.push({ startTick: st, endTick: tick, midi: note });
        }
      } else if (type === 0xc0 || type === 0xd0) {
        p += 1;
      } else {
        p += 2;
      }
    }
  }

  const bpm = Math.max(40, Math.min(200, Math.round(60_000_000 / tempoUs)));
  const tickToSec = (t: number) => (t * (tempoUs / 1_000_000)) / tpqn;
  rawNotes.sort((a, b) => a.startTick - b.startTick || a.midi - b.midi);
  const notes: MelodyNote[] = rawNotes.map((rn, idx) => {
    const st = +tickToSec(rn.startTick).toFixed(3);
    const dur = Math.max(0.08, +(tickToSec(rn.endTick) - st).toFixed(3));
    return {
      id: `mid_${idx + 1}`,
      start: st,
      duration: dur,
      midi: rn.midi,
      origMidi: -1,
      origStart: st,
      origDuration: dur,
    };
  });
  return { notes, bpm };
}

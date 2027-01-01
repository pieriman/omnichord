export type ChordQuality = 'major' | 'minor' | '7th';

export type OmnichordDistortionMode =
  | 'clean'
  | 'overdrive'
  | 'fuzz'
  | 'chorus'
  | 'bitcrush';

export interface OmnichordEffectPreset {
  id: OmnichordDistortionMode;
  label: string;
  shortLabel: string;
  desc: string;
}

export const OMNICHORD_EFFECT_PRESETS: OmnichordEffectPreset[] = [
  { id: 'clean', label: 'Clean', shortLabel: 'Clean', desc: 'Suono Suzuki originale caldo' },
  { id: 'overdrive', label: 'Overdrive', shortLabel: 'Drive', desc: 'Saturazione valvolare morbida' },
  { id: 'fuzz', label: 'Fuzz', shortLabel: 'Fuzz', desc: 'Distorsione sporca e graffiante' },
  { id: 'chorus', label: 'Space Chorus', shortLabel: 'Space', desc: 'Coro spaziale etereo con LFO' },
  { id: 'bitcrush', label: 'Bitcrush', shortLabel: '8-Bit', desc: 'Granulosità lo-fi a gradini' },
];

export interface OmnichordChordDef {
  id: string;
  root: string;
  quality: ChordQuality;
  name: string;
  chordFreqs: number[];
  harpFreqs: number[];
  color: string;
}

export const OMNICHORD_ROOTS = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

const ROOT_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  D: 2,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  Ab: 8,
  A: 9,
  Bb: 10,
  B: 11,
};

const QUALITY_INTERVALS: Record<ChordQuality, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  '7th': [0, 4, 7, 10],
};

const QUALITY_COLORS: Record<ChordQuality, string> = {
  major: '#E85D4A',
  minor: '#0078BF',
  '7th': '#FF48B0',
};

export function midiToFreq(midi: number): number {
  return Math.round(440 * Math.pow(2, (midi - 69) / 12) * 100) / 100;
}

export function buildOmnichordBank(harpStringCount = 14): OmnichordChordDef[] {
  const bank: OmnichordChordDef[] = [];
  const qualities: ChordQuality[] = ['major', 'minor', '7th'];

  for (const quality of qualities) {
    const intervals = QUALITY_INTERVALS[quality];
    for (const root of OMNICHORD_ROOTS) {
      const semi = ROOT_SEMITONES[root];
      // Warm organ voicing centered around C3–B3 (MIDI 48..59) + intervals
      const baseMidi = 48 + semi;
      const chordFreqs = intervals.map((iv) => midiToFreq(baseMidi + iv));

      // Build ascending 14-string crystalline harp arpeggio across ~3.5 octaves
      const harpFreqs: number[] = [];
      let octave = 0;
      let idxInChord = 0;
      while (harpFreqs.length < harpStringCount) {
        const noteMidi = 60 + semi + intervals[idxInChord] + octave * 12;
        harpFreqs.push(midiToFreq(noteMidi));
        idxInChord++;
        if (idxInChord >= intervals.length) {
          idxInChord = 0;
          octave++;
        }
      }

      const suffix = quality === 'major' ? '' : quality === 'minor' ? 'm' : '7';
      const name = `${root}${suffix}`;
      bank.push({
        id: name,
        root,
        quality,
        name,
        chordFreqs,
        harpFreqs,
        color: QUALITY_COLORS[quality],
      });
    }
  }

  return bank;
}

/**
 * Generates a real WaveShaper transfer curve for the Web Audio API distortion stage.
 */
export function buildWaveShaperCurve(
  mode: OmnichordDistortionMode,
  drive01: number,
  samples = 1025
): Float32Array<ArrayBuffer> {
  const buf = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buf);
  const drive = Math.max(0, Math.min(1, drive01));

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    if (mode === 'clean') {
      curve[i] = x;
    } else if (mode === 'chorus') {
      // Subtle tape warmth saturation before modulated chorus delay
      const g = 1 + drive * 1.4;
      curve[i] = Math.tanh(x * g) / Math.tanh(g);
    } else if (mode === 'overdrive') {
      const k = 1.8 + drive * 14;
      // Slightly asymmetrical soft-clipping tube drive
      const shaped = x >= 0 ? Math.tanh(x * k) : Math.tanh(x * k * 0.88);
      curve[i] = shaped / Math.tanh(k);
    } else if (mode === 'fuzz') {
      const k = 4 + drive * 36;
      // Hard asymmetrical fuzz clipping + slight harmonic fold
      const boosted = x * k + 0.18 * drive * Math.sin(x * Math.PI * 3);
      curve[i] = Math.max(-0.92, Math.min(0.92, Math.tanh(boosted) * 1.05));
    } else {
      // Bitcrush staircase quantizer (fewer steps at higher drive)
      const steps = Math.max(2, Math.round(24 - drive * 20));
      const gain = 1 + drive * 1.6;
      const clamped = Math.max(-1, Math.min(1, x * gain));
      curve[i] = Math.round(clamped * steps) / steps;
    }
  }
  return curve;
}

// ============================================================================
// 2-OCTAVE CHROMATIC MELODIC KEYBOARD (24 keys w/ Flats + PC QWERTY Mapping)
// ============================================================================
export type KeyboardOctaveShift = -1 | 0 | 1;

export interface PianoKeyDef {
  index: number;
  semitone: number; // 0..11 within octave
  midi: number;
  noteName: string; // e.g. 'C', 'Db', 'D', 'Eb', ...
  fullLabel: string; // e.g. 'C4', 'Db4'
  isBlack: boolean;
  whiteIndex: number; // 0..13 for positioning black keys cleanly over white keys
  keyHint: string; // PC QWERTY shortcut label
  freq: number;
}

const CHROMATIC_NOTE_NAMES: readonly { name: string; isBlack: boolean }[] = [
  { name: 'C', isBlack: false },
  { name: 'Db', isBlack: true },
  { name: 'D', isBlack: false },
  { name: 'Eb', isBlack: true },
  { name: 'E', isBlack: false },
  { name: 'F', isBlack: false },
  { name: 'Gb', isBlack: true },
  { name: 'G', isBlack: false },
  { name: 'Ab', isBlack: true },
  { name: 'A', isBlack: false },
  { name: 'Bb', isBlack: true },
  { name: 'B', isBlack: false },
];

// Standard DAW 2-octave PC QWERTY layout:
// Lower octave (C..B): Z S X D C V G B H N J M
// Upper octave (C..B): Q 2 W 3 E R 5 T 6 Y 7 U
export const TWO_OCTAVE_QWERTY_HINTS: readonly string[] = [
  'Z', 'S', 'X', 'D', 'C', 'V', 'G', 'B', 'H', 'N', 'J', 'M',
  'Q', '2', 'W', '3', 'E', 'R', '5', 'T', '6', 'Y', '7', 'U',
];

export const KEYBOARD_KEY_TO_INDEX: Readonly<Record<string, number>> = (() => {
  const map: Record<string, number> = {};
  TWO_OCTAVE_QWERTY_HINTS.forEach((hint, idx) => {
    map[hint] = idx;
  });
  return map;
})();

export function buildTwoOctaveKeyboard(octaveShift: KeyboardOctaveShift = 0): PianoKeyDef[] {
  const clampedShift: KeyboardOctaveShift =
    octaveShift <= -1 ? -1 : octaveShift >= 1 ? 1 : 0;
  // Base MIDI 48 = C3 when shift = -1, MIDI 60 = C4 when shift = 0, MIDI 72 = C5 when shift = +1
  const baseOctave = 4 + clampedShift;
  const baseMidi = 60 + clampedShift * 12;

  const keys: PianoKeyDef[] = [];
  let whiteCounter = -1;

  for (let i = 0; i < 24; i++) {
    const semitone = i % 12;
    const octOffset = Math.floor(i / 12);
    const meta = CHROMATIC_NOTE_NAMES[semitone];
    if (!meta.isBlack) {
      whiteCounter += 1;
    }
    const midi = baseMidi + i;
    keys.push({
      index: i,
      semitone,
      midi,
      noteName: meta.name,
      fullLabel: `${meta.name}${baseOctave + octOffset}`,
      isBlack: meta.isBlack,
      whiteIndex: whiteCounter,
      keyHint: TWO_OCTAVE_QWERTY_HINTS[i],
      freq: midiToFreq(midi),
    });
  }

  return keys;
}

// ============================================================================
// THEREMIN CONTINUOUS PITCH & CHORD QUANTIZATION (C3 -> C6)
// ============================================================================
export const THEREMIN_MIN_FREQ = 130.81; // C3 (MIDI 48)
export const THEREMIN_MAX_FREQ = 1046.5; // C6 (MIDI 84)

export function thereminNormXToFreq(normX: number): number {
  const x = Math.max(0, Math.min(1, normX));
  // Musical exponential pitch mapping across 3 octaves (C3 -> C6)
  return THEREMIN_MIN_FREQ * Math.pow(THEREMIN_MAX_FREQ / THEREMIN_MIN_FREQ, x);
}

/**
 * Quantizes any frequency within C3..C6 to the nearest harmonic pitch of the active chord
 * across all octaves in range. Used when Theremin "Intonato sull'Accordo" mode is active.
 */
export function snapFreqToChord(rawFreq: number, chordFreqs: readonly number[]): number {
  if (!Number.isFinite(rawFreq) || rawFreq <= 0 || chordFreqs.length === 0) {
    return THEREMIN_MIN_FREQ;
  }

  // Extract unique pitch classes (MIDI % 12) from chord frequencies
  const pitchClasses = new Set<number>();
  for (let i = 0; i < chordFreqs.length; i++) {
    const f = chordFreqs[i];
    if (f > 0) {
      const midi = Math.round(69 + 12 * Math.log2(f / 440));
      pitchClasses.add(((midi % 12) + 12) % 12);
    }
  }
  if (pitchClasses.size === 0) return rawFreq;

  const rawMidi = 69 + 12 * Math.log2(rawFreq / 440);
  let bestMidi = Math.round(rawMidi);
  let bestDist = Infinity;

  for (let midi = 48; midi <= 84; midi++) {
    const pc = midi % 12;
    if (!pitchClasses.has(pc)) continue;
    const dist = Math.abs(midi - rawMidi);
    if (dist < bestDist) {
      bestDist = dist;
      bestMidi = midi;
    }
  }

  return midiToFreq(bestMidi);
}

import { OmnichordChordDef, midiToFreq } from './omnichordChords';

export const CHORD_LOCK_ROW_COUNT = 8;
export const CHORD_LOCK_STEP_COUNT = 16;

export type ChordLockGrid = boolean[][];

export type MelodyPresetId =
  | 'arp_up'
  | 'arp_down'
  | 'up_down'
  | 'bass_octave'
  | 'pulse_chord'
  | 'psy_roll';

export interface ChordLockRowMeta {
  rowIdx: number;
  midi: number;
  freq: number;
  noteName: string;
  degreeLabel: string;
  label: string;
  isRoot: boolean;
}

const PITCH_NAMES_MATCHING_BANK = [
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

export function createEmptyChordLockGrid(): ChordLockGrid {
  return Array.from({ length: CHORD_LOCK_ROW_COUNT }, () =>
    Array<boolean>(CHORD_LOCK_STEP_COUNT).fill(false)
  );
}

export function cloneChordLockGrid(grid: readonly (readonly boolean[])[]): ChordLockGrid {
  return Array.from({ length: CHORD_LOCK_ROW_COUNT }, (_, r) => {
    const srcRow = grid[r];
    return Array.from({ length: CHORD_LOCK_STEP_COUNT }, (_, s) => Boolean(srcRow?.[s]));
  });
}

export function sanitizeChordLockGrid(raw: unknown): ChordLockGrid {
  if (!Array.isArray(raw)) return createEmptyChordLockGrid();
  return Array.from({ length: CHORD_LOCK_ROW_COUNT }, (_, r) => {
    const row = raw[r];
    if (!Array.isArray(row)) return Array<boolean>(CHORD_LOCK_STEP_COUNT).fill(false);
    return Array.from({ length: CHORD_LOCK_STEP_COUNT }, (_, s) => Boolean(row[s]));
  });
}

export function toggleChordLockCell(
  grid: readonly (readonly boolean[])[],
  rowIdx: number,
  step16: number
): ChordLockGrid {
  const next = cloneChordLockGrid(grid);
  const r = Math.max(0, Math.min(CHORD_LOCK_ROW_COUNT - 1, Math.floor(rowIdx)));
  const s = ((Math.floor(step16) % CHORD_LOCK_STEP_COUNT) + CHORD_LOCK_STEP_COUNT) % CHORD_LOCK_STEP_COUNT;
  next[r][s] = !next[r][s];
  return next;
}

export function hasAnyMelodyNote(grid: readonly (readonly boolean[])[] | undefined): boolean {
  if (!grid) return false;
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    if (!row) continue;
    for (let s = 0; s < row.length; s++) {
      if (row[s]) return true;
    }
  }
  return false;
}

/**
 * Resolves the 8 ascending piano-roll rows strictly to pitch classes
 * belonging to the active chord (starting at C4..B4 register above the chord pad).
 * Zero clashing out-of-key notes can ever be produced.
 */
export function resolveChordLockRows(chord: OmnichordChordDef): ChordLockRowMeta[] {
  const chordMidis = chord.chordFreqs.map((f) => Math.round(69 + 12 * Math.log2(f / 440)));
  // Shift melody base up one octave (+12 semitones) so it floats cleanly above the organ pad
  const baseMidis = chordMidis.map((m) => m + 12);
  const degreeNames =
    chord.quality === '7th'
      ? ['1ª', '3ª', '5ª', '7ª']
      : ['1ª', '3ª', '5ª'];

  const rows: ChordLockRowMeta[] = [];
  for (let r = 0; r < CHORD_LOCK_ROW_COUNT; r++) {
    const toneIdx = r % baseMidis.length;
    const octaveBump = Math.floor(r / baseMidis.length);
    const midi = baseMidis[toneIdx] + octaveBump * 12;
    const pc = ((midi % 12) + 12) % 12;
    const octaveNum = Math.floor(midi / 12) - 1;
    const noteName = `${PITCH_NAMES_MATCHING_BANK[pc]}${octaveNum}`;
    const isRoot = toneIdx === 0;
    const baseDegree =
      isRoot && octaveBump > 0
        ? `8ª${octaveBump > 1 ? '+' : ''}`
        : `${degreeNames[toneIdx]}${octaveBump > 0 ? '+'.repeat(octaveBump) : ''}`;
    rows.push({
      rowIdx: r,
      midi,
      freq: midiToFreq(midi),
      noteName,
      degreeLabel: baseDegree,
      label: `${noteName} · ${baseDegree}`,
      isRoot,
    });
  }
  return rows;
}

/**
 * Maps any MIDI note number to the closest harmonic row index (0..7)
 * of the provided chord, used when importing melodic lines from .mid files.
 */
export function quantizeMidiToClosestChordRow(
  midi: number,
  chord: OmnichordChordDef
): number {
  const rows = resolveChordLockRows(chord);
  // Gently fold extreme octaves into the melody register (rows[0]..rows[7])
  let target = midi;
  while (target < rows[0].midi - 2 && target < 108) target += 12;
  while (target > rows[rows.length - 1].midi + 2 && target > 24) target -= 12;

  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < rows.length; i++) {
    const dist = Math.abs(rows[i].midi - target);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function createMelodyPresetGrid(preset: MelodyPresetId): ChordLockGrid {
  const grid = createEmptyChordLockGrid();

  if (preset === 'arp_up') {
    for (let s = 0; s < 16; s++) {
      grid[s % 4][s] = true;
    }
    return grid;
  }

  if (preset === 'arp_down') {
    const pattern = [4, 3, 2, 1, 3, 2, 1, 0];
    for (let s = 0; s < 16; s++) {
      grid[pattern[s % pattern.length]][s] = true;
    }
    return grid;
  }

  if (preset === 'up_down') {
    const pattern = [0, 1, 2, 3, 4, 3, 2, 1];
    for (let s = 0; s < 16; s++) {
      grid[pattern[s % pattern.length]][s] = true;
    }
    return grid;
  }

  if (preset === 'bass_octave') {
    const bassSteps = [0, 2, 4, 6, 8, 10, 12, 14];
    for (const s of bassSteps) {
      grid[s % 4 === 0 ? 0 : 3][s] = true;
    }
    grid[2][6] = true;
    grid[4][14] = true;
    return grid;
  }

  if (preset === 'psy_roll') {
    // Classic rolling 16th-note hypnotic offbeat trance pattern (skips kick beats 0,4,8,12)
    const rowPattern = [0, 0, 0, 3, 0, 0, 1, 3, 0, 0, 0, 4, 0, 2, 1, 5];
    for (let s = 0; s < 16; s++) {
      if (s % 4 === 0) continue;
      grid[rowPattern[s]][s] = true;
    }
    return grid;
  }

  // 'pulse_chord'
  for (const s of [0, 3, 6, 8, 11, 14]) {
    grid[0][s] = true;
    grid[1][s] = true;
    grid[2][s] = true;
  }
  return grid;
}

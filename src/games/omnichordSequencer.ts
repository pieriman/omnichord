import { KeyboardOctaveShift, OmnichordDistortionMode } from './omnichordChords';

export type DrumPresetGenreId =
  | 'synthpop_80s'
  | 'bossa_nova'
  | 'lofi_hiphop'
  | 'electro_techno'
  | 'psytrance'
  | 'downtempo'
  | 'dance_hype';

export type DrumGenreId = DrumPresetGenreId | 'custom_roll';

export type CustomRollTrackId = 'kick' | 'snare' | 'hihat' | 'clap';

export type CustomRollGrid = Record<CustomRollTrackId, boolean[]>;

export interface CustomRollTrackMeta {
  id: CustomRollTrackId;
  label: string;
  shortLabel: string;
  color: string;
}

export const CUSTOM_ROLL_TRACKS: readonly CustomRollTrackMeta[] = [
  { id: 'kick', label: 'Kick', shortLabel: 'KICK', color: '#E85D4A' },
  { id: 'snare', label: 'Snare', shortLabel: 'SNR', color: '#0078BF' },
  { id: 'hihat', label: 'Hi-Hat', shortLabel: 'HAT', color: '#FFB511' },
  { id: 'clap', label: 'Clap/Perc', shortLabel: 'CLAP', color: '#FF48B0' },
];

export function createEmptyCustomRollGrid(): CustomRollGrid {
  return {
    kick: Array<boolean>(16).fill(false),
    snare: Array<boolean>(16).fill(false),
    hihat: Array<boolean>(16).fill(false),
    clap: Array<boolean>(16).fill(false),
  };
}

export function createStarterCustomRollGrid(): CustomRollGrid {
  return {
    kick: [true, false, false, false, false, false, false, false, true, false, true, false, false, false, false, false],
    snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    hihat: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, true],
    clap: [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false],
  };
}

export function cloneCustomRollGrid(grid: CustomRollGrid): CustomRollGrid {
  return {
    kick: grid.kick.slice(0, 16),
    snare: grid.snare.slice(0, 16),
    hihat: grid.hihat.slice(0, 16),
    clap: grid.clap.slice(0, 16),
  };
}

export function toggleCustomRollCell(
  grid: CustomRollGrid,
  track: CustomRollTrackId,
  step16: number
): CustomRollGrid {
  const idx = ((Math.floor(step16) % 16) + 16) % 16;
  const row = grid[track].slice();
  row[idx] = !row[idx];
  return {
    ...grid,
    [track]: row,
  };
}

// ============================================================================
// 10 SHARED INSTRUMENTS (6 Classic + 4 Expressive Electronic Timbres)
// Selectable independently on BOTH Strumplate AND 2-Octave Melodic Keyboard
// ============================================================================
export type StrumInstrumentId =
  | 'harp'
  | 'rhodes'
  | 'organ'
  | 'guitar'
  | 'chiptune'
  | 'vibraphone'
  | 'ondes_martenot'
  | 'kid_pad'
  | 'modular_bass'
  | 'tape_wobble';

export interface StrumInstrumentMeta {
  id: StrumInstrumentId;
  label: string;
  shortLabel: string;
  desc: string;
  group: 'classic' | 'electronic';
}

export const OMNICHORD_STRUM_INSTRUMENTS: readonly StrumInstrumentMeta[] = [
  { id: 'harp', label: 'Arpa Omnichord', shortLabel: 'Arpa', desc: 'Suono cristallino originale Suzuki', group: 'classic' },
  { id: 'rhodes', label: 'Synth Rhodes', shortLabel: 'Rhodes', desc: 'E-Piano caldo e morbido', group: 'classic' },
  { id: 'organ', label: 'Organo Vintage', shortLabel: 'Organo', desc: 'Ricco di armoniche vintage', group: 'classic' },
  { id: 'guitar', label: 'Chitarra Elettrica', shortLabel: 'Chitarra', desc: 'Attacco pizzicato + corpo elettrico', group: 'classic' },
  { id: 'chiptune', label: '8-Bit / Chiptune', shortLabel: '8-Bit', desc: 'Onda quadra retro anni 80', group: 'classic' },
  { id: 'vibraphone', label: 'Campane / Vibrafono', shortLabel: 'Vibrafono', desc: 'Tintinnio metallico risonante', group: 'classic' },
  { id: 'ondes_martenot', label: 'Ondes Martenot', shortLabel: 'Ondes', desc: 'Onda calda sine/tri con portamento glide e vibrato espressivo', group: 'electronic' },
  { id: 'kid_pad', label: 'Analog E-Piano / Kid Pad', shortLabel: 'Kid Pad', desc: 'Piano elettrico caldo saturo con modulazione stereo', group: 'electronic' },
  { id: 'modular_bass', label: 'Modular Bass Synth', shortLabel: 'Modular', desc: 'Onda saw/pulse analogica con filtro risonante incisivo', group: 'electronic' },
  { id: 'tape_wobble', label: 'Tape Lo-Fi Wobble', shortLabel: 'Tape Lo-Fi', desc: 'Timbro vintage su nastro con instabilità di intonazione', group: 'electronic' },
];

export type DrumVoiceName =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'clap'
  | 'hihat'
  | 'openHat'
  | 'shaker';

export interface DrumGenrePattern {
  id: DrumPresetGenreId;
  label: string;
  shortLabel: string;
  defaultBpm: number;
  /** Subtle off-beat 16th-note swing ratio (0 = straight, 0.18 = laid-back lo-fi). */
  swing: number;
  /** 16-step velocity patterns (0 = rest, 0..1 = hit gain). */
  steps: Partial<Record<DrumVoiceName, readonly number[]>>;
}

export const OMNICHORD_MIN_BPM = 60;
export const OMNICHORD_MAX_BPM = 170;
export const OMNICHORD_DEFAULT_BPM = 114;

export const DRUM_GENRE_PATTERNS: readonly DrumGenrePattern[] = [
  {
    id: 'synthpop_80s',
    label: '80s Synth-Pop',
    shortLabel: '80s Pop',
    defaultBpm: 118,
    swing: 0,
    steps: {
      kick: [1, 0, 0, 0, 0, 0, 0.35, 0, 0.95, 0, 0.65, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.25],
      clap: [0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0],
      hihat: [0.65, 0.25, 0.7, 0.25, 0.55, 0.25, 0.75, 0.3, 0.65, 0.25, 0.7, 0.25, 0.55, 0.25, 0.4, 0.35],
      openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0],
    },
  },
  {
    id: 'bossa_nova',
    label: 'Bossa Nova',
    shortLabel: 'Bossa',
    defaultBpm: 112,
    swing: 0.04,
    steps: {
      kick: [0.95, 0, 0, 0.52, 0.88, 0, 0, 0.52, 0.95, 0, 0, 0.52, 0.88, 0, 0, 0.5],
      rim: [0.85, 0, 0, 0.8, 0, 0, 0.85, 0, 0, 0, 0.78, 0, 0.85, 0, 0, 0],
      shaker: [0.55, 0.28, 0.48, 0.32, 0.58, 0.28, 0.48, 0.3, 0.55, 0.28, 0.48, 0.32, 0.58, 0.28, 0.52, 0.35],
      hihat: [0.3, 0, 0.42, 0, 0.3, 0, 0.42, 0, 0.3, 0, 0.42, 0, 0.3, 0, 0.42, 0],
    },
  },
  {
    id: 'lofi_hiphop',
    label: 'Lo-Fi Hip-Hop',
    shortLabel: 'Lo-Fi',
    defaultBpm: 84,
    swing: 0.2,
    steps: {
      kick: [1, 0, 0, 0, 0, 0, 0, 0.68, 0, 0.38, 0.85, 0, 0, 0, 0, 0.32],
      snare: [0, 0, 0, 0, 0.82, 0, 0, 0, 0, 0, 0, 0, 0.86, 0, 0, 0],
      rim: [0, 0, 0, 0.25, 0, 0, 0, 0, 0, 0, 0, 0.28, 0, 0, 0.22, 0],
      hihat: [0.55, 0, 0.45, 0.22, 0.5, 0, 0.42, 0.2, 0.58, 0, 0.46, 0.24, 0.5, 0, 0.38, 0.26],
      shaker: [0, 0.18, 0, 0.16, 0, 0.18, 0, 0.15, 0, 0.18, 0, 0.16, 0, 0.18, 0, 0.2],
    },
  },
  {
    id: 'electro_techno',
    label: 'Electro / Techno',
    shortLabel: 'Electro',
    defaultBpm: 130,
    swing: 0,
    steps: {
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      clap: [0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0.92, 0, 0, 0.28],
      hihat: [0.3, 0.45, 0.25, 0.5, 0.3, 0.45, 0.25, 0.52, 0.3, 0.45, 0.25, 0.5, 0.3, 0.48, 0.25, 0.62],
      openHat: [0, 0, 0.72, 0, 0, 0, 0.72, 0, 0, 0, 0.72, 0, 0, 0, 0.78, 0],
      snare: [0, 0, 0, 0, 0.38, 0, 0, 0, 0, 0, 0, 0, 0.42, 0, 0, 0],
    },
  },
  {
    id: 'psytrance',
    label: 'Psytrance',
    shortLabel: 'Psy',
    defaultBpm: 138,
    swing: 0,
    steps: {
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      hihat: [0.22, 0.68, 0.92, 0.58, 0.22, 0.68, 0.92, 0.62, 0.22, 0.68, 0.92, 0.58, 0.22, 0.7, 0.95, 0.78],
      openHat: [0, 0, 0.78, 0, 0, 0, 0.78, 0, 0, 0, 0.78, 0, 0, 0, 0.85, 0],
      snare: [0, 0, 0, 0, 0.68, 0, 0, 0.24, 0, 0, 0, 0, 0.72, 0, 0.28, 0.36],
      clap: [0, 0, 0, 0, 0.86, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0],
      shaker: [0, 0.52, 0.36, 0.56, 0, 0.52, 0.36, 0.56, 0, 0.52, 0.36, 0.56, 0, 0.55, 0.42, 0.64],
    },
  },
  {
    id: 'downtempo',
    label: 'Elettronica Lenta',
    shortLabel: 'Chill',
    defaultBpm: 92,
    swing: 0.1,
    steps: {
      kick: [0.95, 0, 0, 0, 0, 0, 0.52, 0, 0.75, 0, 0, 0, 0, 0, 0.4, 0],
      snare: [0, 0, 0, 0, 0.62, 0, 0, 0, 0, 0, 0, 0, 0.68, 0, 0, 0.2],
      rim: [0, 0, 0.34, 0, 0, 0, 0, 0.3, 0, 0, 0.32, 0, 0, 0.26, 0, 0],
      hihat: [0.38, 0, 0.32, 0.22, 0.36, 0, 0.3, 0.2, 0.38, 0, 0.32, 0.24, 0.36, 0, 0.28, 0.24],
      shaker: [0.22, 0.16, 0.24, 0.18, 0.22, 0.16, 0.24, 0.18, 0.22, 0.16, 0.24, 0.18, 0.22, 0.18, 0.26, 0.2],
    },
  },
  {
    id: 'dance_hype',
    label: 'Ballabile / Gasante',
    shortLabel: 'Dance',
    defaultBpm: 126,
    swing: 0.04,
    steps: {
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0.28, 0],
      clap: [0, 0, 0, 0, 0.96, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.48],
      snare: [0, 0, 0, 0, 0.56, 0, 0, 0, 0, 0, 0, 0.28, 0.62, 0, 0, 0.4],
      hihat: [0.34, 0.28, 0.64, 0.32, 0.34, 0.28, 0.64, 0.32, 0.34, 0.28, 0.64, 0.32, 0.34, 0.32, 0.68, 0.44],
      openHat: [0, 0, 0.88, 0, 0, 0, 0.88, 0, 0, 0, 0.88, 0, 0, 0, 0.94, 0],
      shaker: [0.42, 0.3, 0.48, 0.34, 0.42, 0.3, 0.48, 0.34, 0.42, 0.3, 0.48, 0.34, 0.42, 0.36, 0.52, 0.42],
      rim: [0, 0, 0, 0.42, 0, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0.45, 0],
    },
  },
];

export function getDrumGenrePattern(id: DrumGenreId): DrumGenrePattern {
  if (id === 'custom_roll') return DRUM_GENRE_PATTERNS[0];
  return DRUM_GENRE_PATTERNS.find((g) => g.id === id) ?? DRUM_GENRE_PATTERNS[0];
}

export function clampOmnichordBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return OMNICHORD_DEFAULT_BPM;
  return Math.round(Math.max(OMNICHORD_MIN_BPM, Math.min(OMNICHORD_MAX_BPM, bpm)));
}

/** Exact duration in seconds of a single 16th-note step at the given BPM. */
export function sixteenthDurationSec(bpm: number): number {
  const safeBpm = clampOmnichordBpm(bpm);
  return 60 / safeBpm / 4;
}

/** Returns optional micro-timing delay (in seconds) for odd 16th-note steps to add groove swing. */
export function getStepSwingOffsetSec(step16: number, bpm: number, swing01: number): number {
  if (step16 % 2 === 0 || swing01 <= 0) return 0;
  const clampedSwing = Math.max(0, Math.min(0.45, swing01));
  return sixteenthDurationSec(bpm) * clampedSwing;
}

// ============================================================================
// MULTIPLE & DUPLICABLE DRUM PATTERNS (Drum 1, Drum 2, Drum 3... + Pausa)
// ============================================================================
export const DRUM_INHERIT_ID = 'inherit';
export const DRUM_PAUSE_ID = 'pause';
export const DRUM_PATTERNS_STORAGE_KEY = 'mvcca_omnichord_drum_patterns_v1';
export const MAX_DRUM_PATTERNS = 12;

export interface DrumPatternSlot {
  id: string;
  name: string;
  genre: DrumGenreId;
  customGrid: CustomRollGrid;
}

export function createDefaultDrumPatterns(): DrumPatternSlot[] {
  return [
    {
      id: 'drum-1',
      name: 'Drum 1',
      genre: 'synthpop_80s',
      customGrid: createStarterCustomRollGrid(),
    },
    {
      id: 'drum-2',
      name: 'Drum 2',
      genre: 'lofi_hiphop',
      customGrid: {
        kick: [true, false, false, false, false, false, false, true, false, false, true, false, false, false, false, false],
        snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
        hihat: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
        clap: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, true],
      },
    },
    {
      id: 'drum-3',
      name: 'Drum 3',
      genre: 'custom_roll',
      customGrid: {
        kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, true, false],
        snare: [false, false, false, false, false, false, true, false, false, false, false, false, true, false, false, false],
        hihat: [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true],
        clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      },
    },
  ];
}

export function duplicateDrumPatternSlot(
  patterns: readonly DrumPatternSlot[],
  sourceId: string,
  uidSuffix: string | number = Date.now()
): { patterns: DrumPatternSlot[]; created: DrumPatternSlot | null } {
  if (patterns.length >= MAX_DRUM_PATTERNS) {
    return { patterns: patterns.slice(), created: null };
  }
  const src = patterns.find((p) => p.id === sourceId) ?? patterns[0];
  if (!src) return { patterns: patterns.slice(), created: null };
  const nextNumber = patterns.length + 1;
  const created: DrumPatternSlot = {
    id: `drum-${uidSuffix}-${nextNumber}`,
    name: `${src.name.replace(/ \(Copia.*\)$/, '')} (Copia)`,
    genre: src.genre,
    customGrid: cloneCustomRollGrid(src.customGrid),
  };
  return {
    patterns: [...patterns, created],
    created,
  };
}

export function loadDrumPatternsFromStorage(): DrumPatternSlot[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultDrumPatterns();
  }
  try {
    const raw = window.localStorage.getItem(DRUM_PATTERNS_STORAGE_KEY);
    if (!raw) return createDefaultDrumPatterns();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createDefaultDrumPatterns();
    }
    const valid: DrumPatternSlot[] = parsed
      .filter((p): p is DrumPatternSlot => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string'))
      .slice(0, MAX_DRUM_PATTERNS)
      .map((p) => ({
        id: p.id,
        name: p.name.slice(0, 28),
        genre: p.genre ?? 'synthpop_80s',
        customGrid: p.customGrid ? cloneCustomRollGrid(p.customGrid) : createStarterCustomRollGrid(),
      }));
    return valid.length > 0 ? valid : createDefaultDrumPatterns();
  } catch {
    return createDefaultDrumPatterns();
  }
}

export function saveDrumPatternsToStorage(patterns: readonly DrumPatternSlot[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(DRUM_PATTERNS_STORAGE_KEY, JSON.stringify(patterns));
  } catch {
    // ignore storage quota errors
  }
}

// ============================================================================
// CHORD BLOCK & UNIFIED SONG SEQUENCER (Single Blocks + Loop Groups × N)
// ============================================================================
export type ChordStepDuration = '4/4' | '2/4' | '1/4';

export interface ChordDurationMeta {
  id: ChordStepDuration;
  label: string;
  shortDesc: string;
  beats: number;
  steps16: number;
}

export const CHORD_DURATION_OPTIONS: readonly ChordDurationMeta[] = [
  { id: '4/4', label: '4/4', shortDesc: 'Intero', beats: 4, steps16: 16 },
  { id: '2/4', label: '2/4', shortDesc: 'Metà', beats: 2, steps16: 8 },
  { id: '1/4', label: '1/4', shortDesc: 'Quarto', beats: 1, steps16: 4 },
];

export const CHORD_DURATION_STEPS: Record<ChordStepDuration, number> = {
  '4/4': 16,
  '2/4': 8,
  '1/4': 4,
};

export function cycleChordDuration(current: ChordStepDuration): ChordStepDuration {
  if (current === '4/4') return '2/4';
  if (current === '2/4') return '1/4';
  return '4/4';
}

export interface ChordSequenceBlock {
  uid: string;
  chordId: string;
  duration: ChordStepDuration;
  /** 'inherit' = Eredita precedente, 'pause' = Pausa/Silenzio, or DrumPatternSlot.id */
  drumPatternId?: string;
}

export interface SongSingleItem extends ChordSequenceBlock {
  kind: 'block';
  drumPatternId: string;
}

export interface SongLoopGroup {
  kind: 'loop';
  uid: string;
  name: string;
  repeatCount: number;
  drumPatternId: string; // 'inherit' | 'pause' | DrumPatternSlot.id
  blocks: SongSingleItem[];
}

export type SongTimelineItem = SongSingleItem | SongLoopGroup;

export interface SequencePreset {
  id: string;
  label: string;
  genre: DrumPresetGenreId;
  bpm: number;
  blocks: Array<{ chordId: string; duration: ChordStepDuration }>;
}

export const CHORD_SEQUENCE_PRESETS: readonly SequencePreset[] = [
  {
    id: 'pop_classic',
    label: 'Pop',
    genre: 'synthpop_80s',
    bpm: 118,
    blocks: [
      { chordId: 'C', duration: '4/4' },
      { chordId: 'G', duration: '4/4' },
      { chordId: 'Am', duration: '4/4' },
      { chordId: 'F', duration: '4/4' },
    ],
  },
  {
    id: 'bossa_sunset',
    label: 'Bossa',
    genre: 'bossa_nova',
    bpm: 112,
    blocks: [
      { chordId: 'Dm', duration: '4/4' },
      { chordId: 'G7', duration: '4/4' },
      { chordId: 'C', duration: '2/4' },
      { chordId: 'A7', duration: '2/4' },
    ],
  },
  {
    id: 'lofi_rain',
    label: 'Lo-Fi',
    genre: 'lofi_hiphop',
    bpm: 84,
    blocks: [
      { chordId: 'F', duration: '4/4' },
      { chordId: 'Em', duration: '2/4' },
      { chordId: 'Am', duration: '2/4' },
      { chordId: 'Dm', duration: '2/4' },
      { chordId: 'G7', duration: '2/4' },
    ],
  },
  {
    id: 'electro_drive',
    label: 'Electro',
    genre: 'electro_techno',
    bpm: 130,
    blocks: [
      { chordId: 'Am', duration: '2/4' },
      { chordId: 'F', duration: '2/4' },
      { chordId: 'C', duration: '2/4' },
      { chordId: 'G', duration: '1/4' },
      { chordId: 'E7', duration: '1/4' },
    ],
  },
];

export function createInitialChordSequence(): ChordSequenceBlock[] {
  return [
    { uid: 'seq-init-1', chordId: 'C', duration: '4/4' },
    { uid: 'seq-init-2', chordId: 'Am', duration: '4/4' },
    { uid: 'seq-init-3', chordId: 'F', duration: '2/4' },
    { uid: 'seq-init-4', chordId: 'G7', duration: '2/4' },
  ];
}

export function createInitialSongTimeline(): SongTimelineItem[] {
  return [
    {
      kind: 'loop',
      uid: 'loop-init-a',
      name: 'Loop A',
      repeatCount: 2,
      drumPatternId: 'drum-1',
      blocks: [
        { kind: 'block', uid: 'blk-init-1', chordId: 'Am', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
        { kind: 'block', uid: 'blk-init-2', chordId: 'F', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
      ],
    },
    {
      kind: 'block',
      uid: 'blk-init-bridge',
      chordId: 'C',
      duration: '2/4',
      drumPatternId: DRUM_INHERIT_ID,
    },
    {
      kind: 'block',
      uid: 'blk-init-turn',
      chordId: 'E7',
      duration: '2/4',
      drumPatternId: 'drum-2',
    },
  ];
}

export function getSequenceTotalSteps(blocks: readonly ChordSequenceBlock[]): number {
  let total = 0;
  for (let i = 0; i < blocks.length; i++) {
    total += CHORD_DURATION_STEPS[blocks[i].duration] ?? 16;
  }
  return total;
}

export interface ActiveSequenceCursor {
  blockIndex: number;
  block: ChordSequenceBlock;
  isBlockStart: boolean;
  stepInBlock: number;
  blockTotalSteps: number;
  beatInBlock: number;
  totalBeats: number;
}

export function resolveSequenceBlockAtStep(
  blocks: readonly ChordSequenceBlock[],
  globalStep16: number
): ActiveSequenceCursor | null {
  if (blocks.length === 0) return null;
  const total = getSequenceTotalSteps(blocks);
  if (total <= 0) return null;

  const wrapped = ((Math.floor(globalStep16) % total) + total) % total;
  let acc = 0;
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const len = CHORD_DURATION_STEPS[block.duration] ?? 16;
    if (wrapped < acc + len) {
      const stepInBlock = wrapped - acc;
      return {
        blockIndex: i,
        block,
        isBlockStart: stepInBlock === 0,
        stepInBlock,
        blockTotalSteps: len,
        beatInBlock: Math.floor(stepInBlock / 4),
        totalBeats: len / 4,
      };
    }
    acc += len;
  }
  return null;
}

export interface FlattenedSongSegment {
  chordId: string;
  duration: ChordStepDuration;
  steps16: number;
  resolvedDrumPatternId: string; // concrete pattern id OR DRUM_PAUSE_ID
  rootItemUid: string;
  blockUid: string;
  groupUid: string | null;
  groupName: string | null;
  repeatIndex: number; // 1-based
  repeatCount: number; // >= 1
}

/**
 * Expands Loop Groups (x repeatCount) + Single Blocks into a deterministic timeline
 * while resolving 'inherit' Drum Pattern assignments sequentially.
 */
export function flattenSongTimeline(
  timeline: readonly SongTimelineItem[],
  defaultDrumPatternId: string
): FlattenedSongSegment[] {
  const segments: FlattenedSongSegment[] = [];
  let runningDrumId = defaultDrumPatternId || 'drum-1';

  for (let i = 0; i < timeline.length; i++) {
    const item = timeline[i];
    if (item.kind === 'block') {
      if (item.drumPatternId && item.drumPatternId !== DRUM_INHERIT_ID) {
        runningDrumId = item.drumPatternId;
      }
      segments.push({
        chordId: item.chordId,
        duration: item.duration,
        steps16: CHORD_DURATION_STEPS[item.duration] ?? 16,
        resolvedDrumPatternId: runningDrumId,
        rootItemUid: item.uid,
        blockUid: item.uid,
        groupUid: null,
        groupName: null,
        repeatIndex: 1,
        repeatCount: 1,
      });
    } else {
      const repeats = Math.max(1, Math.min(16, Math.round(item.repeatCount || 1)));
      if (item.drumPatternId && item.drumPatternId !== DRUM_INHERIT_ID) {
        runningDrumId = item.drumPatternId;
      }
      const groupBaseDrumId = runningDrumId;
      for (let r = 0; r < repeats; r++) {
        let loopRunningDrumId = groupBaseDrumId;
        for (let b = 0; b < item.blocks.length; b++) {
          const blk = item.blocks[b];
          if (blk.drumPatternId && blk.drumPatternId !== DRUM_INHERIT_ID) {
            loopRunningDrumId = blk.drumPatternId;
          }
          segments.push({
            chordId: blk.chordId,
            duration: blk.duration,
            steps16: CHORD_DURATION_STEPS[blk.duration] ?? 16,
            resolvedDrumPatternId: loopRunningDrumId,
            rootItemUid: item.uid,
            blockUid: blk.uid,
            groupUid: item.uid,
            groupName: item.name,
            repeatIndex: r + 1,
            repeatCount: repeats,
          });
          runningDrumId = loopRunningDrumId;
        }
      }
    }
  }
  return segments;
}

export function getSongTimelineTotalSteps(
  timeline: readonly SongTimelineItem[],
  defaultDrumPatternId = 'drum-1'
): number {
  const segments = flattenSongTimeline(timeline, defaultDrumPatternId);
  let total = 0;
  for (let i = 0; i < segments.length; i++) total += segments[i].steps16;
  return total;
}

export interface ActiveSongCursor {
  segmentIndex: number;
  segment: FlattenedSongSegment;
  isBlockStart: boolean;
  stepInBlock: number;
  blockTotalSteps: number;
  drumStep16: number; // 0..15 for 4/4, 0..7 for 2/4, 0..3 for 1/4
  beatInBlock: number;
  totalBeats: number;
}

export function resolveSongTimelineAtStep(
  timeline: readonly SongTimelineItem[],
  globalStep16: number,
  defaultDrumPatternId = 'drum-1'
): ActiveSongCursor | null {
  const segments = flattenSongTimeline(timeline, defaultDrumPatternId);
  if (segments.length === 0) return null;

  let total = 0;
  for (let i = 0; i < segments.length; i++) total += segments[i].steps16;
  if (total <= 0) return null;

  const wrapped = ((Math.floor(globalStep16) % total) + total) % total;
  let acc = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const len = seg.steps16;
    if (wrapped < acc + len) {
      const stepInBlock = wrapped - acc;
      return {
        segmentIndex: i,
        segment: seg,
        isBlockStart: stepInBlock === 0,
        stepInBlock,
        blockTotalSteps: len,
        drumStep16: stepInBlock % 16,
        beatInBlock: Math.floor(stepInBlock / 4),
        totalBeats: len / 4,
      };
    }
    acc += len;
  }
  return null;
}

// Pure Reducers for Duplication, Reordering, & Drag-and-Drop across Loop Groups
function cloneSingleBlock(blk: SongSingleItem, nextUid: () => string): SongSingleItem {
  return {
    kind: 'block',
    uid: nextUid(),
    chordId: blk.chordId,
    duration: blk.duration,
    drumPatternId: blk.drumPatternId,
  };
}

export function duplicateSongTimelineItem(
  timeline: readonly SongTimelineItem[],
  itemUid: string,
  nextUid: () => string
): SongTimelineItem[] {
  const idx = timeline.findIndex((it) => it.uid === itemUid);
  if (idx === -1) return timeline.slice();
  const src = timeline[idx];
  const copy: SongTimelineItem =
    src.kind === 'block'
      ? cloneSingleBlock(src, nextUid)
      : {
          kind: 'loop',
          uid: nextUid(),
          name: `${src.name} (Copia)`,
          repeatCount: src.repeatCount,
          drumPatternId: src.drumPatternId,
          blocks: src.blocks.map((b) => cloneSingleBlock(b, nextUid)),
        };
  const next = timeline.slice();
  next.splice(idx + 1, 0, copy);
  return next;
}

export function duplicateBlockInLoopGroup(
  timeline: readonly SongTimelineItem[],
  groupUid: string,
  blockUid: string,
  nextUid: () => string
): SongTimelineItem[] {
  return timeline.map((item) => {
    if (item.kind !== 'loop' || item.uid !== groupUid) return item;
    const idx = item.blocks.findIndex((b) => b.uid === blockUid);
    if (idx === -1) return item;
    const nextBlocks = item.blocks.slice();
    nextBlocks.splice(idx + 1, 0, cloneSingleBlock(item.blocks[idx], nextUid));
    return { ...item, blocks: nextBlocks };
  });
}

export function moveRootTimelineItemByDelta(
  timeline: readonly SongTimelineItem[],
  itemUid: string,
  delta: -1 | 1
): SongTimelineItem[] {
  const idx = timeline.findIndex((it) => it.uid === itemUid);
  if (idx === -1) return timeline.slice();
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= timeline.length) return timeline.slice();
  const next = timeline.slice();
  const [removed] = next.splice(idx, 1);
  next.splice(targetIdx, 0, removed);
  return next;
}

export function moveBlockInsideGroupByDelta(
  timeline: readonly SongTimelineItem[],
  groupUid: string,
  blockUid: string,
  delta: -1 | 1
): SongTimelineItem[] {
  return timeline.map((item) => {
    if (item.kind !== 'loop' || item.uid !== groupUid) return item;
    const idx = item.blocks.findIndex((b) => b.uid === blockUid);
    if (idx === -1) return item;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= item.blocks.length) return item;
    const nextBlocks = item.blocks.slice();
    const [removed] = nextBlocks.splice(idx, 1);
    nextBlocks.splice(targetIdx, 0, removed);
    return { ...item, blocks: nextBlocks };
  });
}

export function reorderRootTimelineItems(
  timeline: readonly SongTimelineItem[],
  sourceUid: string,
  targetUid: string
): SongTimelineItem[] {
  if (sourceUid === targetUid) return timeline.slice();
  const fromIdx = timeline.findIndex((it) => it.uid === sourceUid);
  const toIdx = timeline.findIndex((it) => it.uid === targetUid);
  if (fromIdx === -1 || toIdx === -1) return timeline.slice();
  const next = timeline.slice();
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

/**
 * Moves a single chord block either:
 * - inside a loop group (`fromGroupUid === targetGroupUid !== null`)
 * - between loop groups (`fromGroupUid !== targetGroupUid`, both non-null)
 * - from root into a loop group (`fromGroupUid === null && targetGroupUid !== null`)
 * - out of a loop group to root (`fromGroupUid !== null && targetGroupUid === null`)
 */
export function moveBlockAcrossTimeline(
  timeline: readonly SongTimelineItem[],
  blockUid: string,
  fromGroupUid: string | null,
  targetGroupUid: string | null,
  targetItemOrBlockUid?: string | null
): SongTimelineItem[] {
  let extracted: SongSingleItem | null = null;
  let working: SongTimelineItem[] = [];

  if (fromGroupUid === null) {
    for (const item of timeline) {
      if (item.kind === 'block' && item.uid === blockUid) {
        extracted = item;
      } else {
        working.push(item);
      }
    }
  } else {
    working = timeline.map((item) => {
      if (item.kind !== 'loop' || item.uid !== fromGroupUid) return item;
      const found = item.blocks.find((b) => b.uid === blockUid);
      if (found) extracted = found;
      return {
        ...item,
        blocks: item.blocks.filter((b) => b.uid !== blockUid),
      };
    });
  }

  if (!extracted) return timeline.slice();
  const blockToInsert: SongSingleItem = extracted;

  if (targetGroupUid === null) {
    // Insert into root timeline (near targetItemOrBlockUid if provided, else at end)
    if (targetItemOrBlockUid) {
      const targetIdx = working.findIndex((it) => it.uid === targetItemOrBlockUid);
      if (targetIdx !== -1) {
        const next = working.slice();
        next.splice(targetIdx, 0, blockToInsert);
        return next;
      }
    }
    return [...working, blockToInsert];
  }

  return working.map((item) => {
    if (item.kind !== 'loop' || item.uid !== targetGroupUid) return item;
    const nextBlocks = item.blocks.slice();
    if (targetItemOrBlockUid) {
      const idx = nextBlocks.findIndex((b) => b.uid === targetItemOrBlockUid);
      if (idx !== -1) {
        nextBlocks.splice(idx, 0, blockToInsert);
        return { ...item, blocks: nextBlocks };
      }
    }
    nextBlocks.push(blockToInsert);
    return { ...item, blocks: nextBlocks };
  });
}

// ============================================================================
// KEYBOARD FX, THEREMIN PARAMS, STUDIO MIXER & SAVED SONGS / DEMO SONGS
// ============================================================================
export interface KeyboardFxSettings {
  drive: number; // 0..1
  cutoff: number; // 0..1
  delay: number; // 0..1
  reverb: number; // 0..1
  wobble: number; // 0..1
  release: number; // 0.08..2.2 seconds
}

export const DEFAULT_KEYBOARD_FX: KeyboardFxSettings = {
  drive: 0.14,
  cutoff: 0.82,
  delay: 0.24,
  reverb: 0.34,
  wobble: 0.12,
  release: 0.62,
};

export type ThereminWaveform = 'sine' | 'triangle' | 'ondes';

export const DEFAULT_STRUM_INSTRUMENT: StrumInstrumentId = 'harp';
export const DEFAULT_KEYBOARD_INSTRUMENT: StrumInstrumentId = 'ondes_martenot';
export const DEFAULT_KEYBOARD_OCTAVE: KeyboardOctaveShift = 0;

export const DEFAULT_STRUM_FX: {
  mode: OmnichordDistortionMode;
  drive: number;
  tone: number;
} = {
  mode: 'clean',
  drive: 0.45,
  tone: 0.72,
};

export const DEFAULT_THEREMIN_SETTINGS: {
  waveform: ThereminWaveform;
  vibratoDepth: number;
  vibratoRate: number;
  snapToChord: boolean;
} = {
  waveform: 'ondes',
  vibratoDepth: 0.28,
  vibratoRate: 5.4,
  snapToChord: false,
};

export function computeFxGainStaging(
  mode: OmnichordDistortionMode,
  drive01: number
): { preGain: number; outGain: number; chorusMix: number } {
  const drive = Math.max(0, Math.min(1, Number.isFinite(drive01) ? drive01 : 0));
  if (mode === 'clean') {
    return { preGain: 1.0, outGain: 0.88, chorusMix: 0 };
  }
  if (mode === 'chorus') {
    return {
      preGain: 0.94,
      outGain: 0.72 / (1 + drive * 0.35),
      chorusMix: 0.54 + drive * 0.28,
    };
  }
  if (mode === 'overdrive') {
    return {
      preGain: 0.88 + drive * 0.42,
      outGain: 0.42 / (1 + drive * 1.35),
      chorusMix: 0,
    };
  }
  if (mode === 'fuzz') {
    return {
      preGain: 0.84 + drive * 0.44,
      outGain: 0.23 / (1 + drive * 1.25),
      chorusMix: 0,
    };
  }
  // bitcrush
  return {
    preGain: 0.92 + drive * 0.28,
    outGain: 0.5 / (1 + drive * 0.85),
    chorusMix: 0,
  };
}

export function computeKeyboardFxGains(drive01: number): {
  preGain: number;
  dryGain: number;
} {
  const drive = Math.max(0, Math.min(1, Number.isFinite(drive01) ? drive01 : 0));
  return {
    preGain: 0.85 + drive * 0.55,
    dryGain: drive > 0.04 ? 0.36 / (1 + drive * 1.2) : 0.78,
  };
}

export interface StudioMixerVolumes {
  chords: number;
  strum: number;
  keyboard: number;
  theremin: number;
  drum: number;
  fx: number;
  master: number;
}

export const DEFAULT_MIXER_VOLUMES: StudioMixerVolumes = {
  chords: 0.68,
  strum: 0.78,
  keyboard: 0.54,
  theremin: 0.7,
  drum: 0.72,
  fx: 0.72,
  master: 0.86,
};

export interface SavedSongRecord {
  id: string;
  name: string;
  isDemo?: boolean;
  savedAt: string;
  bpm: number;
  fxMode: OmnichordDistortionMode;
  fxDrive: number;
  fxTone: number;
  strumInstrument: StrumInstrumentId;
  keyboardInstrument: StrumInstrumentId;
  keyboardOctave: KeyboardOctaveShift;
  keyboardFx: KeyboardFxSettings;
  mixer: StudioMixerVolumes;
  drumPatterns: DrumPatternSlot[];
  selectedDrumPatternId: string;
  timeline: SongTimelineItem[];
  melodyEnabled?: boolean;
  melodyInstrument?: StrumInstrumentId;
  melodyGrid?: boolean[][];
}

export const SAVED_SONGS_STORAGE_KEY = 'mvcca_omnichord_saved_songs_v1';

export const OMNICHORD_DEMO_SONGS: readonly SavedSongRecord[] = [
  {
    id: 'demo-kid-melancholy',
    name: 'Kid Melancholy (Synth)',
    isDemo: true,
    savedAt: '2026-01-01T00:00:00.000Z',
    bpm: 86,
    fxMode: 'chorus',
    fxDrive: 0.32,
    fxTone: 0.64,
    strumInstrument: 'kid_pad',
    keyboardInstrument: 'ondes_martenot',
    keyboardOctave: 0,
    keyboardFx: {
      drive: 0.22,
      cutoff: 0.72,
      delay: 0.38,
      reverb: 0.56,
      wobble: 0.26,
      release: 0.95,
    },
    mixer: {
      chords: 0.66,
      strum: 0.76,
      keyboard: 0.56,
      theremin: 0.7,
      drum: 0.68,
      fx: 0.76,
      master: 0.86,
    },
    drumPatterns: [
      {
        id: 'drum-1',
        name: 'Drum 1 · Lo-Fi Pulse',
        genre: 'lofi_hiphop',
        customGrid: createStarterCustomRollGrid(),
      },
      {
        id: 'drum-2',
        name: 'Drum 2 · Electro Roll',
        genre: 'custom_roll',
        customGrid: {
          kick: [true, false, false, true, false, false, true, false, true, false, false, false, false, true, false, false],
          snare: [false, false, false, false, true, false, false, false, false, false, false, true, true, false, false, false],
          hihat: [true, false, true, true, true, false, true, false, true, true, true, false, true, false, true, true],
          clap: [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false],
        },
      },
      {
        id: 'drum-3',
        name: 'Drum 3 · Soft Bossa',
        genre: 'bossa_nova',
        customGrid: createEmptyCustomRollGrid(),
      },
    ],
    selectedDrumPatternId: 'drum-1',
    timeline: [
      {
        kind: 'loop',
        uid: 'demo1-loop-a',
        name: 'Loop A · Strofa',
        repeatCount: 2,
        drumPatternId: 'drum-1',
        blocks: [
          { kind: 'block', uid: 'demo1-b1', chordId: 'Am', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
          { kind: 'block', uid: 'demo1-b2', chordId: 'F', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
        ],
      },
      {
        kind: 'block',
        uid: 'demo1-bridge-1',
        chordId: 'C',
        duration: '2/4',
        drumPatternId: DRUM_PAUSE_ID,
      },
      {
        kind: 'block',
        uid: 'demo1-bridge-2',
        chordId: 'E7',
        duration: '2/4',
        drumPatternId: 'drum-2',
      },
      {
        kind: 'loop',
        uid: 'demo1-loop-b',
        name: 'Loop B · Climax',
        repeatCount: 2,
        drumPatternId: 'drum-2',
        blocks: [
          { kind: 'block', uid: 'demo1-b3', chordId: 'Dm', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
          { kind: 'block', uid: 'demo1-b4', chordId: 'E7', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
        ],
      },
    ],
  },
  {
    id: 'demo-neon-valdichiana',
    name: 'Neon Valdichiana Groove',
    isDemo: true,
    savedAt: '2026-01-01T00:00:00.000Z',
    bpm: 118,
    fxMode: 'overdrive',
    fxDrive: 0.28,
    fxTone: 0.78,
    strumInstrument: 'vibraphone',
    keyboardInstrument: 'modular_bass',
    keyboardOctave: -1,
    keyboardFx: {
      drive: 0.34,
      cutoff: 0.76,
      delay: 0.26,
      reverb: 0.28,
      wobble: 0.08,
      release: 0.42,
    },
    mixer: {
      chords: 0.66,
      strum: 0.8,
      keyboard: 0.54,
      theremin: 0.7,
      drum: 0.74,
      fx: 0.72,
      master: 0.86,
    },
    drumPatterns: [
      {
        id: 'drum-1',
        name: 'Drum 1 · 80s Pop',
        genre: 'synthpop_80s',
        customGrid: createStarterCustomRollGrid(),
      },
      {
        id: 'drum-2',
        name: 'Drum 2 · Electro Drive',
        genre: 'electro_techno',
        customGrid: createStarterCustomRollGrid(),
      },
      {
        id: 'drum-3',
        name: 'Drum 3 · Bossa',
        genre: 'bossa_nova',
        customGrid: createStarterCustomRollGrid(),
      },
    ],
    selectedDrumPatternId: 'drum-1',
    timeline: [
      {
        kind: 'loop',
        uid: 'demo2-loop-a',
        name: 'Loop A · Groove',
        repeatCount: 2,
        drumPatternId: 'drum-1',
        blocks: [
          { kind: 'block', uid: 'demo2-b1', chordId: 'C', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
          { kind: 'block', uid: 'demo2-b2', chordId: 'G', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
          { kind: 'block', uid: 'demo2-b3', chordId: 'Am', duration: '2/4', drumPatternId: DRUM_INHERIT_ID },
          { kind: 'block', uid: 'demo2-b4', chordId: 'F', duration: '2/4', drumPatternId: DRUM_INHERIT_ID },
        ],
      },
      {
        kind: 'block',
        uid: 'demo2-break',
        chordId: 'Dm',
        duration: '2/4',
        drumPatternId: DRUM_PAUSE_ID,
      },
      {
        kind: 'block',
        uid: 'demo2-turn',
        chordId: 'G7',
        duration: '2/4',
        drumPatternId: 'drum-2',
      },
    ],
  },
];

export function loadSavedSongsFromStorage(): SavedSongRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_SONGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is SavedSongRecord =>
        Boolean(s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.timeline))
    );
  } catch {
    return [];
  }
}

export function saveSongsToStorage(songs: readonly SavedSongRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVED_SONGS_STORAGE_KEY, JSON.stringify(songs));
  } catch {
    // ignore storage quota errors
  }
}

import { OmnichordChordDef, OmnichordDistortionMode } from './omnichordChords';
import {
  ChordLockGrid,
  createEmptyChordLockGrid,
  hasAnyMelodyNote,
  quantizeMidiToClosestChordRow,
  resolveChordLockRows,
  sanitizeChordLockGrid,
} from './omnichordPianoRoll';
import {
  CHORD_DURATION_STEPS,
  CUSTOM_ROLL_TRACKS,
  ChordStepDuration,
  CustomRollGrid,
  DEFAULT_KEYBOARD_FX,
  DEFAULT_KEYBOARD_INSTRUMENT,
  DEFAULT_KEYBOARD_OCTAVE,
  DEFAULT_MIXER_VOLUMES,
  DEFAULT_STRUM_FX,
  DEFAULT_STRUM_INSTRUMENT,
  DRUM_INHERIT_ID,
  DRUM_PAUSE_ID,
  DrumGenreId,
  DrumPatternSlot,
  MAX_DRUM_PATTERNS,
  OMNICHORD_STRUM_INSTRUMENTS,
  SavedSongRecord,
  SongSingleItem,
  SongTimelineItem,
  StrumInstrumentId,
  clampOmnichordBpm,
  cloneCustomRollGrid,
  createDefaultDrumPatterns,
  createEmptyCustomRollGrid,
  flattenSongTimeline,
  getDrumGenrePattern,
} from './omnichordSequencer';

const VALID_FX_MODES: readonly OmnichordDistortionMode[] = [
  'clean',
  'overdrive',
  'fuzz',
  'chorus',
  'bitcrush',
];

const VALID_DURATIONS: readonly ChordStepDuration[] = ['4/4', '2/4', '1/4'];

const VALID_INSTRUMENT_IDS = new Set<StrumInstrumentId>(
  OMNICHORD_STRUM_INSTRUMENTS.map((i) => i.id)
);

const VALID_GENRES = new Set<DrumGenreId>([
  'synthpop_80s',
  'bossa_nova',
  'lofi_hiphop',
  'electro_techno',
  'psytrance',
  'downtempo',
  'dance_hype',
  'custom_roll',
]);

// General MIDI Drum Map (Channel 10 / index 9)
const GM_DRUM_NOTES = {
  kick: 36,
  snare: 38,
  rim: 37,
  clap: 39,
  hihat: 42,
  openHat: 46,
  shaker: 70,
} as const;

export function formatSongDuration(
  timeline: readonly SongTimelineItem[],
  bpm: number,
  defaultDrumPatternId = 'drum-1'
): { bars: number; totalSteps16: number; seconds: number; label: string } {
  const segments = flattenSongTimeline(timeline, defaultDrumPatternId);
  let totalSteps16 = 0;
  for (let i = 0; i < segments.length; i++) {
    totalSteps16 += segments[i].steps16;
  }
  const bars = totalSteps16 / 16;
  const safeBpm = clampOmnichordBpm(bpm);
  const seconds = (totalSteps16 / 4) * (60 / safeBpm);
  const roundedSec = Math.max(0, Math.round(seconds));
  const mins = Math.floor(roundedSec / 60);
  const secs = roundedSec % 60;
  const barsLabel = Number.isInteger(bars) ? `${bars}` : bars.toFixed(1);
  return {
    bars,
    totalSteps16,
    seconds,
    label: `${barsLabel} ${bars === 1 ? 'battuta' : 'battute'} · ${mins}:${String(secs).padStart(2, '0')}`,
  };
}

/**
 * Copies any built-in genre groove into an editable 16-step CustomRollGrid.
 */
export function genrePatternToCustomRoll(genreId: DrumGenreId): CustomRollGrid {
  const grid = createEmptyCustomRollGrid();
  const pat = getDrumGenrePattern(genreId);
  const steps = pat.steps;
  for (let s = 0; s < 16; s++) {
    grid.kick[s] = (steps.kick?.[s] ?? 0) >= 0.3;
    grid.snare[s] = (steps.snare?.[s] ?? 0) >= 0.3;
    grid.hihat[s] = (steps.hihat?.[s] ?? 0) >= 0.25 || (steps.openHat?.[s] ?? 0) >= 0.4;
    grid.clap[s] =
      (steps.clap?.[s] ?? 0) >= 0.35 ||
      (steps.rim?.[s] ?? 0) >= 0.5;
  }
  return grid;
}

export function makeQuickDrumFill(
  kind: 'four_on_floor' | 'backbeat' | 'syncopated'
): CustomRollGrid {
  const grid = createEmptyCustomRollGrid();
  if (kind === 'four_on_floor') {
    grid.kick = [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false];
    grid.snare = [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false];
    grid.hihat = [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false];
    grid.clap = [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, true];
  } else if (kind === 'backbeat') {
    grid.kick = [true, false, false, false, false, false, true, false, true, false, false, false, false, false, false, false];
    grid.snare = [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false];
    grid.hihat = [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false];
    grid.clap = [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false];
  } else {
    grid.kick = [true, false, false, true, false, false, true, false, false, false, true, false, false, true, false, false];
    grid.snare = [false, false, false, false, true, false, false, false, false, true, false, false, true, false, false, true];
    grid.hihat = [true, true, false, true, true, false, true, true, true, false, true, true, false, true, true, false];
    grid.clap = [false, false, false, false, false, false, false, true, false, false, false, false, true, false, false, false];
  }
  return grid;
}

// ============================================================================
// PROJECT JSON EXPORT / IMPORT (Complete lossless Omnichord Studio snapshot)
// ============================================================================
export interface OmnichordExportBundle {
  format: 'mvcca-omnichord-song';
  version: 1;
  exportedAt: string;
  song: SavedSongRecord;
}

export function songToExportJson(song: SavedSongRecord): string {
  const bundle: OmnichordExportBundle = {
    format: 'mvcca-omnichord-song',
    version: 1,
    exportedAt: new Date().toISOString(),
    song,
  };
  return JSON.stringify(bundle, null, 2);
}

function clamp01(val: unknown, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(0, Math.min(1, n));
}

function sanitizeCustomGrid(raw: unknown): CustomRollGrid {
  if (!raw || typeof raw !== 'object') return createEmptyCustomRollGrid();
  const obj = raw as Record<string, unknown>;
  const out = createEmptyCustomRollGrid();
  for (const track of CUSTOM_ROLL_TRACKS) {
    const arr = obj[track.id];
    if (Array.isArray(arr)) {
      out[track.id] = Array.from({ length: 16 }, (_, i) => Boolean(arr[i]));
    }
  }
  return out;
}

export function parseImportedSongJson(
  rawText: string,
  validChordIds: Set<string>
): { ok: true; song: SavedSongRecord } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File JSON non valido o danneggiato.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Contenuto del file non riconosciuto.' };
  }

  const root = parsed as Record<string, unknown>;
  const rawSong = (
    root.format === 'mvcca-omnichord-song' && root.song && typeof root.song === 'object'
      ? root.song
      : root
  ) as Record<string, unknown>;

  if (!Array.isArray(rawSong.timeline)) {
    return { ok: false, error: 'Il file non contiene una sequenza di accordi Omnichord.' };
  }

  const name =
    typeof rawSong.name === 'string' && rawSong.name.trim().length > 0
      ? rawSong.name.trim().slice(0, 48)
      : 'Brano Importato';

  const sanitizeChord = (id: unknown): string => {
    if (typeof id === 'string' && validChordIds.has(id)) return id;
    return 'C';
  };
  const sanitizeDuration = (d: unknown): ChordStepDuration =>
    typeof d === 'string' && VALID_DURATIONS.includes(d as ChordStepDuration)
      ? (d as ChordStepDuration)
      : '4/4';

  const rawPatterns = Array.isArray(rawSong.drumPatterns) ? rawSong.drumPatterns : [];
  const patterns: DrumPatternSlot[] = rawPatterns
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .slice(0, MAX_DRUM_PATTERNS)
    .map((p, idx) => ({
      id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `drum-${idx + 1}`,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 28) : `Drum ${idx + 1}`,
      genre:
        typeof p.genre === 'string' && VALID_GENRES.has(p.genre as DrumGenreId)
          ? (p.genre as DrumGenreId)
          : 'synthpop_80s',
      customGrid: sanitizeCustomGrid(p.customGrid),
    }));
  const finalPatterns = patterns.length > 0 ? patterns : createDefaultDrumPatterns();
  const validDrumIds = new Set(finalPatterns.map((p) => p.id));

  const sanitizeDrumRef = (ref: unknown): string => {
    if (ref === DRUM_PAUSE_ID || ref === DRUM_INHERIT_ID) return ref;
    if (typeof ref === 'string' && validDrumIds.has(ref)) return ref;
    return DRUM_INHERIT_ID;
  };

  let uidSeq = 1;
  const makeId = (prefix: string) => `imp-${prefix}-${Date.now()}-${uidSeq++}`;

  const timeline: SongTimelineItem[] = [];
  for (const item of rawSong.timeline.slice(0, 28)) {
    if (!item || typeof item !== 'object') continue;
    const it = item as Record<string, unknown>;
    if (it.kind === 'loop' && Array.isArray(it.blocks)) {
      const blocks: SongSingleItem[] = it.blocks
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .slice(0, 16)
        .map((b) => ({
          kind: 'block',
          uid: makeId('blk'),
          chordId: sanitizeChord(b.chordId),
          duration: sanitizeDuration(b.duration),
          drumPatternId: sanitizeDrumRef(b.drumPatternId),
        }));
      if (blocks.length === 0) continue;
      const repeats =
        typeof it.repeatCount === 'number' && Number.isFinite(it.repeatCount)
          ? Math.max(1, Math.min(16, Math.round(it.repeatCount)))
          : 2;
      timeline.push({
        kind: 'loop',
        uid: makeId('loop'),
        name: typeof it.name === 'string' && it.name.trim() ? it.name.trim().slice(0, 28) : `Loop ${timeline.length + 1}`,
        repeatCount: repeats,
        drumPatternId: sanitizeDrumRef(it.drumPatternId),
        blocks,
      });
    } else if (typeof it.chordId === 'string') {
      timeline.push({
        kind: 'block',
        uid: makeId('blk'),
        chordId: sanitizeChord(it.chordId),
        duration: sanitizeDuration(it.duration),
        drumPatternId: sanitizeDrumRef(it.drumPatternId),
      });
    }
  }

  if (timeline.length === 0) {
    return { ok: false, error: 'Nessun blocco accordo valido trovato nel file.' };
  }

  const rawKbFx = (rawSong.keyboardFx && typeof rawSong.keyboardFx === 'object'
    ? rawSong.keyboardFx
    : {}) as Record<string, unknown>;
  const rawMixer = (rawSong.mixer && typeof rawSong.mixer === 'object'
    ? rawSong.mixer
    : {}) as Record<string, unknown>;

  const fxMode =
    typeof rawSong.fxMode === 'string' && VALID_FX_MODES.includes(rawSong.fxMode as OmnichordDistortionMode)
      ? (rawSong.fxMode as OmnichordDistortionMode)
      : DEFAULT_STRUM_FX.mode;

  const strumInstrument =
    typeof rawSong.strumInstrument === 'string' && VALID_INSTRUMENT_IDS.has(rawSong.strumInstrument as StrumInstrumentId)
      ? (rawSong.strumInstrument as StrumInstrumentId)
      : DEFAULT_STRUM_INSTRUMENT;

  const keyboardInstrument =
    typeof rawSong.keyboardInstrument === 'string' && VALID_INSTRUMENT_IDS.has(rawSong.keyboardInstrument as StrumInstrumentId)
      ? (rawSong.keyboardInstrument as StrumInstrumentId)
      : DEFAULT_KEYBOARD_INSTRUMENT;

  const rawOct = Number(rawSong.keyboardOctave);
  const keyboardOctave =
    rawOct <= -1 ? -1 : rawOct >= 1 ? 1 : DEFAULT_KEYBOARD_OCTAVE;

  const releaseRaw = Number(rawKbFx.release);
  const keyboardRelease =
    Number.isFinite(releaseRaw) ? Math.max(0.08, Math.min(2.2, releaseRaw)) : DEFAULT_KEYBOARD_FX.release;

  const selectedDrumPatternId =
    typeof rawSong.selectedDrumPatternId === 'string' && validDrumIds.has(rawSong.selectedDrumPatternId)
      ? rawSong.selectedDrumPatternId
      : finalPatterns[0].id;

  return {
    ok: true,
    song: {
      id: makeId('song'),
      name,
      savedAt: new Date().toISOString(),
      bpm: clampOmnichordBpm(Number(rawSong.bpm)),
      fxMode,
      fxDrive: clamp01(rawSong.fxDrive, DEFAULT_STRUM_FX.drive),
      fxTone: clamp01(rawSong.fxTone, DEFAULT_STRUM_FX.tone),
      strumInstrument,
      keyboardInstrument,
      keyboardOctave,
      keyboardFx: {
        drive: clamp01(rawKbFx.drive, DEFAULT_KEYBOARD_FX.drive),
        cutoff: clamp01(rawKbFx.cutoff, DEFAULT_KEYBOARD_FX.cutoff),
        delay: clamp01(rawKbFx.delay, DEFAULT_KEYBOARD_FX.delay),
        reverb: clamp01(rawKbFx.reverb, DEFAULT_KEYBOARD_FX.reverb),
        wobble: clamp01(rawKbFx.wobble, DEFAULT_KEYBOARD_FX.wobble),
        release: keyboardRelease,
      },
      mixer: {
        chords: clamp01(rawMixer.chords, DEFAULT_MIXER_VOLUMES.chords),
        strum: clamp01(rawMixer.strum, DEFAULT_MIXER_VOLUMES.strum),
        keyboard: clamp01(rawMixer.keyboard, DEFAULT_MIXER_VOLUMES.keyboard),
        theremin: clamp01(rawMixer.theremin, DEFAULT_MIXER_VOLUMES.theremin),
        drum: clamp01(rawMixer.drum, DEFAULT_MIXER_VOLUMES.drum),
        fx: clamp01(rawMixer.fx, DEFAULT_MIXER_VOLUMES.fx),
        master: clamp01(rawMixer.master, DEFAULT_MIXER_VOLUMES.master),
      },
      drumPatterns: finalPatterns.map((p) => ({
        ...p,
        customGrid: cloneCustomRollGrid(p.customGrid),
      })),
      selectedDrumPatternId,
      timeline,
      melodyEnabled: Boolean(rawSong.melodyEnabled),
      melodyInstrument:
        typeof rawSong.melodyInstrument === 'string' &&
        VALID_INSTRUMENT_IDS.has(rawSong.melodyInstrument as StrumInstrumentId)
          ? (rawSong.melodyInstrument as StrumInstrumentId)
          : keyboardInstrument,
      melodyGrid: rawSong.melodyGrid ? sanitizeChordLockGrid(rawSong.melodyGrid) : undefined,
    },
  };
}

// ============================================================================
// STANDARD MIDI FILE (SMF FORMAT 1) EXPORT
// ============================================================================
function encodeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.push((v & 0x7f) | 0x80);
    v >>= 7;
  }
  bytes.reverse();
  return bytes;
}

function writeUInt16BE(arr: number[], value: number): void {
  arr.push((value >> 8) & 0xff, value & 0xff);
}

function writeUInt32BE(arr: number[], value: number): void {
  arr.push(
    (value >> 24) & 0xff,
    (value >> 16) & 0xff,
    (value >> 8) & 0xff,
    value & 0xff
  );
}

function asciiBytes(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out.push(code >= 32 && code <= 126 ? code : 95);
  }
  return out;
}

function buildTrackChunk(events: Array<{ tick: number; data: number[] }>): number[] {
  const sorted = events
    .slice()
    .sort((a, b) => a.tick - b.tick);

  const trackData: number[] = [];
  let lastTick = 0;
  for (const ev of sorted) {
    const delta = Math.max(0, Math.floor(ev.tick - lastTick));
    lastTick = Math.max(lastTick, Math.floor(ev.tick));
    trackData.push(...encodeVarLen(delta), ...ev.data);
  }
  // End of Track meta event
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  const chunk: number[] = [];
  chunk.push(...asciiBytes('MTrk'));
  writeUInt32BE(chunk, trackData.length);
  chunk.push(...trackData);
  return chunk;
}

function freqToMidi(freq: number): number {
  return Math.max(0, Math.min(127, Math.round(69 + 12 * Math.log2(freq / 440))));
}

export function exportSongToMidi(
  song: SavedSongRecord,
  chordBank: readonly OmnichordChordDef[]
): Uint8Array {
  const PPQ = 480;
  const SIXTEENTH_TICKS = PPQ / 4; // 120 ticks
  const safeBpm = clampOmnichordBpm(song.bpm);
  const mpqn = Math.round(60_000_000 / safeBpm);

  const chordById = new Map<string, OmnichordChordDef>();
  for (const c of chordBank) chordById.set(c.id, c);

  const segments = flattenSongTimeline(song.timeline, song.selectedDrumPatternId || 'drum-1');

  // Track 0: Tempo & Metadata
  const nameBytes = asciiBytes(song.name.slice(0, 32));
  const tempoEvents: Array<{ tick: number; data: number[] }> = [
    { tick: 0, data: [0xff, 0x03, nameBytes.length, ...nameBytes] },
    {
      tick: 0,
      data: [0xff, 0x51, 0x03, (mpqn >> 16) & 0xff, (mpqn >> 8) & 0xff, mpqn & 0xff],
    },
    { tick: 0, data: [0xff, 0x58, 0x04, 4, 2, 24, 8] }, // 4/4 time signature
  ];

  // Track 1: Chords (MIDI Channel 0)
  const chordTrackName = asciiBytes('Omnichord Chords');
  const chordEvents: Array<{ tick: number; data: number[] }> = [
    { tick: 0, data: [0xff, 0x03, chordTrackName.length, ...chordTrackName] },
    { tick: 0, data: [0xc0, 19] }, // GM Church/Warm Organ pad voicing
  ];

  // Track 2: Drums (MIDI Channel 9 = GM Drum Kit)
  const drumTrackName = asciiBytes('Omnichord Drums');
  const drumEvents: Array<{ tick: number; data: number[] }> = [
    { tick: 0, data: [0xff, 0x03, drumTrackName.length, ...drumTrackName] },
  ];

  // Track 3: Chord-Locked Melody Piano Roll (MIDI Channel 1)
  const includeMelody = Boolean(song.melodyEnabled && hasAnyMelodyNote(song.melodyGrid));
  const melodyTrackName = asciiBytes('Omnichord Melody');
  const melodyEvents: Array<{ tick: number; data: number[] }> = [
    { tick: 0, data: [0xff, 0x03, melodyTrackName.length, ...melodyTrackName] },
    { tick: 0, data: [0xc1, 46] }, // GM Harp/Pluck lead voicing
  ];

  let cursorTick = 0;
  for (const seg of segments) {
    const segTicks = (CHORD_DURATION_STEPS[seg.duration] ?? 16) * SIXTEENTH_TICKS;
    const stepsCount = CHORD_DURATION_STEPS[seg.duration] ?? 16;
    const chord = chordById.get(seg.chordId) ?? chordBank[0];
    if (chord) {
      const noteLen = Math.max(60, segTicks - 18);
      for (const freq of chord.chordFreqs) {
        const midi = freqToMidi(freq);
        chordEvents.push({ tick: cursorTick, data: [0x90, midi, 92] });
        chordEvents.push({ tick: cursorTick + noteLen, data: [0x80, midi, 0] });
      }

      if (includeMelody && song.melodyGrid) {
        const lockedRows = resolveChordLockRows(chord);
        for (let s = 0; s < stepsCount; s++) {
          const st = s % 16;
          const hitTick = cursorTick + s * SIXTEENTH_TICKS;
          for (let r = 0; r < lockedRows.length; r++) {
            if (song.melodyGrid[r]?.[st]) {
              const midi = lockedRows[r].midi;
              melodyEvents.push({ tick: hitTick, data: [0x91, midi, 100] });
              melodyEvents.push({ tick: hitTick + SIXTEENTH_TICKS - 10, data: [0x81, midi, 0] });
            }
          }
        }
      }
    }

    if (seg.resolvedDrumPatternId !== DRUM_PAUSE_ID) {
      const slot =
        song.drumPatterns.find((p) => p.id === seg.resolvedDrumPatternId) ?? song.drumPatterns[0];
      if (slot) {
        if (slot.genre === 'custom_roll') {
          for (let s = 0; s < stepsCount; s++) {
            const st = s % 16;
            const hitTick = cursorTick + s * SIXTEENTH_TICKS;
            if (slot.customGrid.kick[st]) {
              drumEvents.push({ tick: hitTick, data: [0x99, GM_DRUM_NOTES.kick, 108] });
              drumEvents.push({ tick: hitTick + 60, data: [0x89, GM_DRUM_NOTES.kick, 0] });
            }
            if (slot.customGrid.snare[st]) {
              drumEvents.push({ tick: hitTick, data: [0x99, GM_DRUM_NOTES.snare, 100] });
              drumEvents.push({ tick: hitTick + 60, data: [0x89, GM_DRUM_NOTES.snare, 0] });
            }
            if (slot.customGrid.hihat[st]) {
              drumEvents.push({ tick: hitTick, data: [0x99, GM_DRUM_NOTES.hihat, 84] });
              drumEvents.push({ tick: hitTick + 45, data: [0x89, GM_DRUM_NOTES.hihat, 0] });
            }
            if (slot.customGrid.clap[st]) {
              drumEvents.push({ tick: hitTick, data: [0x99, GM_DRUM_NOTES.clap, 96] });
              drumEvents.push({ tick: hitTick + 60, data: [0x89, GM_DRUM_NOTES.clap, 0] });
            }
          }
        } else {
          const pat = getDrumGenrePattern(slot.genre);
          for (let s = 0; s < stepsCount; s++) {
            const st = s % 16;
            const swingTicks =
              st % 2 === 1 ? Math.round(SIXTEENTH_TICKS * Math.min(0.45, pat.swing)) : 0;
            const hitTick = cursorTick + s * SIXTEENTH_TICKS + swingTicks;
            (Object.keys(GM_DRUM_NOTES) as Array<keyof typeof GM_DRUM_NOTES>).forEach((voice) => {
              const vel = pat.steps[voice]?.[st] ?? 0;
              if (vel > 0.05) {
                const midiNote = GM_DRUM_NOTES[voice];
                const midiVel = Math.max(1, Math.min(127, Math.round(vel * 118)));
                drumEvents.push({ tick: hitTick, data: [0x99, midiNote, midiVel] });
                drumEvents.push({ tick: hitTick + 50, data: [0x89, midiNote, 0] });
              }
            });
          }
        }
      }
    }

    cursorTick += segTicks;
  }

  const trackCount = includeMelody ? 4 : 3;
  const header: number[] = [];
  header.push(...asciiBytes('MThd'));
  writeUInt32BE(header, 6);
  writeUInt16BE(header, 1); // Format 1 (multi-track)
  writeUInt16BE(header, trackCount);
  writeUInt16BE(header, PPQ);

  const bytes = [
    ...header,
    ...buildTrackChunk(tempoEvents),
    ...buildTrackChunk(chordEvents),
    ...buildTrackChunk(drumEvents),
    ...(includeMelody ? buildTrackChunk(melodyEvents) : []),
  ];
  return new Uint8Array(bytes);
}

// ============================================================================
// STANDARD MIDI FILE (SMF FORMAT 0 & 1) IMPORT
// ============================================================================
export interface MidiImportSuccess {
  ok: true;
  name: string;
  bpm: number;
  timeline: SongTimelineItem[];
  customDrumGrid: CustomRollGrid | null;
  melodyGrid: ChordLockGrid | null;
  warnings: string[];
}

export type MidiImportResult = MidiImportSuccess | { ok: false; error: string };

interface ParsedMidiNote {
  tick: number;
  channel: number;
  note: number;
  velocity: number;
}

function readUInt16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUInt32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readVarLen(bytes: Uint8Array, start: number): { value: number; next: number } {
  let value = 0;
  let idx = start;
  for (let i = 0; i < 4 && idx < bytes.length; i++) {
    const b = bytes[idx++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return { value, next: idx };
}

function matchBestChord(
  pitchClasses: number[],
  chordBank: readonly OmnichordChordDef[]
): OmnichordChordDef | null {
  if (pitchClasses.length === 0) return null;
  const counts = new Map<number, number>();
  for (const pc of pitchClasses) {
    const norm = ((pc % 12) + 12) % 12;
    counts.set(norm, (counts.get(norm) ?? 0) + 1);
  }
  const uniquePcs = Array.from(counts.keys());
  const bassPc = ((pitchClasses[0] % 12) + 12) % 12;

  let best: OmnichordChordDef | null = null;
  let bestScore = -Infinity;

  for (const chord of chordBank) {
    const chordPcs = chord.chordFreqs.map((f) => freqToMidi(f) % 12);
    const chordPcSet = new Set(chordPcs);
    let score = 0;
    for (const pc of uniquePcs) {
      const w = counts.get(pc) ?? 1;
      score += chordPcSet.has(pc) ? 3 * w : -2.2 * w;
    }
    // Slight bonus if every chord tone appears & if root matches bass
    let matchedTones = 0;
    for (const cpc of chordPcSet) {
      if (counts.has(cpc)) matchedTones++;
    }
    score += matchedTones * 1.4;
    if (chordPcs[0] === bassPc) score += 1.6;
    // Slight preference for triads over 7ths when tied
    if (chord.quality !== '7th') score += 0.35;

    if (score > bestScore) {
      bestScore = score;
      best = chord;
    }
  }
  return best;
}

export function importMidiToSong(
  bytes: Uint8Array,
  chordBank: readonly OmnichordChordDef[],
  fallbackName = 'Brano MIDI'
): MidiImportResult {
  if (bytes.length < 14) {
    return { ok: false, error: 'File MIDI troppo corto o non valido.' };
  }
  const headerTag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (headerTag !== 'MThd') {
    return { ok: false, error: 'Intestazione MIDI (MThd) mancante.' };
  }

  const headerLen = readUInt32BE(bytes, 4);
  const format = readUInt16BE(bytes, 8);
  const numTracks = readUInt16BE(bytes, 10);
  const division = readUInt16BE(bytes, 12);
  if (format > 2) {
    return { ok: false, error: 'Formato MIDI non supportato.' };
  }
  if ((division & 0x8000) !== 0 || division <= 0) {
    return { ok: false, error: 'Divisione temporale SMPTE non supportata (usa PPQ standard).' };
  }

  const ppq = division;
  const warnings: string[] = [];
  let bpm = 120;
  let tempoFound = false;
  let trackTitle = '';

  const notes: ParsedMidiNote[] = [];
  let pos = 8 + headerLen;

  for (let t = 0; t < numTracks && pos + 8 <= bytes.length; t++) {
    const tag = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    const trackLen = readUInt32BE(bytes, pos + 4);
    pos += 8;
    const end = Math.min(bytes.length, pos + trackLen);
    if (tag !== 'MTrk') {
      pos = end;
      continue;
    }

    let idx = pos;
    let tick = 0;
    let runningStatus = 0;

    while (idx < end) {
      const vl = readVarLen(bytes, idx);
      tick += vl.value;
      idx = vl.next;
      if (idx >= end) break;

      let status = bytes[idx];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        idx++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        if (idx >= end) break;
        const metaType = bytes[idx++];
        const ml = readVarLen(bytes, idx);
        idx = ml.next;
        const dataEnd = Math.min(end, idx + ml.value);
        if (metaType === 0x51 && !tempoFound && ml.value === 3 && idx + 3 <= end) {
          const mpqn = (bytes[idx] << 16) | (bytes[idx + 1] << 8) | bytes[idx + 2];
          if (mpqn > 0) {
            bpm = clampOmnichordBpm(60_000_000 / mpqn);
            tempoFound = true;
          }
        } else if (metaType === 0x03 && !trackTitle && ml.value > 0) {
          const text = String.fromCharCode(...bytes.slice(idx, dataEnd)).trim();
          if (text && !/^(omnichord|track)/i.test(text)) {
            trackTitle = text.slice(0, 36);
          }
        }
        idx = dataEnd;
      } else if (status === 0xf0 || status === 0xf7) {
        const sl = readVarLen(bytes, idx);
        idx = Math.min(end, sl.next + sl.value);
      } else {
        const eventType = status & 0xf0;
        const channel = status & 0x0f;
        if (eventType === 0xc0 || eventType === 0xd0) {
          idx = Math.min(end, idx + 1);
        } else if (idx + 1 < end) {
          const d1 = bytes[idx++];
          const d2 = bytes[idx++];
          if (eventType === 0x90 && d2 > 0) {
            notes.push({ tick, channel, note: d1, velocity: d2 });
          }
        } else {
          break;
        }
      }
    }

    pos = end;
  }

  if (notes.length === 0) {
    return { ok: false, error: 'Il file MIDI non contiene note utilizzabili.' };
  }

  const drumNotes = notes.filter((n) => n.channel === 9);
  const melodicNotes = notes.filter((n) => n.channel !== 9);

  // Quantize first active drum bar (16 sixteenth notes) into custom ROLL
  let customDrumGrid: CustomRollGrid | null = null;
  if (drumNotes.length > 0) {
    customDrumGrid = createEmptyCustomRollGrid();
    const sixteenth = ppq / 4;
    const barTicks = ppq * 4;
    const firstDrumBar = Math.floor(drumNotes[0].tick / barTicks) * barTicks;
    for (const dn of drumNotes) {
      const rel = dn.tick - firstDrumBar;
      if (rel < 0 || rel >= barTicks) continue;
      const step = Math.min(15, Math.max(0, Math.round(rel / sixteenth)));
      if (dn.note === 35 || dn.note === 36) customDrumGrid.kick[step] = true;
      else if (dn.note === 38 || dn.note === 40) customDrumGrid.snare[step] = true;
      else if (dn.note === 39 || dn.note === 37 || dn.note === 56) customDrumGrid.clap[step] = true;
      else if (dn.note === 42 || dn.note === 44 || dn.note === 46 || dn.note === 70) {
        customDrumGrid.hihat[step] = true;
      }
    }
    if (drumNotes.length > 16) {
      warnings.push('Batteria MIDI quantizzata sulla prima battuta attiva (16 step).');
    }
  }

  // Group melodic notes into half-bars / bars and match closest Omnichord chords
  const barTicks = ppq * 4;
  const halfBarTicks = ppq * 2;
  const timeline: SongTimelineItem[] = [];
  const MAX_BLOCKS = 24;

  if (melodicNotes.length > 0) {
    melodicNotes.sort((a, b) => a.tick - b.tick);
    const maxTick = melodicNotes[melodicNotes.length - 1].tick;
    const totalBars = Math.min(MAX_BLOCKS, Math.max(1, Math.ceil((maxTick + 1) / barTicks)));
    if (Math.ceil((maxTick + 1) / barTicks) > MAX_BLOCKS) {
      warnings.push(`Brano lungo: importate le prime ${MAX_BLOCKS} battute.`);
    }

    let uidCounter = 1;
    const makeUid = () => `mid-${Date.now()}-${uidCounter++}`;

    for (let b = 0; b < totalBars; b++) {
      const start = b * barTicks;
      const mid = start + halfBarTicks;
      const end = start + barTicks;

      const firstHalf = melodicNotes.filter((n) => n.tick >= start && n.tick < mid);
      const secondHalf = melodicNotes.filter((n) => n.tick >= mid && n.tick < end);

      if (firstHalf.length === 0 && secondHalf.length === 0) continue;

      const c1 = firstHalf.length > 0 ? matchBestChord(firstHalf.map((n) => n.note), chordBank) : null;
      const c2 = secondHalf.length > 0 ? matchBestChord(secondHalf.map((n) => n.note), chordBank) : null;

      if (c1 && c2 && c1.id !== c2.id && timeline.length + 2 <= MAX_BLOCKS) {
        timeline.push({
          kind: 'block',
          uid: makeUid(),
          chordId: c1.id,
          duration: '2/4',
          drumPatternId: DRUM_INHERIT_ID,
        });
        timeline.push({
          kind: 'block',
          uid: makeUid(),
          chordId: c2.id,
          duration: '2/4',
          drumPatternId: DRUM_INHERIT_ID,
        });
      } else {
        const barChord =
          matchBestChord([...firstHalf, ...secondHalf].map((n) => n.note), chordBank) ?? c1 ?? c2;
        if (barChord && timeline.length < MAX_BLOCKS) {
          timeline.push({
            kind: 'block',
            uid: makeUid(),
            chordId: barChord.id,
            duration: '4/4',
            drumPatternId: DRUM_INHERIT_ID,
          });
        }
      }
    }
  }

  if (timeline.length === 0) {
    // Drum-only MIDI fallback: create a 4-bar groove placeholder on C
    timeline.push(
      { kind: 'block', uid: `mid-${Date.now()}-1`, chordId: 'C', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
      { kind: 'block', uid: `mid-${Date.now()}-2`, chordId: 'C', duration: '4/4', drumPatternId: DRUM_INHERIT_ID }
    );
    warnings.push('Solo tracce di batteria trovate: creata una base di accordi in C.');
  } else {
    warnings.push('Accordi riconosciuti automaticamente come maggiori, minori o settima.');
  }

  // Quantize first active melodic channel bar (prefer channel 1 / melody track) onto chord-locked grid
  let melodyGrid: ChordLockGrid | null = null;
  const preferredMelodyNotes = melodicNotes.filter((n) => n.channel === 1);
  const melodySource = preferredMelodyNotes.length > 0 ? preferredMelodyNotes : melodicNotes;
  if (melodySource.length > 0 && timeline.length > 0) {
    const firstChordId =
      timeline[0].kind === 'block' ? timeline[0].chordId : timeline[0].blocks[0]?.chordId ?? 'C';
    const firstChord = chordBank.find((c) => c.id === firstChordId) ?? chordBank[0];
    if (firstChord) {
      melodyGrid = createEmptyChordLockGrid();
      const sixteenth = ppq / 4;
      const firstMelBar = Math.floor(melodySource[0].tick / barTicks) * barTicks;
      let count = 0;
      for (const mn of melodySource) {
        const rel = mn.tick - firstMelBar;
        if (rel < 0 || rel >= barTicks) continue;
        const step = Math.min(15, Math.max(0, Math.round(rel / sixteenth)));
        const row = quantizeMidiToClosestChordRow(mn.note, firstChord);
        melodyGrid[row][step] = true;
        count++;
      }
      if (count === 0) melodyGrid = null;
      else if (preferredMelodyNotes.length > 0) {
        warnings.push('Melodia MIDI importata e bloccata sui gradi dell’accordo (Piano Roll).');
      }
    }
  }

  return {
    ok: true,
    name: trackTitle || fallbackName.replace(/\.mid(i)?$/i, '').slice(0, 36) || 'Brano MIDI',
    bpm,
    timeline,
    customDrumGrid,
    melodyGrid,
    warnings,
  };
}

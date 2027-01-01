import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOmnichordBank } from './omnichordChords';
import {
  CHORD_LOCK_ROW_COUNT,
  CHORD_LOCK_STEP_COUNT,
  createMelodyPresetGrid,
  hasAnyMelodyNote,
  quantizeMidiToClosestChordRow,
  resolveChordLockRows,
  toggleChordLockCell,
} from './omnichordPianoRoll';
import { encodeStereoPcmToWav } from './omnichordWav';
import {
  DEFAULT_KEYBOARD_FX,
  DEFAULT_MIXER_VOLUMES,
  DRUM_GENRE_PATTERNS,
  SavedSongRecord,
  createDefaultDrumPatterns,
} from './omnichordSequencer';
import {
  exportSongToMidi,
  genrePatternToCustomRoll,
  importMidiToSong,
  parseImportedSongJson,
  songToExportJson,
} from './omnichordExport';

const BANK = buildOmnichordBank();

function midiPitchClass(freq: number): number {
  return ((Math.round(69 + 12 * Math.log2(freq / 440)) % 12) + 12) % 12;
}

test('New electronic/dance drum presets (psytrance, downtempo, dance_hype) are valid and copy cleanly to ROLL', () => {
  const expected = ['psytrance', 'downtempo', 'dance_hype'] as const;
  for (const id of expected) {
    const preset = DRUM_GENRE_PATTERNS.find((g) => g.id === id);
    assert.ok(preset, `Missing drum preset ${id}`);
    const roll = genrePatternToCustomRoll(id);
    assert.equal(roll.kick.length, 16);
    assert.ok(roll.kick.some(Boolean), `${id} should have at least one kick hit in ROLL`);
    assert.ok(roll.hihat.some(Boolean), `${id} should have at least one hihat hit in ROLL`);
  }
  const psy = DRUM_GENRE_PATTERNS.find((g) => g.id === 'psytrance')!;
  assert.equal(psy.defaultBpm, 138);
  assert.equal(psy.swing, 0);
  assert.deepEqual(
    [0, 4, 8, 12].map((s) => psy.steps.kick?.[s]),
    [1, 1, 1, 1]
  );
});

test('resolveChordLockRows strictly emits ONLY pitch classes belonging to the active chord', () => {
  const checkIds = ['C', 'Am', 'F#', 'G7', 'Eb', 'D7'];
  for (const id of checkIds) {
    const chord = BANK.find((c) => c.id === id);
    assert.ok(chord, `Missing chord ${id}`);
    const allowedPcs = new Set(chord.chordFreqs.map(midiPitchClass));
    const rows = resolveChordLockRows(chord);
    assert.equal(rows.length, CHORD_LOCK_ROW_COUNT);
    for (let i = 0; i < rows.length; i++) {
      const pc = ((rows[i].midi % 12) + 12) % 12;
      assert.ok(
        allowedPcs.has(pc),
        `Row ${i} (${rows[i].noteName}) of chord ${id} is outside allowed pitch classes`
      );
      if (i > 0) {
        assert.ok(rows[i].midi > rows[i - 1].midi, `Rows for ${id} must strictly ascend`);
      }
    }
  }
});

test('Melody presets & MIDI/JSON round-trip keep chord-locked melody notes valid', () => {
  const presets = ['arp_up', 'arp_down', 'up_down', 'bass_octave', 'psy_roll', 'pulse_chord'] as const;
  for (const p of presets) {
    const g = createMelodyPresetGrid(p);
    assert.equal(g.length, CHORD_LOCK_ROW_COUNT);
    assert.equal(g[0].length, CHORD_LOCK_STEP_COUNT);
    assert.ok(hasAnyMelodyNote(g), `Preset ${p} should contain notes`);
  }

  const baseGrid = createMelodyPresetGrid('arp_up');
  const toggled = toggleChordLockCell(baseGrid, 2, 1);
  assert.equal(toggled[2][1], true);
  assert.equal(baseGrid[2][1], false);

  const chordC = BANK.find((c) => c.id === 'C')!;
  assert.equal(quantizeMidiToClosestChordRow(60, chordC), 0); // C4 -> root row 0
  assert.equal(quantizeMidiToClosestChordRow(64, chordC), 1); // E4 -> 3rd row 1
  assert.equal(quantizeMidiToClosestChordRow(67, chordC), 2); // G4 -> 5th row 2

  const song: SavedSongRecord = {
    id: 'test-mel-song',
    name: 'Psy Test',
    savedAt: '2026-01-01T00:00:00.000Z',
    bpm: 138,
    fxMode: 'clean',
    fxDrive: 0.1,
    fxTone: 0.6,
    strumInstrument: 'harp',
    keyboardInstrument: 'modular_bass',
    keyboardOctave: 0,
    keyboardFx: { ...DEFAULT_KEYBOARD_FX },
    mixer: { ...DEFAULT_MIXER_VOLUMES },
    drumPatterns: createDefaultDrumPatterns(),
    selectedDrumPatternId: 'drum-1',
    timeline: [
      { kind: 'block', uid: 'b1', chordId: 'Am', duration: '4/4', drumPatternId: 'drum-1' },
      { kind: 'block', uid: 'b2', chordId: 'F', duration: '4/4', drumPatternId: 'drum-1' },
    ],
    melodyEnabled: true,
    melodyInstrument: 'modular_bass',
    melodyGrid: createMelodyPresetGrid('psy_roll'),
  };

  // JSON round-trip preserves melody
  const json = songToExportJson(song);
  const validChordIds = new Set(BANK.map((c) => c.id));
  const parsed = parseImportedSongJson(json, validChordIds);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.song.melodyEnabled, true);
    assert.equal(parsed.song.melodyInstrument, 'modular_bass');
    assert.ok(hasAnyMelodyNote(parsed.song.melodyGrid));
  }

  // MIDI export includes 4th track (Melody) and imports cleanly
  const midiBytes = exportSongToMidi(song, BANK);
  const numTracks = (midiBytes[10] << 8) | midiBytes[11];
  assert.equal(numTracks, 4, 'MIDI export should contain 4 tracks when melodyEnabled is true');
  const imported = importMidiToSong(midiBytes, BANK, 'psy-test.mid');
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.bpm, 138);
    assert.ok(imported.melodyGrid && hasAnyMelodyNote(imported.melodyGrid));
  }
});

test('encodeStereoPcmToWav emits valid 44-byte RIFF/WAVE header and clamps samples safely', () => {
  const sampleRate = 44100;
  const left = new Float32Array([0, 0.5, 1.5, -1.8, -0.25]);
  const right = new Float32Array([0, -0.5, 1.0, -1.0, 0.25]);
  const wav = encodeStereoPcmToWav(left, right, sampleRate);

  assert.equal(wav.length, 44 + left.length * 4);
  const riff = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
  const wave = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
  const fmt = String.fromCharCode(wav[12], wav[13], wav[14], wav[15]);
  const dataTag = String.fromCharCode(wav[36], wav[37], wav[38], wav[39]);
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(fmt, 'fmt ');
  assert.equal(dataTag, 'data');

  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  assert.equal(view.getUint16(20, true), 1); // PCM
  assert.equal(view.getUint16(22, true), 2); // Stereo
  assert.equal(view.getUint32(24, true), sampleRate);
  assert.equal(view.getUint16(34, true), 16); // 16-bit
  assert.equal(view.getInt16(44 + 2 * 4, true), 32767); // clamped +1.5 -> +32767
  assert.equal(view.getInt16(44 + 3 * 4, true), -32768); // clamped -1.8 -> -32768
});

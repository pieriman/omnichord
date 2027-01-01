import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOmnichordBank } from './omnichordChords';
import {
  OMNICHORD_DEMO_SONGS,
  SavedSongRecord,
  createEmptyCustomRollGrid,
} from './omnichordSequencer';
import {
  exportSongToMidi,
  formatSongDuration,
  genrePatternToCustomRoll,
  importMidiToSong,
  makeQuickDrumFill,
  parseImportedSongJson,
  songToExportJson,
} from './omnichordExport';

test('formatSongDuration calculates exact bars and mm:ss from timeline and BPM', () => {
  const info = formatSongDuration(
    [
      { kind: 'block', uid: '1', chordId: 'C', duration: '4/4', drumPatternId: 'inherit' },
      { kind: 'block', uid: '2', chordId: 'G', duration: '4/4', drumPatternId: 'inherit' },
    ],
    120
  );
  assert.equal(info.bars, 2);
  assert.equal(info.seconds, 4);
  assert.equal(info.label, '2 battute · 0:04');
});

test('genrePatternToCustomRoll and makeQuickDrumFill produce valid 16-step editable grids', () => {
  const pop = genrePatternToCustomRoll('synthpop_80s');
  assert.equal(pop.kick.length, 16);
  assert.equal(pop.kick[0], true);
  assert.equal(pop.snare[4], true);

  const techno = makeQuickDrumFill('four_on_floor');
  assert.equal(techno.kick[0], true);
  assert.equal(techno.kick[4], true);
  assert.equal(techno.kick[8], true);
  assert.equal(techno.kick[12], true);
});

test('JSON project export/import round-trips full song and rejects malformed input', () => {
  const bank = buildOmnichordBank(14);
  const validChordIds = new Set(bank.map((c) => c.id));
  const demo = OMNICHORD_DEMO_SONGS[0] as SavedSongRecord;

  const json = songToExportJson(demo);
  const parsed = parseImportedSongJson(json, validChordIds);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.song.name, demo.name);
    assert.equal(parsed.song.bpm, demo.bpm);
    assert.equal(parsed.song.timeline.length, demo.timeline.length);
    assert.equal(parsed.song.drumPatterns.length, demo.drumPatterns.length);
  }

  const bad = parseImportedSongJson('{not valid json', validChordIds);
  assert.equal(bad.ok, false);
  const empty = parseImportedSongJson('{"hello": "world"}', validChordIds);
  assert.equal(empty.ok, false);
});

test('MIDI (.mid) export and import round-trip BPM, chords, and drums accurately', () => {
  const bank = buildOmnichordBank(14);
  const song: SavedSongRecord = {
    ...(OMNICHORD_DEMO_SONGS[0] as SavedSongRecord),
    name: 'Test Roundtrip',
    bpm: 120,
    drumPatterns: [
      {
        id: 'drum-1',
        name: 'Custom Kick',
        genre: 'custom_roll',
        customGrid: {
          ...createEmptyCustomRollGrid(),
          kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
          snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
        },
      },
    ],
    selectedDrumPatternId: 'drum-1',
    timeline: [
      { kind: 'block', uid: 'b1', chordId: 'C', duration: '4/4', drumPatternId: 'drum-1' },
      { kind: 'block', uid: 'b2', chordId: 'Am', duration: '4/4', drumPatternId: 'drum-1' },
      { kind: 'block', uid: 'b3', chordId: 'F', duration: '4/4', drumPatternId: 'drum-1' },
      { kind: 'block', uid: 'b4', chordId: 'G', duration: '4/4', drumPatternId: 'drum-1' },
    ],
  };

  const midiBytes = exportSongToMidi(song, bank);
  assert.ok(midiBytes.length > 80);
  assert.equal(String.fromCharCode(...midiBytes.slice(0, 4)), 'MThd');

  const imported = importMidiToSong(midiBytes, bank, 'Fallback.mid');
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.bpm, 120);
    assert.equal(imported.timeline.length, 4);
    assert.deepEqual(
      imported.timeline.map((t) => (t.kind === 'block' ? t.chordId : '')),
      ['C', 'Am', 'F', 'G']
    );
    assert.ok(imported.customDrumGrid);
    assert.equal(imported.customDrumGrid?.kick[0], true);
    assert.equal(imported.customDrumGrid?.kick[4], true);
    assert.equal(imported.customDrumGrid?.snare[4], true);
    assert.equal(imported.customDrumGrid?.snare[12], true);
  }
});

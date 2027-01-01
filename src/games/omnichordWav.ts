import { OmnichordChordDef } from './omnichordChords';
import {
  hasAnyMelodyNote,
  resolveChordLockRows,
} from './omnichordPianoRoll';
import {
  CHORD_DURATION_STEPS,
  DRUM_PAUSE_ID,
  DrumPresetGenreId,
  SavedSongRecord,
  StrumInstrumentId,
  clampOmnichordBpm,
  flattenSongTimeline,
  getDrumGenrePattern,
  getStepSwingOffsetSec,
  sixteenthDurationSec,
} from './omnichordSequencer';

/**
 * Pure, Node-testable stereo 16-bit PCM RIFF/WAVE encoder.
 * Interleaves left & right float32 channels in [-1, 1] with a valid 44-byte header.
 */
export function encodeStereoPcmToWav(
  left: Float32Array,
  right: Float32Array,
  sampleRate = 44100
): Uint8Array {
  const frameCount = Math.min(left.length, right.length);
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF Header
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');

  // fmt chunk
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit

  // data chunk
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    const l = Math.max(-1, Math.min(1, Number.isFinite(left[i]) ? left[i] : 0));
    const r = Math.max(-1, Math.min(1, Number.isFinite(right[i]) ? right[i] : 0));
    view.setInt16(offset, l < 0 ? Math.round(l * 0x8000) : Math.round(l * 0x7fff), true);
    view.setInt16(offset + 2, r < 0 ? Math.round(r * 0x8000) : Math.round(r * 0x7fff), true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}

function scheduleOfflineKick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  t: number,
  vel: number,
  genre: DrumPresetGenreId
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = genre === 'lofi_hiphop' || genre === 'downtempo' ? 'triangle' : 'sine';
  const startFreq =
    genre === 'psytrance'
      ? 195
      : genre === 'electro_techno' || genre === 'dance_hype'
        ? 168
        : genre === 'synthpop_80s'
          ? 148
          : genre === 'bossa_nova'
            ? 96
            : 118;
  const endFreq = genre === 'bossa_nova' ? 52 : genre === 'psytrance' ? 40 : 44;
  const decay = genre === 'psytrance' ? 0.19 : genre === 'downtempo' ? 0.28 : 0.23;

  osc.frequency.setValueAtTime(startFreq, t);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + (genre === 'psytrance' ? 0.05 : 0.07));
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(0.46 * vel, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(t);
  osc.stop(t + decay + 0.02);
}

function scheduleOfflineNoiseHit(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  t: number,
  filterType: BiquadFilterType,
  freq: number,
  q: number,
  gainPeak: number,
  decay: number
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, t);
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(Math.max(0.0002, gainPeak), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + decay + 0.02);
}

function scheduleOfflineMelodyTone(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  freq: number,
  t: number,
  durSec: number,
  inst: StrumInstrumentId
): void {
  const gain = ctx.createGain();
  gain.connect(dest);
  const safeDur = Math.max(0.09, durSec);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const osc2Gain = ctx.createGain();

  if (inst === 'modular_bass') {
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(freq * 0.5, t);
    osc2Gain.gain.value = 0.28;
  } else if (inst === 'chiptune') {
    osc1.type = 'square';
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(freq * 2, t);
    osc2Gain.gain.value = 0.14;
  } else if (inst === 'organ') {
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, t);
    osc2Gain.gain.value = 0.3;
  } else {
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * (inst === 'vibraphone' ? 2.756 : 2), t);
    osc2Gain.gain.value = inst === 'rhodes' ? 0.16 : 0.22;
  }

  osc1.frequency.setValueAtTime(freq, t);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(
    inst === 'modular_bass' ? Math.min(4800, freq * 5) : 3800,
    t
  );
  if (inst === 'modular_bass') {
    lp.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.5), t + safeDur);
  }

  const peak = inst === 'chiptune' ? 0.085 : 0.15;
  gain.gain.setValueAtTime(0.0005, t);
  gain.gain.linearRampToValueAtTime(peak, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + safeDur);

  osc1.connect(lp);
  osc2.connect(osc2Gain);
  osc2Gain.connect(lp);
  lp.connect(gain);

  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + safeDur + 0.02);
  osc2.stop(t + safeDur + 0.02);
}

/**
 * Offline renders the complete song (chords + chord-locked melody piano roll + drums)
 * faster-than-realtime into a stereo 16-bit PCM .wav Blob.
 */
export async function renderSongToWavBlob(
  song: SavedSongRecord,
  chordBank: readonly OmnichordChordDef[],
  sampleRate = 44100
): Promise<Blob> {
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext non disponibile in questo browser.');
  }

  const bpm = clampOmnichordBpm(song.bpm);
  const stepSec = sixteenthDurationSec(bpm);
  const segments = flattenSongTimeline(song.timeline, song.selectedDrumPatternId || 'drum-1');

  let totalSteps16 = 0;
  for (const seg of segments) {
    totalSteps16 += CHORD_DURATION_STEPS[seg.duration] ?? 16;
  }
  const tailSec = 0.85;
  const durationSec = Math.max(1, totalSteps16 * stepSec + tailSec);
  const totalFrames = Math.ceil(durationSec * sampleRate);

  const ctx = new OfflineCtx(2, totalFrames, sampleRate);

  // Master limiter + buses
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 12;
  limiter.ratio.value = 5;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.14;
  limiter.connect(ctx.destination);

  const masterBus = ctx.createGain();
  masterBus.gain.value = Math.max(0, Math.min(1, song.mixer.master));
  masterBus.connect(limiter);

  const chordBus = ctx.createGain();
  chordBus.gain.value = Math.max(0, Math.min(1, song.mixer.chords));
  const chordFilter = ctx.createBiquadFilter();
  chordFilter.type = 'lowpass';
  chordFilter.frequency.value = 1520;
  chordFilter.Q.value = 0.78;
  chordFilter.connect(chordBus);
  chordBus.connect(masterBus);

  const melodyBus = ctx.createGain();
  melodyBus.gain.value = Math.max(0, Math.min(1, song.mixer.keyboard)) * 0.72;
  melodyBus.connect(masterBus);

  const drumBus = ctx.createGain();
  drumBus.gain.value = Math.max(0, Math.min(1, song.mixer.drum));
  drumBus.connect(masterBus);

  // Shared white noise buffer for drum synthesis (deterministic PRNG for consistent bounces)
  const noiseLen = Math.floor(sampleRate * 0.5);
  const noiseBuffer = ctx.createBuffer(1, noiseLen, sampleRate);
  const nd = noiseBuffer.getChannelData(0);
  let seed = 0x51a27b;
  for (let i = 0; i < noiseLen; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    nd[i] = (seed / 0xffffffff) * 2 - 1;
  }

  const chordById = new Map<string, OmnichordChordDef>();
  for (const c of chordBank) chordById.set(c.id, c);

  const renderMelody = Boolean(song.melodyEnabled && hasAnyMelodyNote(song.melodyGrid));
  const melodyGrid = song.melodyGrid;
  const melodyInst: StrumInstrumentId = song.melodyInstrument ?? song.keyboardInstrument ?? 'harp';

  let cursorStep = 0;
  for (const seg of segments) {
    const segSteps = CHORD_DURATION_STEPS[seg.duration] ?? 16;
    const segStart = cursorStep * stepSec;
    const segDur = segSteps * stepSec;
    const chord = chordById.get(seg.chordId) ?? chordBank[0];

    // 1. Chord Pad
    if (chord) {
      const chordGain = ctx.createGain();
      chordGain.gain.setValueAtTime(0.0001, segStart);
      chordGain.gain.linearRampToValueAtTime(0.14, segStart + 0.025);
      chordGain.gain.setValueAtTime(0.135, Math.max(segStart + 0.04, segStart + segDur - 0.04));
      chordGain.gain.exponentialRampToValueAtTime(0.0001, segStart + segDur + 0.03);
      chordGain.connect(chordFilter);

      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(chord.chordFreqs[0] * 0.5, segStart);
      const subG = ctx.createGain();
      subG.gain.value = 0.34;
      sub.connect(subG);
      subG.connect(chordGain);
      sub.start(segStart);
      sub.stop(segStart + segDur + 0.05);

      chord.chordFreqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(f, segStart);
        osc.detune.setValueAtTime(idx % 2 === 0 ? -4.5 : 4.5, segStart);
        const vg = ctx.createGain();
        vg.gain.value = idx === 0 ? 0.38 : 0.22;
        osc.connect(vg);
        vg.connect(chordGain);
        osc.start(segStart);
        osc.stop(segStart + segDur + 0.05);
      });
    }

    // 2. Chord-Locked Melody Piano Roll
    if (renderMelody && melodyGrid && chord) {
      const lockedRows = resolveChordLockRows(chord);
      for (let s = 0; s < segSteps; s++) {
        const st = s % 16;
        const when = segStart + s * stepSec;
        for (let r = 0; r < lockedRows.length; r++) {
          if (melodyGrid[r]?.[st]) {
            scheduleOfflineMelodyTone(
              ctx,
              melodyBus,
              lockedRows[r].freq,
              when,
              Math.max(0.14, stepSec * 1.45),
              melodyInst
            );
          }
        }
      }
    }

    // 3. Drums (Genre Preset or Custom ROLL)
    if (seg.resolvedDrumPatternId !== DRUM_PAUSE_ID) {
      const slot =
        song.drumPatterns.find((p) => p.id === seg.resolvedDrumPatternId) ?? song.drumPatterns[0];
      if (slot) {
        if (slot.genre === 'custom_roll') {
          for (let s = 0; s < segSteps; s++) {
            const st = s % 16;
            const when = segStart + s * stepSec;
            if (slot.customGrid.kick[st]) scheduleOfflineKick(ctx, drumBus, when, 1.0, 'electro_techno');
            if (slot.customGrid.snare[st]) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'bandpass', 2100, 1.0, 0.28, 0.14);
            }
            if (slot.customGrid.hihat[st]) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'highpass', 7600, 0.7, 0.095, 0.05);
            }
            if (slot.customGrid.clap[st]) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'bandpass', 1350, 1.3, 0.26, 0.13);
            }
          }
        } else {
          const pat = getDrumGenrePattern(slot.genre);
          for (let s = 0; s < segSteps; s++) {
            const st = s % 16;
            const swing = getStepSwingOffsetSec(st, bpm, pat.swing);
            const when = segStart + s * stepSec + swing;
            const kickVel = pat.steps.kick?.[st] ?? 0;
            const snareVel = pat.steps.snare?.[st] ?? 0;
            const clapVel = pat.steps.clap?.[st] ?? 0;
            const rimVel = pat.steps.rim?.[st] ?? 0;
            const hatVel = pat.steps.hihat?.[st] ?? 0;
            const openHatVel = pat.steps.openHat?.[st] ?? 0;
            const shakerVel = pat.steps.shaker?.[st] ?? 0;

            if (kickVel > 0) scheduleOfflineKick(ctx, drumBus, when, kickVel, slot.genre);
            if (snareVel > 0) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'bandpass', 2000, 0.9, 0.26 * snareVel, 0.15);
            }
            if (clapVel > 0) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'bandpass', 1350, 1.4, 0.25 * clapVel, 0.14);
            }
            if (rimVel > 0) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'bandpass', 980, 3.2, 0.2 * rimVel, 0.045);
            }
            if (hatVel > 0) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'highpass', 7400, 0.7, 0.11 * hatVel, 0.05);
            }
            if (openHatVel > 0) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'highpass', 7200, 0.7, 0.13 * openHatVel, 0.2);
            }
            if (shakerVel > 0) {
              scheduleOfflineNoiseHit(ctx, drumBus, noiseBuffer, when, 'bandpass', 6200, 1.1, 0.08 * shakerVel, 0.055);
            }
          }
        }
      }
    }

    cursorStep += segSteps;
  }

  const rendered = await ctx.startRendering();
  const left = rendered.getChannelData(0);
  const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;
  const wavBytes = encodeStereoPcmToWav(left, right, rendered.sampleRate);
  return new Blob([wavBytes.slice().buffer as ArrayBuffer], { type: 'audio/wav' });
}

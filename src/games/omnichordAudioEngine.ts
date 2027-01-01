import { OmnichordDistortionMode, buildWaveShaperCurve } from './omnichordChords';
import {
  CustomRollGrid,
  DEFAULT_KEYBOARD_FX,
  DEFAULT_MIXER_VOLUMES,
  DrumGenreId,
  DrumPresetGenreId,
  KeyboardFxSettings,
  StrumInstrumentId,
  StudioMixerVolumes,
  ThereminWaveform,
  computeFxGainStaging,
  computeKeyboardFxGains,
  getDrumGenrePattern,
} from './omnichordSequencer';

interface VoiceSlot {
  oscs: OscillatorNode[];
  nodes: AudioNode[];
  gain: GainNode;
  wobbleGain?: GainNode;
  releaseBaseSec: number;
  stopped: boolean;
}

const MAX_CONCURRENT_HARP_VOICES = 18;
const MAX_CONCURRENT_KB_VOICES = 16;

/**
 * Autonomous, zero-lag studio Web Audio engine dedicated strictly to the Omnichord modal.
 *
 * Architecture:
 * - 7 Independent Analog-Console Mixer Gain Buses:
 *   Accordi (chords), Strumplate (strum), Tastiera (keyboard), Theremin (theremin),
 *   Drum (drum), FX Return (fx), and MASTER (master).
 * - Dedicated Keyboard FX Rack (Drive WaveShaper, Cutoff Filter, Delay/Echo, Space Reverb,
 *   Tape Wobble LFO modulation, and Release envelope scaling).
 * - Continuous click-free Theremin voice (exponential pitch glissando + Y-axis gain +
 *   Sine/Triangle/Ondes morph + Vibrato LFO).
 * - 10 Shared Instruments playable on both Strumplate and 2-Octave Keyboard (6 classic +
 *   4 expressive electronic timbres: Ondes Martenot, Kid Pad, Modular Bass, Tape Wobble).
 */
export class OmnichordAudioEngine {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordChunks: Blob[] = [];
  private recordMimeType = 'audio/webm';
  private recordExt = 'webm';

  // 7 Mixer Channel Buses
  private chordBus: GainNode | null = null;
  private strumBus: GainNode | null = null;
  private keyboardBus: GainNode | null = null;
  private thereminBus: GainNode | null = null;
  private drumBus: GainNode | null = null;
  private fxReturnBus: GainNode | null = null;
  private masterBus: GainNode | null = null;

  // Shared Chord + Strumplate FX Chain
  private chordWarmFilter: BiquadFilterNode | null = null;
  private synthFxBus: GainNode | null = null;
  private preGain: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusWet: GainNode | null = null;
  private synthOutGain: GainNode | null = null;

  // Dedicated Keyboard FX Chain
  private kbPreGain: GainNode | null = null;
  private kbShaper: WaveShaperNode | null = null;
  private kbCutoffFilter: BiquadFilterNode | null = null;
  private kbDryGain: GainNode | null = null;
  private kbDelayNode: DelayNode | null = null;
  private kbDelayFeedback: GainNode | null = null;
  private kbDelaySend: GainNode | null = null;
  private kbReverbNode: ConvolverNode | null = null;
  private kbReverbSend: GainNode | null = null;
  private kbWobbleLfo: OscillatorNode | null = null;

  // Continuous Theremin Voice
  private thereminOsc1: OscillatorNode | null = null;
  private thereminOsc2: OscillatorNode | null = null;
  private thereminOsc2Mix: GainNode | null = null;
  private thereminFilter: BiquadFilterNode | null = null;
  private thereminVibLfo: OscillatorNode | null = null;
  private thereminVibDepth: GainNode | null = null;
  private thereminVoiceGain: GainNode | null = null;
  private thereminReverbSend: GainNode | null = null;

  // Active voices tracking
  private activeChordOscs: OscillatorNode[] = [];
  private activeChordGain: GainNode | null = null;
  private fadeTimeouts = new Set<number>();
  private harpVoices: VoiceSlot[] = [];
  private kbVoices = new Map<string, VoiceSlot>();
  private kbVoiceOrder: string[] = [];

  // Parameters
  private fxMode: OmnichordDistortionMode = 'clean';
  private fxDrive = 0.45;
  private fxTone = 0.72;
  private strumInstrument: StrumInstrumentId = 'harp';
  private keyboardInstrument: StrumInstrumentId = 'ondes_martenot';
  private keyboardFx: KeyboardFxSettings = { ...DEFAULT_KEYBOARD_FX };
  private mixer: StudioMixerVolumes = { ...DEFAULT_MIXER_VOLUMES };

  private lastStrumOndesFreq = 440;
  private lastKbOndesFreq = 440;
  private lastCurveKey = '';
  private lastKbCurveKey = '';
  private thereminWaveform: ThereminWaveform = 'ondes';
  private disposed = false;

  public totalHarpNotesPlayed = 0;
  public totalKeyboardNotesPlayed = 0;
  public totalDrumStepsPlayed = 0;
  public totalChordStarts = 0;

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public get activeChordVoiceCount(): number {
    return this.activeChordOscs.length;
  }

  public get isReady(): boolean {
    return this.ctx !== null && !this.disposed;
  }

  public get contextState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  public isRecordingSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      typeof AudioContext !== 'undefined'
    );
  }

  public isRecording(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === 'recording';
  }

  public startRecording(): boolean {
    if (!this.isRecordingSupported()) return false;
    const ctx = this.unlock();
    if (!ctx || !this.masterLimiter) return false;
    if (this.isRecording()) return true;

    try {
      if (!this.recordDest && typeof ctx.createMediaStreamDestination === 'function') {
        const dest = ctx.createMediaStreamDestination();
        this.masterLimiter.connect(dest);
        this.recordDest = dest;
      }
      if (!this.recordDest) return false;

      const candidates = [
        { mime: 'audio/webm;codecs=opus', ext: 'webm' },
        { mime: 'audio/webm', ext: 'webm' },
        { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
        { mime: 'audio/mp4', ext: 'm4a' },
      ];
      let chosenMime = '';
      let chosenExt = 'webm';
      for (const c of candidates) {
        if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(c.mime)) {
          chosenMime = c.mime;
          chosenExt = c.ext;
          break;
        }
      }

      const recorder = chosenMime
        ? new MediaRecorder(this.recordDest.stream, { mimeType: chosenMime })
        : new MediaRecorder(this.recordDest.stream);

      this.recordChunks = [];
      this.recordMimeType = chosenMime || recorder.mimeType || 'audio/webm';
      this.recordExt = chosenExt;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordChunks.push(ev.data);
        }
      };
      recorder.start(250);
      this.mediaRecorder = recorder;
      return true;
    } catch {
      this.mediaRecorder = null;
      this.recordChunks = [];
      return false;
    }
  }

  public stopRecording(): Promise<{ blob: Blob; mimeType: string; ext: string } | null> {
    const rec = this.mediaRecorder;
    if (!rec) return Promise.resolve(null);
    this.mediaRecorder = null;

    if (rec.state === 'inactive') {
      const blob =
        this.recordChunks.length > 0
          ? new Blob(this.recordChunks, { type: this.recordMimeType })
          : null;
      this.recordChunks = [];
      return Promise.resolve(
        blob ? { blob, mimeType: this.recordMimeType, ext: this.recordExt } : null
      );
    }

    return new Promise((resolve) => {
      const finish = () => {
        const blob =
          this.recordChunks.length > 0
            ? new Blob(this.recordChunks, { type: this.recordMimeType })
            : null;
        this.recordChunks = [];
        resolve(blob ? { blob, mimeType: this.recordMimeType, ext: this.recordExt } : null);
      };
      rec.onstop = finish;
      rec.onerror = () => finish();
      try {
        rec.stop();
      } catch {
        finish();
      }
    });
  }

  public unlock(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;

    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
    } catch {
      ctx = new AudioCtx();
    }

    // Master Limiter -> Destination
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 14;
    limiter.ratio.value = 4.5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.14;
    limiter.connect(ctx.destination);

    // Master Bus + FX Return Bus
    const masterBus = ctx.createGain();
    masterBus.gain.value = this.mixer.master;
    masterBus.connect(limiter);

    const fxReturnBus = ctx.createGain();
    fxReturnBus.gain.value = this.mixer.fx;
    fxReturnBus.connect(masterBus);

    // ------------------------------------------------------------------------
    // BUS 1 & 2: CHORDS + STRUMPLATE -> SHARED WAVESHAPER & SPACE CHORUS
    // ------------------------------------------------------------------------
    const chordBus = ctx.createGain();
    chordBus.gain.value = this.mixer.chords;

    const strumBus = ctx.createGain();
    strumBus.gain.value = this.mixer.strum;

    const chordWarmFilter = ctx.createBiquadFilter();
    chordWarmFilter.type = 'lowpass';
    chordWarmFilter.frequency.value = 1480;
    chordWarmFilter.Q.value = 0.78;
    chordWarmFilter.connect(chordBus);

    const synthFxBus = ctx.createGain();
    synthFxBus.gain.value = 1.0;
    chordBus.connect(synthFxBus);
    strumBus.connect(synthFxBus);

    const preGain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.oversample = '2x';
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.Q.value = 0.85;

    const synthOutGain = ctx.createGain();
    synthOutGain.gain.value = 0.94;

    const chorusDelay = ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.019;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 0.52;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = 0.0055;
    const chorusWet = ctx.createGain();
    chorusWet.gain.value = 0;

    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();

    synthFxBus.connect(preGain);
    preGain.connect(shaper);
    shaper.connect(toneFilter);
    toneFilter.connect(synthOutGain);
    synthOutGain.connect(masterBus);

    toneFilter.connect(chorusDelay);
    chorusDelay.connect(chorusWet);
    chorusWet.connect(fxReturnBus);

    // ------------------------------------------------------------------------
    // BUS 3: KEYBOARD -> DEDICATED FX RACK (Drive, Cutoff, Echo, Space Reverb, Wobble)
    // ------------------------------------------------------------------------
    const keyboardBus = ctx.createGain();
    keyboardBus.gain.value = this.mixer.keyboard * 0.46;

    const kbPreGain = ctx.createGain();
    const kbShaper = ctx.createWaveShaper();
    kbShaper.oversample = '2x';
    const kbCutoffFilter = ctx.createBiquadFilter();
    kbCutoffFilter.type = 'lowpass';
    kbCutoffFilter.Q.value = 1.15;

    const kbDryGain = ctx.createGain();
    kbDryGain.gain.value = computeKeyboardFxGains(this.keyboardFx.drive).dryGain;

    const kbDelayNode = ctx.createDelay(1.0);
    kbDelayNode.delayTime.value = 0.31;
    const kbDelayFeedback = ctx.createGain();
    kbDelayFeedback.gain.value = 0.34;
    const kbDelayFilter = ctx.createBiquadFilter();
    kbDelayFilter.type = 'lowpass';
    kbDelayFilter.frequency.value = 2800;
    const kbDelaySend = ctx.createGain();
    kbDelaySend.gain.value = this.keyboardFx.delay;

    kbDelayNode.connect(kbDelayFilter);
    kbDelayFilter.connect(kbDelayFeedback);
    kbDelayFeedback.connect(kbDelayNode);
    kbDelayFilter.connect(fxReturnBus);

    // Algorithmic Impulse Response Reverb (warm studio hall, zero external files)
    const sampleRate = ctx.sampleRate || 44100;
    const irLength = Math.floor(sampleRate * 1.9);
    const irBuffer = ctx.createBuffer(2, irLength, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const chData = irBuffer.getChannelData(ch);
      for (let i = 0; i < irLength; i++) {
        const decay = Math.pow(1 - i / irLength, 2.7);
        chData[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }
    const kbReverbNode = ctx.createConvolver();
    kbReverbNode.buffer = irBuffer;
    const kbReverbSend = ctx.createGain();
    kbReverbSend.gain.value = this.keyboardFx.reverb;
    kbReverbNode.connect(fxReturnBus);

    // Continuous Tape Wobble LFO shared by active Keyboard voices
    const kbWobbleLfo = ctx.createOscillator();
    kbWobbleLfo.type = 'sine';
    kbWobbleLfo.frequency.value = 3.8;
    kbWobbleLfo.start();

    keyboardBus.connect(kbPreGain);
    kbPreGain.connect(kbShaper);
    kbShaper.connect(kbCutoffFilter);
    kbCutoffFilter.connect(kbDryGain);
    kbDryGain.connect(masterBus);

    kbCutoffFilter.connect(kbDelaySend);
    kbDelaySend.connect(kbDelayNode);

    kbCutoffFilter.connect(kbReverbSend);
    kbReverbSend.connect(kbReverbNode);

    // ------------------------------------------------------------------------
    // BUS 4: CONTINUOUS REAL-TIME THEREMIN SYNTHESIZER
    // ------------------------------------------------------------------------
    const thereminBus = ctx.createGain();
    thereminBus.gain.value = this.mixer.theremin;

    const thereminOsc1 = ctx.createOscillator();
    const thereminOsc2 = ctx.createOscillator();
    thereminOsc2.type = 'triangle';
    const thereminOsc2Mix = ctx.createGain();
    thereminOsc2Mix.gain.value = 0.25;

    const thereminFilter = ctx.createBiquadFilter();
    thereminFilter.type = 'lowpass';
    thereminFilter.frequency.value = 3400;
    thereminFilter.Q.value = 1.4;

    const thereminVibLfo = ctx.createOscillator();
    thereminVibLfo.type = 'sine';
    thereminVibLfo.frequency.value = 5.4;
    const thereminVibDepth = ctx.createGain();
    thereminVibDepth.gain.value = 8;

    thereminVibLfo.connect(thereminVibDepth);
    thereminVibDepth.connect(thereminOsc1.detune);
    thereminVibDepth.connect(thereminOsc2.detune);

    const thereminVoiceGain = ctx.createGain();
    thereminVoiceGain.gain.value = 0;

    thereminOsc1.connect(thereminFilter);
    thereminOsc2.connect(thereminOsc2Mix);
    thereminOsc2Mix.connect(thereminFilter);
    thereminFilter.connect(thereminVoiceGain);
    thereminVoiceGain.connect(thereminBus);

    const thereminReverbSend = ctx.createGain();
    thereminReverbSend.gain.value = 0.34;
    thereminBus.connect(masterBus);
    thereminBus.connect(thereminReverbSend);
    thereminReverbSend.connect(kbReverbNode);

    thereminOsc1.frequency.value = 440;
    thereminOsc2.frequency.value = 440;
    thereminOsc1.start();
    thereminOsc2.start();
    thereminVibLfo.start();

    // ------------------------------------------------------------------------
    // BUS 5: DRUM MACHINE
    // ------------------------------------------------------------------------
    const drumBus = ctx.createGain();
    drumBus.gain.value = this.mixer.drum;
    drumBus.connect(masterBus);

    // Pre-allocated shared white-noise buffer for drums
    const noiseLen = Math.floor(sampleRate * 1.0);
    const noiseBuffer = ctx.createBuffer(1, noiseLen, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Silent 1-sample unlock ping for strict Safari/iOS Web Audio policies
    try {
      const silent = ctx.createBuffer(1, 1, sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    this.ctx = ctx;
    this.masterLimiter = limiter;
    this.noiseBuffer = noiseBuffer;

    this.chordBus = chordBus;
    this.strumBus = strumBus;
    this.keyboardBus = keyboardBus;
    this.thereminBus = thereminBus;
    this.drumBus = drumBus;
    this.fxReturnBus = fxReturnBus;
    this.masterBus = masterBus;

    this.chordWarmFilter = chordWarmFilter;
    this.synthFxBus = synthFxBus;
    this.preGain = preGain;
    this.shaper = shaper;
    this.toneFilter = toneFilter;
    this.chorusLfo = chorusLfo;
    this.chorusWet = chorusWet;
    this.synthOutGain = synthOutGain;

    this.kbPreGain = kbPreGain;
    this.kbShaper = kbShaper;
    this.kbCutoffFilter = kbCutoffFilter;
    this.kbDryGain = kbDryGain;
    this.kbDelayNode = kbDelayNode;
    this.kbDelayFeedback = kbDelayFeedback;
    this.kbDelaySend = kbDelaySend;
    this.kbReverbNode = kbReverbNode;
    this.kbReverbSend = kbReverbSend;
    this.kbWobbleLfo = kbWobbleLfo;

    this.thereminOsc1 = thereminOsc1;
    this.thereminOsc2 = thereminOsc2;
    this.thereminOsc2Mix = thereminOsc2Mix;
    this.thereminFilter = thereminFilter;
    this.thereminVibLfo = thereminVibLfo;
    this.thereminVibDepth = thereminVibDepth;
    this.thereminVoiceGain = thereminVoiceGain;
    this.thereminReverbSend = thereminReverbSend;

    this.lastCurveKey = '';
    this.lastKbCurveKey = '';
    this.applyFxParams();
    this.applyKeyboardFxParams();
    this.applyMixerParams();
    this.applyThereminWaveform(this.thereminWaveform);
    return ctx;
  }

  public setMixerVolumes(volumes: StudioMixerVolumes): void {
    this.mixer = {
      chords: Math.max(0, Math.min(1, volumes.chords)),
      strum: Math.max(0, Math.min(1, volumes.strum)),
      keyboard: Math.max(0, Math.min(1, volumes.keyboard)),
      theremin: Math.max(0, Math.min(1, volumes.theremin)),
      drum: Math.max(0, Math.min(1, volumes.drum)),
      fx: Math.max(0, Math.min(1, volumes.fx)),
      master: Math.max(0, Math.min(1, volumes.master)),
    };
    this.applyMixerParams();
  }

  private applyMixerParams(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.chordBus?.gain.setTargetAtTime(this.mixer.chords, t, 0.015);
    this.strumBus?.gain.setTargetAtTime(this.mixer.strum, t, 0.015);
    this.keyboardBus?.gain.setTargetAtTime(this.mixer.keyboard * 0.46, t, 0.015);
    this.thereminBus?.gain.setTargetAtTime(this.mixer.theremin, t, 0.015);
    this.drumBus?.gain.setTargetAtTime(this.mixer.drum, t, 0.015);
    this.fxReturnBus?.gain.setTargetAtTime(this.mixer.fx, t, 0.015);
    this.masterBus?.gain.setTargetAtTime(this.mixer.master, t, 0.015);
  }

  public setDrumVolume(volume01: number): void {
    this.mixer.drum = Math.max(0, Math.min(1, volume01));
    if (this.ctx && this.drumBus) {
      this.drumBus.gain.setTargetAtTime(this.mixer.drum, this.ctx.currentTime, 0.015);
    }
  }

  public setFxParams(mode: OmnichordDistortionMode, drive01: number, tone01: number): void {
    this.fxMode = mode;
    this.fxDrive = Math.max(0, Math.min(1, drive01));
    this.fxTone = Math.max(0, Math.min(1, tone01));
    this.applyFxParams();
  }

  private applyFxParams(): void {
    if (!this.ctx || !this.shaper || !this.preGain || !this.toneFilter || !this.synthOutGain || !this.chorusWet) {
      return;
    }
    const mode = this.fxMode;
    const drive = this.fxDrive;
    const tone = this.fxTone;
    const t = this.ctx.currentTime;

    const curveKey = `${mode}:${Math.round(drive * 100)}`;
    if (curveKey !== this.lastCurveKey) {
      this.shaper.curve = buildWaveShaperCurve(mode, drive);
      this.lastCurveKey = curveKey;
    }

    const { preGain: preVal, outGain: outVal, chorusMix } = computeFxGainStaging(mode, drive);

    this.preGain.gain.setTargetAtTime(preVal, t, 0.02);
    this.synthOutGain.gain.setTargetAtTime(outVal, t, 0.02);

    const minCutoff = mode === 'fuzz' || mode === 'overdrive' ? 680 : 950;
    const maxCutoff = mode === 'bitcrush' ? 6400 : 7400;
    const cutoff = minCutoff * Math.pow(maxCutoff / minCutoff, tone);
    this.toneFilter.frequency.setTargetAtTime(cutoff, t, 0.025);

    this.chorusWet.gain.setTargetAtTime(chorusMix, t, 0.03);
  }

  public setKeyboardFx(nextFx: KeyboardFxSettings): void {
    this.keyboardFx = {
      drive: Math.max(0, Math.min(1, nextFx.drive)),
      cutoff: Math.max(0, Math.min(1, nextFx.cutoff)),
      delay: Math.max(0, Math.min(1, nextFx.delay)),
      reverb: Math.max(0, Math.min(1, nextFx.reverb)),
      wobble: Math.max(0, Math.min(1, nextFx.wobble)),
      release: Math.max(0.08, Math.min(2.2, nextFx.release)),
    };
    this.applyKeyboardFxParams();
  }

  private applyKeyboardFxParams(): void {
    if (!this.ctx || !this.kbShaper || !this.kbPreGain || !this.kbCutoffFilter) return;
    const t = this.ctx.currentTime;
    const { drive, cutoff, delay, reverb, wobble } = this.keyboardFx;

    const kbKey = Math.round(drive * 100).toString();
    if (kbKey !== this.lastKbCurveKey) {
      this.kbShaper.curve = buildWaveShaperCurve(drive > 0.04 ? 'overdrive' : 'clean', drive);
      this.lastKbCurveKey = kbKey;
    }

    const kbFxGains = computeKeyboardFxGains(drive);
    this.kbPreGain.gain.setTargetAtTime(kbFxGains.preGain, t, 0.02);
    this.kbDryGain?.gain.setTargetAtTime(kbFxGains.dryGain, t, 0.02);

    // Log cutoff sweep 260 Hz -> 12,000 Hz
    const cutoffHz = 260 * Math.pow(12000 / 260, cutoff);
    this.kbCutoffFilter.frequency.setTargetAtTime(cutoffHz, t, 0.025);

    this.kbDelaySend?.gain.setTargetAtTime(delay * 0.42, t, 0.02);
    this.kbDelayFeedback?.gain.setTargetAtTime(0.16 + delay * 0.42, t, 0.02);
    this.kbReverbSend?.gain.setTargetAtTime(reverb * 0.52, t, 0.025);

    // Live wobble depth (in cents) across held keyboard voices
    this.kbVoices.forEach((slot) => {
      if (slot.wobbleGain) {
        slot.wobbleGain.gain.setTargetAtTime(wobble * 34, t, 0.025);
      }
    });
  }

  public setStrumInstrument(instrument: StrumInstrumentId): void {
    this.strumInstrument = instrument;
  }

  public getStrumInstrument(): StrumInstrumentId {
    return this.strumInstrument;
  }

  public setKeyboardInstrument(instrument: StrumInstrumentId): void {
    this.keyboardInstrument = instrument;
  }

  public getKeyboardInstrument(): StrumInstrumentId {
    return this.keyboardInstrument;
  }

  // ============================================================================
  // CHORDS
  // ============================================================================
  public stopChord(immediate = false, whenSec?: number): void {
    const oldOscs = this.activeChordOscs;
    const oldGain = this.activeChordGain;
    this.activeChordOscs = [];
    this.activeChordGain = null;

    if (!oldGain && oldOscs.length === 0) return;

    const cleanupNodes = () => {
      for (let i = 0; i < oldOscs.length; i++) {
        try {
          oldOscs[i].stop();
          oldOscs[i].disconnect();
        } catch {
          // ignore
        }
      }
      try {
        oldGain?.disconnect();
      } catch {
        // ignore
      }
    };

    if (immediate || !this.ctx) {
      cleanupNodes();
      return;
    }

    const now = whenSec !== undefined ? Math.max(this.ctx.currentTime, whenSec) : this.ctx.currentTime;
    if (oldGain) {
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value || 0.16), now);
        oldGain.gain.setTargetAtTime(0.0001, now, 0.008);
      } catch {
        // ignore
      }
    }

    const delayMs = Math.max(45, Math.ceil((now - this.ctx.currentTime) * 1000) + 55);
    const tid = window.setTimeout(() => {
      this.fadeTimeouts.delete(tid);
      cleanupNodes();
    }, delayMs);
    this.fadeTimeouts.add(tid);
  }

  public startChord(chordFreqs: readonly number[], whenSec?: number): number {
    const ctx = this.unlock();
    if (!ctx || !this.chordWarmFilter || chordFreqs.length === 0) return 0;

    const startT = whenSec !== undefined ? Math.max(ctx.currentTime, whenSec) : ctx.currentTime;
    this.stopChord(false, startT);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, startT);
    chordGain.gain.setTargetAtTime(0.13, startT, 0.024);
    chordGain.connect(this.chordWarmFilter);

    const oscs: OscillatorNode[] = [];

    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(chordFreqs[0] * 0.5, startT);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.34;
    subOsc.connect(subGain);
    subGain.connect(chordGain);
    subOsc.start(startT);
    oscs.push(subOsc);

    for (let idx = 0; idx < chordFreqs.length; idx++) {
      const f = chordFreqs[idx];
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, startT);
      osc.detune.setValueAtTime(idx % 2 === 0 ? -4.5 : 4.5, startT);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.38 : 0.23;
      osc.connect(voiceGain);
      voiceGain.connect(chordGain);
      osc.start(startT);
      oscs.push(osc);
    }

    this.activeChordOscs = oscs;
    this.activeChordGain = chordGain;
    this.totalChordStarts++;
    return oscs.length;
  }

  // ============================================================================
  // SHARED 10-INSTRUMENT VOICE GENERATOR (Strumplate & 2-Octave Melodic Keyboard)
  // ============================================================================
  private buildInstrumentVoice(
    ctx: AudioContext,
    destBus: AudioNode,
    freq: number,
    inst: StrumInstrumentId,
    options: { sustained: boolean; isKeyboard: boolean; releaseSec: number; wobble01: number }
  ): VoiceSlot {
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(destBus);

    const oscs: OscillatorNode[] = [];
    const nodes: AudioNode[] = [gain];
    let dur = options.isKeyboard ? Math.max(0.32, options.releaseSec) : 0.78;
    let wobbleGain: GainNode | undefined;

    const attachKeyboardWobble = (targetOscs: OscillatorNode[], extraCents = 0) => {
      const totalCents = (options.isKeyboard ? options.wobble01 * 34 : 0) + extraCents;
      if (totalCents <= 0.1) return;
      if (options.isKeyboard && this.kbWobbleLfo) {
        const wg = ctx.createGain();
        wg.gain.value = totalCents;
        this.kbWobbleLfo.connect(wg);
        for (const o of targetOscs) wg.connect(o.detune);
        nodes.push(wg);
        wobbleGain = wg;
      } else {
        const lfo = ctx.createOscillator();
        const wg = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 3.9;
        wg.gain.value = totalCents;
        lfo.connect(wg);
        for (const o of targetOscs) wg.connect(o.detune);
        lfo.start(t);
        oscs.push(lfo);
        nodes.push(wg);
        wobbleGain = wg;
      }
    };

    if (inst === 'ondes_martenot') {
      // Ondes Martenot: warm sine+triangle + genuine pitch portamento glide + expressive vibrato
      const prevFreq = options.isKeyboard ? this.lastKbOndesFreq : this.lastStrumOndesFreq;
      if (options.isKeyboard) this.lastKbOndesFreq = freq;
      else this.lastStrumOndesFreq = freq;

      dur = options.sustained ? 12 : Math.max(0.75, options.releaseSec * 1.15);
      const startFreq = prevFreq > 40 ? prevFreq : freq;

      const body = ctx.createOscillator();
      const tri = ctx.createOscillator();
      const triGain = ctx.createGain();
      const warmLp = ctx.createBiquadFilter();
      warmLp.type = 'lowpass';
      warmLp.frequency.setValueAtTime(2400, t);
      warmLp.Q.value = 1.6;

      body.type = 'sine';
      tri.type = 'triangle';
      body.frequency.setValueAtTime(startFreq, t);
      body.frequency.exponentialRampToValueAtTime(freq, t + 0.055);
      tri.frequency.setValueAtTime(startFreq, t);
      tri.frequency.exponentialRampToValueAtTime(freq, t + 0.055);
      triGain.gain.value = 0.34;

      // Expressive Ondes vibrato LFO swelling in smoothly
      const vibLfo = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vibLfo.type = 'sine';
      vibLfo.frequency.value = 5.4;
      vibGain.gain.setValueAtTime(1.5, t);
      vibGain.gain.linearRampToValueAtTime(16, t + 0.24);
      vibLfo.connect(vibGain);
      vibGain.connect(body.detune);
      vibGain.connect(tri.detune);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.038);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      body.connect(warmLp);
      tri.connect(triGain);
      triGain.connect(warmLp);
      warmLp.connect(gain);

      body.start(t);
      tri.start(t);
      vibLfo.start(t);
      if (!options.sustained) {
        body.stop(t + dur + 0.02);
        tri.stop(t + dur + 0.02);
        vibLfo.stop(t + dur + 0.02);
      }
      oscs.push(body, tri, vibLfo);
      nodes.push(triGain, warmLp, vibGain);
      attachKeyboardWobble([body, tri]);
    } else if (inst === 'kid_pad') {
      // Analog E-Piano / Kid Pad: warm saturated detuned voices + gentle pad filter bloom
      dur = options.sustained ? 12 : Math.max(0.85, options.releaseSec * 1.25);
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      const satShaper = ctx.createWaveShaper();
      satShaper.curve = buildWaveShaperCurve('chorus', 0.55, 257);
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(920, t);
      padFilter.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
      padFilter.Q.value = 1.2;

      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(freq, t);
      oscA.detune.setValueAtTime(-7.5, t);

      oscB.type = 'sawtooth';
      oscB.frequency.setValueAtTime(freq, t);
      oscB.detune.setValueAtTime(7.5, t);
      const oscBGain = ctx.createGain();
      oscBGain.gain.value = 0.28;

      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, t);
      subGain.gain.value = 0.26;

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.045);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      oscA.connect(padFilter);
      oscB.connect(oscBGain);
      oscBGain.connect(padFilter);
      sub.connect(subGain);
      subGain.connect(padFilter);
      padFilter.connect(satShaper);
      satShaper.connect(gain);

      oscA.start(t);
      oscB.start(t);
      sub.start(t);
      if (!options.sustained) {
        oscA.stop(t + dur + 0.02);
        oscB.stop(t + dur + 0.02);
        sub.stop(t + dur + 0.02);
      }
      oscs.push(oscA, oscB, sub);
      nodes.push(oscBGain, subGain, padFilter, satShaper);
      attachKeyboardWobble([oscA, oscB, sub]);
    } else if (inst === 'modular_bass') {
      // Modular Bass Synth: saw + pulse sub through punchy resonant filter sweep
      dur = options.sustained ? 12 : Math.max(0.48, options.releaseSec * 0.9);
      const saw = ctx.createOscillator();
      const pulse = ctx.createOscillator();
      const pulseGain = ctx.createGain();
      const resFilter = ctx.createBiquadFilter();

      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(freq, t);
      pulse.type = 'square';
      pulse.frequency.setValueAtTime(freq * 0.5, t);
      pulse.detune.setValueAtTime(3.5, t);
      pulseGain.gain.value = 0.35;

      resFilter.type = 'lowpass';
      resFilter.Q.value = 5.4;
      const peakCutoff = Math.min(7200, freq * 6.5);
      const baseCutoff = Math.max(220, freq * 1.45);
      resFilter.frequency.setValueAtTime(peakCutoff, t);
      resFilter.frequency.exponentialRampToValueAtTime(baseCutoff, t + 0.24);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.145, t + 0.006);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      saw.connect(resFilter);
      pulse.connect(pulseGain);
      pulseGain.connect(resFilter);
      resFilter.connect(gain);

      saw.start(t);
      pulse.start(t);
      if (!options.sustained) {
        saw.stop(t + dur + 0.02);
        pulse.stop(t + dur + 0.02);
      }
      oscs.push(saw, pulse);
      nodes.push(pulseGain, resFilter);
      attachKeyboardWobble([saw, pulse]);
    } else if (inst === 'tape_wobble') {
      // Tape Lo-Fi Wobble: warm vintage timbre with organic wow/flutter pitch instability
      dur = options.sustained ? 12 : Math.max(0.7, options.releaseSec * 1.05);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc2Gain = ctx.createGain();
      const tapeLp = ctx.createBiquadFilter();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, t);
      osc2Gain.gain.value = 0.22;

      tapeLp.type = 'bandpass';
      tapeLp.frequency.setValueAtTime(1250, t);
      tapeLp.Q.value = 0.65;

      // Built-in analog cassette warble (~24 cents slow wow + fast flutter)
      const wowLfo = ctx.createOscillator();
      const wowGain = ctx.createGain();
      wowLfo.type = 'sine';
      wowLfo.frequency.value = 2.65;
      wowGain.gain.value = 24;
      wowLfo.connect(wowGain);
      wowGain.connect(osc1.detune);
      wowGain.connect(osc2.detune);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.165, t + 0.018);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      osc1.connect(tapeLp);
      osc2.connect(osc2Gain);
      osc2Gain.connect(tapeLp);
      tapeLp.connect(gain);

      osc1.start(t);
      osc2.start(t);
      wowLfo.start(t);
      if (!options.sustained) {
        osc1.stop(t + dur + 0.02);
        osc2.stop(t + dur + 0.02);
        wowLfo.stop(t + dur + 0.02);
      }
      oscs.push(osc1, osc2, wowLfo);
      nodes.push(osc2Gain, tapeLp, wowGain);
      attachKeyboardWobble([osc1, osc2], 6);
    } else if (inst === 'rhodes') {
      dur = options.sustained ? 12 : Math.max(0.75, options.releaseSec * 1.15);
      const body = ctx.createOscillator();
      const tine = ctx.createOscillator();
      const tineGain = ctx.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(freq, t);
      tine.type = 'sine';
      tine.frequency.setValueAtTime(freq * 4, t);
      tineGain.gain.setValueAtTime(0.24, t);
      tineGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.007);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      body.connect(gain);
      tine.connect(tineGain);
      tineGain.connect(gain);
      body.start(t);
      tine.start(t);
      if (!options.sustained) {
        body.stop(t + dur + 0.02);
        tine.stop(t + 0.13);
      }
      oscs.push(body, tine);
      nodes.push(tineGain);
      attachKeyboardWobble([body, tine]);
    } else if (inst === 'organ') {
      dur = options.sustained ? 12 : Math.max(0.45, options.releaseSec * 0.9);
      const drawbars: Array<[number, number, OscillatorType]> = [
        [1, 0.52, 'triangle'],
        [2, 0.34, 'sine'],
        [3, 0.18, 'sine'],
      ];
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.125, t + 0.012);
      if (!options.sustained) {
        gain.gain.setValueAtTime(0.115, t + dur * 0.72);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      const drawbarOscs: OscillatorNode[] = [];
      for (const [mult, mix, type] of drawbars) {
        const osc = ctx.createOscillator();
        const vg = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq * mult, t);
        if (mult === 2) osc.detune.setValueAtTime(4.0, t);
        vg.gain.value = mix;
        osc.connect(vg);
        vg.connect(gain);
        osc.start(t);
        if (!options.sustained) {
          osc.stop(t + dur + 0.02);
        }
        oscs.push(osc);
        drawbarOscs.push(osc);
        nodes.push(vg);
      }
      attachKeyboardWobble(drawbarOscs);
    } else if (inst === 'guitar') {
      dur = options.sustained ? 12 : Math.max(0.55, options.releaseSec);
      const stringOsc = ctx.createOscillator();
      const pickOsc = ctx.createOscillator();
      const pickGain = ctx.createGain();
      stringOsc.type = 'triangle';
      stringOsc.frequency.setValueAtTime(freq, t);
      pickOsc.type = 'sawtooth';
      pickOsc.frequency.setValueAtTime(freq, t);
      pickOsc.detune.setValueAtTime(3.0, t);

      pickGain.gain.setValueAtTime(0.45, t);
      pickGain.gain.exponentialRampToValueAtTime(0.03, t + 0.14);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.145, t + 0.003);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      stringOsc.connect(gain);
      pickOsc.connect(pickGain);
      pickGain.connect(gain);
      stringOsc.start(t);
      pickOsc.start(t);
      if (!options.sustained) {
        stringOsc.stop(t + dur + 0.02);
        pickOsc.stop(t + dur + 0.02);
      }
      oscs.push(stringOsc, pickOsc);
      nodes.push(pickGain);
      attachKeyboardWobble([stringOsc, pickOsc]);
    } else if (inst === 'chiptune') {
      dur = options.sustained ? 12 : Math.max(0.28, options.releaseSec * 0.65);
      const sq = ctx.createOscillator();
      const arp = ctx.createOscillator();
      const arpGain = ctx.createGain();
      sq.type = 'square';
      sq.frequency.setValueAtTime(freq, t);
      arp.type = 'square';
      arp.frequency.setValueAtTime(freq * 2, t);
      arpGain.gain.setValueAtTime(0.28, t);
      arpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.082, t + 0.003);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      sq.connect(gain);
      arp.connect(arpGain);
      arpGain.connect(gain);
      sq.start(t);
      arp.start(t);
      if (!options.sustained) {
        sq.stop(t + dur + 0.02);
        arp.stop(t + 0.075);
      }
      oscs.push(sq, arp);
      nodes.push(arpGain);
      attachKeyboardWobble([sq, arp]);
    } else if (inst === 'vibraphone') {
      dur = options.sustained ? 12 : Math.max(0.85, options.releaseSec * 1.25);
      const fund = ctx.createOscillator();
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(freq, t);
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq * 2.756, t);
      bellGain.gain.setValueAtTime(0.32, t);
      bellGain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.135, t + 0.004);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      fund.connect(gain);
      bell.connect(bellGain);
      bellGain.connect(gain);
      fund.start(t);
      bell.start(t);
      if (!options.sustained) {
        fund.stop(t + dur + 0.02);
        bell.stop(t + 0.44);
      }
      oscs.push(fund, bell);
      nodes.push(bellGain);
      attachKeyboardWobble([fund, bell]);
    } else {
      // Classic crystalline Suzuki Omnichord Harp ('harp')
      dur = options.sustained ? 12 : Math.max(0.65, options.releaseSec);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, t);
      g2.gain.setValueAtTime(0.32, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.125, t + 0.006);
      if (!options.sustained) {
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      osc1.start(t);
      osc2.start(t);
      if (!options.sustained) {
        osc1.stop(t + dur + 0.02);
        osc2.stop(t + 0.18);
      }
      oscs.push(osc1, osc2);
      nodes.push(g2);
      attachKeyboardWobble([osc1, osc2]);
    }

    return {
      oscs,
      nodes,
      gain,
      wobbleGain,
      releaseBaseSec: options.releaseSec,
      stopped: false,
    };
  }

  private disposeVoiceSlot(slot: VoiceSlot): void {
    if (slot.stopped) return;
    slot.stopped = true;
    for (let i = 0; i < slot.oscs.length; i++) {
      try {
        slot.oscs[i].stop();
        slot.oscs[i].disconnect();
      } catch {
        // ignore
      }
    }
    for (let i = 0; i < slot.nodes.length; i++) {
      try {
        slot.nodes[i].disconnect();
      } catch {
        // ignore
      }
    }
  }

  public playHarpNote(freq: number, instrumentOverride?: StrumInstrumentId): void {
    const ctx = this.unlock();
    if (!ctx || !this.strumBus) return;
    const inst = instrumentOverride ?? this.strumInstrument;
    const t = ctx.currentTime;

    if (this.harpVoices.length >= MAX_CONCURRENT_HARP_VOICES) {
      const oldest = this.harpVoices.shift();
      if (oldest) {
        try {
          oldest.gain.gain.cancelScheduledValues(t);
          oldest.gain.gain.setTargetAtTime(0.0001, t, 0.005);
          oldest.oscs.forEach((o) => {
            try {
              o.stop(t + 0.025);
            } catch {
              // ignore
            }
          });
        } catch {
          // ignore
        }
      }
    }

    const slot = this.buildInstrumentVoice(ctx, this.strumBus, freq, inst, {
      sustained: false,
      isKeyboard: false,
      releaseSec: 0.78,
      wobble01: 0,
    });
    this.harpVoices.push(slot);

    slot.oscs[0].onended = () => {
      const idx = this.harpVoices.indexOf(slot);
      if (idx !== -1) this.harpVoices.splice(idx, 1);
      this.disposeVoiceSlot(slot);
    };

    this.totalHarpNotesPlayed++;
  }

  /**
   * Starts a sustained melodic keyboard note routed exclusively through the
   * Dedicated Keyboard FX Rack (Drive, Cutoff, Delay, Space Reverb, Wobble, Release).
   */
  public startKeyboardNote(
    keyId: string,
    freq: number,
    instrumentOverride?: StrumInstrumentId
  ): void {
    const ctx = this.unlock();
    if (!ctx || !this.keyboardBus) return;

    // Retrigger same key cleanly
    if (this.kbVoices.has(keyId)) {
      this.stopKeyboardNote(keyId, true);
    }

    const t = ctx.currentTime;
    while (this.kbVoiceOrder.length >= MAX_CONCURRENT_KB_VOICES) {
      const oldestKey = this.kbVoiceOrder.shift();
      if (oldestKey) {
        const old = this.kbVoices.get(oldestKey);
        this.kbVoices.delete(oldestKey);
        if (old) {
          try {
            old.gain.gain.cancelScheduledValues(t);
            old.gain.gain.setTargetAtTime(0.0001, t, 0.008);
            window.setTimeout(() => this.disposeVoiceSlot(old), 45);
          } catch {
            // ignore
          }
        }
      }
    }

    const inst = instrumentOverride ?? this.keyboardInstrument;
    const slot = this.buildInstrumentVoice(ctx, this.keyboardBus, freq, inst, {
      sustained: true,
      isKeyboard: true,
      releaseSec: this.keyboardFx.release,
      wobble01: this.keyboardFx.wobble,
    });
    this.kbVoices.set(keyId, slot);
    this.kbVoiceOrder.push(keyId);
    this.totalKeyboardNotesPlayed++;
  }

  public stopKeyboardNote(keyId: string, fast = false): void {
    const slot = this.kbVoices.get(keyId);
    if (!slot) return;
    this.kbVoices.delete(keyId);
    const idx = this.kbVoiceOrder.indexOf(keyId);
    if (idx !== -1) this.kbVoiceOrder.splice(idx, 1);

    if (!this.ctx) {
      this.disposeVoiceSlot(slot);
      return;
    }

    const t = this.ctx.currentTime;
    const rel = fast ? 0.02 : Math.max(0.08, this.keyboardFx.release);
    try {
      slot.gain.gain.cancelScheduledValues(t);
      slot.gain.gain.setValueAtTime(Math.max(0.0001, slot.gain.gain.value || 0.14), t);
      slot.gain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
    } catch {
      // ignore
    }

    const cleanupMs = Math.ceil(rel * 1000) + 45;
    const tid = window.setTimeout(() => {
      this.fadeTimeouts.delete(tid);
      this.disposeVoiceSlot(slot);
    }, cleanupMs);
    this.fadeTimeouts.add(tid);
  }

  public stopAllKeyboardNotes(): void {
    const keys = Array.from(this.kbVoices.keys());
    for (const k of keys) {
      this.stopKeyboardNote(k, true);
    }
  }

  public playPianoNote(freq: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.keyboardBus) return;
    const slot = this.buildInstrumentVoice(ctx, this.keyboardBus, freq, this.keyboardInstrument, {
      sustained: false,
      isKeyboard: true,
      releaseSec: this.keyboardFx.release,
      wobble01: this.keyboardFx.wobble,
    });
    slot.oscs[0].onended = () => {
      this.disposeVoiceSlot(slot);
    };
    this.totalKeyboardNotesPlayed++;
  }

  // ============================================================================
  // THEREMIN CONTINUOUS REAL-TIME CONTROL (Click-free glissando)
  // ============================================================================
  private applyThereminWaveform(waveform: ThereminWaveform): void {
    this.thereminWaveform = waveform;
    if (!this.ctx || !this.thereminOsc1 || !this.thereminOsc2Mix || !this.thereminFilter) return;
    const t = this.ctx.currentTime;
    if (waveform === 'sine') {
      this.thereminOsc1.type = 'sine';
      this.thereminOsc2Mix.gain.setTargetAtTime(0.0, t, 0.02);
      this.thereminFilter.frequency.setTargetAtTime(4200, t, 0.02);
    } else if (waveform === 'triangle') {
      this.thereminOsc1.type = 'triangle';
      this.thereminOsc2Mix.gain.setTargetAtTime(0.12, t, 0.02);
      this.thereminFilter.frequency.setTargetAtTime(3200, t, 0.02);
    } else {
      // 'ondes': warm sine + expressive triangle overtone shimmer
      this.thereminOsc1.type = 'sine';
      this.thereminOsc2Mix.gain.setTargetAtTime(0.32, t, 0.02);
      this.thereminFilter.frequency.setTargetAtTime(2600, t, 0.02);
    }
  }

  public updateTheremin(
    active: boolean,
    freq: number,
    volume01: number,
    waveform: ThereminWaveform,
    vibratoDepth01: number,
    vibratoRateHz: number
  ): void {
    const ctx = this.unlock();
    if (
      !ctx ||
      !this.thereminOsc1 ||
      !this.thereminOsc2 ||
      !this.thereminVoiceGain ||
      !this.thereminVibLfo ||
      !this.thereminVibDepth
    ) {
      return;
    }

    if (waveform !== this.thereminWaveform) {
      this.applyThereminWaveform(waveform);
    }

    const t = ctx.currentTime;
    const safeFreq = Math.max(60, Math.min(2400, freq));
    const safeVol = Math.max(0, Math.min(1, volume01));

    this.thereminOsc1.frequency.setTargetAtTime(safeFreq, t, 0.014);
    this.thereminOsc2.frequency.setTargetAtTime(safeFreq * 1.001, t, 0.014);
    this.thereminVibLfo.frequency.setTargetAtTime(Math.max(0.5, Math.min(14, vibratoRateHz)), t, 0.02);
    this.thereminVibDepth.gain.setTargetAtTime(Math.max(0, Math.min(1, vibratoDepth01)) * 42, t, 0.02);

    const targetGain = active ? safeVol * 0.24 : 0;
    this.thereminVoiceGain.gain.setTargetAtTime(targetGain, t, active ? 0.016 : 0.028);
  }

  public stopTheremin(): void {
    if (!this.ctx || !this.thereminVoiceGain) return;
    this.thereminVoiceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025);
  }

  // ============================================================================
  // DRUM MACHINE SYNTHESIS (Pure Web Audio API, zero external files)
  // ============================================================================
  public triggerDrumStep(
    genreId: DrumGenreId,
    step16: number,
    whenSec?: number,
    customGrid?: CustomRollGrid
  ): void {
    const ctx = this.unlock();
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const idx = ((step16 % 16) + 16) % 16;
    const t = whenSec !== undefined ? Math.max(ctx.currentTime, whenSec) : ctx.currentTime;

    if (genreId === 'custom_roll') {
      if (customGrid) {
        if (customGrid.kick[idx]) this.synthKick(ctx, this.drumBus, t, 1.0, 'electro_techno');
        if (customGrid.snare[idx]) this.synthSnare(ctx, this.drumBus, t, 0.95, 'synthpop_80s');
        if (customGrid.hihat[idx]) this.synthHat(ctx, this.drumBus, t, 0.72, false, 'synthpop_80s');
        if (customGrid.clap[idx]) this.synthClap(ctx, this.drumBus, t, 0.9);
      }
      this.totalDrumStepsPlayed++;
      return;
    }

    const presetGenre: DrumPresetGenreId = genreId;
    const pat = getDrumGenrePattern(presetGenre);

    const kickVel = pat.steps.kick?.[idx] ?? 0;
    const snareVel = pat.steps.snare?.[idx] ?? 0;
    const rimVel = pat.steps.rim?.[idx] ?? 0;
    const clapVel = pat.steps.clap?.[idx] ?? 0;
    const hatVel = pat.steps.hihat?.[idx] ?? 0;
    const openHatVel = pat.steps.openHat?.[idx] ?? 0;
    const shakerVel = pat.steps.shaker?.[idx] ?? 0;

    if (kickVel > 0) this.synthKick(ctx, this.drumBus, t, kickVel, presetGenre);
    if (snareVel > 0) this.synthSnare(ctx, this.drumBus, t, snareVel, presetGenre);
    if (rimVel > 0) this.synthRim(ctx, this.drumBus, t, rimVel);
    if (clapVel > 0) this.synthClap(ctx, this.drumBus, t, clapVel);
    if (hatVel > 0) this.synthHat(ctx, this.drumBus, t, hatVel, false, presetGenre);
    if (openHatVel > 0) this.synthHat(ctx, this.drumBus, t, openHatVel, true, presetGenre);
    if (shakerVel > 0) this.synthShaker(ctx, this.drumBus, t, shakerVel);

    this.totalDrumStepsPlayed++;
  }

  /**
   * Sample-accurate scheduled melody note for the Chord-Locked Piano Roll.
   * Routes through keyboardBus so mixer volume and keyboard FX rack apply cleanly.
   */
  public playMelodyNote(
    freq: number,
    durationSec: number,
    whenSec?: number,
    instrumentId?: StrumInstrumentId
  ): void {
    const ctx = this.unlock();
    if (!ctx || !this.keyboardBus || !Number.isFinite(freq) || freq <= 0) return;

    const inst = instrumentId ?? this.keyboardInstrument;
    const t = whenSec !== undefined ? Math.max(ctx.currentTime, whenSec) : ctx.currentTime;
    const dur = Math.max(0.08, Math.min(1.6, durationSec));

    const gain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc2Gain = ctx.createGain();

    if (inst === 'modular_bass') {
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 0.5, t);
      osc2Gain.gain.value = 0.34;
      lp.Q.value = 4.6;
      lp.frequency.setValueAtTime(Math.min(6200, freq * 5.8), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.4), t + dur);
    } else if (inst === 'chiptune') {
      osc1.type = 'square';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 2, t);
      osc2Gain.gain.value = 0.16;
      lp.Q.value = 0.8;
      lp.frequency.setValueAtTime(5200, t);
    } else if (inst === 'organ') {
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, t);
      osc2Gain.gain.value = 0.32;
      lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(3400, t);
    } else if (inst === 'guitar') {
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, t);
      osc2.detune.setValueAtTime(3, t);
      osc2Gain.gain.setValueAtTime(0.42, t);
      osc2Gain.gain.exponentialRampToValueAtTime(0.02, t + Math.min(0.14, dur));
      lp.Q.value = 1.0;
      lp.frequency.setValueAtTime(4200, t);
    } else if (inst === 'kid_pad') {
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc1.detune.setValueAtTime(-6, t);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, t);
      osc2.detune.setValueAtTime(6, t);
      osc2Gain.gain.value = 0.25;
      lp.Q.value = 1.1;
      lp.frequency.setValueAtTime(1100, t);
      lp.frequency.exponentialRampToValueAtTime(2800, t + Math.min(0.12, dur * 0.5));
    } else if (inst === 'ondes_martenot' || inst === 'tape_wobble') {
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, t);
      osc2Gain.gain.value = 0.34;
      lp.Q.value = 1.2;
      lp.frequency.setValueAtTime(2400, t);
    } else if (inst === 'vibraphone') {
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.756, t);
      osc2Gain.gain.setValueAtTime(0.28, t);
      osc2Gain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.32, dur));
      lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(6400, t);
    } else if (inst === 'rhodes') {
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 4, t);
      osc2Gain.gain.setValueAtTime(0.2, t);
      osc2Gain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.11, dur));
      lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(4800, t);
    } else {
      // Classic crystalline harp
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, t);
      osc2Gain.gain.setValueAtTime(0.28, t);
      osc2Gain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.15, dur));
      lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(5600, t);
    }

    const peak = inst === 'chiptune' ? 0.14 : inst === 'modular_bass' ? 0.22 : 0.24;
    gain.gain.setValueAtTime(0.0005, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc1.connect(lp);
    osc2.connect(osc2Gain);
    osc2Gain.connect(lp);
    lp.connect(gain);
    gain.connect(this.keyboardBus);

    osc1.onended = () => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        osc2Gain.disconnect();
        lp.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  private synthKick(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    genre: DrumPresetGenreId
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = genre === 'lofi_hiphop' ? 'triangle' : 'sine';

    const startFreq =
      genre === 'psytrance'
        ? 196
        : genre === 'electro_techno' || genre === 'dance_hype'
          ? 168
          : genre === 'synthpop_80s'
            ? 148
            : genre === 'bossa_nova'
              ? 96
              : 118;
    const endFreq = genre === 'bossa_nova' ? 52 : genre === 'psytrance' ? 40 : genre === 'electro_techno' || genre === 'dance_hype' ? 42 : 46;
    const decay =
      genre === 'psytrance'
        ? 0.19
        : genre === 'electro_techno' || genre === 'dance_hype'
          ? 0.24
          : genre === 'bossa_nova'
            ? 0.2
            : genre === 'lofi_hiphop' || genre === 'downtempo'
              ? 0.27
              : 0.22;

    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(
      endFreq,
      t + (genre === 'psytrance' ? 0.05 : genre === 'bossa_nova' ? 0.055 : 0.075)
    );

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.46 * vel, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }

  private synthSnare(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    genre: DrumPresetGenreId
  ): void {
    if (!this.noiseBuffer) return;

    const decay = genre === 'synthpop_80s' ? 0.2 : genre === 'lofi_hiphop' || genre === 'downtempo' ? 0.16 : 0.14;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(genre === 'lofi_hiphop' || genre === 'downtempo' ? 1450 : 2150, t);
    filter.Q.value = genre === 'synthpop_80s' ? 0.7 : 1.05;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * vel, t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(t);
    noise.stop(t + decay + 0.02);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(genre === 'lofi_hiphop' ? 170 : 205, t);
    body.frequency.exponentialRampToValueAtTime(108, t + 0.07);

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.22 * vel, t);
    bGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);

    body.connect(bGain);
    bGain.connect(dest);
    body.start(t);
    body.stop(t + 0.11);
    noise.onended = () => {
      try {
        noise.disconnect();
        filter.disconnect();
        nGain.disconnect();
        body.disconnect();
        bGain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  private synthRim(ctx: AudioContext, dest: AudioNode, t: number, vel: number): void {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.022);
    osc2.frequency.setValueAtTime(1680, t);

    gain.gain.setValueAtTime(0.24 * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        osc2.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.05);
    osc2.stop(t + 0.03);
  }

  private synthClap(ctx: AudioContext, dest: AudioNode, t: number, vel: number): void {
    if (!this.noiseBuffer) return;
    const bursts = [0, 0.011, 0.022];
    bursts.forEach((offset, i) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, t + offset);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      const tail = i === bursts.length - 1 ? 0.14 : 0.028;
      g.gain.setValueAtTime(0.24 * vel, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + tail);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.onended = () => {
        try {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(t + offset);
      src.stop(t + offset + tail + 0.015);
    });
  }

  private synthHat(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    open: boolean,
    genre: DrumPresetGenreId
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(genre === 'lofi_hiphop' || genre === 'downtempo' ? 5400 : genre === 'psytrance' ? 8400 : 7600, t);

    const dur = open ? 0.21 : genre === 'psytrance' ? 0.038 : genre === 'lofi_hiphop' || genre === 'downtempo' ? 0.048 : 0.052;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime((open ? 0.14 : 0.115) * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      try {
        src.disconnect();
        hp.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + dur + 0.015);
  }

  private synthShaker(ctx: AudioContext, dest: AudioNode, t: number, vel: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(5900, t);
    bp.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0008, t);
    gain.gain.linearRampToValueAtTime(0.075 * vel, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + 0.08);
  }

  public dispose(): void {
    this.disposed = true;
    this.fadeTimeouts.forEach((tid) => window.clearTimeout(tid));
    this.fadeTimeouts.clear();
    this.stopChord(true);
    this.stopAllKeyboardNotes();

    for (let i = 0; i < this.harpVoices.length; i++) {
      this.disposeVoiceSlot(this.harpVoices[i]);
    }
    this.harpVoices = [];

    try {
      this.chorusLfo?.stop();
      this.kbWobbleLfo?.stop();
      this.thereminOsc1?.stop();
      this.thereminOsc2?.stop();
      this.thereminVibLfo?.stop();
    } catch {
      // ignore
    }
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.chordBus = null;
    this.strumBus = null;
    this.keyboardBus = null;
    this.thereminBus = null;
    this.drumBus = null;
    this.fxReturnBus = null;
    this.masterBus = null;
    this.chordWarmFilter = null;
    this.synthFxBus = null;
    this.preGain = null;
    this.shaper = null;
    this.toneFilter = null;
    this.chorusLfo = null;
    this.chorusWet = null;
    this.synthOutGain = null;
    this.kbPreGain = null;
    this.kbShaper = null;
    this.kbCutoffFilter = null;
    this.kbDryGain = null;
    this.kbDelayNode = null;
    this.kbDelayFeedback = null;
    this.kbDelaySend = null;
    this.kbReverbNode = null;
    this.kbReverbSend = null;
    this.kbWobbleLfo = null;
    this.thereminOsc1 = null;
    this.thereminOsc2 = null;
    this.thereminOsc2Mix = null;
    this.thereminFilter = null;
    this.thereminVibLfo = null;
    this.thereminVibDepth = null;
    this.thereminVoiceGain = null;
    this.thereminReverbSend = null;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    this.recordChunks = [];
    try {
      this.recordDest?.disconnect();
    } catch {
      // ignore
    }
    this.recordDest = null;
    this.masterLimiter = null;
    this.noiseBuffer = null;
  }
}

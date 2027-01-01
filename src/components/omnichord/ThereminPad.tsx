import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Radio, RotateCcw, Waves } from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import { OmnichordAudioEngine } from '../../games/omnichordAudioEngine';
import {
  OmnichordChordDef,
  snapFreqToChord,
  thereminNormXToFreq,
} from '../../games/omnichordChords';
import { DEFAULT_THEREMIN_SETTINGS, ThereminWaveform } from '../../games/omnichordSequencer';

interface TrailPoint {
  x: number;
  y: number;
  t: number;
  vol: number;
}

interface Props {
  themeStyle: ThemeStyle;
  selectedChord: OmnichordChordDef;
  getEngine: () => OmnichordAudioEngine;
}

const WAVEFORM_OPTIONS: Array<{ id: ThereminWaveform; label: string; desc: string }> = [
  { id: 'sine', label: 'Sine', desc: 'Onda sinusoidale classica stile Theremin' },
  { id: 'triangle', label: 'Triangle', desc: 'Onda triangolare calda e leggera' },
  { id: 'ondes', label: 'Ondes', desc: 'Armoniche calde stile Ondes Martenot' },
];

export const ThereminPad: React.FC<Props> = React.memo(({ themeStyle, selectedChord, getEngine }) => {
  const isRiso = themeStyle === 'riso';

  const [waveform, setWaveform] = useState<ThereminWaveform>(DEFAULT_THEREMIN_SETTINGS.waveform);
  const [vibratoDepth, setVibratoDepth] = useState(DEFAULT_THEREMIN_SETTINGS.vibratoDepth);
  const [vibratoRate, setVibratoRate] = useState(DEFAULT_THEREMIN_SETTINGS.vibratoRate);
  const [snapToChord, setSnapToChord] = useState(DEFAULT_THEREMIN_SETTINGS.snapToChord);

  // Refs so pointermove NEVER triggers React setState (0 lag on smartphone & desktop)
  const padRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pitchAuraRef = useRef<SVGCircleElement | null>(null);
  const volAuraRef = useRef<SVGEllipseElement | null>(null);
  const readoutFreqRef = useRef<HTMLSpanElement | null>(null);
  const readoutVolRef = useRef<HTMLSpanElement | null>(null);
  const thereminRenderCountRef = useRef(0);
  thereminRenderCountRef.current += 1;

  const isPlayingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const trailRef = useRef<TrailPoint[]>([]);
  const cursorRef = useRef<{ x: number; y: number; active: boolean; vol: number }>({
    x: 0.5,
    y: 0.5,
    active: false,
    vol: 0,
  });
  const rafRef = useRef<number | null>(null);

  const waveformRef = useRef(waveform);
  waveformRef.current = waveform;
  const vibDepthRef = useRef(vibratoDepth);
  vibDepthRef.current = vibratoDepth;
  const vibRateRef = useRef(vibratoRate);
  vibRateRef.current = vibratoRate;
  const snapRef = useRef(snapToChord);
  snapRef.current = snapToChord;
  const chordRef = useRef(selectedChord);
  chordRef.current = selectedChord;
  const lastNormRef = useRef<{ normX: number; normY: number }>({ normX: 0.5, normY: 0.5 });

  const renderTrailFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      rafRef.current = null;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      rafRef.current = null;
      return;
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.clearRect(0, 0, w, h);

    // Subtle pitch grid lines inside the XY field
    ctx.strokeStyle = 'rgba(250, 247, 240, 0.09)';
    ctx.lineWidth = Math.max(1, dpr);
    for (let i = 1; i <= 3; i++) {
      const gx = (w * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let j = 1; j <= 2; j++) {
      const gy = (h * j) / 3;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const now = performance.now();
    const alive: TrailPoint[] = [];
    for (let i = 0; i < trailRef.current.length; i++) {
      const pt = trailRef.current[i];
      if (now - pt.t < 420) alive.push(pt);
    }
    trailRef.current = alive;

    if (alive.length > 1) {
      for (let i = 1; i < alive.length; i++) {
        const p0 = alive[i - 1];
        const p1 = alive[i];
        const age01 = 1 - (now - p1.t) / 420;
        ctx.strokeStyle = `rgba(255, 72, 176, ${Math.max(0.05, age01 * 0.85)})`;
        ctx.lineWidth = (2 + p1.vol * 5.5) * dpr * age01;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();
      }
    }

    const cur = cursorRef.current;
    if (cur.active) {
      const cx = cur.x * w;
      const cy = cur.y * h;
      const radius = (9 + cur.vol * 10) * dpr;

      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius * 2.2);
      grad.addColorStop(0, 'rgba(255, 181, 17, 0.95)');
      grad.addColorStop(0.45, 'rgba(255, 72, 176, 0.6)');
      grad.addColorStop(1, 'rgba(255, 72, 176, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFB511';
      ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (cur.active || alive.length > 0) {
      rafRef.current = window.requestAnimationFrame(renderTrailFrame);
    } else {
      rafRef.current = null;
    }
  }, []);

  const ensureRaf = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(renderTrailFrame);
    }
  }, [renderTrailFrame]);

  // Draw initial faint guide grid on mount
  useEffect(() => {
    renderTrailFrame();
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      getEngine().stopTheremin();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderTrailFrame]);

  const applyThereminAtCoords = useCallback(
    (normX: number, normY: number, active: boolean) => {
      const x = Math.max(0, Math.min(1, normX));
      const y = Math.max(0, Math.min(1, normY));
      lastNormRef.current = { normX: x, normY: y };

      const rawFreq = thereminNormXToFreq(x);
      const freq = snapRef.current
        ? snapFreqToChord(rawFreq, chordRef.current.chordFreqs)
        : rawFreq;
      const vol = active ? Math.max(0.03, y) : 0;

      getEngine().updateTheremin(
        active,
        freq,
        vol,
        waveformRef.current,
        vibDepthRef.current,
        vibRateRef.current
      );

      // Zero-lag direct DOM updates for antenna halos, numeric readout & trail
      if (readoutFreqRef.current) {
        readoutFreqRef.current.textContent = `${Math.round(freq)} Hz`;
      }
      if (readoutVolRef.current) {
        readoutVolRef.current.textContent = `${Math.round(vol * 100)}%`;
      }
      if (pitchAuraRef.current) {
        pitchAuraRef.current.setAttribute('r', String(active ? 10 + x * 16 : 7));
        pitchAuraRef.current.setAttribute('opacity', active ? '0.85' : '0.25');
      }
      if (volAuraRef.current) {
        volAuraRef.current.setAttribute('opacity', active ? String(0.2 + y * 0.75) : '0.2');
      }

      if (padRef.current) {
        padRef.current.dataset.thereminActive = active ? 'true' : 'false';
        padRef.current.dataset.thereminFreq = String(Math.round(freq));
        padRef.current.dataset.thereminVol = String(Math.round(vol * 100));
      }

      cursorRef.current = { x, y: 1 - y, active, vol };
      if (active) {
        trailRef.current.push({ x, y: 1 - y, t: performance.now(), vol });
        if (trailRef.current.length > 48) {
          trailRef.current.shift();
        }
      }
      ensureRaf();
    },
    [ensureRaf, getEngine]
  );

  // Sync live parameter changes if user tweaks controls
  useEffect(() => {
    if (isPlayingRef.current) {
      applyThereminAtCoords(lastNormRef.current.normX, lastNormRef.current.normY, true);
    }
  }, [waveform, vibratoDepth, vibratoRate, snapToChord, selectedChord, applyThereminAtCoords]);

  const handlePointerXY = (e: React.PointerEvent<HTMLDivElement>, active: boolean) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    applyThereminAtCoords(normX, normY, active);
  };

  return (
    <div
      data-testid="omnichord-theremin-section"
      className={`p-2.5 sm:p-3 ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#181818] text-[#FAF7F0]'
          : 'rounded-2xl bg-[#191F2B] text-white border border-white/10'
      }`}
    >
      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
            <Radio className="h-3.5 w-3.5 text-[#FF48B0]" />
            <span>Theremin XY</span>
          </span>
          <span className="text-[10px] opacity-75 tabular-nums">
            <span ref={readoutFreqRef}>440 Hz</span> · <span ref={readoutVolRef}>0%</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Waveform Selector */}
          <div className="flex items-center gap-1" role="group" aria-label="Forma d'onda Theremin">
            {WAVEFORM_OPTIONS.map((w) => {
              const active = waveform === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  data-testid={`theremin-wave-${w.id}`}
                  title={w.desc}
                  aria-pressed={active}
                  onClick={() => setWaveform(w.id)}
                  className={`px-2 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isRiso
                      ? `border ${
                          active
                            ? 'border-[#FFB511] bg-[#FFB511] text-[#181818]'
                            : 'border-[#FAF7F0]/35 bg-[#2A2A2A] text-[#FAF7F0]'
                        }`
                      : `rounded-md ${
                          active
                            ? 'bg-[#FFB511] text-[#1E242E]'
                            : 'bg-white/10 text-white/85 hover:bg-white/20'
                        }`
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>

          {/* Glissando Libero vs Intonato sull'Accordo */}
          <button
            type="button"
            data-testid="theremin-snap-toggle"
            aria-pressed={snapToChord}
            onClick={() => setSnapToChord((prev) => !prev)}
            className={`px-2.5 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
              isRiso
                ? `border ${
                    snapToChord
                      ? 'border-[#FF48B0] bg-[#FF48B0] text-[#FAF7F0]'
                      : 'border-[#FAF7F0]/40 bg-[#252525] text-[#FAF7F0]'
                  }`
                : `rounded-md ${
                    snapToChord
                      ? 'bg-[#FF48B0] text-white shadow-sm'
                      : 'bg-white/10 text-white/85 hover:bg-white/20'
                  }`
            }`}
          >
            <Waves className="h-3 w-3" />
            <span>
              {snapToChord ? `Intonato: ${selectedChord.name}` : 'Glissando Libero'}
            </span>
          </button>

          <button
            type="button"
            data-testid="reset-theremin"
            title="Ripristina impostazioni Theremin predefinite"
            onClick={() => {
              setWaveform(DEFAULT_THEREMIN_SETTINGS.waveform);
              setVibratoDepth(DEFAULT_THEREMIN_SETTINGS.vibratoDepth);
              setVibratoRate(DEFAULT_THEREMIN_SETTINGS.vibratoRate);
              setSnapToChord(DEFAULT_THEREMIN_SETTINGS.snapToChord);
            }}
            className={`px-2 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
              isRiso
                ? 'border border-[#FAF7F0]/45 bg-[#252525] text-[#FAF7F0] hover:bg-[#353535]'
                : 'rounded-md bg-white/10 text-white/90 hover:bg-white/20'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Default</span>
          </button>
        </div>
      </div>

      {/* Interactive XY Pad + Dual Animated Antennas + Trail Canvas */}
      <div
        ref={padRef}
        data-testid="theremin-xy-pad"
        data-theremin-active="false"
        data-render-count={thereminRenderCountRef.current}
        onPointerDown={(e) => {
          e.preventDefault();
          isPlayingRef.current = true;
          activePointerIdRef.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            // ignore
          }
          handlePointerXY(e, true);
        }}
        onPointerMove={(e) => {
          if (isPlayingRef.current && (activePointerIdRef.current === e.pointerId || e.buttons > 0)) {
            handlePointerXY(e, true);
          }
        }}
        onPointerUp={(e) => {
          if (activePointerIdRef.current === e.pointerId || !e.buttons) {
            isPlayingRef.current = false;
            activePointerIdRef.current = null;
            cursorRef.current.active = false;
            getEngine().stopTheremin();
            if (padRef.current) padRef.current.dataset.thereminActive = 'false';
            if (readoutVolRef.current) readoutVolRef.current.textContent = '0%';
            ensureRaf();
          }
        }}
        onPointerCancel={() => {
          isPlayingRef.current = false;
          activePointerIdRef.current = null;
          cursorRef.current.active = false;
          getEngine().stopTheremin();
          if (padRef.current) padRef.current.dataset.thereminActive = 'false';
          ensureRaf();
        }}
        className={`relative h-44 sm:h-52 w-full overflow-hidden touch-none select-none cursor-crosshair ${
          isRiso
            ? 'border-2 border-[#FAF7F0]/45 bg-[#121620]'
            : 'rounded-xl border border-white/15 bg-gradient-to-br from-[#101622] via-[#1B2235] to-[#23192D]'
        }`}
      >
        {/* Canvas luminous cursor trail */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Animated Left Volume Loop Antenna + Right Vertical Pitch Antenna */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 180"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {/* Left Volume Loop Antenna */}
          <ellipse
            ref={volAuraRef}
            cx="26"
            cy="95"
            rx="18"
            ry="32"
            fill="none"
            stroke="#2E8B78"
            strokeWidth="3"
            opacity="0.2"
          />
          <path
            d="M 8 115 C 8 68, 42 68, 42 95 C 42 122, 8 122, 8 115"
            fill="none"
            stroke="#FAF7F0"
            strokeWidth="2.4"
            opacity="0.7"
          />

          {/* Right Vertical Pitch Rod Antenna */}
          <circle
            ref={pitchAuraRef}
            cx="382"
            cy="28"
            r="7"
            fill="#FF48B0"
            opacity="0.25"
          />
          <line
            x1="382"
            y1="170"
            x2="382"
            y2="24"
            stroke="#FAF7F0"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.78"
          />
          <circle cx="382" cy="24" r="4.5" fill="#FFB511" />
        </svg>

        {/* Subtle XY Axis Labels */}
        <div className="absolute top-2 left-12 text-[9px] font-extrabold uppercase tracking-wider text-white/55 pointer-events-none">
          Volume 100% ↑
        </div>
        <div className="absolute bottom-2 left-12 text-[9px] font-extrabold uppercase tracking-wider text-white/45 pointer-events-none">
          C3 (131 Hz) · Silenzio ↓
        </div>
        <div className="absolute bottom-2 right-12 text-[9px] font-extrabold uppercase tracking-wider text-white/55 pointer-events-none">
          → C6 (1046 Hz)
        </div>
      </div>

      {/* Vibrato Sliders */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[11px] font-extrabold">
        <label className="flex items-center gap-2">
          <span className="opacity-80">Vibrato Intensità</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(vibratoDepth * 100)}
            onChange={(e) => setVibratoDepth(Number(e.target.value) / 100)}
            aria-label="Intensità Vibrato Theremin"
            data-testid="theremin-vibrato-depth"
            className="w-24 sm:w-28 accent-[#FF48B0] cursor-pointer"
          />
          <span className="w-8 text-right tabular-nums text-[10px] opacity-80">
            {Math.round(vibratoDepth * 100)}%
          </span>
        </label>

        <label className="flex items-center gap-2">
          <span className="opacity-80">Vibrato Velocità</span>
          <input
            type="range"
            min={10}
            max={120}
            value={Math.round(vibratoRate * 10)}
            onChange={(e) => setVibratoRate(Number(e.target.value) / 10)}
            aria-label="Velocità Vibrato Theremin"
            data-testid="theremin-vibrato-rate"
            className="w-24 sm:w-28 accent-[#FFB511] cursor-pointer"
          />
          <span className="w-10 text-right tabular-nums text-[10px] opacity-80">
            {vibratoRate.toFixed(1)} Hz
          </span>
        </label>
      </div>
    </div>
  );
});

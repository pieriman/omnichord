import React, { useMemo } from 'react';
import { Keyboard, RotateCcw, Sliders } from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import {
  KeyboardOctaveShift,
  PianoKeyDef,
  buildTwoOctaveKeyboard,
} from '../../games/omnichordChords';
import {
  KeyboardFxSettings,
  OMNICHORD_STRUM_INSTRUMENTS,
  StrumInstrumentId,
} from '../../games/omnichordSequencer';

interface Props {
  themeStyle: ThemeStyle;
  octaveShift: KeyboardOctaveShift;
  onChangeOctaveShift: (shift: KeyboardOctaveShift) => void;
  keyboardInstrument: StrumInstrumentId;
  onSelectInstrument: (inst: StrumInstrumentId) => void;
  keyboardFx: KeyboardFxSettings;
  onChangeKeyboardFx: (next: KeyboardFxSettings) => void;
  onResetKeyboard: () => void;
  keyElRefs: React.MutableRefObject<Array<HTMLButtonElement | null>>;
  onPressKey: (key: PianoKeyDef) => void;
  onReleaseKey: (key: PianoKeyDef) => void;
}

export const PianoStudioSection: React.FC<Props> = ({
  themeStyle,
  octaveShift,
  onChangeOctaveShift,
  keyboardInstrument,
  onSelectInstrument,
  keyboardFx,
  onChangeKeyboardFx,
  onResetKeyboard,
  keyElRefs,
  onPressKey,
  onReleaseKey,
}) => {
  const isRiso = themeStyle === 'riso';

  const keys = useMemo(() => buildTwoOctaveKeyboard(octaveShift), [octaveShift]);
  const whiteKeys = useMemo(() => keys.filter((k) => !k.isBlack), [keys]);
  const blackKeys = useMemo(() => keys.filter((k) => k.isBlack), [keys]);

  const activeInstMeta =
    OMNICHORD_STRUM_INSTRUMENTS.find((i) => i.id === keyboardInstrument) ??
    OMNICHORD_STRUM_INSTRUMENTS[0];

  return (
    <div
      data-testid="omnichord-keyboard-section"
      className={`mt-2.5 p-2.5 sm:p-3 ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
          : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
      }`}
    >
      {/* Header + Octave Selector (-1 / 0 / +1) */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5" />
            <span>Tastiera Melodica 2 Ottave (24 tasti · {activeInstMeta.label})</span>
          </div>
          <p className="text-[10px] opacity-70">
            PC: Z–M (1ª ottava) · Q–U + 2,3,5,6,7 (2ª ottava)
          </p>
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Selettore ottava tastiera"
          data-testid="keyboard-octave-selector"
        >
          <span className="text-[10px] font-extrabold uppercase opacity-75 mr-1">Ottava:</span>
          {([-1, 0, 1] as KeyboardOctaveShift[]).map((oct) => {
            const active = octaveShift === oct;
            const label = oct === -1 ? '-1' : oct === 0 ? '0' : '+1';
            return (
              <button
                key={oct}
                type="button"
                data-testid={`keyboard-oct-${oct}`}
                aria-pressed={active}
                onClick={() => onChangeOctaveShift(oct)}
                className={`px-2 py-1 text-[11px] font-extrabold tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                  isRiso
                    ? `border-2 border-[#181818] ${
                        active ? 'bg-[#FFB511] text-[#181818]' : 'bg-[#FAF7F0] text-[#181818]'
                      }`
                    : `rounded-md border ${
                        active
                          ? 'bg-[#FFB511] text-[#1E242E] border-transparent shadow-sm'
                          : 'bg-white text-[#1E242E] border-black/15'
                      }`
                }`}
              >
                {label}
              </button>
            );
          })}

          <button
            type="button"
            data-testid="reset-keyboard-settings"
            title="Ripristina timbro, ottava ed effetti tastiera predefiniti"
            onClick={onResetKeyboard}
            className={`ml-1 px-2 py-1 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
              isRiso
                ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                : 'rounded-md border border-black/15 bg-white/85 text-[#1E242E] hover:bg-white'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Default</span>
          </button>
        </div>
      </div>

      {/* Shared 10 Instruments Selector dedicated to Keyboard */}
      <div
        role="group"
        aria-label="Strumento Tastiera Melodica"
        data-testid="keyboard-instrument-selector"
        className="grid grid-cols-5 sm:grid-cols-10 gap-1 mb-2"
      >
        {OMNICHORD_STRUM_INSTRUMENTS.map((inst) => {
          const active = keyboardInstrument === inst.id;
          return (
            <button
              key={inst.id}
              type="button"
              data-testid={`keyboard-inst-${inst.id}`}
              title={inst.desc}
              aria-pressed={active}
              onClick={() => onSelectInstrument(inst.id)}
              className={`px-1.5 py-1 text-[10px] font-extrabold truncate cursor-pointer transition-colors ${
                isRiso
                  ? `border ${
                      active
                        ? 'border-[#181818] bg-[#FF48B0] text-[#FAF7F0]'
                        : inst.group === 'electronic'
                          ? 'border-[#181818] bg-[#E3ECF5] text-[#181818] hover:bg-white'
                          : 'border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                    }`
                  : `rounded-md border ${
                      active
                        ? 'bg-[#E85D4A] text-white border-transparent shadow-sm'
                        : inst.group === 'electronic'
                          ? 'bg-[#E3ECF5] text-[#1E242E] border-black/10 hover:bg-white'
                          : 'bg-white/90 text-[#1E242E] border-black/10 hover:bg-white'
                    }`
              }`}
            >
              {inst.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Dedicated Keyboard FX Rack (Drive, Cutoff, Delay/Echo, Space Reverb, Wobble, Release) */}
      <div
        data-testid="keyboard-fx-rack"
        className={`mb-2.5 p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[10px] font-extrabold ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#EFE9DA] dark:bg-[#191D2B]'
            : 'rounded-xl bg-black/[0.04] dark:bg-black/25 border border-black/10'
        }`}
      >
        <label className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between opacity-80">
            <span className="flex items-center gap-1">
              <Sliders className="h-2.5 w-2.5" />
              Drive KB
            </span>
            <span className="tabular-nums">{Math.round(keyboardFx.drive * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(keyboardFx.drive * 100)}
            onChange={(e) =>
              onChangeKeyboardFx({ ...keyboardFx, drive: Number(e.target.value) / 100 })
            }
            data-testid="keyboard-fx-drive"
            className="w-full accent-[#E85D4A] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between opacity-80">
            <span>Cutoff</span>
            <span className="tabular-nums">{Math.round(keyboardFx.cutoff * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(keyboardFx.cutoff * 100)}
            onChange={(e) =>
              onChangeKeyboardFx({ ...keyboardFx, cutoff: Number(e.target.value) / 100 })
            }
            data-testid="keyboard-fx-cutoff"
            className="w-full accent-[#0078BF] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between opacity-80">
            <span>Echo</span>
            <span className="tabular-nums">{Math.round(keyboardFx.delay * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(keyboardFx.delay * 100)}
            onChange={(e) =>
              onChangeKeyboardFx({ ...keyboardFx, delay: Number(e.target.value) / 100 })
            }
            data-testid="keyboard-fx-delay"
            className="w-full accent-[#2E8B78] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between opacity-80">
            <span>Space Rev</span>
            <span className="tabular-nums">{Math.round(keyboardFx.reverb * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(keyboardFx.reverb * 100)}
            onChange={(e) =>
              onChangeKeyboardFx({ ...keyboardFx, reverb: Number(e.target.value) / 100 })
            }
            data-testid="keyboard-fx-reverb"
            className="w-full accent-[#FF48B0] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between opacity-80">
            <span>Wobble</span>
            <span className="tabular-nums">{Math.round(keyboardFx.wobble * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(keyboardFx.wobble * 100)}
            onChange={(e) =>
              onChangeKeyboardFx({ ...keyboardFx, wobble: Number(e.target.value) / 100 })
            }
            data-testid="keyboard-fx-wobble"
            className="w-full accent-[#FFB511] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between opacity-80">
            <span>Release</span>
            <span className="tabular-nums">{keyboardFx.release.toFixed(2)}s</span>
          </span>
          <input
            type="range"
            min={8}
            max={220}
            value={Math.round(keyboardFx.release * 100)}
            onChange={(e) =>
              onChangeKeyboardFx({ ...keyboardFx, release: Number(e.target.value) / 100 })
            }
            data-testid="keyboard-fx-release"
            className="w-full accent-[#181818] dark:accent-[#FAF7F0] cursor-pointer"
          />
        </label>
      </div>

      {/* Realistic 2-Octave Piano (14 White Keys + 10 Overlaid Flat Black Keys = 24 Keys) */}
      <div className="overflow-x-auto pb-1">
        <div
          data-testid="omnichord-piano-bed"
          className="relative min-w-[490px] h-28 sm:h-32 select-none"
        >
          {/* 14 White Keys */}
          <div className="grid grid-cols-14 gap-0.5 h-full">
            {whiteKeys.map((k) => (
              <button
                key={k.index}
                ref={(node) => {
                  keyElRefs.current[k.index] = node;
                }}
                type="button"
                data-testid={`piano-key-${k.fullLabel}`}
                data-key-hint={k.keyHint}
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // ignore
                  }
                  onPressKey(k);
                }}
                onPointerUp={() => onReleaseKey(k)}
                onPointerCancel={() => onReleaseKey(k)}
                onPointerLeave={(e) => {
                  if (e.buttons > 0) onReleaseKey(k);
                }}
                className={`h-full flex flex-col justify-end items-center pb-1.5 px-0.5 font-extrabold cursor-pointer select-none touch-none transition-transform ${
                  isRiso
                    ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818] shadow-[1px_2px_0_#181818]'
                    : 'rounded-b-lg border border-black/20 bg-white text-[#1E242E] shadow-sm hover:bg-[#FAF7F0]'
                }`}
              >
                <span className="text-[10px] leading-tight">{k.fullLabel}</span>
                <span className="text-[9px] opacity-60 leading-tight">[{k.keyHint}]</span>
              </button>
            ))}
          </div>

          {/* 10 Overlaid Black Keys (Db, Eb, Gb, Ab, Bb × 2) */}
          {blackKeys.map((k) => {
            const leftPct = ((k.whiteIndex + 0.67) / 14) * 100;
            const widthPct = (0.66 / 14) * 100;
            return (
              <button
                key={k.index}
                ref={(node) => {
                  keyElRefs.current[k.index] = node;
                }}
                type="button"
                data-testid={`piano-key-${k.fullLabel}`}
                data-key-hint={k.keyHint}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // ignore
                  }
                  onPressKey(k);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onReleaseKey(k);
                }}
                onPointerCancel={() => onReleaseKey(k)}
                onPointerLeave={(e) => {
                  if (e.buttons > 0) onReleaseKey(k);
                }}
                className={`absolute top-0 z-10 h-[58%] flex flex-col justify-end items-center pb-1 font-extrabold text-[#FAF7F0] cursor-pointer select-none touch-none transition-transform ${
                  isRiso
                    ? 'border-2 border-[#181818] bg-[#181818] shadow-[1px_2px_0_#000]'
                    : 'rounded-b-md border border-black bg-[#1E242E] shadow-md hover:bg-[#2F3746]'
                }`}
              >
                <span className="text-[8px] sm:text-[9px] leading-tight">{k.noteName}</span>
                <span className="text-[8px] opacity-75 leading-tight">[{k.keyHint}]</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

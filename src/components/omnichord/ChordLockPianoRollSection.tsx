import React from 'react';
import { Lock, Play, Sparkles, Square, Trash2 } from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import { OmnichordChordDef } from '../../games/omnichordChords';
import {
  ChordLockGrid,
  MelodyPresetId,
  resolveChordLockRows,
} from '../../games/omnichordPianoRoll';
import {
  OMNICHORD_STRUM_INSTRUMENTS,
  StrumInstrumentId,
} from '../../games/omnichordSequencer';

interface Props {
  themeStyle: ThemeStyle;
  activeChord: OmnichordChordDef;
  melodyEnabled: boolean;
  melodyInstrument: StrumInstrumentId;
  melodyGrid: ChordLockGrid;
  melodyStepDotRefs: React.MutableRefObject<Array<HTMLSpanElement | null>>;
  isClockPlaying: boolean;
  onToggleMelody: () => void;
  onChangeInstrument: (inst: StrumInstrumentId) => void;
  onToggleCell: (rowIdx: number, step16: number) => void;
  onApplyPreset: (preset: MelodyPresetId) => void;
  onClearGrid: () => void;
  onPreviewChordFreq: (freq: number) => void;
  onToggleStartClock: () => void;
}

const MELODY_PRESETS: readonly { id: MelodyPresetId; label: string }[] = [
  { id: 'arp_up', label: 'Arpeggio ↑' },
  { id: 'arp_down', label: 'Arpeggio ↓' },
  { id: 'up_down', label: 'Su & Giù' },
  { id: 'bass_octave', label: 'Basso + 8ª' },
  { id: 'psy_roll', label: 'Psy Roll' },
  { id: 'pulse_chord', label: 'Accordo' },
];

export const ChordLockPianoRollSection: React.FC<Props> = ({
  themeStyle,
  activeChord,
  melodyEnabled,
  melodyInstrument,
  melodyGrid,
  melodyStepDotRefs,
  isClockPlaying,
  onToggleMelody,
  onChangeInstrument,
  onToggleCell,
  onApplyPreset,
  onClearGrid,
  onPreviewChordFreq,
  onToggleStartClock,
}) => {
  const isRiso = themeStyle === 'riso';
  const rowsAsc = resolveChordLockRows(activeChord);
  // Display high-to-low (row 7 at top -> row 0 root at bottom) like a real DAW Piano Roll
  const rowsTopDown = rowsAsc.slice().reverse();

  return (
    <div
      data-testid="omnichord-piano-roll-section"
      className="flex flex-col gap-3"
    >
      {/* Header & Controls */}
      <div
        className={`p-3 flex flex-col gap-2.5 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#1E2333]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="piano-roll-lock-badge"
              className={`px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#FFB511] text-[#181818]'
                  : 'rounded-lg bg-[#FFB511] text-[#1E242E]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Bloccato su: {activeChord.name}</span>
            </span>
            <span className="text-[11px] font-bold opacity-75">
              Suona solo le note valide dell’accordo attivo
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="piano-roll-toggle-btn"
              aria-pressed={melodyEnabled}
              onClick={onToggleMelody}
              className={`min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isRiso
                  ? `border-2 border-[#181818] ${
                      melodyEnabled
                        ? 'bg-[#2E8B78] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                        : 'bg-[#FAF7F0] text-[#181818]'
                    }`
                  : `rounded-xl border ${
                      melodyEnabled
                        ? 'bg-[#2E8B78] text-white border-transparent shadow-sm'
                        : 'bg-white text-[#1E242E] border-black/15'
                    }`
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{melodyEnabled ? 'Melodia ON' : 'Melodia OFF'}</span>
            </button>

            <button
              type="button"
              data-testid="piano-roll-play-btn"
              onClick={onToggleStartClock}
              className={`min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                isRiso
                  ? `border-2 border-[#181818] ${
                      isClockPlaying
                        ? 'bg-[#E85D4A] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                        : 'bg-[#0078BF] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                    }`
                  : `rounded-xl ${
                      isClockPlaying
                        ? 'bg-[#E85D4A] text-white shadow-sm'
                        : 'bg-[#2C6B9E] text-white shadow-sm'
                    }`
              }`}
            >
              {isClockPlaying ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>{isClockPlaying ? 'Stop' : 'Ascolta'}</span>
            </button>
          </div>
        </div>

        {/* Instrument Selector + Quick Melodic Patterns */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-black/10 dark:border-white/10">
          <label className="flex items-center gap-2 text-[11px] font-extrabold">
            <span className="uppercase tracking-wider opacity-75">Timbro</span>
            <select
              data-testid="piano-roll-instrument-select"
              value={melodyInstrument}
              onChange={(e) => onChangeInstrument(e.target.value as StrumInstrumentId)}
              className={`min-h-[36px] px-2.5 py-1 text-xs font-extrabold cursor-pointer ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#EFE9DA] text-[#181818]'
                  : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
              }`}
            >
              {OMNICHORD_STRUM_INSTRUMENTS.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-1.5">
            {MELODY_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`piano-roll-preset-${p.id}`}
                onClick={() => onApplyPreset(p.id)}
                className={`min-h-[34px] px-2.5 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                    : 'rounded-lg bg-white text-[#1E242E] border border-black/15 hover:bg-white/90'
                }`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              data-testid="piano-roll-clear-btn"
              onClick={onClearGrid}
              className={`min-h-[34px] px-2.5 py-1 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 text-[#E85D4A] whitespace-nowrap ${
                isRiso
                  ? 'border border-[#181818] bg-[#FAF7F0] hover:bg-white'
                  : 'rounded-lg bg-white border border-black/15 hover:bg-white/90'
              }`}
            >
              <Trash2 className="h-3 w-3" />
              <span>Pulisci</span>
            </button>
          </div>
        </div>
      </div>

      {/* 8-Row × 16-Step Chord-Locked Matrix */}
      <div
        className={`p-3 flex flex-col gap-2 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#EFE9DA] dark:bg-[#191D2B]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-black/25 border border-black/10'
        }`}
      >
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[600px] space-y-1">
            {/* Step Numbers Playhead Row */}
            <div className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1 items-center">
              <div
                className={`sticky left-0 z-10 text-[9px] font-extrabold uppercase opacity-80 pl-1 pr-1.5 py-0.5 ${
                  isRiso
                    ? 'bg-[#EFE9DA] dark:bg-[#191D2B]'
                    : 'bg-[#EBECEB] dark:bg-[#181C26] rounded'
                }`}
              >
                Nota / Step
              </div>
              {Array.from({ length: 16 }, (_, s) => (
                <span
                  key={s}
                  ref={(node) => {
                    melodyStepDotRefs.current[s] = node;
                  }}
                  className={`text-center text-[10px] font-extrabold tabular-nums py-0.5 transition-transform ${
                    isRiso ? '' : 'rounded'
                  } ${s % 4 === 0 ? 'opacity-100 underline decoration-2' : 'opacity-60'}`}
                >
                  {s + 1}
                </span>
              ))}
            </div>

            {/* Harmonic Rows (High -> Low) */}
            {rowsTopDown.map((rowMeta) => {
              const stepRow = melodyGrid[rowMeta.rowIdx] ?? [];
              const activeColor = rowMeta.isRoot ? '#E85D4A' : '#0078BF';
              return (
                <div
                  key={rowMeta.rowIdx}
                  className="grid grid-cols-[96px_repeat(16,minmax(0,1fr))] gap-1 items-center"
                >
                  <button
                    type="button"
                    data-testid={`piano-roll-row-label-${rowMeta.rowIdx}`}
                    title={`Ascolta ${rowMeta.noteName} (${rowMeta.degreeLabel})`}
                    onClick={() => onPreviewChordFreq(rowMeta.freq)}
                    className={`sticky left-0 z-10 h-9 px-2 text-left text-[10px] font-extrabold tabular-nums flex items-center justify-between cursor-pointer select-none transition-colors ${
                      isRiso
                        ? `border border-[#181818] ${
                            rowMeta.isRoot
                              ? 'bg-[#FFB511] text-[#181818] hover:bg-[#FFC73B]'
                              : 'bg-[#FAF7F0] text-[#181818] hover:bg-white'
                          }`
                        : `rounded-md border border-black/15 ${
                            rowMeta.isRoot
                              ? 'bg-[#FFB511] text-[#1E242E] hover:bg-[#FFC73B]'
                              : 'bg-white text-[#1E242E] hover:bg-white/90'
                          }`
                    }`}
                  >
                    <span>{rowMeta.noteName}</span>
                    <span className="opacity-70">{rowMeta.degreeLabel}</span>
                  </button>

                  {Array.from({ length: 16 }, (_, stepIdx) => {
                    const active = Boolean(stepRow[stepIdx]);
                    const isBeatBlockAlt = Math.floor(stepIdx / 4) % 2 === 1;
                    return (
                      <button
                        key={stepIdx}
                        type="button"
                        data-testid={`piano-roll-cell-${rowMeta.rowIdx}-${stepIdx}`}
                        aria-label={`${rowMeta.noteName} (${rowMeta.degreeLabel}) step ${stepIdx + 1}`}
                        aria-pressed={active}
                        onClick={() => onToggleCell(rowMeta.rowIdx, stepIdx)}
                        className={`h-9 cursor-pointer select-none transition-transform active:scale-95 ${
                          isRiso
                            ? `border border-[#181818] ${
                                active
                                  ? 'shadow-[1px_1px_0_#181818]'
                                  : isBeatBlockAlt
                                    ? 'bg-[#DDD4C2] hover:bg-white'
                                    : 'bg-[#FAF7F0] hover:bg-white'
                              }`
                            : `rounded-md border ${
                                active
                                  ? 'border-transparent shadow-sm'
                                  : isBeatBlockAlt
                                    ? 'bg-black/[0.08] dark:bg-white/10 border-black/15 hover:bg-white/80'
                                    : 'bg-white/95 dark:bg-white/20 border-black/15 hover:bg-white'
                              }`
                        }`}
                        style={active ? { backgroundColor: activeColor } : undefined}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

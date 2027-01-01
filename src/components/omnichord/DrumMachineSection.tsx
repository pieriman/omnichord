import React, { useState } from 'react';
import {
  Check,
  Copy,
  Drum,
  Pencil,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import {
  CUSTOM_ROLL_TRACKS,
  CustomRollTrackId,
  DRUM_GENRE_PATTERNS,
  DrumGenreId,
  DrumPatternSlot,
  MAX_DRUM_PATTERNS,
  OMNICHORD_MAX_BPM,
  OMNICHORD_MIN_BPM,
  clampOmnichordBpm,
} from '../../games/omnichordSequencer';

interface Props {
  themeStyle: ThemeStyle;
  drumPatterns: DrumPatternSlot[];
  selectedDrumPatternId: string;
  activeSongDrumPatternId: string | null;
  songPlaying: boolean;
  drumEnabled: boolean;
  drumVolume: number;
  bpm: number;
  rollStepDotRefs: React.MutableRefObject<Array<HTMLSpanElement | null>>;
  onSelectPattern: (id: string) => void;
  onRenamePattern: (id: string, name: string) => void;
  onDuplicatePattern: () => void;
  onDeletePattern: (id: string) => void;
  onSelectGenre: (genreId: DrumGenreId) => void;
  onCopyGenreToRoll: (genreId: DrumGenreId) => void;
  onApplyQuickFill: (kind: 'four_on_floor' | 'backbeat' | 'syncopated') => void;
  onToggleRollCell: (trackId: CustomRollTrackId, step16: number) => void;
  onResetRollGrid: (starter: boolean) => void;
  onToggleDrums: () => void;
  onChangeDrumVolume: (vol: number) => void;
  onChangeBpm: (nextBpm: number) => void;
  onResetDrumSettings: () => void;
}

export const DrumMachineSection: React.FC<Props> = ({
  themeStyle,
  drumPatterns,
  selectedDrumPatternId,
  activeSongDrumPatternId,
  songPlaying,
  drumEnabled,
  drumVolume,
  bpm,
  rollStepDotRefs,
  onSelectPattern,
  onRenamePattern,
  onDuplicatePattern,
  onDeletePattern,
  onSelectGenre,
  onCopyGenreToRoll,
  onApplyQuickFill,
  onToggleRollCell,
  onResetRollGrid,
  onToggleDrums,
  onChangeDrumVolume,
  onChangeBpm,
  onResetDrumSettings,
}) => {
  const isRiso = themeStyle === 'riso';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const activePattern =
    drumPatterns.find((p) => p.id === selectedDrumPatternId) ?? drumPatterns[0];

  const startRename = (slot: DrumPatternSlot) => {
    setEditingId(slot.id);
    setEditDraft(slot.name);
  };

  const commitRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (trimmed.length > 0) {
      onRenamePattern(id, trimmed.slice(0, 28));
    }
    setEditingId(null);
  };

  return (
    <div
      data-testid="omnichord-drum-section"
      className="flex flex-col gap-3"
    >
      {/* Pattern Slots Strip */}
      <div
        className={`p-3 flex flex-col gap-2.5 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#1E2333]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider opacity-85">
            <Drum className="h-4 w-4 text-[#2E8B78]" />
            <span>Slot Pattern ({drumPatterns.length}/{MAX_DRUM_PATTERNS})</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="omnichord-drum-duplicate"
              disabled={drumPatterns.length >= MAX_DRUM_PATTERNS}
              onClick={onDuplicatePattern}
              className={`min-h-[36px] px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#2E8B78] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                  : 'rounded-lg bg-[#2E8B78] text-white shadow-sm'
              }`}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplica Slot</span>
            </button>

            <button
              type="button"
              data-testid="reset-drum-settings"
              title="Ripristina Volume e BPM batteria predefiniti"
              onClick={onResetDrumSettings}
              className={`min-h-[36px] px-2.5 py-1 text-[11px] font-extrabold cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                  : 'rounded-lg border border-black/15 bg-white text-[#1E242E] hover:bg-white/90'
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Default</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {drumPatterns.map((pat) => {
            const active = pat.id === selectedDrumPatternId;
            const songPlayingThis = songPlaying && activeSongDrumPatternId === pat.id;
            const isEditing = editingId === pat.id;

            if (isEditing) {
              return (
                <div
                  key={pat.id}
                  className={`inline-flex items-center gap-1 px-1.5 py-1 ${
                    isRiso
                      ? 'border-2 border-[#181818] bg-[#FFB511]'
                      : 'rounded-lg border border-black/20 bg-[#FFB511]'
                  }`}
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={28}
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRename(pat.id);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingId(null);
                      }
                    }}
                    onBlur={() => commitRename(pat.id)}
                    aria-label="Rinomina pattern batteria"
                    data-testid={`drum-rename-input-${pat.id}`}
                    className="w-28 bg-white text-[#181818] text-xs font-extrabold px-1.5 py-0.5 border border-[#181818]/40 rounded outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Conferma nome pattern"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitRename(pat.id);
                    }}
                    className="p-0.5 text-[#181818] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            }

            return (
              <div
                key={pat.id}
                className={`inline-flex items-center overflow-hidden ${
                  isRiso
                    ? `border-2 border-[#181818] ${
                        active
                          ? 'bg-[#FFB511] text-[#181818] shadow-[2px_2px_0_#181818]'
                          : 'bg-[#EFE9DA] text-[#181818]'
                      }`
                    : `rounded-xl border ${
                        active
                          ? 'bg-[#FFB511] text-[#1E242E] border-transparent shadow-sm'
                          : 'bg-white text-[#1E242E] border-black/15'
                      }`
                } ${songPlayingThis ? 'ring-2 ring-[#FF48B0]' : ''}`}
              >
                <button
                  type="button"
                  data-testid={`drum-slot-${pat.id}`}
                  aria-pressed={active}
                  onClick={() => onSelectPattern(pat.id)}
                  onDoubleClick={() => startRename(pat)}
                  className="min-h-[38px] px-3 py-1 text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
                >
                  <span>{pat.name}</span>
                  <span className="text-[9px] uppercase opacity-65">
                    {pat.genre === 'custom_roll' ? 'ROLL' : 'PRESET'}
                  </span>
                </button>
                <button
                  type="button"
                  title="Rinomina pattern"
                  aria-label={`Rinomina ${pat.name}`}
                  data-testid={`drum-rename-btn-${pat.id}`}
                  onClick={() => startRename(pat)}
                  className="min-h-[38px] px-1.5 opacity-65 hover:opacity-100 cursor-pointer border-l border-black/15"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                {drumPatterns.length > 1 && (
                  <button
                    type="button"
                    title="Elimina pattern"
                    aria-label={`Elimina ${pat.name}`}
                    onClick={() => onDeletePattern(pat.id)}
                    className="min-h-[38px] px-2 text-xs font-extrabold text-[#E85D4A] hover:bg-black/5 cursor-pointer border-l border-black/15"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Drum Controls Row: Play/Stop + Volume + BPM */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/10 dark:border-white/10">
          <button
            type="button"
            data-testid="drum-tab-play-btn"
            aria-pressed={drumEnabled}
            onClick={onToggleDrums}
            className={`min-h-[42px] px-4 py-1.5 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors ${
              isRiso
                ? `border-2 border-[#181818] ${
                    drumEnabled
                      ? 'bg-[#2E8B78] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                      : 'bg-[#FAF7F0] text-[#181818] shadow-[2px_2px_0_#181818]'
                  }`
                : `rounded-xl border ${
                    drumEnabled
                      ? 'bg-[#2E8B78] text-white border-transparent shadow-sm'
                      : 'bg-white text-[#1E242E] border-black/15'
                  }`
            }`}
          >
            {drumEnabled ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{drumEnabled ? 'Ferma Batteria' : 'Avvia Batteria'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-4 text-xs font-extrabold flex-1 justify-end min-w-[220px]">
            <label className="flex items-center gap-2 flex-1 max-w-[220px]">
              <span className="opacity-75 shrink-0">Volume</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(drumVolume * 100)}
                onChange={(e) => onChangeDrumVolume(Number(e.target.value) / 100)}
                aria-label="Volume Batteria"
                data-testid="omnichord-drum-volume"
                className="flex-1 min-w-[80px] accent-[#2E8B78] cursor-pointer h-2"
              />
              <span className="w-9 text-right tabular-nums text-[11px] opacity-85">
                {Math.round(drumVolume * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 flex-1 max-w-[220px]">
              <span className="opacity-75 shrink-0">BPM</span>
              <input
                type="range"
                min={OMNICHORD_MIN_BPM}
                max={OMNICHORD_MAX_BPM}
                value={bpm}
                onChange={(e) => onChangeBpm(clampOmnichordBpm(Number(e.target.value)))}
                aria-label="Tempo BPM"
                data-testid="omnichord-bpm-slider"
                className="flex-1 min-w-[80px] accent-[#E85D4A] cursor-pointer h-2"
              />
              <span className="w-9 text-right tabular-nums text-[11px]">{bpm}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Genre Cards + Copy Genre into ROLL */}
      <div
        className={`p-3 flex flex-col gap-2.5 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#EFE9DA] dark:bg-[#191D2B]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-80">
            Stile Ritmico · {activePattern?.name}
          </span>
          {activePattern && activePattern.genre !== 'custom_roll' && (
            <button
              type="button"
              data-testid="drum-copy-genre-to-roll"
              onClick={() => onCopyGenreToRoll(activePattern.genre)}
              className={`min-h-[34px] px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#FFB511] text-[#181818]'
                  : 'rounded-lg bg-[#FFB511] text-[#1E242E]'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Copia genere nel ROLL per modificarlo</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DRUM_GENRE_PATTERNS.map((g) => {
            const active = activePattern?.genre === g.id;
            return (
              <button
                key={g.id}
                type="button"
                data-testid={`omnichord-drum-genre-${g.id}`}
                aria-pressed={active}
                onClick={() => onSelectGenre(g.id)}
                className={`min-h-[52px] px-3 py-2 text-left cursor-pointer transition-colors flex flex-col justify-between ${
                  isRiso
                    ? `border-2 border-[#181818] ${
                        active
                          ? 'bg-[#0078BF] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                          : 'bg-[#FAF7F0] text-[#181818] hover:bg-white'
                      }`
                    : `rounded-xl border ${
                        active
                          ? 'bg-[#2C6B9E] text-white border-transparent shadow-sm'
                          : 'bg-white text-[#1E242E] border-black/15 hover:bg-white/90'
                      }`
                }`}
              >
                <span className="text-xs font-extrabold">{g.label}</span>
                <span className="text-[10px] opacity-75">
                  {active ? 'Attivo · ' : ''}{g.defaultBpm} BPM{g.swing > 0 ? ` · ${Math.round(g.swing * 100)}% swing` : ''}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            data-testid="omnichord-drum-genre-custom_roll"
            aria-pressed={activePattern?.genre === 'custom_roll'}
            onClick={() => onSelectGenre('custom_roll')}
            className={`min-h-[52px] px-3 py-2 text-left cursor-pointer transition-colors flex flex-col justify-between ${
              isRiso
                ? `border-2 border-[#181818] ${
                    activePattern?.genre === 'custom_roll'
                      ? 'bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                      : 'bg-[#FFB511] text-[#181818] hover:bg-[#FFC73B]'
                  }`
                : `rounded-xl border ${
                    activePattern?.genre === 'custom_roll'
                      ? 'bg-[#E85D4A] text-white border-transparent shadow-sm'
                      : 'bg-[#FFB511]/90 text-[#1E242E] border-black/15 hover:bg-[#FFB511]'
                  }`
            }`}
          >
            <span className="text-xs font-extrabold">ROLL Custom</span>
            <span className="text-[10px] opacity-85">16 step × 4 voci</span>
          </button>
        </div>
      </div>

      {/* Dedicated 16-Step Touch-Friendly Matrix */}
      {activePattern?.genre === 'custom_roll' && (
        <div
          data-testid="omnichord-roll-grid"
          className={`p-3 flex flex-col gap-2.5 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#191D2B]'
              : 'rounded-2xl bg-black/[0.04] dark:bg-black/25 border border-black/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-85">
              Sequencer 16 Step · {activePattern.name}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="roll-fill-four"
                onClick={() => onApplyQuickFill('four_on_floor')}
                className={`min-h-[34px] px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                    : 'rounded-lg bg-white text-[#1E242E] border border-black/15 hover:bg-white/90'
                }`}
              >
                4-on-floor
              </button>
              <button
                type="button"
                data-testid="roll-fill-backbeat"
                onClick={() => onApplyQuickFill('backbeat')}
                className={`min-h-[34px] px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                    : 'rounded-lg bg-white text-[#1E242E] border border-black/15 hover:bg-white/90'
                }`}
              >
                Backbeat
              </button>
              <button
                type="button"
                data-testid="roll-fill-sync"
                onClick={() => onApplyQuickFill('syncopated')}
                className={`min-h-[34px] px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                    : 'rounded-lg bg-white text-[#1E242E] border border-black/15 hover:bg-white/90'
                }`}
              >
                Sincopato
              </button>
              <button
                type="button"
                data-testid="omnichord-roll-starter"
                onClick={() => onResetRollGrid(true)}
                className={`min-h-[34px] px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                    : 'rounded-lg bg-white text-[#1E242E] border border-black/15 hover:bg-white/90'
                }`}
              >
                Base
              </button>
              <button
                type="button"
                data-testid="omnichord-roll-clear"
                onClick={() => onResetRollGrid(false)}
                className={`min-h-[34px] px-2 py-1 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 text-[#E85D4A] ${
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

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[540px] space-y-1.5">
              {/* Step Numbers Row */}
              <div className="grid grid-cols-[68px_repeat(16,minmax(0,1fr))] gap-1 items-center">
                <div className="text-[9px] font-extrabold uppercase opacity-60">Step</div>
                {Array.from({ length: 16 }, (_, s) => (
                  <span
                    key={s}
                    ref={(node) => {
                      rollStepDotRefs.current[s] = node;
                    }}
                    className={`text-center text-[10px] font-extrabold tabular-nums py-0.5 transition-transform ${
                      isRiso ? '' : 'rounded'
                    } ${s % 4 === 0 ? 'opacity-100 underline decoration-2' : 'opacity-60'}`}
                  >
                    {s + 1}
                  </span>
                ))}
              </div>

              {/* 4 Tracks */}
              {CUSTOM_ROLL_TRACKS.map((track) => {
                const row = activePattern.customGrid[track.id];
                return (
                  <div
                    key={track.id}
                    className="grid grid-cols-[68px_repeat(16,minmax(0,1fr))] gap-1 items-center"
                  >
                    <div className="text-[11px] font-extrabold tracking-tight truncate pr-1 flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block w-2.5 h-2.5 shrink-0 border border-[#181818]/45"
                        style={{ backgroundColor: track.color }}
                      />
                      <span>{track.label}</span>
                    </div>
                    {row.map((active, stepIdx) => {
                      const isBeatBlockAlt = Math.floor(stepIdx / 4) % 2 === 1;
                      return (
                        <button
                          key={stepIdx}
                          type="button"
                          data-testid={`roll-cell-${track.id}-${stepIdx}`}
                          aria-label={`${track.label} step ${stepIdx + 1}`}
                          aria-pressed={active}
                          onClick={() => onToggleRollCell(track.id, stepIdx)}
                          className={`h-10 sm:h-11 cursor-pointer select-none transition-transform active:scale-95 ${
                            isRiso
                              ? `border-2 border-[#181818] ${
                                  active
                                    ? 'shadow-[1px_1px_0_#181818]'
                                    : isBeatBlockAlt
                                      ? 'bg-[#DDD4C2] hover:bg-white'
                                      : 'bg-[#FAF7F0] hover:bg-white'
                                }`
                              : `rounded-lg border ${
                                  active
                                    ? 'border-transparent shadow-sm'
                                    : isBeatBlockAlt
                                      ? 'bg-black/[0.08] dark:bg-white/10 border-black/15 hover:bg-white/80'
                                      : 'bg-white/95 dark:bg-white/20 border-black/15 hover:bg-white'
                                }`
                          }`}
                          style={active ? { backgroundColor: track.color } : undefined}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

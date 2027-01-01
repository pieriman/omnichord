import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Disc,
  GripVertical,
  ListMusic,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import { ChordQuality, OMNICHORD_ROOTS, OmnichordChordDef } from '../../games/omnichordChords';
import {
  CHORD_DURATION_OPTIONS,
  CHORD_SEQUENCE_PRESETS,
  ChordStepDuration,
  DRUM_INHERIT_ID,
  DRUM_PAUSE_ID,
  DrumPatternSlot,
  OMNICHORD_DEMO_SONGS,
  SavedSongRecord,
  SongLoopGroup,
  SongSingleItem,
  SongTimelineItem,
} from '../../games/omnichordSequencer';
import { formatSongDuration } from '../../games/omnichordExport';

interface DragPayload {
  kind: 'root_item' | 'group_block';
  itemUid: string;
  fromGroupUid: string | null;
}

interface ActiveSongHighlight {
  rootItemUid: string;
  blockUid: string;
  groupUid: string | null;
  repeatIndex: number;
  repeatCount: number;
  beatInBlock: number;
  resolvedDrumPatternId: string;
}

interface Props {
  themeStyle: ThemeStyle;
  chordBank: OmnichordChordDef[];
  chordById: Map<string, OmnichordChordDef>;
  timeline: SongTimelineItem[];
  drumPatterns: DrumPatternSlot[];
  selectedDrumPatternId: string;
  bpm: number;
  chordPlaying: boolean;
  drumPlaying: boolean;
  activeHighlight: ActiveSongHighlight | null;
  draftChordId: string;
  draftDuration: ChordStepDuration;
  onChangeDraftChordId: (id: string) => void;
  onChangeDraftDuration: (dur: ChordStepDuration) => void;
  onToggleChordsPlay: () => void;
  onToggleFullSongPlay: () => void;
  onApplyPreset: (presetId: string) => void;
  onLoadDemo: (song: SavedSongRecord) => void;
  onClearTimeline: () => void;
  onAddRootBlock: () => void;
  onQuickAddChord: (chordId: string, duration: ChordStepDuration, targetGroupUid: string | null) => void;
  onAddLoopGroup: () => void;
  onAddBlockToLoopGroup: (groupUid: string) => void;
  onRemoveRootItem: (uid: string) => void;
  onRemoveBlockFromGroup: (groupUid: string, blockUid: string) => void;
  onDuplicateRootItem: (uid: string) => void;
  onDuplicateGroupBlock: (groupUid: string, blockUid: string) => void;
  onChangeBlockChord: (groupUid: string | null, blockUid: string, nextChordId: string) => void;
  onCycleBlockDuration: (groupUid: string | null, blockUid: string) => void;
  onChangeItemDrumPattern: (
    groupUid: string | null,
    itemUid: string,
    drumPatternId: string
  ) => void;
  onChangeLoopRepeatCount: (groupUid: string, repeatCount: number) => void;
  onMoveRootItem: (uid: string, delta: -1 | 1) => void;
  onMoveGroupBlock: (groupUid: string, blockUid: string, delta: -1 | 1) => void;
  onDropReorderRoot: (sourceUid: string, targetUid: string) => void;
  onDropMoveBlock: (
    blockUid: string,
    fromGroupUid: string | null,
    targetGroupUid: string | null,
    targetUid?: string | null
  ) => void;
}

const QUALITY_ROWS: { quality: ChordQuality; label: string }[] = [
  { quality: 'major', label: 'Major' },
  { quality: 'minor', label: 'Minor' },
  { quality: '7th', label: '7th' },
];

export const SongSequencerSection: React.FC<Props> = ({
  themeStyle,
  chordBank,
  chordById,
  timeline,
  drumPatterns,
  selectedDrumPatternId,
  bpm,
  chordPlaying,
  drumPlaying,
  activeHighlight,
  draftChordId,
  draftDuration,
  onChangeDraftChordId,
  onChangeDraftDuration,
  onToggleChordsPlay,
  onToggleFullSongPlay,
  onApplyPreset,
  onLoadDemo,
  onClearTimeline,
  onAddRootBlock,
  onQuickAddChord,
  onAddLoopGroup,
  onAddBlockToLoopGroup,
  onRemoveRootItem,
  onRemoveBlockFromGroup,
  onDuplicateRootItem,
  onDuplicateGroupBlock,
  onChangeBlockChord,
  onCycleBlockDuration,
  onChangeItemDrumPattern,
  onChangeLoopRepeatCount,
  onMoveRootItem,
  onMoveGroupBlock,
  onDropReorderRoot,
  onDropMoveBlock,
}) => {
  const isRiso = themeStyle === 'riso';
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [quickQuality, setQuickQuality] = useState<ChordQuality>('major');
  const [quickTargetGroupUid, setQuickTargetGroupUid] = useState<string>('root');

  const loopGroups = useMemo(
    () => timeline.filter((it): it is SongLoopGroup => it.kind === 'loop'),
    [timeline]
  );

  const effectiveTargetGroupUid =
    quickTargetGroupUid !== 'root' && loopGroups.some((g) => g.uid === quickTargetGroupUid)
      ? quickTargetGroupUid
      : null;

  const durationSummary = useMemo(
    () => formatSongDuration(timeline, bpm, selectedDrumPatternId),
    [timeline, bpm, selectedDrumPatternId]
  );

  const renderDrumSelect = (
    value: string,
    ariaLabel: string,
    testId: string,
    onChange: (nextVal: string) => void,
    darkSurface = false
  ) => (
    <select
      aria-label={ariaLabel}
      data-testid={testId}
      value={value || DRUM_INHERIT_ID}
      onChange={(e) => onChange(e.target.value)}
      className={`px-1.5 py-0.5 text-[10px] font-extrabold cursor-pointer outline-none max-w-[125px] ${
        darkSurface
          ? 'bg-black/30 text-white border border-white/25 rounded'
          : isRiso
            ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818]'
            : 'rounded border border-black/15 bg-white text-[#1E242E]'
      }`}
    >
      <option value={DRUM_INHERIT_ID} className="text-[#181818] bg-white">
        Drum: Eredita
      </option>
      {drumPatterns.map((p) => (
        <option key={p.id} value={p.id} className="text-[#181818] bg-white">
          Drum: {p.name}
        </option>
      ))}
      <option value={DRUM_PAUSE_ID} className="text-[#181818] bg-white">
        Drum: Pausa (Mute)
      </option>
    </select>
  );

  const renderSingleBlockCard = (
    block: SongSingleItem,
    idx: number,
    totalCount: number,
    groupUid: string | null
  ) => {
    const chord = chordById.get(block.chordId) ?? chordBank[0];
    const isActive = chordPlaying && activeHighlight?.blockUid === block.uid;
    const beats = block.duration === '4/4' ? 4 : block.duration === '2/4' ? 2 : 1;
    const widthClass =
      block.duration === '4/4'
        ? 'min-w-[144px]'
        : block.duration === '2/4'
          ? 'min-w-[122px]'
          : 'min-w-[112px]';

    return (
      <div
        key={block.uid}
        draggable
        data-testid={groupUid ? `loop-block-${block.uid}` : `omnichord-seq-block-${idx}`}
        data-chord={block.chordId}
        data-duration={block.duration}
        data-active={isActive ? 'true' : 'false'}
        onDragStart={(e) => {
          e.stopPropagation();
          setDragPayload({
            kind: groupUid ? 'group_block' : 'root_item',
            itemUid: block.uid,
            fromGroupUid: groupUid,
          });
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!dragPayload) return;
          if (dragPayload.kind === 'root_item' && groupUid === null) {
            onDropReorderRoot(dragPayload.itemUid, block.uid);
          } else {
            onDropMoveBlock(
              dragPayload.itemUid,
              dragPayload.fromGroupUid,
              groupUid,
              block.uid
            );
          }
          setDragPayload(null);
        }}
        onDragEnd={() => setDragPayload(null)}
        className={`${widthClass} shrink-0 p-2 flex flex-col justify-between gap-1.5 text-white transition-transform ${
          isRiso
            ? `border-2 border-[#181818] ${
                isActive
                  ? 'ring-2 ring-[#FFB511] -translate-y-0.5 shadow-[2px_2px_0_#181818]'
                  : 'opacity-95'
              }`
            : `rounded-lg ${
                isActive ? 'ring-2 ring-[#FFB511] scale-[1.02] shadow-md' : 'opacity-95'
              }`
        }`}
        style={{ backgroundColor: chord.color }}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-0.5">
            <span
              title="Trascina per spostare"
              className="cursor-grab active:cursor-grabbing opacity-75 hover:opacity-100"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
            <select
              aria-label={`Accordo blocco ${idx + 1}`}
              value={block.chordId}
              onChange={(e) => onChangeBlockChord(groupUid, block.uid, e.target.value)}
              className="bg-black/25 text-white text-xs font-extrabold rounded px-1 py-0.5 cursor-pointer outline-none max-w-[56px]"
            >
              {chordBank.map((c) => (
                <option key={c.id} value={c.id} className="text-[#181818] bg-white">
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Sposta indietro"
              aria-label="Sposta indietro"
              disabled={idx === 0}
              onClick={() =>
                groupUid
                  ? onMoveGroupBlock(groupUid, block.uid, -1)
                  : onMoveRootItem(block.uid, -1)
              }
              className="p-0.5 rounded bg-black/20 hover:bg-black/40 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Sposta avanti"
              aria-label="Sposta avanti"
              disabled={idx >= totalCount - 1}
              onClick={() =>
                groupUid
                  ? onMoveGroupBlock(groupUid, block.uid, 1)
                  : onMoveRootItem(block.uid, 1)
              }
              className="p-0.5 rounded bg-black/20 hover:bg-black/40 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Duplica blocco"
              aria-label={`Duplica blocco ${block.chordId}`}
              data-testid={`duplicate-block-${block.uid}`}
              onClick={() =>
                groupUid
                  ? onDuplicateGroupBlock(groupUid, block.uid)
                  : onDuplicateRootItem(block.uid)
              }
              className="p-0.5 rounded bg-black/20 hover:bg-black/40 cursor-pointer"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Rimuovi blocco ${block.chordId}`}
              onClick={() =>
                groupUid
                  ? onRemoveBlockFromGroup(groupUid, block.uid)
                  : onRemoveRootItem(block.uid)
              }
              className="text-white/85 hover:text-white text-xs font-extrabold leading-none px-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            title="Clicca per cambiare durata (4/4 → 2/4 → 1/4)"
            onClick={() => onCycleBlockDuration(groupUid, block.uid)}
            className="text-[10px] font-extrabold tabular-nums bg-black/25 hover:bg-black/40 px-1.5 py-0.5 rounded cursor-pointer"
          >
            {block.duration}
          </button>

          <div className="flex items-center gap-0.5" aria-hidden="true">
            {Array.from({ length: beats }, (_, bi) => (
              <span
                key={bi}
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isActive && activeHighlight?.beatInBlock === bi
                    ? 'bg-[#FFB511] scale-125'
                    : 'bg-white/45'
                }`}
              />
            ))}
          </div>
        </div>

        {renderDrumSelect(
          block.drumPatternId,
          `Pattern batteria blocco ${block.chordId}`,
          `block-drum-${block.uid}`,
          (val) => onChangeItemDrumPattern(groupUid, block.uid, val),
          true
        )}
      </div>
    );
  };

  const renderLoopGroupCard = (group: SongLoopGroup, rootIdx: number) => {
    const isGroupActive = chordPlaying && activeHighlight?.groupUid === group.uid;
    return (
      <div
        key={group.uid}
        draggable
        data-testid={`song-loop-group-${rootIdx}`}
        data-active={isGroupActive ? 'true' : 'false'}
        onDragStart={() => {
          setDragPayload({ kind: 'root_item', itemUid: group.uid, fromGroupUid: null });
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (!dragPayload) return;
          if (dragPayload.kind === 'root_item' && dragPayload.itemUid !== group.uid) {
            onDropReorderRoot(dragPayload.itemUid, group.uid);
          } else if (dragPayload.kind === 'group_block') {
            onDropMoveBlock(dragPayload.itemUid, dragPayload.fromGroupUid, group.uid, null);
          }
          setDragPayload(null);
        }}
        onDragEnd={() => setDragPayload(null)}
        className={`shrink-0 p-2 flex flex-col gap-1.5 transition-all ${
          isRiso
            ? `border-2 border-[#181818] bg-[#E8E1D1] dark:bg-[#1A2033] ${
                isGroupActive ? 'ring-2 ring-[#FF48B0] shadow-[3px_3px_0_#181818]' : ''
              }`
            : `rounded-xl border border-black/15 bg-black/[0.05] dark:bg-white/[0.06] ${
                isGroupActive ? 'ring-2 ring-[#FF48B0] shadow-md' : ''
              }`
        }`}
      >
        {/* Loop Group Header */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <span
              title="Trascina Gruppo Loop"
              className="cursor-grab active:cursor-grabbing opacity-70 hover:opacity-100"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
            <Repeat className="h-3.5 w-3.5 text-[#FF48B0]" />
            <span className="text-[11px] font-extrabold">{group.name}</span>

            <label className="flex items-center gap-0.5 text-[10px] font-extrabold ml-1">
              <span>×</span>
              <select
                aria-label={`Ripetizioni ${group.name}`}
                data-testid={`loop-repeat-${group.uid}`}
                value={group.repeatCount}
                onChange={(e) => onChangeLoopRepeatCount(group.uid, Number(e.target.value))}
                className={`px-1 py-0.5 text-[10px] font-extrabold tabular-nums cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#FFB511] text-[#181818]'
                    : 'rounded bg-[#FFB511] text-[#1E242E]'
                }`}
              >
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            {isGroupActive && activeHighlight && (
              <span
                data-testid={`loop-rep-badge-${group.uid}`}
                className={`px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white ${
                  isRiso ? 'bg-[#FF48B0] border border-[#181818]' : 'rounded bg-[#FF48B0]'
                }`}
              >
                Rip. {activeHighlight.repeatIndex}/{activeHighlight.repeatCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {renderDrumSelect(
              group.drumPatternId,
              `Drum gruppo ${group.name}`,
              `loop-drum-${group.uid}`,
              (val) => onChangeItemDrumPattern(null, group.uid, val)
            )}

            <button
              type="button"
              title="Aggiungi blocco dentro al Loop"
              onClick={() => onAddBlockToLoopGroup(group.uid)}
              className={`px-1.5 py-0.5 text-[10px] font-extrabold cursor-pointer flex items-center gap-0.5 ${
                isRiso
                  ? 'border border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                  : 'rounded bg-[#2C6B9E] text-white'
              }`}
            >
              <Plus className="h-2.5 w-2.5" />
              <span>Accordo</span>
            </button>

            <button
              type="button"
              title="Sposta gruppo indietro"
              disabled={rootIdx === 0}
              onClick={() => onMoveRootItem(group.uid, -1)}
              className="p-0.5 border border-black/20 rounded bg-white/70 text-[#181818] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Sposta gruppo avanti"
              disabled={rootIdx >= timeline.length - 1}
              onClick={() => onMoveRootItem(group.uid, 1)}
              className="p-0.5 border border-black/20 rounded bg-white/70 text-[#181818] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-3 w-3" />
            </button>

            <button
              type="button"
              title="Duplica Gruppo Loop"
              data-testid={`duplicate-loop-${group.uid}`}
              onClick={() => onDuplicateRootItem(group.uid)}
              className="p-0.5 border border-black/20 rounded bg-white/70 hover:bg-white text-[#181818] cursor-pointer"
            >
              <Copy className="h-3 w-3" />
            </button>

            <button
              type="button"
              title="Elimina Gruppo Loop"
              onClick={() => onRemoveRootItem(group.uid)}
              className="px-1 py-0.5 text-[11px] font-extrabold text-[#E85D4A] hover:opacity-80 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        {/* Blocks inside Loop Group */}
        <div
          className={`flex items-stretch gap-1.5 p-1.5 min-h-[68px] ${
            isRiso
              ? 'border border-dashed border-[#181818]/45 bg-[#FAF7F0]/60 dark:bg-black/25'
              : 'rounded-lg border border-dashed border-black/20 bg-white/35 dark:bg-black/20'
          }`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!dragPayload) return;
            onDropMoveBlock(dragPayload.itemUid, dragPayload.fromGroupUid, group.uid, null);
            setDragPayload(null);
          }}
        >
          {group.blocks.length === 0 ? (
            <div className="text-[10px] font-bold opacity-65 flex items-center px-2">
              Trascina qui un blocco o premi + Accordo
            </div>
          ) : (
            group.blocks.map((blk, bi) =>
              renderSingleBlockCard(blk, bi, group.blocks.length, group.uid)
            )
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="omnichord-sequencer-section"
      className="flex flex-col gap-3"
    >
      {/* Top Bar: Playback + Style Presets + Demo Shortcuts + Duration Summary */}
      <div
        className={`p-3 flex flex-col gap-2.5 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-85 flex items-center gap-1.5 mr-1">
              <ListMusic className="h-4 w-4 text-[#0078BF]" />
              <span>Compositore Brano</span>
            </span>

            <span
              data-testid="omnichord-song-duration"
              className="text-[11px] font-extrabold tabular-nums opacity-75"
            >
              {durationSummary.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="omnichord-chords-play"
              aria-pressed={chordPlaying}
              disabled={timeline.length === 0}
              onClick={onToggleChordsPlay}
              title="Avvia o ferma solo la sequenza Accordi in sincrono con la Batteria"
              className={`min-h-[38px] px-3 py-1 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
                isRiso
                  ? `border-2 border-[#181818] ${
                      chordPlaying
                        ? 'bg-[#0078BF] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                        : 'bg-[#FAF7F0] text-[#181818] shadow-[2px_2px_0_#181818]'
                    }`
                  : `rounded-xl border ${
                      chordPlaying
                        ? 'bg-[#2C6B9E] text-white border-transparent shadow-sm'
                        : 'bg-white text-[#1E242E] border-black/15'
                    }`
              }`}
            >
              {chordPlaying ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop Accordi</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  <span>Play Accordi</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="omnichord-seq-play"
              aria-pressed={chordPlaying && drumPlaying}
              disabled={timeline.length === 0}
              onClick={onToggleFullSongPlay}
              title="Avvia o ferma insieme Accordi + Batteria sincronizzati"
              className={`min-h-[38px] px-3 py-1 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
                isRiso
                  ? `border-2 border-[#181818] ${
                      chordPlaying && drumPlaying
                        ? 'bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                        : 'bg-[#FFB511] text-[#181818] shadow-[2px_2px_0_#181818]'
                    }`
                  : `rounded-xl ${
                      chordPlaying && drumPlaying
                        ? 'bg-[#E85D4A] text-white shadow-sm'
                        : 'bg-[#FFB511] text-[#1E242E] shadow-sm'
                    }`
              }`}
            >
              {chordPlaying && drumPlaying ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop Tutto</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  <span>Play Tutto</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="omnichord-add-loop-btn"
              onClick={onAddLoopGroup}
              className={`min-h-[38px] px-3 py-1 text-xs font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                  : 'rounded-xl bg-[#E85D4A] text-white shadow-sm'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              <span>+ Gruppo Loop</span>
            </button>

            <button
              type="button"
              data-testid="omnichord-seq-clear"
              onClick={onClearTimeline}
              title="Svuota sequenza"
              className={`min-h-[38px] px-2.5 py-1 text-xs font-bold cursor-pointer flex items-center gap-1 opacity-85 hover:opacity-100 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818]'
                  : 'rounded-xl bg-white text-[#1E242E] border border-black/15'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5 text-[#E85D4A]" />
              <span>Svuota</span>
            </button>
          </div>
        </div>

        {/* Style Presets + Ready Demo Shortcuts */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-65 mr-0.5">
              Preset Rapidi:
            </span>
            {CHORD_SEQUENCE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`omnichord-seq-preset-${p.id}`}
                onClick={() => onApplyPreset(p.id)}
                className={`min-h-[32px] px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                    : 'rounded-lg bg-white text-[#1E242E] border border-black/15 hover:bg-white/90'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-65 flex items-center gap-1">
              <Disc className="h-3 w-3" />
              Demo:
            </span>
            {OMNICHORD_DEMO_SONGS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                data-testid={`seq-demo-btn-${demo.id}`}
                onClick={() => onLoadDemo(demo)}
                className={`min-h-[32px] px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-[#FFB511]'
                    : 'rounded-lg bg-[#1E242E]/10 dark:bg-white/15 hover:bg-[#FFB511] hover:text-[#1E242E]'
                }`}
              >
                {demo.name} ({demo.bpm})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick-Compose One-Tap Chord Pad Strip */}
      <div
        data-testid="omnichord-quick-compose"
        className={`p-3 flex flex-col gap-2 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#191D2B]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-85 flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-[#FF48B0]" />
              <span>Aggiunta Rapida Accordi</span>
            </span>

            {/* Duration picker */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Durata blocchetto">
              {CHORD_DURATION_OPTIONS.map((opt) => {
                const active = draftDuration === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`omnichord-seq-dur-${opt.id.replace('/', '-')}`}
                    title={`${opt.label} (${opt.shortDesc})`}
                    onClick={() => onChangeDraftDuration(opt.id)}
                    className={`min-h-[32px] px-2 py-0.5 text-[11px] font-extrabold tabular-nums cursor-pointer ${
                      isRiso
                        ? `border border-[#181818] ${
                            active ? 'bg-[#181818] text-[#FAF7F0]' : 'bg-[#EFE9DA] text-[#181818]'
                          }`
                        : `rounded-lg border ${
                            active
                              ? 'bg-[#1E242E] text-white border-transparent'
                              : 'bg-white text-[#1E242E] border-black/15'
                          }`
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Quality switcher */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Qualità accordo rapido">
              {QUALITY_ROWS.map((row) => {
                const active = quickQuality === row.quality;
                return (
                  <button
                    key={row.quality}
                    type="button"
                    data-testid={`quick-quality-${row.quality}`}
                    onClick={() => setQuickQuality(row.quality)}
                    className={`min-h-[32px] px-2 py-0.5 text-[11px] font-extrabold cursor-pointer ${
                      isRiso
                        ? `border border-[#181818] ${
                            active ? 'bg-[#FF48B0] text-white' : 'bg-[#EFE9DA] text-[#181818]'
                          }`
                        : `rounded-lg border ${
                            active
                              ? 'bg-[#E85D4A] text-white border-transparent'
                              : 'bg-white text-[#1E242E] border-black/15'
                          }`
                    }`}
                  >
                    {row.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target selector (Root timeline vs inside active Loop Group) + classic select */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Destinazione aggiunta rapida"
              data-testid="quick-compose-target"
              value={effectiveTargetGroupUid ?? 'root'}
              onChange={(e) => setQuickTargetGroupUid(e.target.value)}
              className={`min-h-[32px] px-2 py-1 text-[11px] font-extrabold cursor-pointer ${
                isRiso
                  ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818]'
                  : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
              }`}
            >
              <option value="root">→ Coda del brano</option>
              {loopGroups.map((g) => (
                <option key={g.uid} value={g.uid}>
                  → Dentro {g.name}
                </option>
              ))}
            </select>

            <div className="hidden sm:flex items-center gap-1">
              <select
                aria-label="Scegli accordo da aggiungere"
                data-testid="omnichord-seq-chord-select"
                value={draftChordId}
                onChange={(e) => onChangeDraftChordId(e.target.value)}
                className={`min-h-[32px] px-2 py-1 text-[11px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818]'
                    : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
                }`}
              >
                {QUALITY_ROWS.map((row) => (
                  <optgroup key={row.quality} label={row.label}>
                    {chordBank
                      .filter((c) => c.quality === row.quality)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>

              <button
                type="button"
                data-testid="omnichord-seq-add-btn"
                onClick={onAddRootBlock}
                className={`min-h-[32px] px-2 py-1 text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  isRiso
                    ? 'border border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                    : 'rounded-lg bg-[#2C6B9E] text-white'
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>Blocco</span>
              </button>
            </div>
          </div>
        </div>

        {/* 12 One-Tap Chord Pad Buttons */}
        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
          {OMNICHORD_ROOTS.map((root) => {
            const chord = chordBank.find(
              (c) => c.root === root && c.quality === quickQuality
            );
            if (!chord) return null;
            return (
              <button
                key={chord.id}
                type="button"
                data-testid={`quick-add-chord-${chord.id}`}
                title={`Aggiungi ${chord.name} (${draftDuration})`}
                onClick={() => {
                  onChangeDraftChordId(chord.id);
                  onQuickAddChord(chord.id, draftDuration, effectiveTargetGroupUid);
                }}
                className={`min-h-[42px] px-1 text-xs font-extrabold text-white cursor-pointer select-none transition-transform active:scale-95 ${
                  isRiso
                    ? 'border-2 border-[#181818] shadow-[1px_1px_0_#181818]'
                    : 'rounded-xl shadow-sm hover:brightness-110'
                }`}
                style={{ backgroundColor: chord.color }}
              >
                +{chord.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Horizontal Song Timeline */}
      <div
        className={`p-3 ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
            : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider opacity-75">
          <span>Timeline ({timeline.length} elementi · Trascina per riordinare o spostare nei Loop)</span>
        </div>

        <div
          data-testid="omnichord-seq-timeline"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (dragPayload && dragPayload.fromGroupUid !== null) {
              onDropMoveBlock(dragPayload.itemUid, dragPayload.fromGroupUid, null, null);
            }
            setDragPayload(null);
          }}
          className="flex items-stretch gap-2 overflow-x-auto pb-2"
        >
          {timeline.length === 0 ? (
            <div className="text-xs font-bold opacity-70 py-6 px-2 w-full text-center">
              Sequenza vuota: tocca un accordo qui sopra, un Preset Rapido o una Demo per iniziare.
            </div>
          ) : (
            timeline.map((item, idx) =>
              item.kind === 'loop'
                ? renderLoopGroupCard(item, idx)
                : renderSingleBlockCard(item, idx, timeline.length, null)
            )
          )}
        </div>
      </div>
    </div>
  );
};

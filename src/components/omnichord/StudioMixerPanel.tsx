import React, { useRef, useState } from 'react';
import { Disc, FolderOpen, RotateCcw, Save, Sliders, Trash2 } from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import {
  OMNICHORD_DEMO_SONGS,
  SavedSongRecord,
  StudioMixerVolumes,
} from '../../games/omnichordSequencer';

interface ChannelMeta {
  key: keyof StudioMixerVolumes;
  label: string;
  accent: string;
}

const MIXER_CHANNELS: readonly ChannelMeta[] = [
  { key: 'chords', label: 'Accordi', accent: '#E85D4A' },
  { key: 'strum', label: 'Strum', accent: '#0078BF' },
  { key: 'keyboard', label: 'Tastiera', accent: '#FF48B0' },
  { key: 'theremin', label: 'Theremin', accent: '#FFB511' },
  { key: 'drum', label: 'Drum', accent: '#2E8B78' },
  { key: 'fx', label: 'FX', accent: '#7A5AF8' },
  { key: 'master', label: 'MASTER', accent: '#181818' },
];

interface VerticalFaderProps {
  channel: ChannelMeta;
  value: number; // 0..1
  isRiso: boolean;
  onChange: (nextVal: number) => void;
}

const VerticalChannelFader: React.FC<VerticalFaderProps> = ({
  channel,
  value,
  isRiso,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    const norm = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    onChange(Math.round(norm * 100) / 100);
  };

  const pct = Math.round(value * 100);

  return (
    <div className="flex flex-col items-center gap-1 select-none min-w-0">
      <span className="text-[9px] sm:text-[10px] font-extrabold tabular-nums opacity-85">{pct}%</span>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Volume ${channel.label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        data-testid={`mixer-fader-${channel.key}`}
        onPointerDown={(e) => {
          e.preventDefault();
          draggingRef.current = true;
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            // ignore
          }
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current || e.buttons > 0) {
            updateFromClientY(e.clientY);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(1, Math.round((value + 0.05) * 100) / 100));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(0, Math.round((value - 0.05) * 100) / 100));
          }
        }}
        className={`relative w-6 sm:w-7 h-28 cursor-ns-resize touch-none flex items-end justify-center overflow-hidden ${
          isRiso
            ? 'border-2 border-[#181818] bg-[#DDD4C2] dark:bg-[#141824]'
            : 'rounded-lg border border-black/15 bg-black/10 dark:bg-black/35'
        }`}
      >
        {/* Center guide groove */}
        <span
          aria-hidden="true"
          className="absolute top-1.5 bottom-1.5 w-0.5 bg-black/20 dark:bg-white/20 pointer-events-none"
        />

        {/* Filled fader meter */}
        <div
          aria-hidden="true"
          className="w-full transition-[height] duration-75 pointer-events-none opacity-85"
          style={{
            height: `${pct}%`,
            backgroundColor: channel.accent,
          }}
        />

        {/* Analog Console Fader Cap */}
        <div
          aria-hidden="true"
          className={`absolute left-0.5 right-0.5 h-3 pointer-events-none ${
            isRiso
              ? 'border border-[#181818] bg-[#FAF7F0] shadow-[0_1px_0_#181818]'
              : 'rounded-sm border border-black/40 bg-white shadow'
          }`}
          style={{
            bottom: `calc(${pct}% - 6px)`,
          }}
        >
          <span className="block w-full h-[1px] bg-[#181818] mt-1" />
        </div>
      </div>

      <span className="text-[8px] sm:text-[10px] font-extrabold uppercase tracking-tight truncate max-w-full">
        {channel.label}
      </span>
    </div>
  );
};

interface Props {
  themeStyle: ThemeStyle;
  mixer: StudioMixerVolumes;
  onChangeMixer: (next: StudioMixerVolumes) => void;
  onResetMixer: () => void;
  savedSongs: SavedSongRecord[];
  activeSongId: string | null;
  onSaveSong: (name: string) => void;
  onLoadSong: (song: SavedSongRecord) => void;
  onDeleteSavedSong: (songId: string) => void;
}

export const StudioMixerPanel: React.FC<Props> = ({
  themeStyle,
  mixer,
  onChangeMixer,
  onResetMixer,
  savedSongs,
  activeSongId,
  onSaveSong,
  onLoadSong,
  onDeleteSavedSong,
}) => {
  const isRiso = themeStyle === 'riso';
  const [songName, setSongName] = useState('La Mia Traccia');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const handleSave = () => {
    const trimmed = songName.trim() || 'Canzone Senza Titolo';
    onSaveSong(trimmed);
    setSavedToast(`Salvata "${trimmed}"`);
    window.setTimeout(() => setSavedToast(null), 2200);
  };

  return (
    <div
      data-testid="omnichord-mixer-section"
      className={`p-2.5 sm:p-3 grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-3 items-start ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#EFE9DA] dark:bg-[#1E2333]'
          : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10'
      }`}
    >
      {/* Left: 7 Vertical Analog Console Faders */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-80 flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5" />
            <span>Mixer Console Analogico</span>
          </div>
          <button
            type="button"
            data-testid="reset-mixer"
            title="Ripristina tutti i volumi del mixer ai valori bilanciati"
            onClick={onResetMixer}
            className={`px-2 py-0.5 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
              isRiso
                ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                : 'rounded border border-black/15 bg-white/85 text-[#1E242E] hover:bg-white'
            }`}
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Default</span>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2 items-end pb-1">
          {MIXER_CHANNELS.map((ch) => (
            <VerticalChannelFader
              key={ch.key}
              channel={ch}
              value={mixer[ch.key]}
              isRiso={isRiso}
              onChange={(val) => onChangeMixer({ ...mixer, [ch.key]: val })}
            />
          ))}
        </div>
      </div>

      {/* Right: Song Save (localStorage) + 2 Ready Demo Songs */}
      <div className="flex flex-col gap-2 w-full">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-80 flex items-center gap-1.5">
            <Disc className="h-3.5 w-3.5" />
            <span>Archivio Canzoni & Demo Studio</span>
          </span>
          {savedToast && (
            <span
              data-testid="song-saved-toast"
              className="text-[10px] font-extrabold text-[#2E8B78]"
            >
              {savedToast}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={songName}
            maxLength={36}
            onChange={(e) => setSongName(e.target.value)}
            placeholder="Nome canzone..."
            aria-label="Nome canzone da salvare"
            data-testid="song-name-input"
            className={`flex-1 min-w-[140px] px-2.5 py-1.5 text-xs font-bold outline-none ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818]'
                : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
            }`}
          />
          <button
            type="button"
            data-testid="song-save-btn"
            onClick={handleSave}
            className={`px-2.5 py-1.5 text-xs font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#2E8B78] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                : 'rounded-lg bg-[#2E8B78] text-white shadow-sm'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>Salva Canzone</span>
          </button>
        </div>

        {/* Demo Songs + Saved User Songs List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
          {OMNICHORD_DEMO_SONGS.map((demo) => {
            const isLoaded = activeSongId === demo.id;
            return (
              <div
                key={demo.id}
                data-testid={`song-item-${demo.id}`}
                className={`px-2 py-1.5 flex items-center justify-between gap-1.5 ${
                  isRiso
                    ? `border border-[#181818] ${
                        isLoaded ? 'bg-[#FFB511] text-[#181818]' : 'bg-[#FAF7F0] text-[#181818]'
                      }`
                    : `rounded-lg border ${
                        isLoaded
                          ? 'bg-[#FFB511]/90 text-[#1E242E] border-transparent shadow-sm'
                          : 'bg-white/90 text-[#1E242E] border-black/10'
                      }`
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold truncate">{demo.name}</div>
                  <div className="text-[9px] opacity-70 tabular-nums">
                    DEMO · {demo.bpm} BPM · {demo.timeline.length} sezioni
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`load-song-${demo.id}`}
                  onClick={() => {
                    setSongName(demo.name);
                    onLoadSong(demo);
                  }}
                  className={`px-2 py-1 text-[10px] font-extrabold cursor-pointer shrink-0 flex items-center gap-1 ${
                    isRiso
                      ? 'border border-[#181818] bg-[#181818] text-[#FAF7F0]'
                      : 'rounded bg-[#1E242E] text-white'
                  }`}
                >
                  <FolderOpen className="h-3 w-3" />
                  <span>Carica</span>
                </button>
              </div>
            );
          })}

          {savedSongs.map((song) => {
            const isLoaded = activeSongId === song.id;
            return (
              <div
                key={song.id}
                data-testid={`song-item-${song.id}`}
                className={`px-2 py-1.5 flex items-center justify-between gap-1.5 ${
                  isRiso
                    ? `border border-[#181818] ${
                        isLoaded ? 'bg-[#FFB511] text-[#181818]' : 'bg-[#FAF7F0] text-[#181818]'
                      }`
                    : `rounded-lg border ${
                        isLoaded
                          ? 'bg-[#FFB511]/90 text-[#1E242E] border-transparent shadow-sm'
                          : 'bg-white/90 text-[#1E242E] border-black/10'
                      }`
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold truncate">{song.name}</div>
                  <div className="text-[9px] opacity-70 tabular-nums">
                    Salvata · {song.bpm} BPM · {song.timeline.length} sezioni
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid={`load-song-${song.id}`}
                    onClick={() => {
                      setSongName(song.name);
                      onLoadSong(song);
                    }}
                    className={`px-2 py-1 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 ${
                      isRiso
                        ? 'border border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                        : 'rounded bg-[#2C6B9E] text-white'
                    }`}
                  >
                    <FolderOpen className="h-3 w-3" />
                    <span>Carica</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Elimina ${song.name}`}
                    onClick={() => onDeleteSavedSong(song.id)}
                    className="p-1 text-[#E85D4A] hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

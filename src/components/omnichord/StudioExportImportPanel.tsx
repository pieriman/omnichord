import React, { useRef } from 'react';
import {
  AlertCircle,
  AudioLines,
  CheckCircle2,
  Download,
  FileJson,
  FileMusic,
  Loader2,
  Mic,
  Square,
  Upload,
} from 'lucide-react';
import { ThemeStyle } from '../../types/config';

export interface StudioIoFeedback {
  kind: 'success' | 'error';
  message: string;
  warnings?: string[];
}

interface Props {
  themeStyle: ThemeStyle;
  isRecording: boolean;
  recordElapsedSec: number;
  recordingSupported: boolean;
  isExportingWav: boolean;
  feedback: StudioIoFeedback | null;
  onDismissFeedback: () => void;
  onToggleRecord: () => void;
  onExportWav: () => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onExportMidi: () => void;
  onImportMidiFile: (file: File) => void;
}

function formatSec(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudioExportImportPanel: React.FC<Props> = ({
  themeStyle,
  isRecording,
  recordElapsedSec,
  recordingSupported,
  isExportingWav,
  feedback,
  onDismissFeedback,
  onToggleRecord,
  onExportWav,
  onExportJson,
  onImportJsonFile,
  onExportMidi,
  onImportMidiFile,
}) => {
  const isRiso = themeStyle === 'riso';
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const midiInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      data-testid="omnichord-io-section"
      className={`p-3 flex flex-col gap-3 ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#1E2333]'
          : 'rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-85">
          Esporta, Registra &amp; Importa
        </span>
        <span className="text-[10px] font-bold opacity-70">
          WAV offline · Audio live · JSON · MIDI (.mid)
        </span>
      </div>

      {/* Inline Feedback / Warnings (No window.alert) */}
      {feedback && (
        <div
          role="status"
          data-testid="omnichord-io-feedback"
          className={`p-2.5 flex items-start justify-between gap-2 text-xs font-bold ${
            isRiso ? 'border-2 border-[#181818]' : 'rounded-xl border'
          } ${
            feedback.kind === 'success'
              ? isRiso
                ? 'bg-[#DDF3EC] text-[#181818]'
                : 'bg-[#2E8B78]/15 border-[#2E8B78]/40 text-[#184E43] dark:text-[#A6EAD8]'
              : isRiso
                ? 'bg-[#FCE4DF] text-[#181818]'
                : 'bg-[#E85D4A]/15 border-[#E85D4A]/40 text-[#7A2319] dark:text-[#FFC2B8]'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E8B78] mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#E85D4A] mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div>{feedback.message}</div>
              {feedback.warnings && feedback.warnings.length > 0 && (
                <ul className="text-[11px] font-semibold opacity-85 list-disc list-inside">
                  {feedback.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissFeedback}
            aria-label="Chiudi avviso"
            className="text-xs font-extrabold opacity-70 hover:opacity-100 cursor-pointer px-1"
          >
            ×
          </button>
        </div>
      )}

      {/* 4 Clear Action Cards (2x2 desktop, stacked mobile) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* 0. Offline WAV Render */}
        <div
          className={`p-3 flex flex-col justify-between gap-2.5 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#161B29]'
              : 'rounded-xl bg-white/85 dark:bg-white/[0.06] border border-black/10'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <AudioLines className="h-4 w-4 text-[#0078BF]" />
              <span>Esporta Audio WAV (Offline)</span>
            </div>
            <p className="mt-1 text-[11px] opacity-75 leading-snug">
              Render istantaneo stereo 44.1 kHz / 16-bit dell’intero brano (accordi + Piano Roll + batteria) senza aspettare in tempo reale.
            </p>
          </div>

          <button
            type="button"
            disabled={isExportingWav}
            data-testid="io-export-wav-btn"
            onClick={onExportWav}
            className={`min-h-[42px] px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#0078BF] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                : 'rounded-xl bg-[#2C6B9E] text-white shadow-sm'
            }`}
          >
            {isExportingWav ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Rendering WAV...</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Esporta .wav</span>
              </>
            )}
          </button>
        </div>
        {/* 1. Live Audio Recording */}
        <div
          className={`p-3 flex flex-col justify-between gap-2.5 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#161B29]'
              : 'rounded-xl bg-white/85 dark:bg-white/[0.06] border border-black/10'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <Mic className={`h-4 w-4 ${isRecording ? 'text-[#E85D4A]' : 'text-[#FF48B0]'}`} />
              <span>Registrazione Audio Live</span>
            </div>
            <p className="mt-1 text-[11px] opacity-75 leading-snug">
              Registra l’uscita master dell’Omnichord in tempo reale e scarica il file audio (.webm / .ogg).
            </p>
          </div>

          <button
            type="button"
            disabled={!recordingSupported}
            data-testid="io-record-btn"
            onClick={onToggleRecord}
            className={`min-h-[42px] px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 ${
              isRiso
                ? `border-2 border-[#181818] ${
                    isRecording
                      ? 'bg-[#E85D4A] text-white shadow-[2px_2px_0_#181818]'
                      : 'bg-[#FFB511] text-[#181818] shadow-[2px_2px_0_#181818]'
                  }`
                : `rounded-xl ${
                    isRecording
                      ? 'bg-[#E85D4A] text-white shadow-sm'
                      : 'bg-[#FFB511] text-[#1E242E] shadow-sm'
                  }`
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="tabular-nums">Stop &amp; Scarica ({formatSec(recordElapsedSec)})</span>
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                <span>{recordingSupported ? 'Registra Audio' : 'Non supportato'}</span>
              </>
            )}
          </button>
        </div>

        {/* 2. Project JSON */}
        <div
          className={`p-3 flex flex-col justify-between gap-2.5 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#161B29]'
              : 'rounded-xl bg-white/85 dark:bg-white/[0.06] border border-black/10'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <FileJson className="h-4 w-4 text-[#0078BF]" />
              <span>Progetto Omnichord (.json)</span>
            </div>
            <p className="mt-1 text-[11px] opacity-75 leading-snug">
              Backup completo senza perdite: accordi, loop, pattern batteria, timbri, FX e livelli del mixer.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="io-export-json-btn"
              onClick={onExportJson}
              className={`min-h-[40px] px-2 py-1.5 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                  : 'rounded-lg bg-[#2C6B9E] text-white'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Esporta</span>
            </button>
            <button
              type="button"
              data-testid="io-import-json-btn"
              onClick={() => jsonInputRef.current?.click()}
              className={`min-h-[40px] px-2 py-1.5 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                  : 'rounded-lg border border-black/15 bg-white text-[#1E242E] hover:bg-black/5'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importa</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonFile(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* 3. Standard MIDI (.mid) */}
        <div
          className={`p-3 flex flex-col justify-between gap-2.5 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#161B29]'
              : 'rounded-xl bg-white/85 dark:bg-white/[0.06] border border-black/10'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold">
              <FileMusic className="h-4 w-4 text-[#2E8B78]" />
              <span>Standard MIDI (.mid)</span>
            </div>
            <p className="mt-1 text-[11px] opacity-75 leading-snug">
              Esporta tracce accordi, melodia Piano Roll e batteria per qualsiasi DAW. L’importazione riconosce BPM, accordi principali (Maj/Min/7ª), melodia sul Piano Roll e quantizza la prima battuta di batteria sul ROLL.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="io-export-midi-btn"
              onClick={onExportMidi}
              className={`min-h-[40px] px-2 py-1.5 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#2E8B78] text-[#FAF7F0]'
                  : 'rounded-lg bg-[#2E8B78] text-white'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Esporta .mid</span>
            </button>
            <button
              type="button"
              data-testid="io-import-midi-btn"
              onClick={() => midiInputRef.current?.click()}
              className={`min-h-[40px] px-2 py-1.5 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                  : 'rounded-lg border border-black/15 bg-white text-[#1E242E] hover:bg-black/5'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importa .mid</span>
            </button>
            <input
              ref={midiInputRef}
              type="file"
              accept=".mid,.midi,audio/midi,audio/x-midi"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportMidiFile(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

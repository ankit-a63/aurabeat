import React, { useState } from 'react';
import {
  FolderOpen,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Square,
  Zap,
} from 'lucide-react';
import { DeckId } from '@/audio/localDjEngine';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { useStudioStore } from '@/store/useStudioStore';
import { LocalTrack } from '@/types/music';
import { formatTime } from '@/utils/format';
import { VinylPlatter } from './VinylPlatter';
import { WaveformDisplay } from './WaveformDisplay';

interface DeckPanelProps {
  deckId: DeckId;
  onOpenTrackPicker: (deckId: DeckId) => void;
}

export const DeckPanel: React.FC<DeckPanelProps> = ({ deckId, onOpenTrackPicker }) => {
  const { tracks, updateTrack } = useLocalLibraryStore();
  const {
    deckA,
    deckB,
    togglePlay,
    stopDeck,
    jumpToCue,
    setCuePoint,
    seekDeck,
    setPlaybackRate,
    syncDeckToOther,
    setDeckEcho,
    setBeatLoop,
    toggleLoop,
    clearLoop,
  } = useStudioStore();

  const deck = deckId === 'A' ? deckA : deckB;
  const otherDeck = deckId === 'A' ? deckB : deckA;
  const track: LocalTrack | undefined = tracks.find((t) => t.id === deck.trackId);
  const otherTrack: LocalTrack | undefined = tracks.find((t) => t.id === otherDeck.trackId);

  const [cueEditMode, setCueEditMode] = useState(false);

  const accentHex = deckId === 'A' ? '#06b6d4' : '#8b5cf6';
  const borderClass = deckId === 'A' ? 'border-[#c8ff00]/35' : 'border-violet-400/35';
  const badgeClass =
    deckId === 'A'
      ? 'bg-[#c8ff00] text-[#070707]'
      : 'bg-violet-500 text-white';
  const platterAccent = deckId === 'A' ? 'border-[#c8ff00]' : 'border-violet-400';

  const effectiveBpm = track?.bpm ? Math.round(track.bpm * deck.playbackRate) : null;
  const canSync = Boolean(track?.bpm && otherTrack?.bpm);

  const handleHotCueClick = async (cueIdx: number) => {
    if (!track) return;
    const cue = track.hotCues[cueIdx];
    if (!cue) return;

    if (cueEditMode || cue.timeSeconds === null) {
      const updatedCues = track.hotCues.map((c, idx) =>
        idx === cueIdx
          ? { ...c, timeSeconds: cueEditMode && c.timeSeconds !== null ? null : Number(deck.currentTime.toFixed(2)) }
          : c
      );
      await updateTrack(track.id, { hotCues: updatedCues });
      setCueEditMode(false);
    } else {
      seekDeck(deckId, cue.timeSeconds);
    }
  };

  return (
    <section
      aria-label={`Deck ${deckId}`}
      className={`ab-panel rounded-2xl border ${borderClass} p-3.5 sm:p-4`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className={`rounded-lg px-2.5 py-1 font-condensed text-sm font-extrabold ${badgeClass}`}>
            DECK {deckId}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-condensed text-xl font-extrabold text-white">
              {track ? track.title : 'EMPTY DECK'}
            </h2>
            <p className="truncate text-xs text-slate-400">
              {track
                ? `${track.artist} • ${track.genre} • Energy ${track.energy}%`
                : 'Select an uploaded track from your Local Library'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenTrackPicker(deckId)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-[#c8ff00]/60 hover:text-white"
        >
          <FolderOpen className="h-3.5 w-3.5 text-[#c8ff00]" aria-hidden="true" />
          Load Track
        </button>
      </div>

      {deck.error && (
        <p role="alert" className="mt-2 rounded-lg bg-rose-950/60 px-3 py-1.5 text-xs text-rose-200">
          {deck.error}
        </p>
      )}

      {/* Platter + Telemetry */}
      <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-[auto_1fr]">
        <VinylPlatter
          isPlaying={deck.isPlaying}
          playbackRate={deck.playbackRate}
          artworkUrl={track?.artworkDataUrl}
          deckLabel={deckId}
          accentClass={platterAccent}
        />

        <div className="space-y-3">
          {/* Time & BPM Readout */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 p-2.5 text-center">
            <div>
              <div className="text-[10px] uppercase text-slate-400">Elapsed</div>
              <div className="font-mono-tech text-sm font-semibold text-white">
                {formatTime(deck.currentTime)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Remain</div>
              <div className="font-mono-tech text-sm font-semibold text-slate-300">
                -{formatTime(Math.max(0, deck.duration - deck.currentTime))}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">
                BPM {track?.bpmEstimated ? '(Est)' : ''}
              </div>
              <div className="font-mono-tech text-sm font-semibold text-[#d4ff33]">
                {effectiveBpm ?? '—'}
              </div>
            </div>
          </div>

          {/* Transport Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!track || deck.isLoading}
              onClick={() => togglePlay(deckId)}
              className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-40 ${
                deck.isPlaying
                  ? 'bg-amber-400 text-[#070707] hover:bg-amber-300'
                  : deckId === 'A'
                    ? 'bg-[#c8ff00] text-[#070707] hover:bg-[#c8ff00]'
                    : 'bg-violet-500 text-white hover:bg-violet-400'
              }`}
            >
              {deck.isPlaying ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" /> Play
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!track}
              onClick={() => jumpToCue(deckId)}
              onContextMenu={(e) => {
                e.preventDefault();
                setCuePoint(deckId);
              }}
              title="Click to jump to Cue; Shift+Click to set Cue here"
              onClickCapture={(e) => {
                if (e.shiftKey) {
                  e.stopPropagation();
                  setCuePoint(deckId);
                }
              }}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
            >
              CUE
            </button>

            <button
              type="button"
              disabled={!track}
              onClick={() => setCuePoint(deckId)}
              title="Set Cue at current position"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-medium text-slate-300 hover:text-white disabled:opacity-40"
            >
              Set Cue
            </button>

            <button
              type="button"
              disabled={!track}
              onClick={() => stopDeck(deckId)}
              aria-label={`Stop Deck ${deckId}`}
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:text-white disabled:opacity-40"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Real Waveform */}
      <div className="mt-4">
        <WaveformDisplay
          peaks={track?.waveformPeaks ?? []}
          duration={deck.duration}
          currentTime={deck.currentTime}
          beatMarkers={track?.beatMarkers}
          hotCues={track?.hotCues}
          loopStart={deck.loopStart}
          loopEnd={deck.loopEnd}
          loopEnabled={deck.loopEnabled}
          cueSeconds={deck.cueSeconds}
          accentColor={accentHex}
          onSeek={(sec) => seekDeck(deckId, sec)}
        />
      </div>

      {/* Tempo Pitch + Sync */}
      <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor={`pitch-${deckId}`} className="font-medium text-slate-300">
            Tempo / Pitch: <span className="font-mono-tech text-white">{(deck.playbackRate * 100 - 100).toFixed(1)}%</span>
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlaybackRate(deckId, 1.0)}
              title="Reset pitch to 0%"
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> 1x
            </button>
            <button
              type="button"
              disabled={!canSync}
              onClick={() => syncDeckToOther(deckId)}
              title={canSync ? 'Match BPM to opposite deck' : 'Load tracks with BPM on both decks to Sync'}
              className="inline-flex items-center gap-1 rounded-md border border-[#c8ff00]/40 bg-[#c8ff00]/15 px-2.5 py-1 text-[11px] font-semibold text-[#d4ff33] hover:bg-[#c8ff00]/25 disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> SYNC
            </button>
          </div>
        </div>
        <input
          id={`pitch-${deckId}`}
          type="range"
          min={0.85}
          max={1.15}
          step={0.005}
          value={deck.playbackRate}
          onChange={(e) => setPlaybackRate(deckId, Number(e.target.value))}
          className="ab-slider mt-2 w-full"
        />
      </div>

      {/* Hot Cues & Beat Loops */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-300">HOT CUES</span>
            <button
              type="button"
              disabled={!track}
              onClick={() => setCueEditMode((v) => !v)}
              className={`rounded px-2 py-0.5 font-medium ${
                cueEditMode
                  ? 'bg-amber-400 text-[#070707]'
                  : 'border border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              {cueEditMode ? 'Tap Pad to Clear/Set' : 'Edit'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {(track?.hotCues ?? [0, 1, 2, 3].map((id) => ({ id, timeSeconds: null, label: `C${id + 1}`, color: '#475569' }))).map(
              (cue, idx) => (
                <button
                  key={cue.id}
                  type="button"
                  disabled={!track}
                  onClick={() => handleHotCueClick(idx)}
                  className="min-h-[38px] rounded-lg border px-1 py-1 text-center text-[11px] font-semibold transition disabled:opacity-35"
                  style={{
                    borderColor: cue.timeSeconds !== null ? cue.color : 'rgba(71,85,105,0.5)',
                    backgroundColor:
                      cue.timeSeconds !== null ? `${cue.color}22` : 'rgba(15,23,42,0.7)',
                    color: cue.timeSeconds !== null ? '#ffffff' : '#94a3b8',
                  }}
                >
                  <div>{cue.label}</div>
                  <div className="font-mono-tech text-[9px] opacity-80">
                    {cue.timeSeconds !== null ? formatTime(cue.timeSeconds) : 'Empty'}
                  </div>
                </button>
              )
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 font-semibold text-slate-300">
              <Repeat className="h-3 w-3 text-[#c8ff00]" aria-hidden="true" />
              AUTO LOOP
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={!track || deck.loopStart === null}
                onClick={() => toggleLoop(deckId)}
                className={`rounded px-2 py-0.5 font-semibold ${
                  deck.loopEnabled
                    ? 'bg-[#c8ff00] text-[#070707]'
                    : 'border border-slate-700 text-slate-300'
                }`}
              >
                {deck.loopEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                disabled={!track || deck.loopStart === null}
                onClick={() => clearLoop(deckId)}
                className="rounded border border-slate-700 px-1.5 py-0.5 text-slate-400 hover:text-white"
              >
                Clr
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 4, 8].map((beats) => (
              <button
                key={beats}
                type="button"
                disabled={!track}
                onClick={() => setBeatLoop(deckId, beats, track?.bpm ?? null)}
                className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900/90 text-xs font-semibold text-slate-200 hover:border-[#c8ff00]/60 hover:text-[#d4ff33] disabled:opacity-35"
              >
                {beats}B
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Echo / Delay Effect */}
      <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
          <span className="flex items-center gap-1">
            <Zap className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            ECHO / DELAY FX
          </span>
          <span className="font-mono-tech text-amber-300">{Math.round(deck.echoWet * 100)}% Wet</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`echo-wet-${deckId}`} className="block text-[10px] text-slate-400">
              Mix Amount
            </label>
            <input
              id={`echo-wet-${deckId}`}
              type="range"
              min={0}
              max={0.65}
              step={0.01}
              value={deck.echoWet}
              onChange={(e) => setDeckEcho(deckId, Number(e.target.value), deck.echoFeedback)}
              className="ab-slider mt-1 w-full"
            />
          </div>
          <div>
            <label htmlFor={`echo-fb-${deckId}`} className="block text-[10px] text-slate-400">
              Feedback ({Math.round(deck.echoFeedback * 100)}%)
            </label>
            <input
              id={`echo-fb-${deckId}`}
              type="range"
              min={0.05}
              max={0.65}
              step={0.01}
              value={deck.echoFeedback}
              onChange={(e) => setDeckEcho(deckId, deck.echoWet, Number(e.target.value))}
              className="ab-slider mt-1 w-full"
            />
          </div>
        </div>
      </div>
    </section>
  );
};

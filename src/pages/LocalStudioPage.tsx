import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Disc3, Sparkles, Upload } from 'lucide-react';
import { DeckId, localDjEngine } from '@/audio/localDjEngine';
import { DeckPanel } from '@/components/studio/DeckPanel';
import { MixerConsole } from '@/components/studio/MixerConsole';
import { TrackPickerModal } from '@/components/studio/TrackPickerModal';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { useStudioStore } from '@/store/useStudioStore';
import { computeTrackCompatibility, formatTime } from '@/utils/format';
import {
  clearMediaSession,
  syncMediaPosition,
  syncMediaSession,
  syncNativeBackgroundAudio,
} from '@/utils/mediaSessionHelper';

export const LocalStudioPage: React.FC = () => {
  const { tracks, importFiles, isImporting } = useLocalLibraryStore();
  const { deckA, deckB, loadTrackToDeck, togglePlay, syncTimeFromEngine } = useStudioStore();

  const [pickerTarget, setPickerTarget] = useState<DeckId | null>(null);
  const [mobileTab, setMobileTab] = useState<'deckA' | 'mixer' | 'deckB' | 'compatible'>('deckA');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastTick = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastTick >= 45) {
        lastTick = now;
        syncTimeFromEngine();
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [syncTimeFromEngine]);

  const activeReferenceTrack = useMemo(() => {
    if (deckA.isPlaying && deckA.trackId) return tracks.find((t) => t.id === deckA.trackId) || null;
    if (deckB.isPlaying && deckB.trackId) return tracks.find((t) => t.id === deckB.trackId) || null;
    if (deckA.trackId) return tracks.find((t) => t.id === deckA.trackId) || null;
    if (deckB.trackId) return tracks.find((t) => t.id === deckB.trackId) || null;
    return null;
  }, [deckA.isPlaying, deckA.trackId, deckB.isPlaying, deckB.trackId, tracks]);

  // Register Android / OS lock-screen media controls & keep AudioContext resumed for background playback
  useEffect(() => {
    const anyPlaying = deckA.isPlaying || deckB.isPlaying;
    if (!activeReferenceTrack) {
      clearMediaSession();
      syncNativeBackgroundAudio(false);
      return;
    }

    syncNativeBackgroundAudio(anyPlaying, activeReferenceTrack.title, activeReferenceTrack.artist);

    const activeDeckId: DeckId =
      deckA.isPlaying || (!deckB.isPlaying && deckA.trackId === activeReferenceTrack.id) ? 'A' : 'B';
    const activeDeckState = activeDeckId === 'A' ? deckA : deckB;

    syncMediaSession(
      {
        title: activeReferenceTrack.title,
        artist: activeReferenceTrack.artist,
        album: 'AURABEAT Local DJ Studio',
        artworkUrl: activeReferenceTrack.artworkDataUrl,
      },
      anyPlaying ? 'playing' : 'paused',
      {
        onPlay: () => {
          const s = useStudioStore.getState();
          if (!s.deckA.isPlaying && !s.deckB.isPlaying) {
            void togglePlay(activeDeckId);
          }
        },
        onPause: () => {
          const s = useStudioStore.getState();
          if (s.deckA.isPlaying) void togglePlay('A');
          if (s.deckB.isPlaying) void togglePlay('B');
        },
      }
    );

    if (activeDeckState.duration > 0) {
      syncMediaPosition(
        activeDeckState.duration,
        activeDeckState.currentTime,
        activeDeckState.playbackRate
      );
    }
  }, [
    activeReferenceTrack,
    deckA.isPlaying,
    deckB.isPlaying,
    deckA.trackId,
    deckA.duration,
    deckB.duration,
    deckA.playbackRate,
    deckB.playbackRate,
    togglePlay,
  ]);

  useEffect(() => {
    const keepAudioAlive = () => {
      const s = useStudioStore.getState();
      if (s.deckA.isPlaying || s.deckB.isPlaying) {
        localDjEngine.ensureContext();
      }
    };
    document.addEventListener('visibilitychange', keepAudioAlive);
    return () => document.removeEventListener('visibilitychange', keepAudioAlive);
  }, []);

  const compatibleSuggestions = useMemo(() => {
    if (!activeReferenceTrack) return [];
    return tracks
      .filter((t) => t.id !== activeReferenceTrack.id)
      .map((candidate) => ({
        track: candidate,
        ...computeTrackCompatibility(activeReferenceTrack, candidate),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [activeReferenceTrack, tracks]);

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    await importFiles(e.target.files);
    e.target.value = '';
  };

  const compatibleSection = (
    <section
      aria-label="Rule-Based Compatible Track Suggestions"
      className="ab-panel rounded-2xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1c1e26] pb-3">
        <div>
          <h2 className="flex items-center gap-2 font-condensed text-lg font-extrabold text-white">
            <Sparkles className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
            RULE-BASED COMPATIBLE NEXT TRACKS
          </h2>
          <p className="text-xs text-slate-400">
            Deterministic scoring on estimated BPM, energy, genre &amp; mood
            {activeReferenceTrack ? ` relative to "${activeReferenceTrack.title}"` : ''}.
          </p>
        </div>
        <Link to="/library" className="font-condensed text-sm font-bold text-[#c8ff00] hover:underline">
          FULL LIBRARY ({tracks.length})
        </Link>
      </div>

      {!activeReferenceTrack ? (
        <p className="mt-3 text-xs text-slate-500">
          Load a track onto Deck A or Deck B to see compatible transition candidates.
        </p>
      ) : compatibleSuggestions.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">
          Import at least 2 local audio tracks to compute transition compatibility scores.
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {compatibleSuggestions.map(({ track, score, reasons }) => (
            <div
              key={track.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#23252e] bg-black p-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#c8ff00]/15 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#d4ff33]">
                    {score}%
                  </span>
                  <span className="font-mono-tech text-[10px] text-slate-400">
                    {track.bpm ? `${track.bpm} BPM` : formatTime(track.durationSeconds)}
                  </span>
                </div>
                <div className="mt-1 truncate font-condensed text-base font-bold text-white">
                  {track.title}
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  {reasons.length > 0 ? reasons.join(' • ') : `${track.genre} • ${track.mood}`}
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => loadTrackToDeck('A', track)}
                  className="rounded border border-[#c8ff00]/50 px-2 py-1 font-condensed text-[11px] font-bold text-[#d4ff33] hover:bg-[#c8ff00]/15"
                >
                  DECK A
                </button>
                <button
                  type="button"
                  onClick={() => loadTrackToDeck('B', track)}
                  className="rounded border border-violet-400/50 px-2 py-1 font-condensed text-[11px] font-bold text-violet-300 hover:bg-violet-400/15"
                >
                  DECK B
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-3 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#1c1e26] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
            <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
            ENGINE B • CLIENT-SIDE WEB AUDIO STUDIO
          </div>
          <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
            LOCAL DJ STUDIO
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.flac,.aac,.m4a,.webm"
            multiple
            onChange={handleQuickUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#c8ff00] px-4 py-2 font-condensed text-sm font-extrabold text-[#070707] hover:bg-[#d4ff33] disabled:opacity-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {isImporting ? 'ANALYZING...' : 'IMPORT LOCAL AUDIO'}
          </button>
          <Link
            to="/visualizer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#2a2d3a] bg-[#0a0b10] px-4 py-2 font-condensed text-sm font-bold text-white hover:border-[#c8ff00]"
          >
            3D REACTIVE STAGE
          </Link>
        </div>
      </div>

      {/* Mobile Tab Switcher (< 1024px) */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#22242e] bg-[#07080d] p-1 lg:hidden">
        {(
          [
            { id: 'deckA', label: 'DECK A' },
            { id: 'mixer', label: 'MIXER' },
            { id: 'deckB', label: 'DECK B' },
            { id: 'compatible', label: 'MATCH' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`min-h-[38px] rounded-lg font-condensed text-sm font-extrabold transition ${
              mobileTab === tab.id
                ? 'bg-[#c8ff00] text-[#070707]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Mobile View */}
      <div className="lg:hidden">
        {mobileTab === 'deckA' && (
          <DeckPanel deckId="A" onOpenTrackPicker={(d) => setPickerTarget(d)} />
        )}
        {mobileTab === 'mixer' && <MixerConsole />}
        {mobileTab === 'deckB' && (
          <DeckPanel deckId="B" onOpenTrackPicker={(d) => setPickerTarget(d)} />
        )}
        {mobileTab === 'compatible' && compatibleSection}
      </div>

      {/* Desktop 3-Column Console */}
      <div className="hidden grid-cols-12 items-start gap-4 lg:grid">
        <div className="col-span-4">
          <DeckPanel deckId="A" onOpenTrackPicker={(d) => setPickerTarget(d)} />
        </div>
        <div className="col-span-4">
          <MixerConsole />
        </div>
        <div className="col-span-4">
          <DeckPanel deckId="B" onOpenTrackPicker={(d) => setPickerTarget(d)} />
        </div>
      </div>

      <div className="hidden lg:block">{compatibleSection}</div>

      <TrackPickerModal
        targetDeck={pickerTarget}
        onSelectTrack={(deckId, track) => loadTrackToDeck(deckId, track)}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
};

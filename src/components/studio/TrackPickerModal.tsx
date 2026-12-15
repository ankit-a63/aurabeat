import React, { useEffect, useRef, useState } from 'react';
import { Disc3, Search, Upload, X } from 'lucide-react';
import { DeckId } from '@/audio/localDjEngine';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { LocalTrack } from '@/types/music';
import { formatTime } from '@/utils/format';

interface TrackPickerModalProps {
  targetDeck: DeckId | null;
  onSelectTrack: (deckId: DeckId, track: LocalTrack) => void;
  onClose: () => void;
}

export const TrackPickerModal: React.FC<TrackPickerModalProps> = ({
  targetDeck,
  onSelectTrack,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { tracks, importFiles, isImporting } = useLocalLibraryStore();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (targetDeck) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [targetDeck]);

  const filtered = tracks.filter((t) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q)
    );
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length || !targetDeck) return;
    await importFiles(e.target.files);
    e.target.value = '';
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="track-picker-title"
      closedby="any"
      onClose={onClose}
    >
      <div className="flex max-h-[82dvh] flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h1 id="track-picker-title" className="font-display text-lg font-bold text-white">
            Load Track to Deck {targetDeck}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close track picker"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search local tracks"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search local tracks by title, artist, genre..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-3 pl-9 text-sm text-white"
            />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.flac,.aac,.m4a,.webm"
            multiple
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#c8ff00] px-3.5 py-2 text-xs font-semibold text-[#070707] hover:bg-[#c8ff00] disabled:opacity-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {isImporting ? 'Analyzing...' : 'Upload Audio'}
          </button>
        </div>

        <div className="ab-scroll mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
              No local tracks match. Upload MP3, WAV, FLAC, M4A, or OGG files to start mixing.
            </div>
          ) : (
            filtered.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  if (targetDeck) onSelectTrack(targetDeck, track);
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/60 p-2.5 text-left transition hover:border-[#c8ff00]/50 hover:bg-slate-800/70"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-800">
                    {track.artworkDataUrl ? (
                      <img src={track.artworkDataUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Disc3 className="h-5 w-5 text-[#c8ff00]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{track.title}</div>
                    <div className="truncate text-xs text-slate-400">
                      {track.artist} • {track.genre} • {track.mood}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono-tech text-xs">
                  <div className="text-[#d4ff33]">
                    {track.bpm ? `${track.bpm} BPM` : '— BPM'}
                  </div>
                  <div className="text-slate-400">{formatTime(track.durationSeconds)}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
};

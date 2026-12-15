import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Disc3,
  Edit3,
  Heart,
  Library,
  ListPlus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { TrackMetadataModal } from '@/components/library/TrackMetadataModal';
import { GENRES, MOODS } from '@/constants/catalog';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { useStudioStore } from '@/store/useStudioStore';
import { LocalTrack } from '@/types/music';
import { formatBytes, formatTime } from '@/utils/format';

export const LibraryPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    tracks,
    playlists,
    isImporting,
    analyzingTrackId,
    storageError,
    importFiles,
    reanalyzeTrack,
    toggleFavorite,
    deleteTrack,
    addTrackToPlaylist,
    clearError,
  } = useLocalLibraryStore();

  const { loadTrackToDeck } = useStudioStore();

  const [query, setQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('All');
  const [moodFilter, setMoodFilter] = useState('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [recentlyPlayedOnly, setRecentlyPlayedOnly] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [editingTrack, setEditingTrack] = useState<LocalTrack | null>(null);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<string | null>(null);

  const handleFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setImportFeedback(null);
    const report = await importFiles(files);
    if (report.failed.length > 0) {
      setImportFeedback(
        `Imported ${report.imported} track(s). Failed (${report.failed.length}): ${report.failed
          .map((f) => `${f.fileName}: ${f.reason}`)
          .join('; ')}`
      );
    } else if (report.imported > 0) {
      setImportFeedback(`Successfully imported & analyzed ${report.imported} local track(s).`);
    }
  };

  const filtered = useMemo(() => {
    let list = [...tracks];
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q)
      );
    }
    if (genreFilter !== 'All') {
      list = list.filter((t) => t.genre.toLowerCase() === genreFilter.toLowerCase());
    }
    if (moodFilter !== 'All') {
      list = list.filter((t) => t.mood.toLowerCase() === moodFilter.toLowerCase());
    }
    if (favoritesOnly) {
      list = list.filter((t) => t.favorite);
    }
    if (recentlyPlayedOnly) {
      list = list
        .filter((t) => Boolean(t.lastPlayedAt))
        .sort((a, b) => (b.lastPlayedAt || '').localeCompare(a.lastPlayedAt || ''));
    }
    return list;
  }, [tracks, query, genreFilter, moodFilter, favoritesOnly, recentlyPlayedOnly]);

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1c1e26] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
            <Library className="h-3.5 w-3.5" aria-hidden="true" />
            ON-DEVICE INDEXEDDB VAULT
          </div>
          <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
            LOCAL LIBRARY ({tracks.length})
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Files stay on your device. Upload MP3, WAV, FLAC, M4A, AAC, OGG, or WEBM.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.flac,.aac,.m4a,.webm"
          multiple
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <button
          type="button"
          disabled={isImporting}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#c8ff00] px-5 py-2 font-condensed text-base font-extrabold text-[#070707] hover:bg-[#d4ff33] disabled:opacity-50"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {isImporting ? 'ANALYZING...' : 'UPLOAD AUDIO'}
        </button>
      </div>

      {/* Drag and Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border border-dashed p-6 text-center transition ${
          dragOver
            ? 'border-[#c8ff00] bg-[#c8ff00]/10'
            : 'border-[#272a36] bg-[#07080d] hover:border-[#3e4354]'
        }`}
      >
        <p className="font-condensed text-lg font-bold text-white">
          DRAG &amp; DROP AUDIO FILES HERE
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Extracts ID3 tags, embedded cover art, waveform peaks, RMS energy, and estimated BPM.
        </p>
      </div>

      {storageError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            {storageError}
          </span>
          <button type="button" onClick={clearError} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {importFeedback && (
        <div className="rounded-xl border border-[#c8ff00]/40 bg-[#c8ff00]/10 p-3 text-xs text-[#e5ff80]">
          {importFeedback}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="ab-panel flex flex-wrap items-center gap-2.5 rounded-2xl p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search local music library"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracks, artists, genres..."
            className="w-full rounded-xl border border-[#272a36] bg-black py-2 pr-3 pl-9 text-xs text-white"
          />
        </div>

        <select
          aria-label="Filter by genre"
          value={genreFilter}
          onChange={(e) => setGenreFilter(e.target.value)}
          className="rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
        >
          <option value="All">All Genres</option>
          <option value="Electronic">Electronic</option>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by mood"
          value={moodFilter}
          onChange={(e) => setMoodFilter(e.target.value)}
          className="rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
        >
          <option value="All">All Moods</option>
          {MOODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setFavoritesOnly((v) => !v)}
          aria-pressed={favoritesOnly}
          className={`ab-pill !px-3 !py-1.5 !text-xs ${favoritesOnly ? 'ab-pill-active' : ''}`}
        >
          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
          Favorites
        </button>

        <button
          type="button"
          onClick={() => setRecentlyPlayedOnly((v) => !v)}
          aria-pressed={recentlyPlayedOnly}
          className={`ab-pill !px-3 !py-1.5 !text-xs ${recentlyPlayedOnly ? 'ab-pill-active' : ''}`}
        >
          Recent
        </button>
      </div>

      {/* Track Rows */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#23252e] p-10 text-center text-sm text-slate-400">
          {tracks.length === 0
            ? 'Your local library is empty. Drop MP3, WAV, FLAC, M4A, or OGG files above.'
            : 'No local tracks match your active filters.'}
        </div>
      ) : (
        <div className="divide-y divide-[#1a1c24] border-y border-[#1a1c24]">
          {filtered.map((track) => (
            <article
              key={track.id}
              className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#242732] bg-[#0a0b10]">
                  {track.artworkDataUrl ? (
                    <img src={track.artworkDataUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Disc3 className="h-5 w-5 text-[#c8ff00]" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-condensed text-xl font-extrabold text-white">
                      {track.title}
                    </h2>
                    <span className="rounded border border-[#272a36] px-2 py-0.5 font-mono-tech text-[10px] text-[#d4ff33]">
                      {track.bpm ? `${track.bpm} BPM${track.bpmEstimated ? ' (EST)' : ''}` : 'NO BPM'}
                    </span>
                  </div>

                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {track.artist} • {track.genre} • {track.mood} • {track.energy}% Energy •{' '}
                    {formatTime(track.durationSeconds)} • {formatBytes(track.fileSize)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await loadTrackToDeck('A', track);
                    navigate('/studio');
                  }}
                  className="rounded-lg bg-[#c8ff00] px-3 py-1.5 font-condensed text-xs font-extrabold text-[#070707] hover:bg-[#d4ff33]"
                >
                  DECK A
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await loadTrackToDeck('B', track);
                    navigate('/studio');
                  }}
                  className="rounded-lg border border-violet-400/60 px-3 py-1.5 font-condensed text-xs font-extrabold text-violet-300 hover:bg-violet-500/15"
                >
                  DECK B
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(track.id)}
                  aria-label={track.favorite ? `Unfavorite ${track.title}` : `Favorite ${track.title}`}
                  className={`rounded-lg border p-2 ${
                    track.favorite
                      ? 'border-rose-500/50 bg-rose-500/20 text-rose-300'
                      : 'border-[#272a36] text-slate-400 hover:text-white'
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setEditingTrack(track)}
                  aria-label={`Edit metadata for ${track.title}`}
                  className="rounded-lg border border-[#272a36] p-2 text-slate-300 hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={analyzingTrackId === track.id}
                  onClick={() => reanalyzeTrack(track.id)}
                  title="Re-run local DSP analysis"
                  aria-label={`Analyze ${track.title}`}
                  className="rounded-lg border border-[#272a36] p-2 text-slate-300 hover:text-[#d4ff33] disabled:opacity-40"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${analyzingTrackId === track.id ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {playlists.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setPlaylistTargetTrack(playlistTargetTrack === track.id ? null : track.id)
                      }
                      aria-label={`Add ${track.title} to playlist`}
                      className="rounded-lg border border-[#272a36] p-2 text-slate-300 hover:text-white"
                    >
                      <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {playlistTargetTrack === track.id && (
                      <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-[#2a2d3a] bg-[#07080d] p-1.5 shadow-xl">
                        {playlists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={async () => {
                              await addTrackToPlaylist(pl.id, track.id);
                              setPlaylistTargetTrack(null);
                            }}
                            className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"
                          >
                            + {pl.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => deleteTrack(track.id)}
                  aria-label={`Delete ${track.title}`}
                  className="rounded-lg border border-[#272a36] p-2 text-rose-400 hover:bg-rose-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <TrackMetadataModal track={editingTrack} onClose={() => setEditingTrack(null)} />
    </div>
  );
};

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Disc3, ListMusic, Plus, Trash2 } from 'lucide-react';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { useStudioStore } from '@/store/useStudioStore';
import { formatTime } from '@/utils/format';

export const PlaylistsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    playlists,
    tracks,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTrack,
  } = useLocalLibraryStore();
  const { loadTrackToDeck } = useStudioStore();

  const [selectedId, setSelectedId] = useState<string | null>(playlists[0]?.id ?? null);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const selectedPlaylist = playlists.find((p) => p.id === selectedId) || playlists[0] || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = await createPlaylist(newName, newDesc);
    setSelectedId(created.id);
    setNewName('');
    setNewDesc('');
  };

  const playlistTracks = (selectedPlaylist?.trackIds || [])
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const availableTracks = tracks.filter(
    (t) => !selectedPlaylist?.trackIds.includes(t.id)
  );

  return (
    <div className="mx-auto max-w-[1140px] space-y-6 px-4 py-6 sm:px-6">
      <div className="border-b border-[#1c1e26] pb-4">
        <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
          <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />
          LOCAL DJ SETLISTS
        </div>
        <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
          MY PLAYLISTS
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          <form onSubmit={handleCreate} className="ab-panel space-y-3 rounded-2xl p-4">
            <h2 className="font-condensed text-base font-extrabold text-white">
              CREATE PLAYLIST
            </h2>
            <div>
              <label htmlFor="pl-name" className="block text-xs text-slate-400">
                Playlist Name
              </label>
              <input
                id="pl-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                placeholder="e.g., After-Hours House"
                className="mt-1 w-full rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="pl-desc" className="block text-xs text-slate-400">
                Notes / Vibe
              </label>
              <input
                id="pl-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="124 BPM warm-up"
                className="mt-1 w-full rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#c8ff00] px-4 py-2 font-condensed text-sm font-extrabold text-[#070707] hover:bg-[#d4ff33]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              CREATE PLAYLIST
            </button>
          </form>

          <div className="ab-panel space-y-2 rounded-2xl p-4">
            <h2 className="font-condensed text-base font-extrabold text-white">
              SAVED SETS ({playlists.length})
            </h2>
            {playlists.length === 0 ? (
              <p className="text-xs text-slate-500">No playlists created yet.</p>
            ) : (
              playlists.map((pl) => (
                <div
                  key={pl.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                    selectedPlaylist?.id === pl.id
                      ? 'border-[#c8ff00] bg-[#c8ff00]/10'
                      : 'border-[#23252e] bg-black hover:border-[#3c404f]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(pl.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-condensed text-lg font-bold text-white">
                      {pl.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {pl.trackIds.length} tracks {pl.description ? `• ${pl.description}` : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePlaylist(pl.id)}
                    aria-label={`Delete playlist ${pl.name}`}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="ab-panel rounded-2xl p-4 sm:p-5 lg:col-span-8">
          {!selectedPlaylist ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Create or select a playlist on the left.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1e26] pb-3">
                <div>
                  <h2 className="font-condensed text-3xl font-extrabold text-white">
                    {selectedPlaylist.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {selectedPlaylist.description || 'Local DJ Crate'} • {playlistTracks.length}{' '}
                    tracks
                  </p>
                </div>
                {playlistTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await loadTrackToDeck('A', playlistTracks[0]);
                      if (playlistTracks[1]) await loadTrackToDeck('B', playlistTracks[1]);
                      navigate('/studio');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#c8ff00] px-4 py-2 font-condensed text-sm font-extrabold text-[#070707] hover:bg-[#d4ff33]"
                  >
                    <Disc3 className="h-4 w-4" aria-hidden="true" />
                    LOAD INTO STUDIO
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#1a1c24] border-y border-[#1a1c24]">
                {playlistTracks.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No tracks in this playlist yet.
                  </p>
                ) : (
                  playlistTracks.map((track, idx) => (
                    <div
                      key={track.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-condensed text-lg font-bold text-white">
                          {idx + 1}. {track.title}
                        </div>
                        <div className="truncate text-xs text-slate-400">
                          {track.artist} • {track.bpm ? `${track.bpm} BPM` : '—'} •{' '}
                          {formatTime(track.durationSeconds)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderPlaylistTrack(selectedPlaylist.id, idx, idx - 1)}
                          aria-label={`Move ${track.title} up`}
                          className="rounded border border-[#272a36] p-1.5 text-slate-300 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === playlistTracks.length - 1}
                          onClick={() => reorderPlaylistTrack(selectedPlaylist.id, idx, idx + 1)}
                          aria-label={`Move ${track.title} down`}
                          className="rounded border border-[#272a36] p-1.5 text-slate-300 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTrackFromPlaylist(selectedPlaylist.id, track.id)}
                          aria-label={`Remove ${track.title}`}
                          className="rounded border border-[#272a36] p-1.5 text-rose-400 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {availableTracks.length > 0 && (
                <div className="pt-2">
                  <h3 className="mb-2 font-condensed text-xs font-bold tracking-wider text-slate-400">
                    ADD FROM LOCAL LIBRARY
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {availableTracks.slice(0, 12).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => addTrackToPlaylist(selectedPlaylist.id, t.id)}
                        className="ab-pill !px-3 !py-1 !text-xs"
                      >
                        <Plus className="h-3 w-3 text-[#c8ff00]" aria-hidden="true" />
                        {t.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

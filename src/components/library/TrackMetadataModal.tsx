import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { GENRES, MOODS } from '@/constants/catalog';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { LocalTrack } from '@/types/music';

interface TrackMetadataModalProps {
  track: LocalTrack | null;
  onClose: () => void;
}

export const TrackMetadataModal: React.FC<TrackMetadataModalProps> = ({ track, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const { updateTrack } = useLocalLibraryStore();

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('Electronic');
  const [mood, setMood] = useState('Party');
  const [bpm, setBpm] = useState('');
  const [energy, setEnergy] = useState('65');
  const [introCue, setIntroCue] = useState('0');
  const [outroCue, setOutroCue] = useState('0');

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (track) {
      setTitle(track.title);
      setArtist(track.artist);
      setGenre(track.genre);
      setMood(track.mood);
      setBpm(track.bpm ? String(track.bpm) : '');
      setEnergy(String(track.energy));
      setIntroCue(String(track.introCueSeconds ?? 0));
      setOutroCue(String(track.outroCueSeconds ?? Math.max(0, Math.floor(track.durationSeconds - 10))));
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [track]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!track) return;
    const parsedBpm = bpm.trim() ? Math.max(40, Math.min(240, Math.round(Number(bpm)))) : null;
    await updateTrack(track.id, {
      title: title.trim() || track.title,
      artist: artist.trim() || 'Local Artist',
      genre,
      mood,
      bpm: parsedBpm,
      bpmEstimated: parsedBpm === track.bpm ? track.bpmEstimated : false,
      energy: Math.max(0, Math.min(100, Math.round(Number(energy) || 50))),
      introCueSeconds: Math.max(0, Math.min(track.durationSeconds, Number(introCue) || 0)),
      outroCueSeconds: Math.max(0, Math.min(track.durationSeconds, Number(outroCue) || 0)),
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="meta-modal-title"
      closedby="any"
      onClose={onClose}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-violet-400" aria-hidden="true" />
            <h1 id="meta-modal-title" className="font-display text-lg font-bold text-white">
              Edit Track Metadata &amp; Cues
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close metadata editor"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="meta-title" className="block text-xs text-slate-300">
                Track Title
              </label>
              <input
                id="meta-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-artist" className="block text-xs text-slate-300">
                Artist
              </label>
              <input
                id="meta-artist"
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="meta-genre" className="block text-xs text-slate-300">
                Genre
              </label>
              <select
                id="meta-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="Electronic">Electronic</option>
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="meta-mood" className="block text-xs text-slate-300">
                Mood
              </label>
              <select
                id="meta-mood"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="meta-bpm" className="block text-xs text-slate-300">
                BPM {track?.bpmEstimated ? '(Est)' : '(Manual)'}
              </label>
              <input
                id="meta-bpm"
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-energy" className="block text-xs text-slate-300">
                Energy (0-100)
              </label>
              <input
                id="meta-energy"
                type="number"
                min={0}
                max={100}
                value={energy}
                onChange={(e) => setEnergy(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-intro" className="block text-xs text-slate-300">
                Intro Cue (sec)
              </label>
              <input
                id="meta-intro"
                type="number"
                step="0.1"
                min={0}
                value={introCue}
                onChange={(e) => setIntroCue(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="meta-outro" className="block text-xs text-slate-300">
                Outro Cue (sec)
              </label>
              <input
                id="meta-outro"
                type="number"
                step="0.1"
                min={0}
                value={outroCue}
                onChange={(e) => setOutroCue(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

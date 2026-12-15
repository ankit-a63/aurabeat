import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { saveCuratedHook } from '@/api/youtubeApi';
import { useYouTubeStore } from '@/store/useYouTubeStore';
import { YouTubeTrack } from '@/types/music';

interface CuratorHookModalProps {
  track: YouTubeTrack | null;
  onClose: () => void;
}

export const CuratorHookModal: React.FC<CuratorHookModalProps> = ({ track, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const { curatorPasscode, setCuratorPasscode, updateTrackHook } = useYouTubeStore();

  const [passcode, setPasscode] = useState(curatorPasscode || '');
  const [seconds, setSeconds] = useState('0');
  const [endSeconds, setEndSeconds] = useState('');
  const [verified, setVerified] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (track) {
      setSeconds(String(track.hookStartSeconds ?? 0));
      setEndSeconds(track.hookEndSeconds ? String(track.hookEndSeconds) : '');
      setVerified(track.hookVerified);
      setError(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [track]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!track) return;
    setSaving(true);
    setError(null);
    try {
      const numSec = Math.max(0, Math.floor(Number(seconds) || 0));
      const numEnd = endSeconds.trim() ? Math.floor(Number(endSeconds)) : undefined;
      await saveCuratedHook(passcode, {
        videoId: track.videoId,
        hookStartSeconds: numSec,
        hookEndSeconds: numEnd && numEnd > numSec ? numEnd : undefined,
        hookVerified: verified,
        title: track.title,
        artist: track.artist,
        language: track.language,
        genre: track.genre,
        mood: track.mood,
      });
      setCuratorPasscode(passcode);
      updateTrackHook(
        track.videoId,
        numSec,
        verified,
        numEnd && numEnd > numSec ? numEnd : undefined
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save hook timestamp.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="curator-modal-title"
      closedby="any"
      onClose={onClose}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#1c1e26] pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#c8ff00]" aria-hidden="true" />
            <h1 id="curator-modal-title" className="font-condensed text-2xl font-bold text-white">
              CURATED HOOK IN / OUT EDITOR
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hook editor"
            className="rounded-full border border-[#2a2d3a] p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {track && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="rounded-xl border border-[#22242e] bg-black p-3 text-xs">
              <p className="font-semibold text-white">{track.title}</p>
              <p className="mt-0.5 font-mono-tech text-slate-400">Video ID: {track.videoId}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="hook-seconds" className="block text-xs font-medium text-slate-300">
                  Hook IN (Start sec)
                </label>
                <input
                  id="hook-seconds"
                  type="number"
                  min={0}
                  max={7200}
                  value={seconds}
                  onChange={(e) => setSeconds(e.target.value)}
                  autoFocus
                  required
                  className="mt-1.5 w-full rounded-xl border border-[#272a36] bg-black px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="hook-end-seconds" className="block text-xs font-medium text-slate-300">
                  Hook OUT (Auto-cut sec, opt)
                </label>
                <input
                  id="hook-end-seconds"
                  type="number"
                  min={0}
                  max={7200}
                  value={endSeconds}
                  onChange={(e) => setEndSeconds(e.target.value)}
                  placeholder="Optional"
                  className="mt-1.5 w-full rounded-xl border border-[#272a36] bg-black px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Only verified timestamps trigger Hook-First seek and optional OUT auto-cut; unverified
              tracks always start from 0:00.
            </p>

            <div className="flex items-center gap-2.5">
              <input
                id="hook-verified-check"
                type="checkbox"
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600"
              />
              <label htmlFor="hook-verified-check" className="text-sm text-slate-200">
                Mark timestamps as curator-verified
              </label>
            </div>

            <div>
              <label htmlFor="curator-passcode" className="block text-xs font-medium text-slate-300">
                Curator Passcode (default local dev: <code className="text-[#d4ff33]">aurabeat-curator</code>)
              </label>
              <input
                id="curator-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                required
                placeholder="Enter curator passcode"
                className="mt-1.5 w-full rounded-xl border border-[#272a36] bg-black px-3 py-2 text-sm text-white"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#2a2d3a] px-4 py-2 text-sm text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#c8ff00] px-4 py-2 font-condensed text-base font-bold text-[#070707] hover:bg-[#d4ff33] disabled:opacity-50"
              >
                {saving ? 'SAVING...' : 'SAVE HOOK'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
};

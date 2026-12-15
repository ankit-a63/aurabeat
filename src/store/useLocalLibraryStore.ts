import { create } from 'zustand';
import {
  dbClearAllAudioData,
  dbClearHistory,
  dbDeletePlaylist,
  dbDeleteTrack,
  dbGetAllHistory,
  dbGetAllPlaylists,
  dbGetAllTracks,
  dbGetAudioBlob,
  dbPutAudioBlob,
  dbPutHistory,
  dbPutPlaylist,
  dbPutTrack,
} from '@/db/aurabeatDb';
import { parseAudioTags } from '@/audio/id3Parser';
import { analyzeAudioBlob } from '@/audio/localAnalyzer';
import { HOT_CUE_COLORS, SUPPORTED_AUDIO_EXTENSIONS } from '@/constants/catalog';
import { LocalTrack, Playlist, SessionHistoryItem } from '@/types/music';
import { createId } from '@/utils/format';

interface ImportReport {
  imported: number;
  failed: { fileName: string; reason: string }[];
}

interface LocalLibraryState {
  tracks: LocalTrack[];
  playlists: Playlist[];
  history: SessionHistoryItem[];
  initialized: boolean;
  isImporting: boolean;
  analyzingTrackId: string | null;
  storageError: string | null;

  initialize: () => Promise<void>;
  importFiles: (files: FileList | File[]) => Promise<ImportReport>;
  reanalyzeTrack: (trackId: string) => Promise<void>;
  updateTrack: (trackId: string, patch: Partial<LocalTrack>) => Promise<void>;
  toggleFavorite: (trackId: string) => Promise<void>;
  markTrackPlayed: (trackId: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  getTrackBlob: (trackId: string) => Promise<Blob | null>;

  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  updatePlaylist: (id: string, patch: Partial<Playlist>) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTrack: (playlistId: string, fromIdx: number, toIdx: number) => Promise<void>;

  recordSession: (item: SessionHistoryItem) => Promise<void>;
  clearHistory: () => Promise<void>;
  clearAllData: () => Promise<void>;
  clearError: () => void;
}

function isSupportedAudioFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const extMatch = SUPPORTED_AUDIO_EXTENSIONS.some((ext) => name.endsWith(ext));
  const mimeMatch = file.type.startsWith('audio/');
  return extMatch || mimeMatch;
}

export const useLocalLibraryStore = create<LocalLibraryState>((set, get) => ({
  tracks: [],
  playlists: [],
  history: [],
  initialized: false,
  isImporting: false,
  analyzingTrackId: null,
  storageError: null,

  initialize: async () => {
    if (get().initialized) return;
    try {
      const [tracks, playlists, history] = await Promise.all([
        dbGetAllTracks(),
        dbGetAllPlaylists(),
        dbGetAllHistory(),
      ]);
      tracks.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
      playlists.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      history.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      set({ tracks, playlists, history, initialized: true, storageError: null });
    } catch (err) {
      set({
        initialized: true,
        storageError:
          err instanceof Error
            ? `Local storage error: ${err.message}`
            : 'Unable to access IndexedDB local storage.',
      });
    }
  },

  importFiles: async (inputFiles) => {
    const fileArray = Array.from(inputFiles);
    set({ isImporting: true, storageError: null });
    const report: ImportReport = { imported: 0, failed: [] };

    for (const file of fileArray) {
      if (!isSupportedAudioFile(file)) {
        report.failed.push({
          fileName: file.name,
          reason: 'Unsupported file format. Use MP3, WAV, OGG, FLAC, AAC, M4A, or WEBM.',
        });
        continue;
      }
      if (file.size === 0 || file.size > 250 * 1024 * 1024) {
        report.failed.push({
          fileName: file.name,
          reason: file.size === 0 ? 'File is empty.' : 'File exceeds 250 MB browser limit.',
        });
        continue;
      }

      try {
        const id = createId('trk');
        const tags = await parseAudioTags(file);
        const analysis = await analyzeAudioBlob(file);

        const hotCues = HOT_CUE_COLORS.map((color, idx) => ({
          id: idx,
          timeSeconds:
            idx === 0 && analysis.introCueSeconds !== null
              ? analysis.introCueSeconds
              : idx === 3 && analysis.outroCueSeconds !== null
                ? analysis.outroCueSeconds
                : null,
          label: idx === 0 ? 'Intro' : idx === 3 ? 'Outro' : `Cue ${idx + 1}`,
          color,
        }));

        const track: LocalTrack = {
          id,
          title: tags.title || file.name.replace(/\.[^.]+$/, ''),
          artist: tags.artist || 'Local Artist',
          album: tags.album,
          durationSeconds: analysis.durationSeconds,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'audio/mpeg',
          artworkDataUrl: tags.artworkDataUrl,
          genre: tags.genre || 'Electronic',
          mood: analysis.suggestedMood,
          energy: analysis.energy,
          bpm: analysis.bpm,
          bpmEstimated: analysis.bpmEstimated,
          beatMarkers: analysis.beatMarkers,
          waveformPeaks: analysis.waveformPeaks,
          introCueSeconds: analysis.introCueSeconds,
          outroCueSeconds: analysis.outroCueSeconds,
          hotCues,
          favorite: false,
          playCount: 0,
          addedAt: new Date().toISOString(),
          hasStoredBlob: true,
        };

        await dbPutAudioBlob(id, file);
        await dbPutTrack(track);

        set((state) => ({
          tracks: [track, ...state.tracks],
        }));
        report.imported += 1;
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'QuotaExceededError'
            ? 'Browser storage quota exceeded. Remove older local tracks or clear cache in Settings.'
            : err instanceof Error
              ? err.message
              : 'Audio decoding failed.';
        report.failed.push({ fileName: file.name, reason: msg });
        set({ storageError: msg });
      }
    }

    set({ isImporting: false });
    return report;
  },

  reanalyzeTrack: async (trackId) => {
    const existing = get().tracks.find((t) => t.id === trackId);
    if (!existing) return;
    set({ analyzingTrackId: trackId, storageError: null });
    try {
      const blob = await dbGetAudioBlob(trackId);
      if (!blob) {
        throw new Error('Audio blob is missing from IndexedDB.');
      }
      const analysis = await analyzeAudioBlob(blob);
      const updated: LocalTrack = {
        ...existing,
        durationSeconds: analysis.durationSeconds,
        waveformPeaks: analysis.waveformPeaks,
        bpm: analysis.bpm,
        bpmEstimated: analysis.bpmEstimated,
        beatMarkers: analysis.beatMarkers,
        energy: analysis.energy,
        introCueSeconds: analysis.introCueSeconds,
        outroCueSeconds: analysis.outroCueSeconds,
      };
      await dbPutTrack(updated);
      set((state) => ({
        tracks: state.tracks.map((t) => (t.id === trackId ? updated : t)),
        analyzingTrackId: null,
      }));
    } catch (err) {
      set({
        analyzingTrackId: null,
        storageError: err instanceof Error ? err.message : 'Track analysis failed.',
      });
    }
  },

  updateTrack: async (trackId, patch) => {
    const existing = get().tracks.find((t) => t.id === trackId);
    if (!existing) return;
    const updated = { ...existing, ...patch };
    await dbPutTrack(updated);
    set((state) => ({
      tracks: state.tracks.map((t) => (t.id === trackId ? updated : t)),
    }));
  },

  toggleFavorite: async (trackId) => {
    const existing = get().tracks.find((t) => t.id === trackId);
    if (!existing) return;
    const updated = { ...existing, favorite: !existing.favorite };
    await dbPutTrack(updated);
    set((state) => ({
      tracks: state.tracks.map((t) => (t.id === trackId ? updated : t)),
    }));
  },

  markTrackPlayed: async (trackId) => {
    const existing = get().tracks.find((t) => t.id === trackId);
    if (!existing) return;
    const updated = {
      ...existing,
      playCount: existing.playCount + 1,
      lastPlayedAt: new Date().toISOString(),
    };
    await dbPutTrack(updated);
    set((state) => ({
      tracks: state.tracks.map((t) => (t.id === trackId ? updated : t)),
    }));
  },

  deleteTrack: async (trackId) => {
    await dbDeleteTrack(trackId);
    set((state) => ({
      tracks: state.tracks.filter((t) => t.id !== trackId),
    }));
  },

  getTrackBlob: async (trackId) => {
    return dbGetAudioBlob(trackId);
  },

  createPlaylist: async (name, description = '') => {
    const now = new Date().toISOString();
    const playlist: Playlist = {
      id: createId('pls'),
      name: name.trim() || 'Untitled Mix',
      description: description.trim(),
      trackIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await dbPutPlaylist(playlist);
    set((state) => ({ playlists: [playlist, ...state.playlists] }));
    return playlist;
  },

  updatePlaylist: async (id, patch) => {
    const existing = get().playlists.find((p) => p.id === id);
    if (!existing) return;
    const updated: Playlist = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await dbPutPlaylist(updated);
    set((state) => ({
      playlists: state.playlists.map((p) => (p.id === id ? updated : p)),
    }));
  },

  deletePlaylist: async (id) => {
    await dbDeletePlaylist(id);
    set((state) => ({
      playlists: state.playlists.filter((p) => p.id !== id),
    }));
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    const existing = get().playlists.find((p) => p.id === playlistId);
    if (!existing || existing.trackIds.includes(trackId)) return;
    const updated: Playlist = {
      ...existing,
      trackIds: [...existing.trackIds, trackId],
      updatedAt: new Date().toISOString(),
    };
    await dbPutPlaylist(updated);
    set((state) => ({
      playlists: state.playlists.map((p) => (p.id === playlistId ? updated : p)),
    }));
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    const existing = get().playlists.find((p) => p.id === playlistId);
    if (!existing) return;
    const updated: Playlist = {
      ...existing,
      trackIds: existing.trackIds.filter((id) => id !== trackId),
      updatedAt: new Date().toISOString(),
    };
    await dbPutPlaylist(updated);
    set((state) => ({
      playlists: state.playlists.map((p) => (p.id === playlistId ? updated : p)),
    }));
  },

  reorderPlaylistTrack: async (playlistId, fromIdx, toIdx) => {
    const existing = get().playlists.find((p) => p.id === playlistId);
    if (!existing) return;
    const copy = [...existing.trackIds];
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= copy.length || toIdx >= copy.length) return;
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const updated: Playlist = {
      ...existing,
      trackIds: copy,
      updatedAt: new Date().toISOString(),
    };
    await dbPutPlaylist(updated);
    set((state) => ({
      playlists: state.playlists.map((p) => (p.id === playlistId ? updated : p)),
    }));
  },

  recordSession: async (item) => {
    await dbPutHistory(item);
    set((state) => {
      const filtered = state.history.filter((h) => h.id !== item.id);
      return { history: [item, ...filtered].slice(0, 100) };
    });
  },

  clearHistory: async () => {
    await dbClearHistory();
    set({ history: [] });
  },

  clearAllData: async () => {
    await dbClearAllAudioData();
    set({ tracks: [], playlists: [], history: [], storageError: null });
  },

  clearError: () => set({ storageError: null }),
}));

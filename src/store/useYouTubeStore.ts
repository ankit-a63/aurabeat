import { create } from 'zustand';
import { discoverYouTubeSession, rememberPlayedVideoIds } from '@/api/youtubeApi';
import { YouTubeSessionConfig, YouTubeTrack } from '@/types/music';

export type YouTubePlayerStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'autoplay-blocked'
  | 'error';

interface YouTubeState {
  config: YouTubeSessionConfig;
  queue: YouTubeTrack[];
  currentIndex: number;
  autoAdvance: boolean;
  fullSongDefault: boolean;
  hookFirstEnabled: boolean;
  mixCutSeconds: 30 | 45 | 60;
  playerStatus: YouTubePlayerStatus;
  playerError: string | null;
  isDiscovering: boolean;
  isReplenishing: boolean;
  nextPageToken: string | null;
  discoverError: string | null;
  apiConfigured: boolean | null;
  curatorPasscode: string;
  sessionStartToken: number;
  playerCommand: { type: 'play' | 'pause' | 'seekZero' | 'playFull'; nonce: number } | null;
  playbackTime: { current: number; duration: number };

  setConfig: (patch: Partial<YouTubeSessionConfig>) => void;
  setApiConfigured: (configured: boolean) => void;
  setMixCutSeconds: (sec: 30 | 45 | 60) => void;
  setDiscovering: (loading: boolean, error?: string | null) => void;
  startSession: (tracks: YouTubeTrack[], nextPageToken?: string | null) => void;
  replenishQueue: (advanceOnSuccess?: boolean) => Promise<boolean>;
  enqueueTrack: (track: YouTubeTrack) => void;
  enqueueNext: (track: YouTubeTrack) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  selectTrackIndex: (index: number) => void;
  nextTrack: () => boolean;
  prevTrack: () => boolean;
  toggleAutoAdvance: () => void;
  toggleFullSongDefault: () => void;
  toggleHookFirst: () => void;
  setPlayerStatus: (status: YouTubePlayerStatus) => void;
  setPlayerError: (error: string | null) => void;
  updateTrackHook: (
    videoId: string,
    hookStartSeconds: number,
    hookVerified: boolean,
    hookEndSeconds?: number
  ) => void;
  setCuratorPasscode: (code: string) => void;
  sendPlayerCommand: (type: 'play' | 'pause' | 'seekZero' | 'playFull') => void;
  setPlaybackTime: (current: number, duration: number) => void;
  restartSession: () => void;
  clearQueue: () => void;
}

let inflightReplenishPromise: Promise<boolean> | null = null;
let pendingAdvanceAfterReplenish = false;

export const useYouTubeStore = create<YouTubeState>((set, get) => ({
  config: {
    language: 'Hindi',
    genre: 'Bollywood',
    mood: 'Party',
    occasion: 'House Party',
    crowd: 'Friends',
    energy: 'High',
    durationMinutes: 30,
  },
  queue: [],
  currentIndex: -1,
  autoAdvance: true,
  fullSongDefault: true,
  hookFirstEnabled: true,
  mixCutSeconds: 45,
  playerStatus: 'idle',
  playerError: null,
  isDiscovering: false,
  isReplenishing: false,
  nextPageToken: null,
  discoverError: null,
  apiConfigured: null,
  curatorPasscode: '',
  sessionStartToken: 0,
  playerCommand: null,
  playbackTime: { current: 0, duration: 0 },

  setConfig: (patch) =>
    set((state) => ({ config: { ...state.config, ...patch } })),

  setApiConfigured: (apiConfigured) => set({ apiConfigured }),

  setMixCutSeconds: (mixCutSeconds) => set({ mixCutSeconds }),

  setDiscovering: (isDiscovering, discoverError = null) =>
    set({ isDiscovering, discoverError }),

  startSession: (tracks, nextPageToken = null) => {
    if (tracks.length > 0) {
      rememberPlayedVideoIds(tracks.slice(0, 6).map((t) => t.videoId));
    }
    set((state) => ({
      queue: tracks,
      currentIndex: tracks.length > 0 ? 0 : -1,
      playerStatus: tracks.length > 0 ? 'loading' : 'idle',
      playerError: null,
      discoverError: null,
      isReplenishing: false,
      nextPageToken,
      sessionStartToken: state.sessionStartToken + 1,
    }));
  },

  replenishQueue: async (advanceOnSuccess = false) => {
    if (advanceOnSuccess) {
      pendingAdvanceAfterReplenish = true;
    }
    if (inflightReplenishPromise) {
      return inflightReplenishPromise;
    }

    const run = async (): Promise<boolean> => {
      const startState = get();
      if (startState.queue.length === 0) return false;

      set({ isReplenishing: true });
      const requestedToken = startState.sessionStartToken;
      try {
        const res = await discoverYouTubeSession(startState.config, {
          excludeVideoIds: startState.queue.map((t) => t.videoId),
          pageToken: startState.nextPageToken || undefined,
        });

        const latest = get();
        // User started a brand new set while this request was in flight
        if (latest.sessionStartToken !== requestedToken) {
          set({ isReplenishing: false });
          return false;
        }

        const existingIds = new Set(latest.queue.map((t) => t.videoId));
        const fresh = (res.tracks || []).filter((t) => !existingIds.has(t.videoId));
        const shouldAdvance = pendingAdvanceAfterReplenish;
        pendingAdvanceAfterReplenish = false;

        if (fresh.length > 0) {
          const firstNewIndex = latest.queue.length;
          set((s) => ({
            queue: [...s.queue, ...fresh],
            nextPageToken: res.nextPageToken ?? null,
            isReplenishing: false,
            ...(shouldAdvance
              ? {
                  currentIndex: firstNewIndex,
                  playerStatus: 'loading' as YouTubePlayerStatus,
                  playerError: null,
                }
              : {}),
          }));
          return true;
        }

        // Catalog exhausted for this exact filter -> wrap seamlessly back to index 0 if advancing
        set((s) => ({
          isReplenishing: false,
          nextPageToken: null,
          ...(shouldAdvance && s.queue.length > 0
            ? {
                currentIndex: 0,
                playerStatus: 'loading' as YouTubePlayerStatus,
                playerError: null,
                sessionStartToken: s.sessionStartToken + 1,
              }
            : {}),
        }));
        return shouldAdvance && latest.queue.length > 0;
      } catch {
        const latest = get();
        const shouldAdvance = pendingAdvanceAfterReplenish;
        pendingAdvanceAfterReplenish = false;
        set((s) => ({
          isReplenishing: false,
          ...(shouldAdvance && s.queue.length > 0
            ? {
                currentIndex: 0,
                playerStatus: 'loading' as YouTubePlayerStatus,
                playerError: null,
                sessionStartToken: s.sessionStartToken + 1,
              }
            : {}),
        }));
        return shouldAdvance && latest.queue.length > 0;
      } finally {
        inflightReplenishPromise = null;
      }
    };

    inflightReplenishPromise = run();
    return inflightReplenishPromise;
  },

  enqueueTrack: (track) =>
    set((state) => {
      const exists = state.queue.some((t) => t.videoId === track.videoId);
      const nextQueue = exists ? state.queue : [...state.queue, track];
      const nextIndex = state.currentIndex === -1 && nextQueue.length > 0 ? 0 : state.currentIndex;
      return {
        queue: nextQueue,
        currentIndex: nextIndex,
        playerStatus:
          state.currentIndex === -1 && nextQueue.length > 0 ? 'loading' : state.playerStatus,
      };
    }),

  enqueueNext: (track) =>
    set((state) => {
      const filtered = state.queue.filter((t) => t.videoId !== track.videoId);
      if (state.currentIndex === -1 || filtered.length === 0) {
        return {
          queue: [track, ...filtered],
          currentIndex: 0,
          playerStatus: 'loading',
        };
      }
      const insertAt = Math.min(filtered.length, state.currentIndex + 1);
      const updated = [
        ...filtered.slice(0, insertAt),
        track,
        ...filtered.slice(insertAt),
      ];
      return { queue: updated };
    }),

  removeFromQueue: (index) =>
    set((state) => {
      if (index < 0 || index >= state.queue.length) return state;
      const updated = state.queue.filter((_, i) => i !== index);
      let nextIdx = state.currentIndex;
      if (updated.length === 0) {
        nextIdx = -1;
      } else if (index < state.currentIndex) {
        nextIdx = state.currentIndex - 1;
      } else if (index === state.currentIndex) {
        nextIdx = Math.min(index, updated.length - 1);
      }
      return {
        queue: updated,
        currentIndex: nextIdx,
        playerStatus: nextIdx === -1 ? 'idle' : state.playerStatus,
      };
    }),

  moveQueueItem: (fromIndex, toIndex) =>
    set((state) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.queue.length ||
        toIndex >= state.queue.length ||
        fromIndex === toIndex
      ) {
        return state;
      }
      const currentVideoId = state.queue[state.currentIndex]?.videoId;
      const copy = [...state.queue];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      const nextCurrentIndex = currentVideoId
        ? copy.findIndex((t) => t.videoId === currentVideoId)
        : state.currentIndex;
      return { queue: copy, currentIndex: nextCurrentIndex };
    }),

  selectTrackIndex: (index) =>
    set((state) => {
      if (index < 0 || index >= state.queue.length) return state;
      const chosen = state.queue[index];
      if (chosen) rememberPlayedVideoIds([chosen.videoId]);
      return {
        currentIndex: index,
        playerStatus: 'loading',
        playerError: null,
        sessionStartToken: state.sessionStartToken + 1,
      };
    }),

  nextTrack: () => {
    const state = get();
    if (state.currentIndex + 1 < state.queue.length) {
      const nextIdx = state.currentIndex + 1;
      const nextItem = state.queue[nextIdx];
      if (nextItem) rememberPlayedVideoIds([nextItem.videoId]);
      set({
        currentIndex: nextIdx,
        playerStatus: 'loading',
        playerError: null,
      });
      if (state.queue.length - 1 - nextIdx <= 6 && !state.isReplenishing) {
        void get().replenishQueue(false);
      }
      return true;
    }
    if (state.queue.length > 0) {
      set({ playerStatus: 'loading', playerError: null });
      void get().replenishQueue(true);
      return true;
    }
    set({ playerStatus: 'ended' });
    return false;
  },

  prevTrack: () => {
    const state = get();
    if (state.currentIndex > 0) {
      set({
        currentIndex: state.currentIndex - 1,
        playerStatus: 'loading',
        playerError: null,
      });
      return true;
    }
    return false;
  },

  toggleAutoAdvance: () =>
    set((state) => ({ autoAdvance: !state.autoAdvance })),

  toggleFullSongDefault: () =>
    set((state) => ({ fullSongDefault: !state.fullSongDefault })),

  toggleHookFirst: () =>
    set((state) => ({ hookFirstEnabled: !state.hookFirstEnabled })),

  setPlayerStatus: (playerStatus) => set({ playerStatus }),

  setPlayerError: (playerError) => set({ playerError }),

  updateTrackHook: (videoId, hookStartSeconds, hookVerified, hookEndSeconds) =>
    set((state) => ({
      queue: state.queue.map((t) =>
        t.videoId === videoId
          ? {
              ...t,
              hookStartSeconds: hookVerified ? hookStartSeconds : undefined,
              hookEndSeconds:
                hookVerified && hookEndSeconds !== undefined && hookEndSeconds > hookStartSeconds
                  ? hookEndSeconds
                  : undefined,
              hookVerified,
            }
          : t
      ),
    })),

  setCuratorPasscode: (curatorPasscode) => set({ curatorPasscode }),

  sendPlayerCommand: (type) =>
    set({ playerCommand: { type, nonce: Date.now() + Math.random() } }),

  setPlaybackTime: (current, duration) => set({ playbackTime: { current, duration } }),

  restartSession: () =>
    set((state) => {
      if (state.queue.length === 0) return state;
      return {
        currentIndex: 0,
        playerStatus: 'loading',
        playerError: null,
        sessionStartToken: state.sessionStartToken + 1,
      };
    }),

  clearQueue: () =>
    set({
      queue: [],
      currentIndex: -1,
      playerStatus: 'idle',
      playerError: null,
    }),
}));

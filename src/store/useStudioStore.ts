import { create } from 'zustand';
import { DeckId, localDjEngine } from '@/audio/localDjEngine';
import { DeckState, LocalTrack } from '@/types/music';
import { useLocalLibraryStore } from './useLocalLibraryStore';
import { useSettingsStore } from './useSettingsStore';

function createInitialDeck(deckId: DeckId): DeckState {
  return {
    deckId,
    trackId: null,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    playbackRate: 1.0,
    volume: 0.85,
    gain: 1.0,
    eqBass: 0,
    eqMid: 0,
    eqTreble: 0,
    filterValue: 0,
    cueSeconds: 0,
    cueMonitor: false,
    loopEnabled: false,
    loopStart: null,
    loopEnd: null,
    echoWet: 0,
    echoFeedback: 0.32,
    error: null,
  };
}

interface StudioState {
  deckA: DeckState;
  deckB: DeckState;
  crossfader: number; // -1 (A) .. 0 .. +1 (B)
  masterVolume: number; // 0..1

  loadTrackToDeck: (deckId: DeckId, track: LocalTrack) => Promise<void>;
  unloadDeck: (deckId: DeckId) => void;
  togglePlay: (deckId: DeckId) => Promise<void>;
  stopDeck: (deckId: DeckId) => void;
  jumpToCue: (deckId: DeckId) => void;
  setCuePoint: (deckId: DeckId, seconds?: number) => void;
  seekDeck: (deckId: DeckId, seconds: number) => void;
  setPlaybackRate: (deckId: DeckId, rate: number) => void;
  syncDeckToOther: (deckId: DeckId) => void;
  setDeckVolume: (deckId: DeckId, volume: number) => void;
  setDeckGain: (deckId: DeckId, gain: number) => void;
  setDeckEq: (deckId: DeckId, band: 'low' | 'mid' | 'high', db: number) => void;
  setDeckFilter: (deckId: DeckId, value: number) => void;
  setDeckEcho: (deckId: DeckId, wet: number, feedback: number) => void;
  triggerFade: (deckId: DeckId, direction: 'in' | 'out') => void;
  toggleCueMonitor: (deckId: DeckId) => void;
  setBeatLoop: (deckId: DeckId, beats: number, bpm: number | null) => void;
  toggleLoop: (deckId: DeckId) => void;
  clearLoop: (deckId: DeckId) => void;
  setCrossfader: (value: number) => void;
  setMasterVolume: (value: number) => void;
  syncTimeFromEngine: () => void;
}

export const useStudioStore = create<StudioState>((set, get) => {
  const updateDeck = (deckId: DeckId, patch: Partial<DeckState>) => {
    set((state) => ({
      [deckId === 'A' ? 'deckA' : 'deckB']: {
        ...(deckId === 'A' ? state.deckA : state.deckB),
        ...patch,
      },
    }));
  };

  const getDeck = (deckId: DeckId) => (deckId === 'A' ? get().deckA : get().deckB);

  const syncEngineActivityFlag = () => {
    const s = get();
    const anyPlaying = s.deckA.isPlaying || s.deckB.isPlaying;
    useSettingsStore.getState().setEngineActivity(anyPlaying ? 'local' : useSettingsStore.getState().activeEngine, anyPlaying);
  };

  return {
    deckA: createInitialDeck('A'),
    deckB: createInitialDeck('B'),
    crossfader: 0,
    masterVolume: 0.85,

    loadTrackToDeck: async (deckId, track) => {
      updateDeck(deckId, { isLoading: true, error: null, isPlaying: false });
      try {
        const blob = await useLocalLibraryStore.getState().getTrackBlob(track.id);
        if (!blob) {
          throw new Error('Audio data not found in browser storage. Re-import the track.');
        }
        const duration = await localDjEngine.loadBlob(deckId, blob);
        const currentDeck = getDeck(deckId);
        localDjEngine.setChannelVolume(deckId, currentDeck.volume);
        localDjEngine.setGain(deckId, currentDeck.gain);
        localDjEngine.setEq(deckId, 'low', currentDeck.eqBass);
        localDjEngine.setEq(deckId, 'mid', currentDeck.eqMid);
        localDjEngine.setEq(deckId, 'high', currentDeck.eqTreble);
        localDjEngine.setFilter(deckId, currentDeck.filterValue);
        localDjEngine.setEcho(deckId, currentDeck.echoWet, currentDeck.echoFeedback);
        localDjEngine.setPlaybackRate(deckId, 1.0);

        const initialCue = track.introCueSeconds ?? 0;
        if (initialCue > 0) {
          localDjEngine.seek(deckId, initialCue);
        }

        updateDeck(deckId, {
          trackId: track.id,
          duration: duration || track.durationSeconds,
          currentTime: initialCue,
          cueSeconds: initialCue,
          playbackRate: 1.0,
          loopEnabled: false,
          loopStart: null,
          loopEnd: null,
          isLoading: false,
          error: null,
        });
      } catch (err) {
        updateDeck(deckId, {
          isLoading: false,
          error: err instanceof Error ? err.message : 'Failed to load track.',
        });
      }
    },

    unloadDeck: (deckId) => {
      localDjEngine.unloadDeck(deckId);
      set({ [deckId === 'A' ? 'deckA' : 'deckB']: createInitialDeck(deckId) });
      syncEngineActivityFlag();
    },

    togglePlay: async (deckId) => {
      const deck = getDeck(deckId);
      if (!deck.trackId) return;
      if (deck.isPlaying) {
        localDjEngine.pause(deckId);
        updateDeck(deckId, { isPlaying: false });
        syncEngineActivityFlag();
      } else {
        try {
          await localDjEngine.play(deckId);
          updateDeck(deckId, { isPlaying: true, error: null });
          useSettingsStore.getState().setEngineActivity('local', true);
          useLocalLibraryStore.getState().markTrackPlayed(deck.trackId).catch(() => {});
        } catch (err) {
          updateDeck(deckId, {
            isPlaying: false,
            error:
              err instanceof Error
                ? `Playback blocked or failed: ${err.message}`
                : 'Browser blocked audio playback.',
          });
        }
      }
    },

    stopDeck: (deckId) => {
      const deck = getDeck(deckId);
      localDjEngine.pause(deckId);
      localDjEngine.seek(deckId, deck.cueSeconds);
      updateDeck(deckId, { isPlaying: false, currentTime: deck.cueSeconds });
      syncEngineActivityFlag();
    },

    jumpToCue: (deckId) => {
      const deck = getDeck(deckId);
      if (!deck.trackId) return;
      localDjEngine.seek(deckId, deck.cueSeconds);
      updateDeck(deckId, { currentTime: deck.cueSeconds });
    },

    setCuePoint: (deckId, seconds) => {
      const deck = getDeck(deckId);
      const target = seconds !== undefined ? seconds : localDjEngine.getCurrentTime(deckId);
      updateDeck(deckId, { cueSeconds: Math.max(0, Math.min(deck.duration, target)) });
    },

    seekDeck: (deckId, seconds) => {
      const deck = getDeck(deckId);
      const clamped = Math.max(0, Math.min(deck.duration || 0, seconds));
      localDjEngine.seek(deckId, clamped);
      updateDeck(deckId, { currentTime: clamped });
    },

    setPlaybackRate: (deckId, rate) => {
      const clamped = Math.max(0.85, Math.min(1.15, rate));
      localDjEngine.setPlaybackRate(deckId, clamped);
      updateDeck(deckId, { playbackRate: clamped });
    },

    syncDeckToOther: (deckId) => {
      const otherId: DeckId = deckId === 'A' ? 'B' : 'A';
      const thisDeck = getDeck(deckId);
      const otherDeck = getDeck(otherId);
      const tracks = useLocalLibraryStore.getState().tracks;
      const thisTrack = tracks.find((t) => t.id === thisDeck.trackId);
      const otherTrack = tracks.find((t) => t.id === otherDeck.trackId);
      if (!thisTrack?.bpm || !otherTrack?.bpm) return;

      const targetEffectiveBpm = otherTrack.bpm * otherDeck.playbackRate;
      const neededRate = Math.max(0.85, Math.min(1.15, targetEffectiveBpm / thisTrack.bpm));
      localDjEngine.setPlaybackRate(deckId, neededRate);
      updateDeck(deckId, { playbackRate: Number(neededRate.toFixed(3)) });
    },

    setDeckVolume: (deckId, volume) => {
      localDjEngine.setChannelVolume(deckId, volume);
      updateDeck(deckId, { volume });
    },

    setDeckGain: (deckId, gain) => {
      localDjEngine.setGain(deckId, gain);
      updateDeck(deckId, { gain });
    },

    setDeckEq: (deckId, band, db) => {
      localDjEngine.setEq(deckId, band, db);
      if (band === 'low') updateDeck(deckId, { eqBass: db });
      else if (band === 'mid') updateDeck(deckId, { eqMid: db });
      else updateDeck(deckId, { eqTreble: db });
    },

    setDeckFilter: (deckId, value) => {
      localDjEngine.setFilter(deckId, value);
      updateDeck(deckId, { filterValue: value });
    },

    setDeckEcho: (deckId, wet, feedback) => {
      localDjEngine.setEcho(deckId, wet, feedback);
      updateDeck(deckId, { echoWet: wet, echoFeedback: feedback });
    },

    triggerFade: (deckId, direction) => {
      const deck = getDeck(deckId);
      const target = direction === 'in' ? Math.max(0.85, deck.volume) : 0;
      localDjEngine.triggerFade(deckId, direction, target, 1.8);
      updateDeck(deckId, { volume: target });
    },

    toggleCueMonitor: (deckId) => {
      const deck = getDeck(deckId);
      const next = !deck.cueMonitor;
      localDjEngine.setCueMonitor(deckId, next);
      updateDeck(deckId, { cueMonitor: next });
    },

    setBeatLoop: (deckId, beats, bpm) => {
      const deck = getDeck(deckId);
      if (!deck.trackId) return;
      const current = localDjEngine.getCurrentTime(deckId);
      const effectiveBpm = bpm || 120;
      const beatSec = 60 / effectiveBpm;
      const loopLen = Math.max(0.4, beats * beatSec);
      const loopEnd = Math.min(deck.duration, current + loopLen);
      updateDeck(deckId, {
        loopEnabled: true,
        loopStart: current,
        loopEnd,
      });
    },

    toggleLoop: (deckId) => {
      const deck = getDeck(deckId);
      if (deck.loopStart === null || deck.loopEnd === null) return;
      updateDeck(deckId, { loopEnabled: !deck.loopEnabled });
    },

    clearLoop: (deckId) => {
      updateDeck(deckId, { loopEnabled: false, loopStart: null, loopEnd: null });
    },

    setCrossfader: (value) => {
      const clamped = Math.max(-1, Math.min(1, value));
      localDjEngine.setCrossfader(clamped);
      set({ crossfader: clamped });
    },

    setMasterVolume: (value) => {
      const clamped = Math.max(0, Math.min(1, value));
      localDjEngine.setMasterVolume(clamped);
      set({ masterVolume: clamped });
    },

    syncTimeFromEngine: () => {
      (['A', 'B'] as DeckId[]).forEach((deckId) => {
        const deck = getDeck(deckId);
        if (!deck.trackId) return;
        const t = localDjEngine.getCurrentTime(deckId);

        if (
          deck.loopEnabled &&
          deck.loopStart !== null &&
          deck.loopEnd !== null &&
          deck.loopEnd > deck.loopStart &&
          t >= deck.loopEnd
        ) {
          localDjEngine.seek(deckId, deck.loopStart);
          updateDeck(deckId, { currentTime: deck.loopStart });
          return;
        }

        if (deck.isPlaying && localDjEngine.isEnded(deckId)) {
          localDjEngine.seek(deckId, deck.cueSeconds);
          updateDeck(deckId, { isPlaying: false, currentTime: deck.cueSeconds });
          syncEngineActivityFlag();
          return;
        }

        if (Math.abs(t - deck.currentTime) > 0.04) {
          updateDeck(deckId, { currentTime: t });
        }
      });
    },
  };
});

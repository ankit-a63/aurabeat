import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Pause, Play, RefreshCw, Smartphone, Sparkles } from 'lucide-react';
import { saveCuratedHook } from '@/api/youtubeApi';
import { useYouTubeStore } from '@/store/useYouTubeStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { formatTime, getTrackMixOutSeconds } from '@/utils/format';
import {
  acquireScreenWakeLock,
  clearMediaSession,
  releaseScreenWakeLock,
  syncMediaSession,
} from '@/utils/mediaSessionHelper';

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string | HTMLElement,
        options: {
          width?: string | number;
          height?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getPlayerState: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

let ytApiLoadPromise: Promise<void> | null = null;

function ensureYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiLoadPromise) return ytApiLoadPromise;

  ytApiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve();
    };
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame Player API.'));
      document.head.appendChild(script);
    }
  });
  return ytApiLoadPromise;
}

const YT_ERROR_MESSAGES: Record<number, string> = {
  2: 'Invalid YouTube video ID parameter.',
  5: 'HTML5 player error for this video.',
  100: 'Video was removed or marked private by the owner.',
  101: 'Video owner does not allow embedded playback.',
  150: 'Video owner restricted embedded playback.',
};

interface YouTubePlayerStageProps {
  deckBSidebar?: React.ReactNode;
  ambientStageSlot?: React.ReactNode;
  bottomControlsSlot?: React.ReactNode;
}

export const YouTubePlayerStage: React.FC<YouTubePlayerStageProps> = ({
  deckBSidebar,
  ambientStageSlot,
  bottomControlsSlot,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const autoplayCheckRef = useRef<number | null>(null);
  const playFullOverrideRef = useRef(false);

  const {
    queue,
    currentIndex,
    autoAdvance,
    fullSongDefault,
    hookFirstEnabled,
    mixCutSeconds,
    playerStatus,
    playerError,
    sessionStartToken,
    playerCommand,
    curatorPasscode,
    setPlayerStatus,
    setPlayerError,
    setPlaybackTime,
    updateTrackHook,
    nextTrack,
  } = useYouTubeStore();

  const { setEngineActivity } = useSettingsStore();

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] : undefined;
  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;

  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;

  const fullSongDefaultRef = useRef(fullSongDefault);
  fullSongDefaultRef.current = fullSongDefault;

  const mixCutRef = useRef(mixCutSeconds);
  mixCutRef.current = mixCutSeconds;

  const [apiError, setApiError] = useState<string | null>(null);
  const [playbackProgress, setPlaybackProgress] = useState({ current: 0, duration: 0 });
  const [playFullActive, setPlayFullActive] = useState(false);
  const [hookNotice, setHookNotice] = useState<string | null>(null);
  const [keepScreenAwake, setKeepScreenAwake] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const draggingWaveRef = useRef(false);
  const userPausedRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const autoSkipTimerRef = useRef<number | null>(null);
  const [showDragHint, setShowDragHint] = useState(true);

  // Sync MediaSession metadata + Android lock-screen/notification controls
  useEffect(() => {
    if (!currentTrack) {
      clearMediaSession();
      return;
    }
    const msState =
      playerStatus === 'playing' || playerStatus === 'loading'
        ? 'playing'
        : playerStatus === 'paused'
          ? 'paused'
          : 'none';
    syncMediaSession(
      {
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: 'AURABEAT AI DJ',
        artworkUrl: currentTrack.thumbnail,
      },
      msState,
      {
        onPlay: () => {
          userPausedRef.current = false;
          setPlayerStatus('playing');
          playerRef.current?.playVideo();
        },
        onPause: () => {
          userPausedRef.current = true;
          setPlayerStatus('paused');
          playerRef.current?.pauseVideo();
        },
        onNextTrack: () => {
          useYouTubeStore.getState().nextTrack();
        },
        onPreviousTrack: () => {
          useYouTubeStore.getState().prevTrack();
        },
      }
    );
  }, [currentTrack, playerStatus, setPlayerStatus]);

  // Keep phone screen awake during party playback so Android does not sleep & pause YouTube
  useEffect(() => {
    let active = true;
    const syncWake = async () => {
      if (keepScreenAwake && playerStatus === 'playing' && !document.hidden) {
        const ok = await acquireScreenWakeLock();
        if (active) setWakeLockActive(ok);
      } else {
        await releaseScreenWakeLock();
        if (active) setWakeLockActive(false);
      }
    };
    void syncWake();

    const onVisibility = () => {
      if (!document.hidden) {
        void syncWake();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseScreenWakeLock();
    };
  }, [keepScreenAwake, playerStatus]);

  // Spacebar toggles Play / Pause cleanly across any active track state
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.code !== 'Space') return;
      if (!currentTrackRef.current) return;
      e.preventDefault();
      const state = useYouTubeStore.getState().playerStatus;
      if (state === 'paused' || state === 'idle' || state === 'ended') {
        userPausedRef.current = false;
        setPlayerStatus('playing');
        playerRef.current?.playVideo();
      } else {
        userPausedRef.current = true;
        setPlayerStatus('paused');
        playerRef.current?.pauseVideo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setPlayerStatus]);

  useEffect(() => {
    if (playerStatus !== 'playing') return;
    const timer = window.setInterval(() => {
      try {
        const cur = playerRef.current?.getCurrentTime?.() ?? 0;
        const dur =
          playerRef.current?.getDuration?.() ?? currentTrackRef.current?.durationSeconds ?? 0;
        setPlaybackProgress({ current: cur, duration: dur });
        setPlaybackTime(cur, dur);

        const tr = currentTrackRef.current;
        if (
          !tr ||
          fullSongDefaultRef.current ||
          playFullOverrideRef.current ||
          !autoAdvanceRef.current
        ) {
          return;
        }

        // Verified hook OUT boundary
        if (
          useYouTubeStore.getState().hookFirstEnabled &&
          tr.hookVerified &&
          typeof tr.hookEndSeconds === 'number' &&
          cur >= tr.hookEndSeconds
        ) {
          nextTrack();
          return;
        }

        // Unverified track varied DJ Set Mix Cut (starts cleanly at 0:00 unless verified hook)
        const trackMixCut = getTrackMixOutSeconds(
          { ...tr, durationSeconds: dur || tr.durationSeconds },
          mixCutRef.current
        );
        if (!(tr.hookVerified && typeof tr.hookEndSeconds === 'number') && cur >= trackMixCut) {
          nextTrack();
        }
      } catch {
        // ignore
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [playerStatus, nextTrack, setPlaybackTime]);

  useEffect(() => {
    let cancelled = false;
    let player: YTPlayerInstance | null = null;

    ensureYouTubeIframeApi()
      .then(() => {
        if (cancelled || !hostRef.current || !window.YT?.Player) return;

        hostRef.current.innerHTML = '';
        const mount = document.createElement('div');
        mount.id = 'aurabeat-yt-iframe-mount';
        hostRef.current.appendChild(mount);

        player = new window.YT.Player(mount, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            controls: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              readyRef.current = true;
              const track = currentTrackRef.current;
              if (track && player) {
                const start =
                  useYouTubeStore.getState().hookFirstEnabled &&
                  track.hookVerified &&
                  typeof track.hookStartSeconds === 'number'
                    ? track.hookStartSeconds
                    : 0;
                player.loadVideoById({ videoId: track.videoId, startSeconds: start });
              }
            },
            onStateChange: (event) => {
              if (!window.YT) return;
              const { PlayerState } = window.YT;
              if (autoplayCheckRef.current) {
                window.clearTimeout(autoplayCheckRef.current);
                autoplayCheckRef.current = null;
              }
              if (event.data === PlayerState.PLAYING) {
                consecutiveErrorsRef.current = 0;
                userPausedRef.current = false;
                setPlayerStatus('playing');
                setPlayerError(null);
                setEngineActivity('youtube', true);
              } else if (event.data === PlayerState.PAUSED) {
                userPausedRef.current = true;
                setPlayerStatus('paused');
                setEngineActivity('youtube', false);
              } else if (event.data === PlayerState.BUFFERING) {
                if (!userPausedRef.current) {
                  setPlayerStatus('loading');
                }
              } else if (event.data === PlayerState.ENDED) {
                setEngineActivity('youtube', false);
                if (autoAdvanceRef.current) {
                  nextTrack();
                } else {
                  setPlayerStatus('ended');
                }
              }
            },
            onError: (event) => {
              setEngineActivity('youtube', false);
              const msg =
                YT_ERROR_MESSAGES[event.data] ||
                `YouTube player reported error code ${event.data}.`;
              consecutiveErrorsRef.current += 1;
              if (autoAdvanceRef.current && consecutiveErrorsRef.current <= 5) {
                setPlayerStatus('loading');
                setPlayerError(`${msg} Auto-skipping to next song...`);
                if (autoSkipTimerRef.current) window.clearTimeout(autoSkipTimerRef.current);
                autoSkipTimerRef.current = window.setTimeout(() => {
                  nextTrack();
                }, 700);
                return;
              }
              setPlayerStatus('error');
              setPlayerError(msg);
            },
          },
        });
        playerRef.current = player;
      })
      .catch((err) => {
        if (!cancelled) {
          setApiError(err instanceof Error ? err.message : 'Unable to load YouTube Player API.');
        }
      });

    return () => {
      cancelled = true;
      readyRef.current = false;
      if (autoplayCheckRef.current) window.clearTimeout(autoplayCheckRef.current);
      if (autoSkipTimerRef.current) window.clearTimeout(autoSkipTimerRef.current);
      if (player) {
        try {
          player.destroy();
        } catch {
          // ignore
        }
      }
      playerRef.current = null;
      setEngineActivity(null, false);
    };
  }, []);

  useEffect(() => {
    userPausedRef.current = false;
    playFullOverrideRef.current = false;
    setPlayFullActive(false);
    setHookNotice(null);
    const initDur = currentTrack?.durationSeconds ?? 0;
    setPlaybackProgress({ current: 0, duration: initDur });
    setPlaybackTime(0, initDur);

    if (!currentTrack || !playerRef.current || !readyRef.current) return;

    const startSeconds =
      hookFirstEnabled &&
      currentTrack.hookVerified &&
      typeof currentTrack.hookStartSeconds === 'number'
        ? currentTrack.hookStartSeconds
        : 0;

    setPlayerStatus('loading');
    setPlayerError(null);

    try {
      playerRef.current.loadVideoById({
        videoId: currentTrack.videoId,
        startSeconds,
      });

      if (autoplayCheckRef.current) window.clearTimeout(autoplayCheckRef.current);
      if (autoSkipTimerRef.current) window.clearTimeout(autoSkipTimerRef.current);
      autoplayCheckRef.current = window.setTimeout(() => {
        const state = playerRef.current?.getPlayerState?.();
        if (state === -1 || state === 5) {
          setPlayerStatus('autoplay-blocked');
        }
      }, 6000);
    } catch {
      setPlayerStatus('error');
      setPlayerError('Failed to cue video in YouTube player.');
    }
  }, [currentTrack?.videoId, sessionStartToken, hookFirstEnabled]);

  useEffect(() => {
    if (!playerCommand) return;
    try {
      if (playerCommand.type === 'play') {
        userPausedRef.current = false;
        setPlayerStatus('playing');
        if (playerRef.current && readyRef.current) playerRef.current.playVideo();
      } else if (playerCommand.type === 'pause') {
        userPausedRef.current = true;
        setPlayerStatus('paused');
        if (playerRef.current && readyRef.current) playerRef.current.pauseVideo();
      } else if (playerCommand.type === 'playFull') {
        userPausedRef.current = false;
        playFullOverrideRef.current = true;
        setPlayFullActive(true);
        playerRef.current?.playVideo();
      } else if (playerCommand.type === 'seekZero') {
        userPausedRef.current = false;
        playFullOverrideRef.current = true;
        setPlayFullActive(true);
        playerRef.current?.seekTo(0, true);
        playerRef.current?.playVideo();
      }
    } catch {
      // ignore
    }
  }, [playerCommand]);

  const handlePlayResume = () => {
    if (!playerRef.current || !currentTrack) return;
    try {
      userPausedRef.current = false;
      setPlayerStatus('playing');
      playerRef.current.playVideo();
    } catch {
      setPlayerStatus('error');
    }
  };

  const handlePause = () => {
    userPausedRef.current = true;
    setPlayerStatus('paused');
    playerRef.current?.pauseVideo();
  };

  const handleRetry = () => {
    if (!playerRef.current || !currentTrack) return;
    const startSeconds =
      hookFirstEnabled &&
      currentTrack.hookVerified &&
      typeof currentTrack.hookStartSeconds === 'number'
        ? currentTrack.hookStartSeconds
        : 0;
    setPlayerError(null);
    setPlayerStatus('loading');
    playerRef.current.loadVideoById({
      videoId: currentTrack.videoId,
      startSeconds,
    });
  };

  const hookActive =
    Boolean(currentTrack) &&
    hookFirstEnabled &&
    Boolean(currentTrack?.hookVerified) &&
    typeof currentTrack?.hookStartSeconds === 'number';

  const totalDur = playbackProgress.duration || currentTrack?.durationSeconds || 210;
  const activeStartSec = hookActive ? (currentTrack?.hookStartSeconds ?? 0) : 0;
  const trackCutSec = currentTrack
    ? getTrackMixOutSeconds(
        { ...currentTrack, durationSeconds: totalDur },
        mixCutSeconds
      )
    : mixCutSeconds;
  const effectiveOutSec =
    fullSongDefault || playFullActive
      ? totalDur
      : hookActive && typeof currentTrack?.hookEndSeconds === 'number'
        ? currentTrack.hookEndSeconds
        : autoAdvance
          ? trackCutSec
          : totalDur;
  const hasActiveWindowCut =
    Boolean(currentTrack) && !fullSongDefault && !playFullActive && effectiveOutSec < totalDur;

  const persistDraggedStart = async (startSec: number) => {
    if (!currentTrack) return;
    const pass = curatorPasscode || 'aurabeat-curator';
    try {
      await saveCuratedHook(pass, {
        videoId: currentTrack.videoId,
        hookStartSeconds: startSec,
        hookEndSeconds: currentTrack.hookEndSeconds,
        hookVerified: true,
        title: currentTrack.title,
        artist: currentTrack.artist,
        language: currentTrack.language,
        genre: currentTrack.genre,
        mood: currentTrack.mood,
      });
      updateTrackHook(currentTrack.videoId, startSec, true, currentTrack.hookEndSeconds);
      setShowDragHint(false);
      setHookNotice(`Learned start point @ ${formatTime(startSec)}`);
      window.setTimeout(() => setHookNotice(null), 2600);
    } catch {
      updateTrackHook(currentTrack.videoId, startSec, true, currentTrack.hookEndSeconds);
      setShowDragHint(false);
    }
  };

  const seekFromPointer = (clientX: number, commit = false) => {
    if (!waveformRef.current || !currentTrack) return;
    const rect = waveformRef.current.getBoundingClientRect();
    const frac = Math.min(0.95, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    const sec = Math.floor(frac * totalDur);
    setPlaybackProgress((prev) => ({ ...prev, current: sec }));
    setPlaybackTime(sec, totalDur);
    try {
      playerRef.current?.seekTo(sec, true);
    } catch {
      // ignore
    }
    if (commit) {
      void persistDraggedStart(sec);
    }
  };

  const isPausedState = playerStatus === 'paused';

  return (
    <div className="space-y-4">
      {/* Open Borderless NAUX Stage Canvas + Giant PAUSED Stamp Overlay */}
      <div className="relative">
        <div
          className={`transition-opacity duration-300 ${
            isPausedState && currentTrack
              ? 'opacity-30'
              : 'ab-deck-aura rounded-2xl opacity-100'
          }`}
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-start">
            {/* DECK A (Left 2/3) */}
            <div className="md:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 font-condensed text-xs tracking-wider">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      isPausedState ? 'text-white/55' : 'text-[#c8ff00]'
                    }`}
                  >
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        playerStatus === 'playing'
                          ? 'animate-pulse bg-[#c8ff00]'
                          : 'bg-white/40'
                      }`}
                    />
                    DECK A •{' '}
                    {playerStatus === 'playing'
                      ? 'LIVE'
                      : isPausedState
                        ? 'LIVE'
                        : playerStatus.toUpperCase()}
                  </span>
                  {playFullActive && (
                    <span className="rounded bg-[#c8ff00]/20 px-2 py-0.5 text-[#c8ff00]">
                      PLAYING FULL
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setKeepScreenAwake((v) => !v)}
                    title="Prevents your phone screen from auto-locking and pausing YouTube playback"
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-condensed text-[11px] transition ${
                      keepScreenAwake
                        ? 'border-[#c8ff00]/50 bg-[#c8ff00]/10 text-[#c8ff00]'
                        : 'border-white/15 text-white/45 hover:text-white/75'
                    }`}
                  >
                    <Smartphone className="h-3 w-3" aria-hidden="true" />
                    {keepScreenAwake
                      ? wakeLockActive
                        ? 'SCREEN AWAKE · ON'
                        : 'KEEP SCREEN ON'
                      : 'SCREEN SLEEP · ALLOWED'}
                  </button>
                </div>

                {currentTrack && !isPausedState && (
                  <button
                    type="button"
                    onClick={
                      playerStatus === 'playing' || playerStatus === 'loading'
                        ? handlePause
                        : handlePlayResume
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 font-condensed text-xs text-white/75 transition hover:border-[#c8ff00] hover:text-white"
                  >
                    {playerStatus === 'playing' || playerStatus === 'loading' ? (
                      <>
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        PAUSE
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        PLAY
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="mt-2">
                <h2 className="font-display text-5xl leading-[0.92] text-white uppercase sm:text-7xl">
                  {currentTrack ? currentTrack.title : 'NO TRACK ACTIVE'}
                </h2>
                <p className="mt-2 truncate text-sm text-white/60 sm:text-base">
                  {currentTrack
                    ? `${currentTrack.artist} • ${currentTrack.language} • ${currentTrack.genre}`
                    : 'Pick a vibe and press APPROVE & PLAY to start.'}
                </p>
              </div>
            </div>

            {/* DECK B (Top-Right 1/3 faded preview matching NAUX layout) */}
            <div className="md:col-span-4">{deckBSidebar}</div>
          </div>

          {/* Full-Width 96-Bar Tapered Beat Waveform */}
          {currentTrack && (
            <div className="mt-5">
              {showDragHint && !isPausedState && (
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#c8ff00]/80 bg-[#c8ff00]/[0.08] px-3.5 py-1.5 text-xs text-white shadow-[0_0_20px_rgba(200,255,0,0.18)]">
                  <span className="font-mono-tech text-[#c8ff00]">&larr; &rarr;</span>
                  <span>
                    Don&apos;t like where it started? Drag to your favourite part. I&apos;ll learn.
                  </span>
                </div>
              )}

              <div className="relative pt-6">
                {(() => {
                  const startPct = Math.min(68, Math.max(0, (activeStartSec / Math.max(1, totalDur)) * 100));
                  const rawOutPct = (effectiveOutSec / Math.max(1, totalDur)) * 100;
                  const outPct = Math.min(98, Math.max(startPct + 34, rawOutPct));
                  return (
                    <>
                      <div
                        className={`pointer-events-none absolute top-0 whitespace-nowrap font-condensed text-xs tracking-wide ${
                          isPausedState ? 'text-white/50' : 'text-[#c8ff00]'
                        }`}
                        style={{ left: `${startPct}%` }}
                      >
                        {hookActive ? `IN ${formatTime(activeStartSec)}` : 'START 0:00'}
                      </div>
                      {hasActiveWindowCut && (
                        <div
                          className={`pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap font-condensed text-xs tracking-wide ${
                            isPausedState ? 'text-white/50' : 'text-[#c8ff00]'
                          }`}
                          style={{ left: `${outPct}%` }}
                        >
                          OUT {formatTime(effectiveOutSec)}
                        </div>
                      )}
                    </>
                  );
                })()}

                <div
                  ref={waveformRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Seek or drag favorite track start position"
                  aria-valuemin={0}
                  aria-valuemax={Math.floor(totalDur)}
                  aria-valuenow={Math.floor(playbackProgress.current)}
                  onPointerDown={(e) => {
                    draggingWaveRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    seekFromPointer(e.clientX, false);
                  }}
                  onPointerMove={(e) => {
                    if (!draggingWaveRef.current) return;
                    seekFromPointer(e.clientX, false);
                  }}
                  onPointerUp={(e) => {
                    if (!draggingWaveRef.current) return;
                    draggingWaveRef.current = false;
                    e.currentTarget.releasePointerCapture(e.pointerId);
                    seekFromPointer(e.clientX, true);
                  }}
                  className="relative flex h-16 cursor-ew-resize touch-none select-none items-center gap-[2px]"
                >
                  {Array.from({ length: 96 }).map((_, i) => {
                    const pct = totalDur > 0 ? playbackProgress.current / totalDur : 0;
                    const barPct = i / 96;
                    const inPct = totalDur > 0 ? activeStartSec / totalDur : 0;
                    const outPct =
                      hasActiveWindowCut && totalDur > 0 ? effectiveOutSec / totalDur : 1;
                    const inWindow = barPct >= inPct && barPct <= outPct;
                    const isPlayed = barPct <= pct && barPct >= inPct;
                    let env = 1;
                    if (barPct < inPct) {
                      env = Math.max(0.18, barPct / Math.max(0.05, inPct));
                    } else if (barPct > outPct) {
                      const tail = (barPct - outPct) / Math.max(0.08, 1 - outPct);
                      env = Math.max(0.08, 1 - tail * 0.92);
                    }
                    const baseWave = 46 + Math.round(Math.abs(Math.sin(i * 0.48 + 0.6)) * 50);
                    const heightPct = Math.max(6, Math.round(baseWave * env));
                    const isPlayingBar = playerStatus === 'playing' && inWindow;
                    return (
                      <span
                        key={i}
                        className={`flex-1 rounded-full transition-colors ${
                          isPausedState
                            ? inWindow
                              ? 'bg-white/45'
                              : 'bg-white/15'
                            : isPlayed
                              ? 'bg-[#c8ff00]'
                              : inWindow
                                ? 'bg-white/90'
                                : 'bg-white/18'
                        } ${isPlayingBar ? 'ab-beat-bar' : ''}`}
                        style={{
                          height: `${heightPct}%`,
                          animationDelay: isPlayingBar ? `${(i % 6) * 85}ms` : undefined,
                        }}
                      />
                    );
                  })}

                  <span
                    className={`pointer-events-none absolute inset-y-0 w-[2px] ${
                      isPausedState ? 'bg-white/40' : 'bg-[#c8ff00]'
                    }`}
                    style={{
                      left: `${Math.min(98, Math.max(0, (activeStartSec / Math.max(1, totalDur)) * 100))}%`,
                    }}
                  />
                  {hasActiveWindowCut && (
                    <span
                      className={`pointer-events-none absolute inset-y-0 w-[2px] ${
                        isPausedState ? 'bg-white/40' : 'bg-[#c8ff00]'
                      }`}
                      style={{
                        left: `${Math.min(99, Math.max(4, (effectiveOutSec / Math.max(1, totalDur)) * 100))}%`,
                      }}
                    />
                  )}
                  <span
                    className="pointer-events-none absolute -inset-y-1 w-[2px] bg-white shadow-[0_0_8px_#ffffff]"
                    style={{
                      left: `${Math.min(99.5, Math.max(0, (playbackProgress.current / Math.max(1, totalDur)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {hookNotice && (
            <p className="mt-3 font-mono-tech text-[11px] text-[#c8ff00]">{hookNotice}</p>
          )}

          {apiError && (
            <div role="alert" className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{apiError}</span>
            </div>
          )}

          {playerStatus === 'autoplay-blocked' && currentTrack && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c8ff00]/50 bg-[#c8ff00]/10 px-3 py-2.5 text-xs text-white">
              <span>
                Browser autoplay policy paused automatic start. Tap Play / Resume to continue.
              </span>
              <button
                type="button"
                onClick={handlePlayResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c8ff00] px-3.5 py-1.5 font-condensed text-sm text-[#070707]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                PLAY / RESUME
              </button>
            </div>
          )}

          {playerError && (
            <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2.5 text-xs text-rose-200">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                {playerError}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 px-2.5 py-1 font-medium text-rose-100 hover:bg-rose-900/50"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => nextTrack()}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 font-semibold text-white hover:bg-rose-400"
                >
                  Skip Track
                </button>
              </div>
            </div>
          )}

          {ambientStageSlot}
        </div>

        {/* Exact NAUX Giant Tilted Hollow Neon-Lime PAUSED Stamp Overlay */}
        {isPausedState && currentTrack && (
          <button
            type="button"
            onClick={handlePlayResume}
            aria-label={`Paused at ${formatTime(playbackProgress.current)}. Space or tap to resume`}
            className="absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center rounded-2xl bg-transparent text-center focus:outline-none"
          >
            <span className="ab-paused-stamp -rotate-6 select-none font-display text-[92px] leading-none tracking-tight sm:text-[168px]">
              PAUSED
            </span>
            <span className="-mt-1 font-display text-lg tracking-wider text-white/80 uppercase sm:text-2xl">
              AT {formatTime(playbackProgress.current)} &middot; SPACE OR TAP TO RESUME
            </span>
          </button>
        )}
      </div>

      {/* AGENT Strip & Giant SKIP / PLAY FULL Controls */}
      {bottomControlsSlot}

      {/* Official Visible YouTube Compliance Dock (below main DJ stage, >= 200x200px unobstructed) */}
      <div className="ab-panel flex flex-col items-start justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="font-condensed text-sm tracking-wider text-white/80">
            OFFICIAL YOUTUBE PLAYER (REQUIRED VISIBLE BY YOUTUBE TERMS)
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-white/55">
            YouTube policy pauses embedded YouTube videos if your phone screen locks or the app goes
            to background (AURABEAT keeps <strong>SCREEN AWAKE</strong> on while playing so music
            doesn&apos;t cut off). Want 100% background &amp; lock-screen playback with zero video?{' '}
            <Link to="/studio" className="font-semibold text-[#c8ff00] hover:underline">
              Open Local DJ Studio &rarr;
            </Link>
          </p>
        </div>

        <div className="w-full shrink-0 sm:w-[260px]">
          <div className="relative h-[200px] w-full overflow-hidden rounded-xl border border-white/15 bg-black">
            <div ref={hostRef} className="h-full w-full" />
            {!currentTrack && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black p-4 text-center">
                <Sparkles className="h-5 w-5 text-[#c8ff00]" aria-hidden="true" />
                <span className="font-condensed text-sm text-white">
                  YOUTUBE PLAYER READY
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

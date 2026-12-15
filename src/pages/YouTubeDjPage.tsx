import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Link2,
  Menu,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  discoverYouTubeSession,
  fetchYouTubeStatus,
  resolveYouTubeInput,
} from '@/api/youtubeApi';
import { BrandLogo } from '@/components/BrandLogo';
import { CuratorHookModal } from '@/components/youtube/CuratorHookModal';
import { NauxSetWizard } from '@/components/youtube/NauxSetWizard';
import { YouTubePlayerStage } from '@/components/youtube/YouTubePlayerStage';
import { useAuthStore, GUEST_LIMIT_SECONDS } from '@/store/useAuthStore';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { useYouTubeStore } from '@/store/useYouTubeStore';
import { YouTubeSessionConfig, YouTubeTrack } from '@/types/music';
import { createId, formatTime, getTrackMixOutSeconds } from '@/utils/format';

function EnergyBars({ level }: { level: string }) {
  const activeCount = level === 'Low' ? 3 : level === 'Medium' ? 5 : 7;
  return (
    <span className="inline-flex items-end gap-[2px]" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-xs ${
            i < activeCount ? 'bg-[#c8ff00]' : 'bg-white/15'
          }`}
          style={{ height: `${6 + i * 1.6}px` }}
        />
      ))}
    </span>
  );
}

export const YouTubeDjPage: React.FC = () => {
  const {
    config,
    queue,
    currentIndex,
    autoAdvance,
    fullSongDefault,
    mixCutSeconds,
    playerStatus,
    playbackTime,
    isDiscovering,
    discoverError,
    setConfig,
    setApiConfigured,
    setDiscovering,
    startSession,
    enqueueTrack,
    enqueueNext,
    removeFromQueue,
    moveQueueItem,
    selectTrackIndex,
    nextTrack,
    toggleAutoAdvance,
    toggleFullSongDefault,
    sendPlayerCommand,
    restartSession,
    clearQueue,
  } = useYouTubeStore();

  const { user, guestSecondsUsed, openAuthGate } = useAuthStore();
  const { recordSession } = useLocalLibraryStore();

  const guestRemainingSec = Math.max(0, GUEST_LIMIT_SECONDS - guestSecondsUsed);
  const guestLocked = !user && guestRemainingSec <= 0;

  const [searchParams] = useSearchParams();
  const initialView = searchParams.get('view');

  const [step, setStep] = useState<'vibe' | 'review' | 'stage'>(() => {
    if (initialView === 'review' && queue.length > 0) return 'review';
    return queue.length > 0 ? 'stage' : 'vibe';
  });
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addUrlInput, setAddUrlInput] = useState('');
  const [addUrlError, setAddUrlError] = useState<string | null>(null);
  const [editingHookTrack, setEditingHookTrack] = useState<YouTubeTrack | null>(null);
  const [confirmEndTap, setConfirmEndTap] = useState(false);

  useEffect(() => {
    if (initialView === 'review' && queue.length > 0) {
      setStep('review');
    }
  }, [initialView, queue.length]);

  useEffect(() => {
    fetchYouTubeStatus()
      .then((s) => setApiConfigured(s.configured))
      .catch(() => setApiConfigured(false));
  }, [setApiConfigured]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [step]);

  const handleBuildSet = async (overrideCfg?: YouTubeSessionConfig) => {
    if (guestLocked) {
      openAuthGate();
      return;
    }
    const finalConfig = overrideCfg || config;
    setConfig(finalConfig);
    setDiscovering(true, null);

    try {
      const res = await discoverYouTubeSession(finalConfig);
      if (res.tracks.length === 0) {
        setDiscovering(
          false,
          'No verified tracks matched this filter yet. Try another language or unlock free YouTube Data API v3 search in Settings.'
        );
        return;
      }
      startSession(res.tracks);
      setDiscovering(false, null);
      setStep('review');
    } catch (err) {
      setDiscovering(
        false,
        err instanceof Error ? err.message : 'Unable to discover tracks.'
      );
    }
  };

  const handleApproveAndPlay = async () => {
    if (queue.length === 0) return;
    if (guestLocked) {
      openAuthGate();
      return;
    }
    setStep('stage');
    if (currentIndex === -1) selectTrackIndex(0);
    else sendPlayerCommand('play');

    await recordSession({
      id: createId('yt'),
      engine: 'youtube',
      startedAt: new Date().toISOString(),
      label: `${config.language} ${config.mood} • ${config.occasion}`,
      configSummary: `${config.genre} • ${config.crowd} • ${config.energy} Energy • ${config.durationMinutes}m`,
      tracks: queue.slice(0, 8).map((t) => ({
        id: t.videoId,
        title: t.title,
        artist: t.artist,
        playedAt: new Date().toISOString(),
      })),
    });
  };

  const handleAddUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUrlInput.trim()) return;
    setAddUrlError(null);
    try {
      const res = await resolveYouTubeInput(addUrlInput.trim());
      if (step === 'stage') enqueueNext(res.track);
      else enqueueTrack(res.track);
      setAddUrlInput('');
      setShowAddModal(false);
    } catch (err) {
      setAddUrlError(err instanceof Error ? err.message : 'Invalid YouTube URL or Video ID.');
    }
  };

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] : undefined;
  const nextQueuedTrack =
    currentIndex >= 0 && currentIndex + 1 < queue.length ? queue[currentIndex + 1] : undefined;
  const currentMixCutSec = currentTrack ? getTrackMixOutSeconds(currentTrack, mixCutSeconds) : mixCutSeconds;

  return (
    <div className="min-h-dvh bg-[#070707]">
      {/* SINGLE UNIFIED NAUX-STYLE 3-ZONE TOP HEADER */}
      <header className="sticky top-0 z-40 bg-[#070707]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 px-4 py-3 md:flex-nowrap sm:px-6">
          <Link to="/" aria-label="AURABEAT Home" className="shrink-0">
            <BrandLogo compact />
          </Link>

          {step === 'stage' && (
            <button
              type="button"
              onClick={() => setStep('vibe')}
              className={`order-3 inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-1.5 font-condensed text-xs transition sm:order-none sm:w-auto sm:text-sm ${
                playerStatus === 'paused'
                  ? 'border-[#c8ff00]/80 bg-[#0c0c0c] text-white shadow-[0_0_20px_rgba(200,255,0,0.2)]'
                  : 'border-white/15 bg-[#0c0c0c] text-white/85 hover:border-[#c8ff00]'
              }`}
            >
              <span>
                {config.language} · {config.genre} · {config.energy} · {config.crowd}
              </span>
              <span className="text-[#c8ff00]">CHANGE</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            {/* 30-Minute Guest Meter / Google User Status */}
            {!user ? (
              <button
                type="button"
                onClick={openAuthGate}
                title="30-minute free guest pass — sign in with Google for unlimited playback"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0c0c0c] px-3 py-1 font-mono-tech text-[11px] text-[#c8ff00] hover:border-[#c8ff00]"
              >
                <span className="hidden sm:inline">FREE</span>
                <span>{formatTime(guestRemainingSec)}</span>
              </button>
            ) : (
              <span className="hidden items-center gap-1.5 rounded-full border border-[#c8ff00]/40 bg-[#c8ff00]/10 px-3 py-1 font-condensed text-xs text-[#c8ff00] sm:inline-flex">
                ● {user.name.split(' ')[0]}
              </span>
            )}

            {step === 'vibe' && (
              <span className="hidden font-condensed text-xs tracking-wider text-white/50 sm:inline">
                {queue.length} QUEUED
              </span>
            )}

            {step === 'review' && (
              <button
                type="button"
                onClick={() => setStep('vibe')}
                className="font-condensed text-xs tracking-wider text-white/60 hover:text-[#c8ff00]"
              >
                &larr; CHANGE ANSWERS
              </button>
            )}

            {step === 'stage' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    sendPlayerCommand(playerStatus === 'playing' ? 'pause' : 'play')
                  }
                  aria-label="Toggle playback"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono-tech text-[11px] font-semibold transition ${
                    playerStatus === 'paused'
                      ? 'border-[#c8ff00] bg-[#070707] text-[#c8ff00] shadow-[0_0_18px_rgba(200,255,0,0.35)]'
                      : 'border-white/15 bg-[#0c0c0c] text-white hover:border-[#c8ff00]'
                  }`}
                >
                  <span>{playerStatus === 'paused' ? '▶' : '||'}</span>
                  <span>
                    {formatTime(playbackTime.current)} /{' '}
                    {formatTime(playbackTime.duration || currentTrack?.durationSeconds || 0)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setStep('review')}
                  className="hidden rounded-full border border-white/15 px-3 py-1.5 font-condensed text-xs text-white/75 hover:border-[#c8ff00] hover:text-white sm:inline-flex"
                >
                  SET LIST
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('aurabeat:open-menu'))}
              aria-label="Open navigation menu"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 font-condensed text-xs tracking-wider text-white/75 hover:border-[#c8ff00] hover:text-white"
            >
              <Menu className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">MENU</span>
            </button>

            {step === 'stage' && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmEndTap) {
                    setConfirmEndTap(true);
                    window.setTimeout(() => setConfirmEndTap(false), 3500);
                  } else {
                    clearQueue();
                    setConfirmEndTap(false);
                    setStep('vibe');
                  }
                }}
                aria-label="End party session"
                className={`inline-flex min-h-[36px] items-center justify-center rounded-full border font-condensed text-xs transition ${
                  confirmEndTap
                    ? 'border-rose-500 bg-rose-500/20 px-3 text-rose-200'
                    : 'w-9 border-white/15 text-white/75 hover:border-rose-400 hover:text-white'
                }`}
              >
                {confirmEndTap ? 'END PARTY? TAP AGAIN' : <X className="h-4 w-4" aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6">
      {/* STEP 1: NAUX 5-STEP CLEAN WIZARD */}
      {step === 'vibe' && (
        <NauxSetWizard
          config={config}
          isDiscovering={isDiscovering}
          discoverError={discoverError}
          onUpdateConfig={setConfig}
          onBuildSet={handleBuildSet}
        />
      )}

      {/* STEP 2: TONIGHT'S SET REVIEW */}
      {step === 'review' && (
        <div className="mx-auto max-w-[800px] space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <button
                type="button"
                onClick={() => setStep('vibe')}
                className="font-condensed text-sm tracking-wider text-white/60 hover:text-[#c8ff00]"
              >
                &larr; CHANGE ANSWERS
              </button>
              <h1 className="mt-1 font-condensed text-5xl text-white">
                TONIGHT&apos;S SET
              </h1>
              <p className="mt-1 text-xs text-white/55">
                The first {queue.length} songs • {config.language} • {config.genre} •{' '}
                {config.mood} • {config.energy}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddModal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c8ff00]/65 px-4 py-2 font-condensed text-sm text-[#c8ff00] hover:bg-[#c8ff00]/10"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              ADD YOUTUBE TRACK
            </button>
          </div>

          {showAddModal && (
            <form onSubmit={handleAddUrl} className="ab-panel flex gap-2 rounded-xl p-3">
              <div className="relative min-w-0 flex-1">
                <Link2
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={addUrlInput}
                  onChange={(e) => setAddUrlInput(e.target.value)}
                  placeholder="Paste YouTube watch URL or 11-char video ID..."
                  className="w-full rounded-lg border border-white/15 bg-black py-2 pr-3 pl-9 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#c8ff00] px-4 font-condensed text-sm text-[#070707]"
              >
                ADD
              </button>
            </form>
          )}
          {addUrlError && <p className="text-xs text-rose-300">{addUrlError}</p>}

          <div className="divide-y divide-white/10 border-y border-white/10">
            {queue.map((track, idx) => (
              <div
                key={`${track.videoId}-${idx}`}
                className="flex items-center gap-3 py-3 sm:gap-4"
              >
                <span className="w-6 shrink-0 font-mono-tech text-xs text-white/40">
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="truncate font-condensed text-2xl text-white">
                    {track.title}
                  </div>
                  <div className="truncate text-xs text-white/55">{track.artist}</div>
                </div>

                <div className="hidden sm:block">
                  <EnergyBars level={config.energy} />
                </div>

                <button
                  type="button"
                  onClick={() => setEditingHookTrack(track)}
                  className={`shrink-0 rounded-md border px-2 py-1 font-mono-tech text-[11px] ${
                    track.hookVerified
                      ? 'border-[#c8ff00]/65 text-[#c8ff00]'
                      : 'border-white/15 text-white/55 hover:text-white'
                  }`}
                >
                  {track.hookVerified
                    ? `HOOK ${formatTime(track.hookStartSeconds)}`
                    : fullSongDefault
                      ? `FULL · ${formatTime(track.durationSeconds || 210)}`
                      : `MIX 0:00 → ${formatTime(getTrackMixOutSeconds(track, mixCutSeconds))}`}
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveQueueItem(idx, idx - 1)}
                    aria-label={`Move ${track.title} up`}
                    className="rounded border border-white/15 p-1 text-white/60 hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queue.length - 1}
                    onClick={() => moveQueueItem(idx, idx + 1)}
                    aria-label={`Move ${track.title} down`}
                    className="rounded border border-white/15 p-1 text-white/60 hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(idx)}
                    aria-label={`Remove ${track.title}`}
                    className="rounded border border-white/15 p-1 text-white/60 hover:border-rose-500/50 hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={queue.length === 0}
            onClick={handleApproveAndPlay}
            className="flex min-h-[62px] w-full items-center justify-center rounded-2xl bg-[#c8ff00] font-condensed text-3xl tracking-wide text-[#070707] transition hover:brightness-110 disabled:opacity-40"
          >
            APPROVE &amp; PLAY
          </button>
        </div>
      )}

      {/* STEP 3: LIVE PARTY STAGE (Stark NAUX 2-Deck Split + Agent Bar + Giant SKIP / PLAY FULL or RESUME) */}
      {step === 'stage' && (
        <div className="space-y-4">
          {/* Asymmetric 2-Deck Split + AGENT + Giant Transport + Bottom YouTube Compliance Dock */}
          <YouTubePlayerStage
            deckBSidebar={
              <aside aria-label="Deck B Cueing" className="flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-condensed text-xs tracking-wider text-white/45">
                      DECK B • ○ CUEING
                    </span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={toggleAutoAdvance}
                        className={`font-condensed text-[11px] tracking-wider ${
                          autoAdvance ? 'text-[#c8ff00]' : 'text-amber-300'
                        }`}
                      >
                        AUTO {autoAdvance ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQueueDrawer((v) => !v)}
                        className="font-condensed text-xs text-white/60 hover:text-[#c8ff00]"
                      >
                        {showQueueDrawer ? 'HIDE' : `QUEUE (${queue.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={restartSession}
                        aria-label="Restart session"
                        className="text-white/50 hover:text-[#c8ff00]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {nextQueuedTrack ? (
                    <div className="mt-3 space-y-1 opacity-35 transition hover:opacity-100">
                      <h3 className="font-display text-3xl leading-[0.95] text-white uppercase sm:text-4xl">
                        {nextQueuedTrack.title}
                      </h3>
                      <p className="truncate text-xs text-white/65 sm:text-sm">
                        {nextQueuedTrack.artist}
                      </p>
                      <button
                        type="button"
                        onClick={() => setEditingHookTrack(nextQueuedTrack)}
                        className="inline-flex items-center gap-1 pt-1 font-mono-tech text-[11px] text-[#c8ff00] hover:underline"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        {nextQueuedTrack.hookVerified
                          ? `Hook @ ${formatTime(nextQueuedTrack.hookStartSeconds)}`
                          : 'Verify Hook Timestamp'}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 text-sm text-white/40">
                      No next track queued. Tap ＋ PLAY NEXT below to add one.
                    </div>
                  )}
                </div>
              </aside>
            }
            bottomControlsSlot={
              <div className="space-y-4">
                {showQueueDrawer && (
                  <div className="ab-panel ab-scroll max-h-[240px] divide-y divide-white/10 overflow-y-auto rounded-xl px-4 py-2">
                    {queue.map((track, idx) => {
                      const isCurrent = idx === currentIndex;
                      return (
                        <div
                          key={`${track.videoId}-${idx}`}
                          className={`flex items-center justify-between gap-2 py-2 ${
                            isCurrent ? 'text-[#c8ff00]' : 'text-white/80'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => selectTrackIndex(idx)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate font-condensed text-base">
                              {isCurrent ? '● ' : `${idx + 1}. `}
                              {track.title} — <span className="text-white/50">{track.artist}</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromQueue(idx)}
                            aria-label={`Remove ${track.title}`}
                            className="p-1 text-white/45 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* AGENT COMMENTARY BAR (Open borderline matching NAUX screenshot) */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-display text-sm tracking-wider text-[#c8ff00]">
                      AGENT
                    </span>
                    <span className="truncate font-display text-lg text-white/90 sm:text-xl">
                      {playerStatus === 'paused'
                        ? `PAUSED AT ${formatTime(playbackTime.current)}. RESUME PICKS UP EXACTLY HERE`
                        : currentTrack
                          ? fullSongDefault
                            ? `PLAYING FULL SONG${nextQueuedTrack ? ` · UP NEXT: ${nextQueuedTrack.title.toUpperCase()}` : ''}`
                            : currentTrack.hookVerified && typeof currentTrack.hookEndSeconds === 'number'
                              ? `CUTTING AT ${formatTime(currentTrack.hookEndSeconds)}, HOLDING THE ENERGY`
                              : autoAdvance
                                ? `CUTTING AT ${formatTime(currentMixCutSec)}, HOLDING THE ENERGY`
                                : `PLAYING FULL SONG • ${currentTrack.title.toUpperCase()}`
                          : 'WAITING FOR TRACKS'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {currentTrack && (
                      <button
                        type="button"
                        onClick={() => setEditingHookTrack(currentTrack)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 font-condensed text-xs text-white/60 hover:border-[#c8ff00] hover:text-[#c8ff00]"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        HOOK
                      </button>
                    )}
                    {currentIndex + 1 < queue.length && (
                      <button
                        type="button"
                        onClick={() => removeFromQueue(currentIndex + 1)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3.5 py-1 font-condensed text-xs text-white/75 hover:text-white"
                      >
                        &times; REMOVE NEXT
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAddModal((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#c8ff00]/75 px-3.5 py-1 font-condensed text-xs text-[#c8ff00] hover:bg-[#c8ff00]/10"
                    >
                      + PLAY NEXT
                    </button>
                  </div>
                </div>

                {showAddModal && (
                  <form onSubmit={handleAddUrl} className="ab-panel flex gap-2 rounded-xl p-3">
                    <input
                      type="text"
                      value={addUrlInput}
                      onChange={(e) => setAddUrlInput(e.target.value)}
                      placeholder="Paste YouTube watch URL or 11-char ID to play next..."
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black px-3.5 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#c8ff00] px-5 font-condensed text-sm text-[#070707]"
                    >
                      QUEUE NEXT
                    </button>
                  </form>
                )}
                {addUrlError && <p className="text-xs text-rose-300">{addUrlError}</p>}

                {/* GIANT NAUX TRANSPORT BUTTONS (Full-width RESUME when paused, 50/50 SKIP | PLAY FULL when active) */}
                {playerStatus === 'paused' && currentTrack ? (
                  <button
                    type="button"
                    onClick={() => sendPlayerCommand('play')}
                    className="flex min-h-[84px] w-full items-center justify-center gap-3 rounded-2xl bg-[#c8ff00] font-display text-4xl tracking-wide text-[#070707] shadow-[0_0_40px_rgba(200,255,0,0.28)] transition hover:brightness-110 sm:min-h-[96px]"
                  >
                    <span>&#9654;</span>
                    <span>RESUME</span>
                  </button>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={currentIndex === -1 || currentIndex >= queue.length - 1}
                      onClick={() => nextTrack()}
                      className="flex min-h-[84px] items-center justify-center rounded-2xl bg-[#c8ff00] font-display text-4xl tracking-wide text-[#070707] transition hover:brightness-110 disabled:bg-[#2a3300] disabled:text-[#070707]/60 sm:min-h-[96px]"
                    >
                      SKIP
                    </button>

                    <button
                      type="button"
                      disabled={!currentTrack}
                      onClick={() => toggleFullSongDefault()}
                      className={`flex min-h-[84px] items-center justify-center rounded-2xl border-2 bg-[#070707] font-display text-3xl tracking-wide transition disabled:opacity-40 sm:min-h-[96px] sm:text-4xl ${
                        fullSongDefault
                          ? 'border-[#c8ff00]/80 text-[#c8ff00] hover:bg-[#c8ff00]/10'
                          : 'border-white/15 text-white/75 hover:border-[#c8ff00] hover:text-white'
                      }`}
                    >
                      {fullSongDefault ? 'FULL SONG · ON' : 'DJ MIX CUT'}
                    </button>
                  </div>
                )}
              </div>
            }
          />
        </div>
      )}

      <CuratorHookModal track={editingHookTrack} onClose={() => setEditingHookTrack(null)} />
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Flame,
  Link2,
  ListPlus,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  configureYouTubeKey,
  discoverYouTubeSession,
  fetchSimilarYouTube,
  fetchTrendingYouTube,
  fetchYouTubeStatus,
  resolveYouTubeInput,
  searchYouTube,
} from '@/api/youtubeApi';
import { GENRES, MOODS } from '@/constants/catalog';
import { useYouTubeStore } from '@/store/useYouTubeStore';
import { YouTubeTrack } from '@/types/music';
import { formatTime } from '@/utils/format';

const DISCOVER_LANGS = ['All', 'Hindi', 'Punjabi', 'English', 'Bhojpuri', 'Haryanvi', 'Tamil', 'Telugu', 'Spanish', 'Korean'];

const CURATED_LISTS = [
  { title: 'HINDI DANCE SONGS', sub: 'Bollywood dance-floor hits & party bangers', lang: 'Hindi', genre: 'Bollywood', mood: 'Party' },
  { title: 'PUNJABI PARTY HITS', sub: 'AP Dhillon, Diljit Dosanjh & Bhangra anthems', lang: 'Punjabi', genre: 'Dance', mood: 'Energetic' },
  { title: 'HINDI ROMANTIC & NIGHT DRIVE', sub: 'Arijit Singh, Pritam & late-night grooves', lang: 'Hindi', genre: 'Romantic', mood: 'Chill' },
  { title: 'WEDDING & BARAAT CELEBRATION', sub: 'Sangeet, mehendi & full-family floor fillers', lang: 'Hindi', genre: 'Wedding', mood: 'Celebration' },
  { title: 'BHOJPURI & HARYANVI PARTY', sub: 'Regional viral dance tracks & folk bangers', lang: 'Bhojpuri', genre: 'Dance', mood: 'Party' },
  { title: 'TAMIL & TELUGU MASS', sub: 'Anirudh, Kuthu & high-energy South hits', lang: 'Tamil', genre: 'Dance', mood: 'Energetic' },
  { title: 'RETRO GOLD CLASSICS', sub: 'Evergreen Hindi & global retro favorites', lang: 'Hindi', genre: 'Retro', mood: 'Relaxed' },
  { title: 'GLOBAL POP, HOUSE & EDM', sub: 'Mainstage drops, pop hooks & workout beats', lang: 'English', genre: 'Pop', mood: 'Dance' },
];

export const DiscoverPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    apiConfigured,
    setApiConfigured,
    setConfig,
    startSession,
    enqueueTrack,
    enqueueNext,
    queue,
    selectTrackIndex,
  } = useYouTubeStore();

  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('All');
  const [genre, setGenre] = useState('All');
  const [mood, setMood] = useState('All');

  const [mode, setMode] = useState<'search' | 'trending' | 'similar'>('trending');
  const [tracks, setTracks] = useState<YouTubeTrack[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [manualFeedback, setManualFeedback] = useState<string | null>(null);
  const [similarSeed, setSimilarSeed] = useState<YouTubeTrack | null>(null);
  const [catalogSource, setCatalogSource] = useState<'youtube-api' | 'starter-catalog' | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiKeyMsg, setApiKeyMsg] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState(false);
  const [freeIdeas, setFreeIdeas] = useState<
    { trackName: string; artistName: string; artwork: string }[]
  >([]);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetchYouTubeStatus()
      .then((s) => setApiConfigured(s.configured))
      .catch(() => setApiConfigured(false));
  }, [setApiConfigured]);

  useEffect(() => {
    const sp = new URLSearchParams({
      language: language === 'All' ? 'Hindi' : language,
      genre: genre === 'All' ? 'Bollywood' : genre,
      q: query,
      limit: '6',
    });
    fetch(`/api/music/free-suggestions?${sp.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && Array.isArray(d.suggestions)) setFreeIdeas(d.suggestions);
      })
      .catch(() => {});
  }, [language, genre, query]);

  const runTrending = async (lang = language, pageToken = '') => {
    setMode('trending');
    setLoading(true);
    setError(null);
    try {
      const res = (await fetchTrendingYouTube(lang, pageToken)) as {
        tracks: YouTubeTrack[];
        nextPageToken: string | null;
        source?: 'youtube-api' | 'starter-catalog';
      };
      setTracks(res.tracks);
      setNextPageToken(res.nextPageToken);
      setCatalogSource(res.source || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch trending tracks.');
      setTracks([]);
    } finally {
      setLoading(false);
    }
  };

  const runSearch = async (pageToken = '') => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setMode('search');
    setLoading(true);
    setError(null);
    try {
      const res = await searchYouTube({
        q: query,
        language,
        genre,
        mood,
        pageToken,
        signal: controller.signal,
      });
      setTracks(res.tracks);
      setNextPageToken(res.nextPageToken);
      setCatalogSource(res.source || null);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (apiConfigured === null) return;
    const timer = window.setTimeout(() => {
      if (query.trim() || genre !== 'All' || mood !== 'All') {
        runSearch('');
      } else {
        runTrending(language, '');
      }
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, language, genre, mood, apiConfigured]);

  const handleFindSimilar = async (track: YouTubeTrack) => {
    setMode('similar');
    setSimilarSeed(track);
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSimilarYouTube(track);
      setTracks(res.tracks);
      setNextPageToken(res.nextPageToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load similar tracks.');
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchCuratedList = async (item: (typeof CURATED_LISTS)[number]) => {
    const cfg = {
      language: item.lang,
      genre: item.genre,
      mood: item.mood,
      occasion: 'House Party',
      crowd: 'Friends',
      energy: 'High' as const,
      durationMinutes: 30,
    };
    setConfig(cfg);
    const res = await discoverYouTubeSession(cfg);
    if (res.tracks.length > 0) {
      startSession(res.tracks);
      navigate('/youtube-dj');
    }
  };

  const handleManualResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    setManualFeedback(null);
    try {
      const res = await resolveYouTubeInput(manualInput.trim());
      enqueueTrack(res.track);
      setManualFeedback(`Added "${res.track.title}" to Tonight's Set.`);
      setManualInput('');
    } catch (err) {
      setManualFeedback(err instanceof Error ? err.message : 'Invalid YouTube URL or ID.');
    }
  };

  const playNow = (track: YouTubeTrack) => {
    const existingIdx = queue.findIndex((t) => t.videoId === track.videoId);
    if (existingIdx !== -1) {
      selectTrackIndex(existingIdx);
    } else {
      enqueueNext(track);
      const updated = useYouTubeStore.getState().queue;
      const idx = updated.findIndex((t) => t.videoId === track.videoId);
      if (idx !== -1) selectTrackIndex(idx);
    }
    navigate('/youtube-dj');
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="font-condensed text-xs tracking-wider text-[#c8ff00]">
            CURATED LISTS &amp; FREE DISCOVERY
          </span>
          <h1 className="mt-1 font-display text-[44px] leading-[0.9] text-white uppercase sm:text-6xl">
            PARTY SONG LISTS
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-white/65">
            Official YouTube uploads paired with free live chart discovery. Pick any list and play
            it as a quick-cut DJ set.
          </p>
        </div>
        <Link
          to="/youtube-dj"
          className="rounded-2xl bg-[#c8ff00] px-6 py-3 font-display text-xl tracking-wide text-[#070707] hover:brightness-110"
        >
          OPEN LIVE STAGE ({queue.length})
        </Link>
      </div>

      {/* 2-Column Curated List Cards (NAUX /songs exact border-2 border-white/15 hover:border-[#c8ff00]) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CURATED_LISTS.map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={() => handleLaunchCuratedList(card)}
            className="group flex flex-col justify-between rounded-2xl border-2 border-white/15 bg-[#070707] p-5 text-left transition hover:border-[#c8ff00]"
          >
            <div>
              <div className="font-display text-2xl text-white uppercase group-hover:text-[#c8ff00]">
                {card.title}
              </div>
              <p className="mt-1 text-sm text-white/55">{card.sub}</p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1 font-display text-lg text-[#c8ff00]">
              PLAY THIS AS A SET <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </button>
        ))}
      </div>

      {/* Starter Mode + In-App Free API Key Connect */}
      {apiConfigured === false && (
        <div className="ab-panel rounded-2xl border-white/15 p-4 text-xs text-white/80">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#c8ff00]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">
                  Built-In Verified Catalog ({tracks.length} songs ready) • Free Live Search Option
                </p>
                <p className="mt-0.5 text-white/55">
                  Paste your free Google Cloud <code className="text-[#c8ff00]">YOUTUBE_API_KEY</code> (10,000 free units/day) to search unlimited songs.
                </p>
              </div>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!apiKeyInput.trim()) return;
                setSavingKey(true);
                setApiKeyMsg(null);
                try {
                  await configureYouTubeKey(apiKeyInput.trim());
                  setApiConfigured(true);
                  setApiKeyInput('');
                  setApiKeyMsg('YouTube API Key connected! Live search enabled.');
                  runSearch('');
                } catch (err) {
                  setApiKeyMsg(err instanceof Error ? err.message : 'Invalid API key.');
                } finally {
                  setSavingKey(false);
                }
              }}
              className="flex shrink-0 gap-2"
            >
              <input
                type="password"
                aria-label="YouTube Data API v3 Key"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Paste free YOUTUBE_API_KEY..."
                className="w-44 rounded-lg border border-white/15 bg-black px-3 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                disabled={savingKey}
                className="rounded-lg bg-[#c8ff00] px-3.5 py-1.5 font-condensed text-sm text-[#070707]"
              >
                {savingKey ? '...' : 'CONNECT'}
              </button>
            </form>
          </div>
          {apiKeyMsg && <p className="mt-2 text-[#c8ff00]">{apiKeyMsg}</p>}
        </div>
      )}

      {/* Search + Direct URL */}
      <div className="ab-panel space-y-3 rounded-2xl p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-7">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search YouTube music"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks or artists..."
              className="w-full rounded-xl border border-white/15 bg-black py-2.5 pr-4 pl-10 text-xs text-white"
            />
          </div>

          <form onSubmit={handleManualResolve} className="flex gap-2 sm:col-span-5">
            <div className="relative min-w-0 flex-1">
              <Link2
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/45"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="YouTube URL or Video ID"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Paste YouTube URL / ID..."
                className="w-full rounded-xl border border-white/15 bg-black py-2.5 pr-3 pl-8 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-[#c8ff00]/70 px-3.5 font-condensed text-sm text-[#c8ff00] hover:bg-[#c8ff00]/10"
            >
              ADD
            </button>
          </form>
        </div>

        {manualFeedback && <p className="text-xs text-[#c8ff00]">{manualFeedback}</p>}

        {/* Free Keyless iTunes Chart Trending Chips */}
        {freeIdeas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5 text-[11px]">
            <span className="font-condensed tracking-wider text-[#c8ff00]">FREE TREND IDEAS:</span>
            {freeIdeas.map((idea, idx) => (
              <button
                key={`${idea.trackName}-${idx}`}
                type="button"
                onClick={() => setQuery(`${idea.trackName} ${idea.artistName}`)}
                className="rounded-full border border-white/15 px-2.5 py-0.5 text-white/70 hover:border-[#c8ff00] hover:text-[#c8ff00]"
              >
                {idea.trackName}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {DISCOVER_LANGS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLanguage(l)}
              className={`ab-pill !px-3 !py-1 !text-xs ${language === l ? 'ab-pill-active' : ''}`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5">
          <button
            type="button"
            onClick={() => setGenre('All')}
            className={`ab-pill !px-2.5 !py-1 !text-[11px] ${genre === 'All' ? 'ab-pill-active' : ''}`}
          >
            All Genres
          </button>
          {GENRES.slice(0, 7).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenre(g)}
              className={`ab-pill !px-2.5 !py-1 !text-[11px] ${genre === g ? 'ab-pill-active' : ''}`}
            >
              {g}
            </button>
          ))}
          <span className="mx-1 text-white/20">|</span>
          <button
            type="button"
            onClick={() => setMood('All')}
            className={`ab-pill !px-2.5 !py-1 !text-[11px] ${mood === 'All' ? 'ab-pill-active' : ''}`}
          >
            All Moods
          </button>
          {MOODS.slice(0, 4).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMood(m)}
              className={`ab-pill !px-2.5 !py-1 !text-[11px] ${mood === m ? 'ab-pill-active' : ''}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-condensed text-lg text-white">
          <Flame className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
          {mode === 'trending' &&
            `${catalogSource === 'starter-catalog' ? 'VERIFIED PARTY HITS' : 'TRENDING'} (${language.toUpperCase()})`}
          {mode === 'search' && `RESULTS (${tracks.length})`}
          {mode === 'similar' && `SIMILAR TO ${similarSeed?.title.toUpperCase()}`}
        </div>
        {nextPageToken && (
          <button
            type="button"
            onClick={() =>
              mode === 'trending'
                ? runTrending(language, nextPageToken)
                : runSearch(nextPageToken)
            }
            className="font-condensed text-sm text-[#c8ff00] hover:underline"
          >
            NEXT PAGE &rarr;
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Clean Scannable Divider Rows (NAUX /songs/hindi-dance border-b border-white/10) */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-14 animate-pulse rounded-lg bg-[#111]" />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-white/55">
          No embeddable tracks matched these filters.
        </div>
      ) : (
        <div className="divide-y divide-white/10 border-y border-white/10">
          {tracks.map((track, idx) => (
            <article
              key={track.videoId}
              className="flex flex-wrap items-center justify-between gap-3 py-3 sm:flex-nowrap"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <span className="w-6 shrink-0 font-display text-lg text-white/35 tabular-nums">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-display text-xl text-white uppercase">
                    {track.title}
                  </h2>
                  <p className="truncate text-sm text-white/55">
                    {track.artist}
                    {track.durationSeconds ? ` · ${formatTime(track.durationSeconds)}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden text-xs text-white/45 sm:inline">
                  {track.hookVerified ? `from best part (${formatTime(track.hookStartSeconds)})` : 'Full track'}
                </span>
                <button
                  type="button"
                  onClick={() => playNow(track)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#c8ff00] px-3.5 py-1.5 font-condensed text-sm text-[#070707] hover:brightness-110"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  PLAY
                </button>
                <button
                  type="button"
                  onClick={() => enqueueTrack(track)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 font-condensed text-sm text-white/80 hover:border-[#c8ff00]"
                >
                  <ListPlus className="h-3.5 w-3.5 text-[#c8ff00]" aria-hidden="true" />
                  QUEUE
                </button>
                <button
                  type="button"
                  onClick={() => handleFindSimilar(track)}
                  title="Find similar music"
                  className="inline-flex items-center rounded-xl border border-white/15 p-2 text-white/60 hover:border-[#c8ff00] hover:text-[#c8ff00]"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="pt-2">
        <Link
          to="/youtube-dj"
          className="inline-flex items-center gap-2 rounded-2xl bg-[#c8ff00] px-8 py-4 font-display text-2xl tracking-wide text-[#070707] hover:brightness-110"
        >
          BUILD YOUR SET &rarr;
        </Link>
      </div>
    </div>
  );
};

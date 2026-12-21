import { YouTubeSessionConfig, YouTubeTrack } from '@/types/music';
import { extractYouTubeId } from '@/utils/format';

interface RawCatalogEntry {
  videoId: string;
  title: string;
  artist: string;
  thumbnail?: string;
  language: string;
  genre: string;
  mood: string;
  occasions?: string[];
  energy?: string;
  durationSeconds?: number;
}

export interface FallbackStyleItem {
  id: string;
  label: string;
  count: number;
}

export interface FallbackCatalogMeta {
  ok: true;
  counts: Record<string, number>;
  stylesByLanguage: Record<string, FallbackStyleItem[]>;
  artistsByLanguage: Record<string, string[]>;
  apiConfigured: false;
}

const LABEL_STOPWORDS =
  /(t-series|speed records|sony|zee music|yrf|coke studio|saregama|tips|desi music|wave music|aditya music|vevo|topic|entertainment|record|records|brothers|cafe|it cell|rdc|prg|films|media|studio|hits|production)/i;

let cachedCatalogPromise: Promise<RawCatalogEntry[]> | null = null;

async function loadStaticCatalog(): Promise<RawCatalogEntry[]> {
  if (!cachedCatalogPromise) {
    cachedCatalogPromise = fetch('/data/starterCatalog.json')
      .then((r) => (r.ok ? r.json() : { tracks: [] }))
      .then((data) => (Array.isArray(data?.tracks) ? data.tracks : []))
      .catch(() => []);
  }
  return cachedCatalogPromise;
}

function toYouTubeTrack(item: RawCatalogEntry): YouTubeTrack {
  return {
    videoId: item.videoId,
    title: item.title,
    artist: item.artist,
    thumbnail:
      item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
    language: item.language,
    genre: item.genre,
    mood: item.mood,
    durationSeconds: item.durationSeconds,
    embeddable: true,
    hookVerified: false,
  };
}

export async function getFallbackCatalogCounts(): Promise<FallbackCatalogMeta> {
  const catalog = await loadStaticCatalog();
  const counts: Record<string, number> = {};
  const rawStyles: Record<string, Record<string, number>> = {};
  const artistFreq: Record<string, Record<string, number>> = {};

  for (const item of catalog) {
    const lang = String(item.language || '').trim();
    if (!lang) continue;
    counts[lang] = (counts[lang] || 0) + 1;

    const genre = String(item.genre || '').trim();
    if (genre) {
      if (!rawStyles[lang]) rawStyles[lang] = {};
      rawStyles[lang][genre] = (rawStyles[lang][genre] || 0) + 1;
    }

    if (!artistFreq[lang]) artistFreq[lang] = {};
    for (const part of String(item.artist || '').split(/[,&]/)) {
      const clean = part
        .replace(/feat\.?|ft\.?|official.*|music.*|video.*|\(.*?\)/gi, '')
        .trim();
      if (
        clean.length >= 2 &&
        clean.length <= 32 &&
        !/^\d+$/.test(clean) &&
        !LABEL_STOPWORDS.test(clean)
      ) {
        artistFreq[lang][clean] = (artistFreq[lang][clean] || 0) + 1;
      }
    }
  }

  const stylesByLanguage: Record<string, FallbackStyleItem[]> = {};
  for (const [lang, map] of Object.entries(rawStyles)) {
    stylesByLanguage[lang] = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({ id, label: id.toUpperCase(), count }));
  }

  const artistsByLanguage: Record<string, string[]> = {};
  for (const [lang, map] of Object.entries(artistFreq)) {
    artistsByLanguage[lang] = Object.entries(map)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name)
      .slice(0, 24);
  }

  return {
    ok: true,
    counts,
    stylesByLanguage,
    artistsByLanguage,
    apiConfigured: false,
  };
}

export async function queryFallbackCatalog(params: {
  q?: string;
  language?: string;
  genre?: string;
  mood?: string;
  occasion?: string;
  energy?: string;
  artists?: string[];
  maxResults?: number;
}): Promise<YouTubeTrack[]> {
  const catalog = await loadStaticCatalog();
  const q = (params.q || '').trim().toLowerCase();
  const selectedLangs = String(params.language || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'all');
  const artistList = (params.artists || [])
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);

  const scored = catalog
    .map((item) => {
      const hay =
        `${item.title} ${item.artist} ${item.language} ${item.genre} ${item.mood}`.toLowerCase();
      if (q && !hay.includes(q)) return null;
      if (selectedLangs.length > 0 && !selectedLangs.includes(item.language.toLowerCase())) {
        return null;
      }

      let score = selectedLangs.length > 0 ? 14 : 1;
      if (q) score += 10;
      if (
        artistList.length > 0 &&
        artistList.some(
          (a) => item.artist.toLowerCase().includes(a) || item.title.toLowerCase().includes(a)
        )
      ) {
        score += 60;
      }
      if (params.genre && params.genre.toLowerCase() === 'bhakti') {
        if (item.genre.toLowerCase() !== 'bhakti') return null;
        score += 10;
      } else if (params.genre && params.genre !== 'All' && item.genre.toLowerCase() === params.genre.toLowerCase()) {
        score += 5;
      }
      if (params.mood && params.mood !== 'All' && item.mood.toLowerCase() === params.mood.toLowerCase()) {
        score += 5;
      }
      if (params.energy && params.energy !== 'All' && item.energy === params.energy) {
        score += 3;
      }
      return { score, track: toYouTubeTrack(item) };
    })
    .filter((x): x is { score: number; track: YouTubeTrack } => Boolean(x));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, params.maxResults || 30).map((s) => s.track);
}

function shuffleTracks(list: YouTubeTrack[]): YouTubeTrack[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function discoverFallbackSession(
  config: YouTubeSessionConfig,
  excludeVideoIds: string[] = [],
  recentVideoIds: string[] = []
): Promise<{
  tracks: YouTubeTrack[];
  estimatedDurationSeconds: number;
  queryUsed: string;
}> {
  const pool = await queryFallbackCatalog({
    language: config.language,
    genre: config.genre,
    mood: config.mood,
    occasion: config.occasion,
    energy: config.energy,
    artists: config.artists,
    maxResults: 300,
  });

  const targetGenreLower = String(config.genre || '').toLowerCase();
  const targetMoodLower = String(config.mood || '').toLowerCase();
  const artistList = (config.artists || []).map((a) => a.trim().toLowerCase()).filter(Boolean);

  const artistBucket: YouTubeTrack[] = [];
  const exactBucket: YouTubeTrack[] = [];
  const restBucket: YouTubeTrack[] = [];

  for (const t of pool) {
    if (
      artistList.length > 0 &&
      artistList.some(
        (a) => t.artist.toLowerCase().includes(a) || t.title.toLowerCase().includes(a)
      )
    ) {
      artistBucket.push(t);
    } else if (
      (targetGenreLower && targetGenreLower !== 'all' && t.genre.toLowerCase() === targetGenreLower) ||
      (targetMoodLower && targetMoodLower !== 'all' && t.mood.toLowerCase() === targetMoodLower)
    ) {
      exactBucket.push(t);
    } else {
      restBucket.push(t);
    }
  }

  const shuffledPool = [
    ...shuffleTracks(artistBucket),
    ...shuffleTracks(exactBucket),
    ...shuffleTracks(restBucket),
  ];

  const excludeSet = new Set(excludeVideoIds.map((id) => id.trim()));
  const recentSet = new Set(recentVideoIds.map((id) => id.trim()));
  const unplayed = excludeSet.size > 0 ? shuffledPool.filter((t) => !excludeSet.has(t.videoId)) : shuffledPool;
  const candidatePool = unplayed.length > 0 ? unplayed : shuffledPool;

  const brandNew = candidatePool.filter((t) => !recentSet.has(t.videoId));
  const recentlyHeard = candidatePool.filter((t) => recentSet.has(t.videoId));
  const basePool = [...brandNew, ...recentlyHeard];

  const buckets = new Map<string, YouTubeTrack[]>();
  for (const t of basePool) {
    const k = String(t.language || 'Other').toLowerCase();
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(t);
  }
  let sourcePool = basePool;
  if (buckets.size > 1) {
    sourcePool = [];
    const queues = Array.from(buckets.values());
    let added = true;
    while (added) {
      added = false;
      for (const qList of queues) {
        const nextItem = qList.shift();
        if (nextItem) {
          sourcePool.push(nextItem);
          added = true;
        }
      }
    }
  }

  const targetSec = Math.max(10, config.durationMinutes || 30) * 60;
  const selected: YouTubeTrack[] = [];
  let acc = 0;
  for (const t of sourcePool) {
    selected.push(t);
    acc += t.durationSeconds || 210;
    if (acc >= targetSec && selected.length >= 24) break;
  }
  return {
    tracks: selected,
    estimatedDurationSeconds: acc,
    queryUsed: 'static-catalog-fallback',
  };
}

export function resolveFallbackYouTubeInput(input: string): {
  track: YouTubeTrack;
  apiConfigured: boolean;
} {
  const id = extractYouTubeId(input);
  if (!id) {
    throw new Error('Could not extract a valid YouTube video ID from that URL or ID.');
  }
  return {
    apiConfigured: false,
    track: {
      videoId: id,
      title: `YouTube Video (${id})`,
      artist: 'Added by URL/ID',
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      language: 'Unknown',
      genre: 'Music',
      mood: 'Party',
      embeddable: true,
      hookVerified: false,
    },
  };
}

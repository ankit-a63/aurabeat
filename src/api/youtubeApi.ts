import { YouTubeSessionConfig, YouTubeTrack } from '@/types/music';
import {
  discoverFallbackSession,
  FallbackCatalogMeta,
  getFallbackCatalogCounts,
  queryFallbackCatalog,
  resolveFallbackYouTubeInput,
} from './clientCatalogFallback';

export interface YouTubeSearchResponse {
  ok: boolean;
  tracks: YouTubeTrack[];
  nextPageToken: string | null;
  prevPageToken: string | null;
  cached?: boolean;
  source?: 'youtube-api' | 'starter-catalog';
  apiConfigured?: boolean;
  queryUsed?: string;
}

const NATIVE_REMOTE_API = 'https://aurabeatt.vercel.app';

export function apiUrl(path: string): string {
  if (typeof window !== 'undefined') {
    const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) {
      return `${NATIVE_REMOTE_API}${path}`;
    }
  }
  return path;
}

export async function configureYouTubeKey(
  apiKey: string
): Promise<{ ok: boolean; configured: boolean }> {
  const res = await fetch(apiUrl('/api/youtube/configure'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  });
  return parseResponse(res);
}

export interface ApiErrorPayload {
  ok: false;
  code: string;
  message: string;
}

function makeApiError(message: string, code: string, status: number): Error & { code: string; status: number } {
  const err = new Error(message) as Error & { code: string; status: number };
  err.code = code;
  err.status = status;
  return err;
}

async function parseResponse<T>(res: Response): Promise<T> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json') && !ct.includes('+json')) {
    throw makeApiError(
      'Backend API endpoint unavailable.',
      'NON_JSON_RESPONSE',
      res.status || 502
    );
  }
  const data = await res.json().catch(() => {
    throw makeApiError('Backend returned invalid JSON.', 'NON_JSON_RESPONSE', res.status || 502);
  });
  if (!res.ok || data?.ok === false) {
    throw makeApiError(
      data?.message || `Request failed (${res.status})`,
      data?.code || 'API_ERROR',
      res.status
    );
  }
  return data as T;
}

function isUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return true;
  const e = err as { code?: string; status?: number; name?: string };
  if (e.name === 'AbortError') return false;
  return (
    e.code === 'NON_JSON_RESPONSE' ||
    e.status === 404 ||
    e.status === 405 ||
    e.status === 502 ||
    e.status === 503 ||
    e.status === 504 ||
    e instanceof TypeError
  );
}

export async function fetchCatalogCounts(): Promise<FallbackCatalogMeta | (FallbackCatalogMeta & { apiConfigured: boolean })> {
  try {
    const res = await fetch(apiUrl('/api/youtube/catalog-counts'));
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      return getFallbackCatalogCounts();
    }
    throw err;
  }
}

export async function fetchYouTubeStatus(): Promise<{
  configured: boolean;
  cache: { activeEntries: number };
  curatedHooksCount: number;
}> {
  try {
    const res = await fetch(apiUrl('/api/youtube/status'));
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      return { configured: false, cache: { activeEntries: 0 }, curatedHooksCount: 0 };
    }
    throw err;
  }
}

export async function searchYouTube(params: {
  q?: string;
  language?: string;
  genre?: string;
  mood?: string;
  occasion?: string;
  crowd?: string;
  energy?: string;
  pageToken?: string;
  maxResults?: number;
  signal?: AbortSignal;
}): Promise<YouTubeSearchResponse> {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.language) sp.set('language', params.language);
  if (params.genre) sp.set('genre', params.genre);
  if (params.mood) sp.set('mood', params.mood);
  if (params.occasion) sp.set('occasion', params.occasion);
  if (params.crowd) sp.set('crowd', params.crowd);
  if (params.energy) sp.set('energy', params.energy);
  if (params.pageToken) sp.set('pageToken', params.pageToken);
  if (params.maxResults) sp.set('maxResults', String(params.maxResults));

  try {
    const res = await fetch(apiUrl(`/api/youtube/search?${sp.toString()}`), {
      signal: params.signal,
    });
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      const tracks = await queryFallbackCatalog({
        q: params.q,
        language: params.language,
        genre: params.genre,
        mood: params.mood,
        occasion: params.occasion,
        energy: params.energy,
        maxResults: params.maxResults || 24,
      });
      return {
        ok: true,
        tracks,
        nextPageToken: null,
        prevPageToken: null,
        source: 'starter-catalog',
        apiConfigured: false,
      };
    }
    throw err;
  }
}

const RECENT_YT_IDS_KEY = 'aurabeat_recent_yt_v1';

export function getRecentVideoIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_YT_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberPlayedVideoIds(ids: string[]): void {
  if (typeof window === 'undefined' || !ids.length) return;
  try {
    const existing = getRecentVideoIds().filter((id) => !ids.includes(id));
    const merged = [...existing, ...ids].slice(-120);
    window.localStorage.setItem(RECENT_YT_IDS_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
}

export async function discoverYouTubeSession(
  config: YouTubeSessionConfig,
  options?: { excludeVideoIds?: string[]; pageToken?: string }
): Promise<{
  tracks: YouTubeTrack[];
  estimatedDurationSeconds: number;
  queryUsed: string;
  nextPageToken?: string | null;
}> {
  const recentIds = getRecentVideoIds();
  try {
    const res = await fetch(apiUrl('/api/youtube/discover'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: config.language,
        genre: config.genre,
        mood: config.mood,
        occasion: config.occasion,
        crowd: config.crowd,
        energy: config.energy,
        artists: config.artists || [],
        targetMinutes: config.durationMinutes,
        excludeVideoIds: options?.excludeVideoIds || [],
        recentVideoIds: recentIds,
        pageToken: options?.pageToken || '',
      }),
    });
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      return discoverFallbackSession(config, options?.excludeVideoIds || [], recentIds);
    }
    throw err;
  }
}

export async function fetchTrendingYouTube(
  language: string,
  pageToken = ''
): Promise<{ tracks: YouTubeTrack[]; nextPageToken: string | null; regionCode: string }> {
  const sp = new URLSearchParams({ language });
  if (pageToken) sp.set('pageToken', pageToken);
  try {
    const res = await fetch(apiUrl(`/api/youtube/trending?${sp.toString()}`));
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      const tracks = await queryFallbackCatalog({ language, maxResults: 24 });
      return { tracks, nextPageToken: null, regionCode: language === 'English' ? 'US' : 'IN' };
    }
    throw err;
  }
}

export async function fetchSimilarYouTube(track: YouTubeTrack): Promise<YouTubeSearchResponse> {
  const sp = new URLSearchParams({
    videoId: track.videoId,
    title: track.title,
    artist: track.artist,
    genre: track.genre,
    language: track.language,
  });
  try {
    const res = await fetch(apiUrl(`/api/youtube/similar?${sp.toString()}`));
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      const tracks = await queryFallbackCatalog({
        language: track.language,
        genre: track.genre,
        maxResults: 10,
      });
      return {
        ok: true,
        tracks,
        nextPageToken: null,
        prevPageToken: null,
        source: 'starter-catalog',
        apiConfigured: false,
      };
    }
    throw err;
  }
}

export async function resolveYouTubeInput(
  input: string
): Promise<{ track: YouTubeTrack; apiConfigured?: boolean }> {
  try {
    const res = await fetch(apiUrl('/api/youtube/resolve'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input }),
    });
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      return resolveFallbackYouTubeInput(input);
    }
    throw err;
  }
}

export async function fetchCuratedHooks(): Promise<{
  hooks: Array<{
    videoId: string;
    title: string;
    artist: string;
    language: string;
    genre: string;
    mood: string;
    hookStartSeconds: number;
    hookVerified: boolean;
    updatedAt: string;
  }>;
}> {
  try {
    const res = await fetch(apiUrl('/api/hooks'));
    return await parseResponse(res);
  } catch (err) {
    if (isUnavailableError(err)) {
      return { hooks: [] };
    }
    throw err;
  }
}

export async function saveCuratedHook(
  passcode: string,
  payload: {
    videoId: string;
    hookStartSeconds: number;
    hookEndSeconds?: number;
    hookVerified: boolean;
    title?: string;
    artist?: string;
    language?: string;
    genre?: string;
    mood?: string;
  }
) {
  const res = await fetch(apiUrl('/api/hooks'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-curator-passcode': passcode,
    },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

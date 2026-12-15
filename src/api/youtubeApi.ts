import { YouTubeSessionConfig, YouTubeTrack } from '@/types/music';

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

export async function configureYouTubeKey(apiKey: string): Promise<{ ok: boolean; configured: boolean }> {
  const res = await fetch('/api/youtube/configure', {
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

async function parseResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({
    ok: false,
    code: 'PARSE_ERROR',
    message: 'Invalid server response.',
  }));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.message || `Request failed (${res.status})`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = data.code || 'API_ERROR';
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchYouTubeStatus(): Promise<{
  configured: boolean;
  cache: { activeEntries: number };
  curatedHooksCount: number;
}> {
  const res = await fetch('/api/youtube/status');
  return parseResponse(res);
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

  const res = await fetch(`/api/youtube/search?${sp.toString()}`, {
    signal: params.signal,
  });
  return parseResponse(res);
}

export async function discoverYouTubeSession(
  config: YouTubeSessionConfig
): Promise<{ tracks: YouTubeTrack[]; estimatedDurationSeconds: number; queryUsed: string }> {
  const res = await fetch('/api/youtube/discover', {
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
    }),
  });
  return parseResponse(res);
}

export async function fetchTrendingYouTube(
  language: string,
  pageToken = ''
): Promise<{ tracks: YouTubeTrack[]; nextPageToken: string | null; regionCode: string }> {
  const sp = new URLSearchParams({ language });
  if (pageToken) sp.set('pageToken', pageToken);
  const res = await fetch(`/api/youtube/trending?${sp.toString()}`);
  return parseResponse(res);
}

export async function fetchSimilarYouTube(track: YouTubeTrack): Promise<YouTubeSearchResponse> {
  const sp = new URLSearchParams({
    videoId: track.videoId,
    title: track.title,
    artist: track.artist,
    genre: track.genre,
    language: track.language,
  });
  const res = await fetch(`/api/youtube/similar?${sp.toString()}`);
  return parseResponse(res);
}

export async function resolveYouTubeInput(
  input: string
): Promise<{ track: YouTubeTrack; apiConfigured?: boolean }> {
  const res = await fetch('/api/youtube/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input }),
  });
  return parseResponse(res);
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
  const res = await fetch('/api/hooks');
  return parseResponse(res);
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
  const res = await fetch('/api/hooks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-curator-passcode': passcode,
    },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

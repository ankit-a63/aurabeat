import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOOKS_FILE = path.join(__dirname, 'data', 'curatedHooks.json');
const STARTER_CATALOG_FILE = path.join(__dirname, 'data', 'starterCatalog.json');
const ENV_FILE = path.resolve(__dirname, '..', '.env');

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

const responseCache = new Map();
const inflightRequests = new Map();

const SEARCH_TTL_MS = 15 * 60 * 1000;
const VIDEO_TTL_MS = 60 * 60 * 1000;

const LANGUAGE_REGION_MAP = {
  Hindi: 'IN',
  Punjabi: 'IN',
  Bhojpuri: 'IN',
  Haryanvi: 'IN',
  Tamil: 'IN',
  Telugu: 'IN',
  Marathi: 'IN',
  Gujarati: 'IN',
  Rajasthani: 'IN',
  Kannada: 'IN',
  Malayalam: 'IN',
  English: 'US',
  Spanish: 'ES',
  Korean: 'KR',
  Japanese: 'JP',
};

export function isValidVideoId(id) {
  return typeof id === 'string' && VIDEO_ID_RE.test(id.trim());
}

export function extractVideoId(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (VIDEO_ID_RE.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname === 'youtu.be') {
      const candidate = url.pathname.slice(1).split('/')[0];
      return VIDEO_ID_RE.test(candidate) ? candidate : null;
    }
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && VIDEO_ID_RE.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx !== -1 && parts[embedIdx + 1] && VIDEO_ID_RE.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function parseIsoDuration(iso) {
  if (typeof iso !== 'string') return 0;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

export async function readCuratedHooks() {
  try {
    const raw = await fs.readFile(HOOKS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.hooks === 'object' && parsed.hooks !== null ? parsed.hooks : {};
  } catch {
    return {};
  }
}

export async function readStarterCatalog() {
  try {
    const raw = await fs.readFile(STARTER_CATALOG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.tracks) ? parsed.tracks : [];
  } catch {
    return [];
  }
}

export async function saveCuratedHook(entry) {
  const hooks = await readCuratedHooks();
  const startSec = Math.max(0, Math.floor(Number(entry.hookStartSeconds) || 0));
  const rawEnd = entry.hookEndSeconds !== undefined && entry.hookEndSeconds !== null && entry.hookEndSeconds !== ''
    ? Math.floor(Number(entry.hookEndSeconds))
    : undefined;
  const endSec = rawEnd !== undefined && Number.isFinite(rawEnd) && rawEnd > startSec ? rawEnd : undefined;

  hooks[entry.videoId] = {
    videoId: entry.videoId,
    title: entry.title || '',
    artist: entry.artist || '',
    language: entry.language || '',
    genre: entry.genre || '',
    mood: entry.mood || '',
    hookStartSeconds: startSec,
    hookEndSeconds: endSec,
    hookVerified: Boolean(entry.hookVerified),
    updatedAt: new Date().toISOString(),
  };
  const targetFile = process.env.VERCEL ? '/tmp/curatedHooks.json' : HOOKS_FILE;
  try {
    await fs.mkdir(path.dirname(targetFile), { recursive: true });
    await fs.writeFile(targetFile, JSON.stringify({ hooks }, null, 2), 'utf8');
  } catch {
    // Ignore read-only filesystem errors in serverless environments
  }
  return hooks[entry.videoId];
}

export async function deleteCuratedHook(videoId) {
  const hooks = await readCuratedHooks();
  if (!(videoId in hooks)) return false;
  delete hooks[videoId];
  const targetFile = process.env.VERCEL ? '/tmp/curatedHooks.json' : HOOKS_FILE;
  try {
    await fs.writeFile(targetFile, JSON.stringify({ hooks }, null, 2), 'utf8');
  } catch {
    // Ignore read-only filesystem errors in serverless environments
  }
  return true;
}

function getApiKey() {
  return (process.env.YOUTUBE_API_KEY || '').trim();
}

export function isApiConfigured() {
  return getApiKey().length > 0;
}

async function upsertEnvVar(key, value) {
  let envContent = '';
  try {
    envContent = await fs.readFile(ENV_FILE, 'utf8');
  } catch {
    envContent = '';
  }

  const lineRe = new RegExp(`^${key}=.*$`, 'm');
  if (lineRe.test(envContent)) {
    envContent = envContent.replace(lineRe, `${key}=${value}`);
  } else {
    envContent = `${envContent.trimEnd()}\n${key}=${value}\n`.trimStart();
  }
  await fs.writeFile(ENV_FILE, envContent, 'utf8');
  process.env[key] = value;
}

export async function configureYouTubeApiKey(rawKey) {
  const apiKey = String(rawKey || '').trim();
  if (!apiKey || apiKey.length < 20) {
    const err = new Error('Please provide a valid Google Cloud YouTube Data API v3 key.');
    err.code = 'INVALID_API_KEY';
    err.status = 400;
    throw err;
  }

  // Test the key directly against YouTube Data API v3 before saving
  const testUrl = `${YT_API_BASE}/videos?part=id&id=k4yXQkG2s1E&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(testUrl, { headers: { Accept: 'application/json' } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = json?.error?.errors?.[0]?.reason || '';
    const msg = json?.error?.message || `YouTube rejected the API key (${res.status}).`;
    const err = new Error(msg);
    err.code = reason || 'YOUTUBE_API_REJECTED';
    err.status = 400;
    throw err;
  }

  await upsertEnvVar('YOUTUBE_API_KEY', apiKey);
  responseCache.clear();
  return { configured: true };
}

export async function configureGoogleClientId(rawClientId) {
  const clientId = String(rawClientId || '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .trim();
  if (!/^[0-9]+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
    const err = new Error('Enter a valid Google OAuth Web Client ID ending in .apps.googleusercontent.com');
    err.code = 'INVALID_GOOGLE_CLIENT_ID';
    err.status = 400;
    throw err;
  }
  await upsertEnvVar('GOOGLE_CLIENT_ID', clientId);
  return { configured: true, googleClientId: clientId };
}

export async function verifyGoogleIdToken(credential) {
  const token = String(credential || '').trim();
  const expectedAud = (process.env.GOOGLE_CLIENT_ID || '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .trim();
  if (!expectedAud) {
    const err = new Error('GOOGLE_CLIENT_ID is not configured on the server.');
    err.code = 'GOOGLE_AUTH_UNCONFIGURED';
    err.status = 503;
    throw err;
  }
  if (!token) {
    const err = new Error('Missing Google credential token.');
    err.code = 'MISSING_CREDENTIAL';
    err.status = 400;
    throw err;
  }
  const verifyRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`
  );
  const info = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok || info.aud !== expectedAud) {
    const err = new Error(info.error_description || 'Invalid Google ID token or Client ID mismatch.');
    err.code = 'INVALID_GOOGLE_TOKEN';
    err.status = 401;
    throw err;
  }
  return {
    sub: String(info.sub || ''),
    name: String(info.name || info.email || 'Party Host'),
    email: String(info.email || ''),
    picture: String(info.picture || ''),
  };
}

export async function verifyGoogleAccessToken(accessToken) {
  const token = String(accessToken || '').trim();
  if (!token) {
    const err = new Error('Missing Google access token.');
    err.code = 'MISSING_CREDENTIAL';
    err.status = 400;
    throw err;
  }
  const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const info = await infoRes.json().catch(() => ({}));
  if (!infoRes.ok || !info.sub) {
    const err = new Error('Invalid or expired Google access token.');
    err.code = 'INVALID_GOOGLE_TOKEN';
    err.status = 401;
    throw err;
  }
  return {
    sub: String(info.sub || ''),
    name: String(info.name || info.email || 'Party Host'),
    email: String(info.email || ''),
    picture: String(info.picture || ''),
  };
}

export async function fetchFreeItunesSuggestions({ q = '', language = 'Hindi', genre = 'Bollywood', limit = 10 }) {
  const term = [q, language !== 'All' ? language : '', genre !== 'All' ? genre : '', 'songs']
    .filter(Boolean)
    .join(' ')
    .trim();
  const cacheKey = `itunes-deezer:${term}:${limit}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { suggestions: cached.data, cached: true };
  }
  const country = language === 'English' || language === 'Spanish' ? 'US' : 'IN';
  const count = Math.min(20, Math.max(4, Number(limit) || 10));
  const [itRes, dzRes] = await Promise.allSettled([
    fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=music&limit=${count}`, {
      headers: { Accept: 'application/json' },
    }).then((r) => (r.ok ? r.json() : { results: [] })),
    fetch(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=${Math.min(10, count)}`, {
      headers: { Accept: 'application/json' },
    }).then((r) => (r.ok ? r.json() : { data: [] })),
  ]);

  const seen = new Set();
  const suggestions = [];
  if (itRes.status === 'fulfilled') {
    for (const item of itRes.value?.results || []) {
      const key = `${item.trackName}|${item.artistName}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      suggestions.push({
        trackName: String(item.trackName || ''),
        artistName: String(item.artistName || ''),
        collectionName: String(item.collectionName || ''),
        artwork: String(item.artworkUrl100 || ''),
        durationSeconds: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
        genre: String(item.primaryGenreName || genre),
      });
    }
  }
  if (dzRes.status === 'fulfilled') {
    for (const item of dzRes.value?.data || []) {
      const title = String(item.title_short || item.title || '');
      const artist = String(item.artist?.name || '');
      const key = `${title}|${artist}`.toLowerCase();
      if (!title || seen.has(key)) continue;
      seen.add(key);
      suggestions.push({
        trackName: title,
        artistName: artist,
        collectionName: String(item.album?.title || ''),
        artwork: String(item.album?.cover_medium || ''),
        durationSeconds: Number(item.duration || 0),
        genre,
      });
    }
  }
  responseCache.set(cacheKey, { data: suggestions.slice(0, count), expiresAt: Date.now() + SEARCH_TTL_MS });
  return { suggestions: suggestions.slice(0, count), cached: false };
}

export function getCacheStats() {
  const now = Date.now();
  let active = 0;
  for (const [key, entry] of responseCache.entries()) {
    if (entry.expiresAt > now) active += 1;
    else responseCache.delete(key);
  }
  return { activeEntries: active };
}

async function fetchYouTubeJson(endpoint, params, ttlMs) {
  const apiKey = getApiKey();
  if (!apiKey) {
    const err = new Error('YOUTUBE_API_KEY is not configured on the server.');
    err.code = 'API_KEY_MISSING';
    err.status = 503;
    throw err;
  }

  const searchParams = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      searchParams.set(k, String(v));
    }
  }
  const cacheKey = `${endpoint}?${searchParams.toString()}`;

  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { data: cached.data, cached: true };
  }

  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  searchParams.set('key', apiKey);
  const url = `${YT_API_BASE}/${endpoint}?${searchParams.toString()}`;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const reason = json?.error?.errors?.[0]?.reason || '';
        const message = json?.error?.message || `YouTube API error (${res.status})`;
        const err = new Error(message);
        err.status = res.status;
        if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
          err.code = 'QUOTA_EXCEEDED';
          err.status = 429;
        } else if (reason === 'keyInvalid' || res.status === 400 || res.status === 403) {
          err.code = reason || 'YOUTUBE_API_REJECTED';
        } else {
          err.code = 'UPSTREAM_ERROR';
        }
        throw err;
      }
      responseCache.set(cacheKey, {
        data: json,
        expiresAt: Date.now() + ttlMs,
      });
      return { data: json, cached: false };
    } catch (err) {
      if (err.name === 'AbortError') {
        const timeoutErr = new Error('YouTube Data API request timed out.');
        timeoutErr.code = 'TIMEOUT';
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, promise);
  return promise;
}

function normalizeVideoItem(item, hooks, hints = {}) {
  const videoId = typeof item.id === 'string' ? item.id : item.id?.videoId;
  const snippet = item.snippet || {};
  const thumbs = snippet.thumbnails || {};
  const thumbnail =
    thumbs.high?.url ||
    thumbs.medium?.url ||
    thumbs.default?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const curated = hooks[videoId];
  const durationSeconds = item.contentDetails?.duration
    ? parseIsoDuration(item.contentDetails.duration)
    : undefined;

  const embeddable = item.status?.embeddable !== false;

  return {
    videoId,
    title: snippet.title || curated?.title || 'Untitled Video',
    artist: snippet.channelTitle || curated?.artist || 'YouTube Creator',
    thumbnail,
    language: curated?.language || hints.language || 'Unknown',
    genre: curated?.genre || hints.genre || 'Music',
    mood: curated?.mood || hints.mood || 'Party',
    durationSeconds,
    embeddable,
    hookStartSeconds: curated?.hookVerified ? curated.hookStartSeconds : undefined,
    hookEndSeconds: curated?.hookVerified ? curated.hookEndSeconds : undefined,
    hookVerified: Boolean(curated?.hookVerified),
    publishedAt: snippet.publishedAt,
  };
}

const RECORD_LABEL_STOPWORDS = /(t-series|speed records|sony|zee music|yrf|coke studio|saregama|tips|desi music|wave music|aditya music|vevo|topic|entertainment|record|records|brothers|cafe|it cell|rdc|prg|films|media|studio|hits|production)/i;

export async function getLanguageCatalogCounts() {
  const catalog = await readStarterCatalog();
  const counts = {};
  const rawStyles = {};
  const artistsByLanguage = {};

  for (const item of catalog) {
    const lang = String(item.language || '').trim();
    if (!lang) continue;
    counts[lang] = (counts[lang] || 0) + 1;

    const genre = String(item.genre || '').trim();
    if (genre) {
      if (!rawStyles[lang]) rawStyles[lang] = {};
      rawStyles[lang][genre] = (rawStyles[lang][genre] || 0) + 1;
    }

    if (!artistsByLanguage[lang]) artistsByLanguage[lang] = {};
    for (const part of String(item.artist || '').split(/[,&]/)) {
      const clean = part
        .replace(/feat\.?|ft\.?|official.*|music.*|video.*|\(.*?\)/gi, '')
        .trim();
      if (
        clean.length >= 2 &&
        clean.length <= 32 &&
        !/^\d+$/.test(clean) &&
        !RECORD_LABEL_STOPWORDS.test(clean)
      ) {
        artistsByLanguage[lang][clean] = (artistsByLanguage[lang][clean] || 0) + 1;
      }
    }
  }

  const stylesByLanguage = {};
  for (const [lang, map] of Object.entries(rawStyles)) {
    stylesByLanguage[lang] = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([genreName, count]) => ({
        id: genreName,
        label: genreName.toUpperCase(),
        count,
      }));
  }

  const formattedArtists = {};
  for (const [lang, map] of Object.entries(artistsByLanguage)) {
    formattedArtists[lang] = Object.entries(map)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name)
      .slice(0, 24);
  }
  return { counts, stylesByLanguage, artistsByLanguage: formattedArtists };
}

function queryStarterCatalog(
  catalog,
  hooks,
  { q = '', language = '', genre = '', mood = '', occasion = '', energy = '', artists = [] }
) {
  const searchTerm = q.trim().toLowerCase();
  const selectedLangs = String(language || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'all');
  const artistList = (Array.isArray(artists) ? artists : String(artists || '').split(','))
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);

  const scored = catalog
    .map((item) => {
      let score = 0;
      const haystack = `${item.title} ${item.artist} ${item.language} ${item.genre} ${item.mood}`.toLowerCase();
      if (searchTerm) {
        if (!haystack.includes(searchTerm)) return null;
        score += 10;
      }

      if (selectedLangs.length > 0) {
        const itemLang = String(item.language || '').toLowerCase();
        if (!selectedLangs.includes(itemLang)) {
          return null;
        }
        score += 14;
      } else {
        score += 1;
      }

      if (artistList.length > 0) {
        const artistLower = String(item.artist || '').toLowerCase();
        const titleLower = String(item.title || '').toLowerCase();
        const matchedArtist = artistList.some(
          (a) => artistLower.includes(a) || titleLower.includes(a)
        );
        if (matchedArtist) score += 60;
      }

      if (energy === 'High' && item.energy === 'Low') {
        score -= 2;
      }
      if (energy === 'Low' && item.energy === 'High' && mood !== 'Party' && mood !== 'Dance') {
        score -= 2;
      }

      if (genre && genre.toLowerCase() === 'bhakti') {
        if (String(item.genre || '').toLowerCase() !== 'bhakti') {
          return null;
        }
        score += 10;
      } else if (genre && genre !== 'All' && item.genre.toLowerCase() === genre.toLowerCase()) {
        score += 5;
      }
      if (mood && mood !== 'All' && item.mood.toLowerCase() === mood.toLowerCase()) {
        score += 5;
      }
      if (
        occasion &&
        occasion !== 'All' &&
        Array.isArray(item.occasions) &&
        item.occasions.some((o) => o.toLowerCase() === occasion.toLowerCase())
      ) {
        score += 3;
      }
      if (energy && energy !== 'All' && energy !== 'Progressive' && item.energy === energy) {
        score += 3;
      }
      const curated = hooks[item.videoId];
      return {
        score,
        track: {
          videoId: item.videoId,
          title: item.title,
          artist: item.artist,
          thumbnail: item.thumbnail,
          language: item.language,
          genre: item.genre,
          mood: item.mood,
          durationSeconds: item.durationSeconds,
          embeddable: true,
          hookStartSeconds: curated?.hookVerified ? curated.hookStartSeconds : undefined,
          hookEndSeconds: curated?.hookVerified ? curated.hookEndSeconds : undefined,
          hookVerified: Boolean(curated?.hookVerified),
        },
      };
    })
    .filter((x) => x && x.score > -5);

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.track);
}

export async function searchYouTubeTracks({
  q = '',
  language = '',
  genre = '',
  mood = '',
  occasion = '',
  crowd = '',
  energy = '',
  artists = [],
  pageToken = '',
  maxResults = 12,
}) {
  const hooks = await readCuratedHooks();

  if (!isApiConfigured()) {
    const catalog = await readStarterCatalog();
    const tracks = queryStarterCatalog(catalog, hooks, {
      q,
      language,
      genre,
      mood,
      occasion,
      energy,
      artists,
    });
    return {
      tracks: tracks.slice(0, Math.max(maxResults, 100)),
      nextPageToken: null,
      prevPageToken: null,
      cached: false,
      source: 'starter-catalog',
      apiConfigured: false,
      queryUsed: 'starter-catalog',
    };
  }

  const selectedLangList = String(language || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== 'All');
  const queryParts = [];
  const artistList = (Array.isArray(artists) ? artists : []).filter(Boolean).slice(0, 3);
  if (q.trim()) queryParts.push(q.trim());
  if (selectedLangList.length === 1) queryParts.push(selectedLangList[0]);
  else if (selectedLangList.length > 1) queryParts.push(`(${selectedLangList.slice(0, 3).join(' OR ')})`);

  if (artistList.length > 0) {
    queryParts.push(artistList.length === 1 ? artistList[0] : `(${artistList.join(' OR ')})`);
    if (String(genre || '').toLowerCase() === 'bhakti') queryParts.push('bhakti bhajan');
    else if (!q.trim()) queryParts.push('official songs');
  } else if (String(genre || '').toLowerCase() === 'bhakti') {
    queryParts.push('bhakti bhajan aarti chalisa devi geet');
  } else {
    if (genre && genre !== 'All') queryParts.push(genre);
    if (mood && mood !== 'All') queryParts.push(mood);
    else if (occasion && occasion !== 'All') queryParts.push(occasion);
    if (energy === 'Low') queryParts.push('chill acoustic');
    if (!q.trim()) queryParts.push('songs');
  }

  const combinedQuery = queryParts.join(' ').trim();
  const primaryLang = selectedLangList[0] || language;
  const regionCode = LANGUAGE_REGION_MAP[primaryLang] || undefined;

  const { data: searchData, cached } = await fetchYouTubeJson(
    'search',
    {
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      videoCategoryId: '10',
      maxResults: Math.min(Math.max(Number(maxResults) || 12, 1), 35),
      q: combinedQuery,
      pageToken,
      regionCode,
      safeSearch: 'moderate',
    },
    SEARCH_TTL_MS
  );

  const ids = (searchData.items || [])
    .map((it) => it.id?.videoId)
    .filter((id) => isValidVideoId(id));

  if (ids.length === 0) {
    return {
      tracks: [],
      nextPageToken: searchData.nextPageToken || null,
      prevPageToken: searchData.prevPageToken || null,
      cached,
      source: 'youtube-api',
      apiConfigured: true,
      queryUsed: combinedQuery,
    };
  }

  const { data: videoData } = await fetchYouTubeJson(
    'videos',
    {
      part: 'snippet,contentDetails,status',
      id: ids.join(','),
    },
    VIDEO_TTL_MS
  );

  const embeddableTracks = (videoData.items || [])
    .map((item) => normalizeVideoItem(item, hooks, { language, genre, mood }))
    .filter((t) => t.embeddable);

  // Filter out 10-sec YouTube Shorts (<75s) and long jukeboxes (>15m) when real songs exist
  const fullSongs = embeddableTracks.filter(
    (t) => t.durationSeconds === 0 || (t.durationSeconds >= 75 && t.durationSeconds <= 900)
  );
  const tracks = fullSongs.length > 0 ? fullSongs : embeddableTracks;

  return {
    tracks,
    nextPageToken: searchData.nextPageToken || null,
    prevPageToken: searchData.prevPageToken || null,
    cached,
    source: 'youtube-api',
    apiConfigured: true,
    queryUsed: combinedQuery,
  };
}

export async function getYouTubeVideoById(videoId) {
  if (!isValidVideoId(videoId)) {
    const err = new Error('Invalid YouTube video ID.');
    err.code = 'INVALID_VIDEO_ID';
    err.status = 400;
    throw err;
  }

  const hooks = await readCuratedHooks();
  const { data, cached } = await fetchYouTubeJson(
    'videos',
    {
      part: 'snippet,contentDetails,status',
      id: videoId,
    },
    VIDEO_TTL_MS
  );

  const item = data.items?.[0];
  if (!item) {
    const err = new Error('Video not found or unavailable.');
    err.code = 'VIDEO_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  const track = normalizeVideoItem(item, hooks);
  if (!track.embeddable) {
    const err = new Error('This video has embedding disabled by the uploader.');
    err.code = 'EMBED_DISABLED';
    err.status = 422;
    throw err;
  }

  return { track, cached };
}

export async function getTrendingMusic({ language = 'English', maxResults = 12, pageToken = '' }) {
  const hooks = await readCuratedHooks();

  if (!isApiConfigured()) {
    const catalog = await readStarterCatalog();
    const tracks = queryStarterCatalog(catalog, hooks, { language });
    return {
      tracks: tracks.slice(0, Math.max(maxResults, 80)),
      nextPageToken: null,
      regionCode: LANGUAGE_REGION_MAP[language] || 'IN',
      cached: false,
      source: 'starter-catalog',
      apiConfigured: false,
    };
  }

  const regionCode = LANGUAGE_REGION_MAP[language] || 'IN';

  const { data, cached } = await fetchYouTubeJson(
    'videos',
    {
      part: 'snippet,contentDetails,status',
      chart: 'mostPopular',
      videoCategoryId: '10',
      regionCode,
      maxResults: Math.min(Math.max(Number(maxResults) || 12, 1), 25),
      pageToken,
    },
    SEARCH_TTL_MS
  );

  const tracks = (data.items || [])
    .map((item) => normalizeVideoItem(item, hooks, { language }))
    .filter((t) => t.embeddable);

  return {
    tracks,
    nextPageToken: data.nextPageToken || null,
    regionCode,
    cached,
    source: 'youtube-api',
    apiConfigured: true,
  };
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function discoverSessionQueue({
  language = 'Hindi',
  genre = 'Bollywood',
  mood = 'Party',
  occasion = 'House Party',
  crowd = 'Friends',
  energy = 'High',
  artists = [],
  targetMinutes = 30,
  excludeVideoIds = [],
  recentVideoIds = [],
  pageToken = '',
}) {
  const result = await searchYouTubeTracks({
    q: '',
    language,
    genre,
    mood,
    occasion,
    crowd,
    energy,
    artists,
    pageToken,
    maxResults: 50,
  });

  const hooks = await readCuratedHooks();
  const starterPool = queryStarterCatalog(await readStarterCatalog(), hooks, {
    language,
    genre,
    mood,
    occasion,
    energy,
    artists,
  });

  const guestMatched =
    Array.isArray(artists) && artists.length > 0
      ? shuffleArray(
          starterPool.filter((t) =>
            artists.some(
              (a) =>
                t.artist.toLowerCase().includes(a.toLowerCase()) ||
                t.title.toLowerCase().includes(a.toLowerCase())
            )
          )
        )
      : [];

  const isBhakti = String(genre || '').toLowerCase() === 'bhakti';
  // Shuffle top and secondary pools so every click creates a fresh set while preserving vibe relevance
  const targetGenreLower = String(genre || '').toLowerCase();
  const targetMoodLower = String(mood || '').toLowerCase();
  const combinedRaw = isBhakti
    ? [...starterPool, ...result.tracks]
    : [...result.tracks, ...starterPool];

  const exactVibePool = [];
  const generalVibePool = [];
  for (const t of combinedRaw) {
    const gMatch = targetGenreLower && targetGenreLower !== 'all' && String(t.genre || '').toLowerCase() === targetGenreLower;
    const mMatch = targetMoodLower && targetMoodLower !== 'all' && String(t.mood || '').toLowerCase() === targetMoodLower;
    if (gMatch || mMatch) exactVibePool.push(t);
    else generalVibePool.push(t);
  }

  const mergedPool = [...guestMatched];
  const seen = new Set(guestMatched.map((t) => t.videoId));
  for (const t of [...shuffleArray(exactVibePool), ...shuffleArray(generalVibePool)]) {
    if (!seen.has(t.videoId)) {
      seen.add(t.videoId);
      mergedPool.push(t);
    }
  }

  const excludeSet = new Set(
    (Array.isArray(excludeVideoIds) ? excludeVideoIds : []).map((id) => String(id).trim())
  );
  const recentSet = new Set(
    (Array.isArray(recentVideoIds) ? recentVideoIds : []).map((id) => String(id).trim())
  );

  const notInQueue =
    excludeSet.size > 0
      ? mergedPool.filter((t) => !excludeSet.has(t.videoId))
      : mergedPool;
  const unplayedPool = notInQueue.length > 0 ? notInQueue : mergedPool;

  // Put songs NOT heard recently first; only append recently heard songs at the tail if pool is small
  const brandNewPool = unplayedPool.filter((t) => !recentSet.has(t.videoId));
  const recentlyHeardPool = unplayedPool.filter((t) => recentSet.has(t.videoId));
  const basePool = [...brandNewPool, ...recentlyHeardPool];

  // Balance multiple languages cleanly (e.g. Hindi + Bhojpuri Bhakti alternating)
  const langBuckets = new Map();
  for (const t of basePool) {
    const k = String(t.language || 'Other').toLowerCase();
    if (!langBuckets.has(k)) langBuckets.set(k, []);
    langBuckets.get(k).push(t);
  }
  let candidatePool = basePool;
  if (langBuckets.size > 1) {
    candidatePool = [];
    const queues = Array.from(langBuckets.values());
    let addedAny = true;
    while (addedAny) {
      addedAny = false;
      for (const qList of queues) {
        if (qList.length > 0) {
          candidatePool.push(qList.shift());
          addedAny = true;
        }
      }
    }
  }

  const targetSeconds = Math.max(10, Number(targetMinutes) || 30) * 60;
  const minTracks = 24;
  const selected = [];
  let accumulated = 0;

  for (const track of candidatePool) {
    selected.push(track);
    accumulated += track.durationSeconds && track.durationSeconds > 0 ? track.durationSeconds : 210;
    if (accumulated >= targetSeconds && selected.length >= minTracks) {
      break;
    }
  }

  return {
    tracks: selected,
    estimatedDurationSeconds: accumulated,
    queryUsed: result.queryUsed,
    nextPageToken: result.nextPageToken || null,
    cached: result.cached,
    source: result.source,
    apiConfigured: result.apiConfigured,
  };
}

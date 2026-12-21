import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  configureGoogleClientId,
  configureYouTubeApiKey,
  deleteCuratedHook,
  discoverSessionQueue,
  extractVideoId,
  fetchFreeItunesSuggestions,
  getCacheStats,
  getLanguageCatalogCounts,
  getTrendingMusic,
  getYouTubeVideoById,
  isApiConfigured,
  isValidVideoId,
  readCuratedHooks,
  saveCuratedHook,
  searchYouTubeTracks,
  verifyGoogleAccessToken,
  verifyGoogleIdToken,
} from './youtubeService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;
const CURATOR_PASSCODE = process.env.CURATOR_PASSCODE || 'aurabeat-curator';

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3001',
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'https://aurabeatt.vercel.app',
];

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || ALLOWED_ORIGINS,
  })
);
app.use(express.json({ limit: '256kb' }));

function handleApiError(res, err) {
  const status = err.status || 500;
  res.status(status).json({
    ok: false,
    code: err.code || 'INTERNAL_ERROR',
    message: err.message || 'Unexpected server error.',
  });
}

app.get('/api/health', async (_req, res) => {
  const hooks = await readCuratedHooks();
  res.json({
    ok: true,
    service: 'AURABEAT API',
    youtubeApiConfigured: isApiConfigured(),
    cache: getCacheStats(),
    curatedHooksCount: Object.keys(hooks).length,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/youtube/status', async (_req, res) => {
  const hooks = await readCuratedHooks();
  res.json({
    ok: true,
    configured: isApiConfigured(),
    cache: getCacheStats(),
    curatedHooksCount: Object.keys(hooks).length,
  });
});

app.get('/api/youtube/catalog-counts', async (_req, res) => {
  try {
    const meta = await getLanguageCatalogCounts();
    res.json({ ok: true, ...meta, apiConfigured: isApiConfigured() });
  } catch (err) {
    handleApiError(res, err);
  }
});

function isLocalRequest(req) {
  const remote = req.socket?.remoteAddress || '';
  return remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
}

app.post('/api/youtube/configure', async (req, res) => {
  try {
    if (!isLocalRequest(req)) {
      return res.status(403).json({
        ok: false,
        code: 'LOCAL_ONLY',
        message: 'API key configuration via UI is restricted to localhost.',
      });
    }
    const result = await configureYouTubeApiKey(req.body?.apiKey);
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Google OAuth 2.0 (GIS) Configuration & Token Verification
app.get('/api/auth/config', (_req, res) => {
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .trim();
  const isValidFormat = /^[0-9]+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(googleClientId);
  res.json({
    ok: true,
    configured: isValidFormat,
    googleClientId: isValidFormat ? googleClientId : '',
  });
});

app.post('/api/auth/configure', async (req, res) => {
  try {
    if (!isLocalRequest(req)) {
      return res.status(403).json({
        ok: false,
        code: 'LOCAL_ONLY',
        message: 'Google Client ID configuration via UI is restricted to localhost.',
      });
    }
    const result = await configureGoogleClientId(req.body?.clientId);
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const user = await verifyGoogleIdToken(req.body?.credential);
    res.json({ ok: true, user });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.post('/api/auth/google-token', async (req, res) => {
  try {
    const user = await verifyGoogleAccessToken(req.body?.accessToken);
    res.json({ ok: true, user });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Free, keyless iTunes Search API metadata/chart enrichment
app.get('/api/music/free-suggestions', async (req, res) => {
  try {
    const { q = '', language = 'Hindi', genre = 'Bollywood', limit = '10' } = req.query;
    const result = await fetchFreeItunesSuggestions({
      q: String(q),
      language: String(language),
      genre: String(genre),
      limit: Number(limit),
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.get('/api/youtube/search', async (req, res) => {
  try {
    const {
      q = '',
      language = '',
      genre = '',
      mood = '',
      occasion = '',
      crowd = '',
      energy = '',
      pageToken = '',
      maxResults = '12',
    } = req.query;

    const result = await searchYouTubeTracks({
      q: String(q),
      language: String(language),
      genre: String(genre),
      mood: String(mood),
      occasion: String(occasion),
      crowd: String(crowd),
      energy: String(energy),
      pageToken: String(pageToken),
      maxResults: Number(maxResults),
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.post('/api/youtube/discover', async (req, res) => {
  try {
    const {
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
    } = req.body || {};

    const result = await discoverSessionQueue({
      language: String(language),
      genre: String(genre),
      mood: String(mood),
      occasion: String(occasion),
      crowd: String(crowd),
      energy: String(energy),
      artists: Array.isArray(artists) ? artists.map(String) : [],
      targetMinutes: Number(targetMinutes),
      excludeVideoIds: Array.isArray(excludeVideoIds) ? excludeVideoIds.map(String) : [],
      recentVideoIds: Array.isArray(recentVideoIds) ? recentVideoIds.map(String) : [],
      pageToken: String(pageToken || ''),
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.get('/api/youtube/trending', async (req, res) => {
  try {
    const { language = 'Hindi', maxResults = '12', pageToken = '' } = req.query;
    const result = await getTrendingMusic({
      language: String(language),
      maxResults: Number(maxResults),
      pageToken: String(pageToken),
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.get('/api/youtube/similar', async (req, res) => {
  try {
    const { title = '', artist = '', genre = '', language = '' } = req.query;
    const cleanTitle = String(title)
      .replace(/\(official.*?\)|\[official.*?\]|official music video|lyrics|hd|4k/gi, '')
      .trim();
    const q = isApiConfigured() ? `${cleanTitle} ${String(artist)}`.trim() : '';
    const result = await searchYouTubeTracks({
      q: q || (isApiConfigured() ? String(genre) || 'music' : ''),
      language: String(language),
      genre: String(genre),
      maxResults: 8,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.get('/api/youtube/video/:id', async (req, res) => {
  try {
    const parsedId = extractVideoId(req.params.id);
    if (!parsedId) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_VIDEO_ID',
        message: 'Provide a valid 11-character YouTube video ID or YouTube URL.',
      });
    }
    const result = await getYouTubeVideoById(parsedId);
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err);
  }
});

app.post('/api/youtube/resolve', async (req, res) => {
  try {
    const input = String(req.body?.input || '').trim();
    const parsedId = extractVideoId(input);
    if (!parsedId) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_VIDEO_ID',
        message: 'Could not extract a valid YouTube video ID from that URL or ID.',
      });
    }
    if (isApiConfigured()) {
      const result = await getYouTubeVideoById(parsedId);
      return res.json({ ok: true, ...result });
    }
    const hooks = await readCuratedHooks();
    const curated = hooks[parsedId];
    return res.json({
      ok: true,
      apiConfigured: false,
      track: {
        videoId: parsedId,
        title: curated?.title || `YouTube Video (${parsedId})`,
        artist: curated?.artist || 'Added by URL/ID',
        thumbnail: `https://i.ytimg.com/vi/${parsedId}/hqdefault.jpg`,
        language: curated?.language || 'Unknown',
        genre: curated?.genre || 'Music',
        mood: curated?.mood || 'Party',
        embeddable: true,
        hookStartSeconds: curated?.hookVerified ? curated.hookStartSeconds : undefined,
        hookVerified: Boolean(curated?.hookVerified),
      },
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Curated Hook Timestamps Registry
app.get('/api/hooks', async (_req, res) => {
  const hooks = await readCuratedHooks();
  res.json({ ok: true, hooks: Object.values(hooks) });
});

app.post('/api/hooks', async (req, res) => {
  const passcode = req.headers['x-curator-passcode'];
  if (passcode !== CURATOR_PASSCODE) {
    return res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED_CURATOR',
      message: 'Valid curator passcode required to modify verified hook timestamps.',
    });
  }
  const { videoId, hookStartSeconds, hookEndSeconds, hookVerified, title, artist, language, genre, mood } = req.body || {};
  const cleanId = extractVideoId(String(videoId || ''));
  if (!cleanId || !isValidVideoId(cleanId)) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_VIDEO_ID',
      message: 'A valid YouTube video ID or URL is required.',
    });
  }
  const seconds = Number(hookStartSeconds);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_TIMESTAMP',
      message: 'hookStartSeconds must be between 0 and 7200 seconds.',
    });
  }
  const saved = await saveCuratedHook({
    videoId: cleanId,
    hookStartSeconds: seconds,
    hookEndSeconds,
    hookVerified: Boolean(hookVerified),
    title: typeof title === 'string' ? title.slice(0, 140) : '',
    artist: typeof artist === 'string' ? artist.slice(0, 100) : '',
    language: typeof language === 'string' ? language.slice(0, 40) : '',
    genre: typeof genre === 'string' ? genre.slice(0, 40) : '',
    mood: typeof mood === 'string' ? mood.slice(0, 40) : '',
  });
  res.json({ ok: true, hook: saved });
});

app.delete('/api/hooks/:videoId', async (req, res) => {
  const passcode = req.headers['x-curator-passcode'];
  if (passcode !== CURATOR_PASSCODE) {
    return res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED_CURATOR',
      message: 'Valid curator passcode required.',
    });
  }
  const deleted = await deleteCuratedHook(req.params.videoId);
  res.json({ ok: true, deleted });
});

// Serve production build locally when dist exists
const distDir = path.resolve(__dirname, '..', 'dist');
if (!process.env.VERCEL && fs.existsSync(distDir)) {
  app.use(express.static(distDir, { dotfiles: 'allow' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`[AURABEAT API] listening on http://localhost:${PORT}`);
    console.log(`[AURABEAT API] YouTube Data API v3 configured: ${isApiConfigured() ? 'YES' : 'NO (Starter Catalog active — set YOUTUBE_API_KEY in .env or Settings)'}`);
  });
}

export default app;

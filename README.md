# AURABEAT

**WHERE MUSIC COMES ALIVE.**

AURABEAT is an immersive 3D AI DJ and dual-engine audio mixing platform built for desktop and mobile browsers. It combines mood-driven YouTube music discovery with a client-side Web Audio dual-deck DJ studio inside an interactive Three.js 3D universe.

---

## Dual-Engine Architecture (Strictly Separated)

AURABEAT intentionally isolates streaming playback from studio DSP processing so every feature is technically accurate and policy-compliant:

### Engine A — YouTube AI DJ
- **Discovery:** Server-side Node.js proxy calling **YouTube Data API v3** (`/api/youtube/search`, `/discover`, `/trending`, `/similar`, `/video/:id`) with quota-aware TTL caching, request deduplication, debouncing, and `videoEmbeddable=true` filtering.
- **Playback:** Single visible, unobstructed official **YouTube IFrame Player API** instance.
- **Compliance:** Zero audio extraction, zero EQ/BPM/FFT analysis on YouTube audio, zero overlapping YouTube players, and explicit browser autoplay-block fallback UI.
- **Hook-First Playback:** Uses curator-verified hook timestamps (`server/data/curatedHooks.json`) when available and verified; unverified tracks always start at `0:00`.
- **Visuals:** Runs **Ambient Time-Based 3D Mode** when YouTube is active.

### Engine B — Local DJ Studio
- **Storage:** Client-side IndexedDB vault storing user-uploaded audio blobs (`MP3`, `WAV`, `OGG`, `FLAC`, `AAC`, `M4A`, `WEBM`), playlists, and session history on-device.
- **Audio Engine:** Singleton Web Audio API `AudioContext` routing Deck A & Deck B through independent Trim Gain, 3-Band EQ (`lowshelf`, `peaking`, `highshelf`), sweepable HPF/LPF `BiquadFilterNode`, Echo/Delay (`DelayNode` with safety feedback cap), Equal-Power Crossfader, Master Limiter (`DynamicsCompressorNode`), and `AnalyserNode`.
- **Local Music Intelligence:** Non-blocking client-side DSP estimating waveform peaks, RMS energy, BPM, approximate beat markers, and intro/outro cue suggestions (clearly labeled as estimated and manually editable), plus a deterministic rule-based track compatibility matcher.
- **Visuals:** Drives **Real-Time Audio-Reactive 3D Mode** (bass, mid, treble FFT bands) via the master `AnalyserNode`.

---

## Pages Implemented

1. `/` — Landing Page (3D Turntable hero, scroll camera choreography, dual-engine overview)
2. `/discover` — Discover Music (YouTube Data API v3 search, filters, trending, similar tracks, URL/ID resolver)
3. `/youtube-dj` — YouTube AI DJ (Language/Genre/Mood/Occasion/Crowd/Duration configurator, Start DJ, Live Queue, Curator Hook Editor)
4. `/studio` — Local DJ Studio (Dual Decks A & B, Vinyl Platters, Waveforms, Hot Cues, Beat Loops, BPM Sync, Mixer, Rule-Based Compatibility)
5. `/library` — Music Library (Drag & drop upload, ID3/artwork parsing, search/filters, inline metadata & cue editor)
6. `/playlists` — My Playlists (Create/delete/reorder DJ crates, load directly into Studio)
7. `/visualizer` — 3D Visualizer (5 themes: Neon Stage, Cyber Tunnel, Cosmic Universe, Wave Universe, Minimal Light Room + Fullscreen + WebGL fallback)
8. `/history` — Session History (Recorded sets & JSON export)
9. `/settings` — Audio & Visual Settings (Low/Medium/High quality presets, Reduced Motion, AudioContext diagnostics, YouTube API status, storage management)
10. `/about` — About AURABEAT & Technical Limitations

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
copy .env.example .env
# Edit .env and set YOUTUBE_API_KEY=your_google_cloud_api_key

# 3. Start backend API + Vite frontend concurrently
npm run dev
```

Open `http://localhost:5173`.

---

## Documented Technical Limitations

- **YouTube Audio Isolation:** Per YouTube API Services Terms and cross-origin iframe isolation, EQ, BPM analysis, crossfading, and audio frequency analysis are never applied to YouTube playback.
- **Browser Autoplay Policies:** Initial playback requires user interaction; if a browser pauses automatic transition between YouTube videos, AURABEAT surfaces an explicit Play/Resume action.
- **Headphone Cue Monitoring:** Standard browser audio outputs expose one stereo output by default; Cue Monitor routes a pre-crossfader tap to the active output bus rather than a separate hardware soundcard channel.
- **Estimated DSP Analysis:** Algorithmic BPM and beat markers are estimates and can be manually corrected in the Library editor.

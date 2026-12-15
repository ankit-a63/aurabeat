# AURABEAT — Testing & Verification Checklist

## 1. Engine A — YouTube AI DJ
- [ ] Backend `/api/health` and `/api/youtube/status` return `{ ok: true }`.
- [ ] Without `YOUTUBE_API_KEY`, Discover & YouTube AI DJ show a clear configuration notice (no fake results).
- [ ] With `YOUTUBE_API_KEY`, search returns embeddable tracks (`videoEmbeddable=true`) with debounced queries and `pageToken` pagination.
- [ ] Language (Indian + International), Genre, Mood, Occasion, Crowd, Energy, and Duration presets generate a queue on **START DJ**.
- [ ] Single visible YouTube IFrame Player loads one video at a time with zero overlapping playback.
- [ ] Verified curator hook timestamps seek to `hookStartSeconds`; unverified tracks start at `0:00`.
- [ ] Curator Hook Editor updates `server/data/curatedHooks.json` when valid `CURATOR_PASSCODE` is entered.
- [ ] Auto-advance plays next track on `ENDED` unless **Auto-Next** is paused; autoplay-blocked state displays Play/Resume button.
- [ ] Unavailable/non-embeddable videos (`onError` 100/101/150) show Retry & Skip Track actions.

## 2. Engine B — Local DJ Studio
- [ ] Drag & drop / file picker imports MP3, WAV, OGG, FLAC, AAC, M4A, WEBM into IndexedDB.
- [ ] Invalid files or empty files return clear validation errors.
- [ ] ID3 tags (`title`, `artist`, `genre`, `APIC` artwork) and DSP metrics (`waveformPeaks`, `energy`, estimated `bpm`, `beatMarkers`, `introCueSeconds`, `outroCueSeconds`) populate accurately.
- [ ] Deck A and Deck B load independent local tracks and play simultaneously.
- [ ] Play/Pause, Cue, Set Cue, Stop, Pitch Slider, BPM Sync, 4 Hot Cues, and 1/2/4/8 Beat Loops operate independently.
- [ ] 3-Band EQ (HI/MID/LOW), Sweepable Filter (LPF/HPF), Channel Faders, Gain, Echo/Delay, Fade In/Out, Crossfader, Master Volume, and Master Limiter alter live Web Audio output.
- [ ] Waveform canvas renders real peaks, beat markers, hot cues, loop highlight, and responds to pointer seek/drag.
- [ ] Rule-based Compatible Next Tracks panel ranks tracks deterministically by BPM, energy, genre, and mood.
- [ ] Playlists persist in IndexedDB across reloads and load sets into Studio.

## 3. 3D Universe & Responsive Layout
- [ ] Landing page 3D turntable animates smoothly with mouse parallax & scroll depth.
- [ ] 3D Visualizer switches across all 5 themes (`NEON STAGE`, `CYBER TUNNEL`, `COSMIC UNIVERSE`, `WAVE UNIVERSE`, `MINIMAL LIGHT ROOM`).
- [ ] Visualizer runs **Real-Time Audio-Reactive** mode for Local Studio and **Ambient Time-Based** mode for YouTube AI DJ.
- [ ] Quality presets (`low`, `medium`, `high`), Reduced Motion, Mobile Power Mode, Fullscreen, and WebGL 2D fallback operate without console errors.
- [ ] No horizontal overflow across `360px`, `375px`, `390px`, `430px`, `768px`, `1024px`, `1440px`, `1920px` (portrait and landscape).

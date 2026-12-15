# AURABEAT — Setup & Google Cloud YouTube API Guide

## 1. Prerequisites
- **Node.js 20+** (verified on Node v24.19.0)
- Modern Chromium, Edge, Firefox, or Safari browser with Web Audio API support (WebGL optional — 2D Canvas fallback included)

---

## 2. Google Cloud YouTube Data API v3 Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project (e.g., `aurabeat-music-discovery`).
3. Navigate to **APIs & Services → Library**, search for **YouTube Data API v3**, and click **Enable**.
4. Navigate to **APIs & Services → Credentials → Create Credentials → API key**.
5. Click **Edit API key** to apply security restrictions:
   - **API restrictions:** Select **Restrict key** and choose **YouTube Data API v3** only.
   - **Application restrictions (recommended):** Restrict by IP address for your backend server, or HTTP referrer if deploying behind a fixed origin. Never expose an unrestricted key in frontend source code.
6. Copy `.env.example` to `.env` in `E:\Aurabeat`:
   ```env
   YOUTUBE_API_KEY=YOUR_ACTUAL_KEY_HERE
   PORT=3001
   CURATOR_PASSCODE=aurabeat-curator
   CORS_ORIGIN=http://localhost:5173
   ```
7. Never commit `.env` to version control (already listed in `.gitignore`).

---

## 3. Running Locally (Windows PowerShell)

If PowerShell blocks `npm.ps1`, use `npm.cmd`:

```powershell
cd E:\Aurabeat
npm.cmd install
npm.cmd run dev
```

- Frontend Vite Dev Server: `http://localhost:5173`
- Backend Express API: `http://localhost:3001`

### Production Build & Single-Server Start

```powershell
cd E:\Aurabeat
npm.cmd run build
npm.cmd start
```

When `dist/` exists, Express serves both `/api/*` and the production SPA bundle on `http://localhost:3001`.

---

## 4. Hardware Optimization Notes (Intel Core i5-8250U / 8GB RAM)

- Default 3D quality preset is **Medium** on desktop and **Low** on mobile viewports (`< 768px`).
- All 3D scenes pause rendering when tabs are hidden (`document.hidden`) or scrolled off-screen (`IntersectionObserver`).
- Local Studio streams audio from IndexedDB `Blob` URLs rather than retaining full uncompressed PCM `AudioBuffer`s in RAM after initial analysis.

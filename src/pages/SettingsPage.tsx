import React, { useEffect, useState } from 'react';
import {
  Cpu,
  HardDrive,
  RefreshCw,
  Settings,
  Shield,
  Sliders,
  Trash2,
  Youtube,
} from 'lucide-react';
import { configureYouTubeKey, fetchYouTubeStatus } from '@/api/youtubeApi';
import { localDjEngine } from '@/audio/localDjEngine';
import { getStorageUsage } from '@/db/aurabeatDb';
import { GUEST_LIMIT_SECONDS, useAuthStore } from '@/store/useAuthStore';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useYouTubeStore } from '@/store/useYouTubeStore';
import { QualityPreset } from '@/types/music';
import { formatBytes, formatTime } from '@/utils/format';

export const SettingsPage: React.FC = () => {
  const {
    qualityPreset,
    reducedMotion,
    cameraAutoOrbit,
    mobileQualityMode,
    masterLimiterEnabled,
    setQualityPreset,
    setReducedMotion,
    setCameraAutoOrbit,
    setMobileQualityMode,
    setMasterLimiterEnabled,
  } = useSettingsStore();

  const { tracks, playlists, clearAllData } = useLocalLibraryStore();
  const { curatorPasscode, setCuratorPasscode } = useYouTubeStore();
  const {
    user,
    guestSecondsUsed,
    authConfigured,
    configureGoogleClientId,
    openAuthGate,
    signOut,
  } = useAuthStore();

  const [storageStats, setStorageStats] = useState<{ usageBytes: number; quotaBytes: number } | null>(null);
  const [ytStatus, setYtStatus] = useState<{
    configured: boolean;
    cache: { activeEntries: number };
    curatedHooksCount: number;
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [ytKeyInput, setYtKeyInput] = useState('');
  const [ytKeyStatus, setYtKeyStatus] = useState<string | null>(null);
  const [savingYtKey, setSavingYtKey] = useState(false);
  const [gClientInput, setGClientInput] = useState('');
  const [gClientMsg, setGClientMsg] = useState<string | null>(null);

  const diag = localDjEngine.getDiagnostics();

  const refreshStats = async () => {
    const est = await getStorageUsage();
    setStorageStats(est);
    fetchYouTubeStatus()
      .then((s) => setYtStatus(s))
      .catch(() => setYtStatus(null));
  };

  useEffect(() => {
    refreshStats();
  }, []);

  const handleToggleLimiter = (next: boolean) => {
    setMasterLimiterEnabled(next);
    localDjEngine.setMasterLimiter(next);
  };

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1c1e26] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            SYSTEM &amp; API CONFIGURATION
          </div>
          <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
            SETTINGS
          </h1>
        </div>
        <button
          type="button"
          onClick={refreshStats}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2d3a] bg-[#0a0b10] px-4 py-2 font-condensed text-xs font-bold text-slate-200 hover:border-[#c8ff00]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          REFRESH
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 3D Graphics & Performance */}
        <section className="ab-panel space-y-4 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 font-condensed text-xl font-extrabold text-white">
            <Cpu className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
            3D RENDERING &amp; PERFORMANCE
          </h2>

          <div>
            <span className="block text-xs text-slate-400">Graphics Quality Preset</span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as QualityPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQualityPreset(preset)}
                  className={`ab-pill !py-2 !text-xs ${
                    qualityPreset === preset ? 'ab-pill-active' : ''
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[#1c1e26] pt-3">
            <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
              <span>Reduced Motion (Static 3D)</span>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="h-4 w-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
              <span>Mobile Power Saver Mode</span>
              <input
                type="checkbox"
                checked={mobileQualityMode}
                onChange={(e) => setMobileQualityMode(e.target.checked)}
                className="h-4 w-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
              <span>3D Camera Auto-Orbit</span>
              <input
                type="checkbox"
                checked={cameraAutoOrbit}
                onChange={(e) => setCameraAutoOrbit(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
          </div>
        </section>

        {/* Local Web Audio Engine */}
        <section className="ab-panel space-y-4 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 font-condensed text-xl font-extrabold text-white">
            <Sliders className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
            ENGINE B • LOCAL WEB AUDIO
          </h2>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#1f222d] bg-black p-3 text-xs">
            <div>
              <div className="text-slate-400">AudioContext State</div>
              <div className="mt-0.5 font-mono-tech font-semibold text-white">
                {diag.contextState}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Sample Rate</div>
              <div className="mt-0.5 font-mono-tech font-semibold text-[#d4ff33]">
                {diag.sampleRate ? `${diag.sampleRate} Hz` : 'Initialized on Play'}
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[#1f222d] bg-black p-3 text-sm text-slate-200">
            <span className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
              Master Output Clipping Limiter
            </span>
            <input
              type="checkbox"
              checked={masterLimiterEnabled}
              onChange={(e) => handleToggleLimiter(e.target.checked)}
              className="h-4 w-4"
            />
          </label>
        </section>

        {/* YouTube API & Curator */}
        <section className="ab-panel space-y-4 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 font-condensed text-xl font-extrabold text-white">
            <Youtube className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
            ENGINE A • YOUTUBE API &amp; CURATOR
          </h2>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1f222d] bg-black p-3 text-center text-xs">
            <div>
              <div className="text-slate-400">API Key</div>
              <div className="mt-0.5 font-semibold text-white">
                {ytStatus?.configured ? 'Configured' : 'Starter Mode'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Cached Queries</div>
              <div className="mt-0.5 font-mono-tech text-[#d4ff33]">
                {ytStatus?.cache.activeEntries ?? 0}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Curated Hooks</div>
              <div className="mt-0.5 font-mono-tech text-violet-300">
                {ytStatus?.curatedHooksCount ?? 0}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="settings-yt-key" className="block text-xs text-slate-400">
              YouTube Data API v3 Key (saved locally to .env)
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="settings-yt-key"
                type="password"
                value={ytKeyInput}
                onChange={(e) => setYtKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="min-w-0 flex-1 rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={savingYtKey || !ytKeyInput.trim()}
                onClick={async () => {
                  setSavingYtKey(true);
                  setYtKeyStatus(null);
                  try {
                    await configureYouTubeKey(ytKeyInput.trim());
                    setYtKeyInput('');
                    setYtKeyStatus('Connected & saved to .env!');
                    refreshStats();
                  } catch (err) {
                    setYtKeyStatus(err instanceof Error ? err.message : 'Invalid key.');
                  } finally {
                    setSavingYtKey(false);
                  }
                }}
                className="rounded-xl bg-[#c8ff00] px-4 py-2 font-condensed text-sm font-extrabold text-[#070707] hover:bg-[#d4ff33] disabled:opacity-50"
              >
                {savingYtKey ? 'TESTING...' : 'SAVE KEY'}
              </button>
            </div>
            {ytKeyStatus && <p className="mt-1 text-xs text-[#d4ff33]">{ytKeyStatus}</p>}
          </div>

          <div>
            <label htmlFor="settings-curator" className="block text-xs text-slate-400">
              Saved Curator Passcode (optional)
            </label>
            <input
              id="settings-curator"
              type="password"
              value={curatorPasscode}
              onChange={(e) => setCuratorPasscode(e.target.value)}
              placeholder="Default local dev: aurabeat-curator"
              className="mt-1 w-full rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Google Sign-In ({authConfigured ? 'Configured' : 'Optional'}) ·{' '}
                {user
                  ? `Signed in: ${user.name}`
                  : `Free Guest Left: ${formatTime(Math.max(0, GUEST_LIMIT_SECONDS - guestSecondsUsed))}`}
              </span>
              {user ? (
                <button
                  type="button"
                  onClick={signOut}
                  className="font-condensed text-xs text-[#c8ff00] hover:underline"
                >
                  SIGN OUT
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openAuthGate}
                  className="font-condensed text-xs text-[#c8ff00] hover:underline"
                >
                  SIGN IN
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Google OAuth Web Client ID"
                value={gClientInput}
                onChange={(e) => setGClientInput(e.target.value)}
                placeholder="Paste free GOOGLE_CLIENT_ID (.apps.googleusercontent.com)"
                className="min-w-0 flex-1 rounded-xl border border-[#272a36] bg-black px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={!gClientInput.trim()}
                onClick={async () => {
                  setGClientMsg(null);
                  try {
                    await configureGoogleClientId(gClientInput);
                    setGClientInput('');
                    setGClientMsg('Google Client ID saved to .env!');
                  } catch (err) {
                    setGClientMsg(err instanceof Error ? err.message : 'Invalid Client ID.');
                  }
                }}
                className="rounded-xl border border-[#c8ff00]/60 px-3.5 py-2 font-condensed text-xs text-[#c8ff00] hover:bg-[#c8ff00]/10 disabled:opacity-40"
              >
                SAVE ID
              </button>
            </div>
            {gClientMsg && <p className="text-xs text-[#c8ff00]">{gClientMsg}</p>}
          </div>
        </section>

        {/* IndexedDB Storage */}
        <section className="ab-panel space-y-4 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 font-condensed text-xl font-extrabold text-white">
            <HardDrive className="h-4 w-4 text-amber-400" aria-hidden="true" />
            LOCAL INDEXEDDB STORAGE
          </h2>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#1f222d] bg-black p-3 text-xs">
            <div>
              <div className="text-slate-400">Stored Items</div>
              <div className="mt-0.5 font-semibold text-white">
                {tracks.length} tracks • {playlists.length} playlists
              </div>
            </div>
            <div>
              <div className="text-slate-400">Browser Quota Usage</div>
              <div className="mt-0.5 font-mono-tech text-amber-300">
                {storageStats
                  ? `${formatBytes(storageStats.usageBytes)} / ${formatBytes(storageStats.quotaBytes)}`
                  : 'Unavailable'}
              </div>
            </div>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2 font-condensed text-sm font-bold text-rose-200 hover:bg-rose-900/40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              CLEAR LOCAL AUDIO &amp; HISTORY
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/40 p-3 text-xs text-rose-100">
              <span>Delete all uploaded local tracks, playlists, and session history?</span>
              <button
                type="button"
                onClick={async () => {
                  await clearAllData();
                  setConfirmClear(false);
                  refreshStats();
                }}
                className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-slate-600 px-3 py-1 text-slate-200"
              >
                Cancel
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

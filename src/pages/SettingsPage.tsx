import React from 'react';
import { Cpu, Settings, Shield, Sliders } from 'lucide-react';
import { localDjEngine } from '@/audio/localDjEngine';
import { useSettingsStore } from '@/store/useSettingsStore';
import { QualityPreset } from '@/types/music';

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

  const diag = localDjEngine.getDiagnostics();

  const handleToggleLimiter = (next: boolean) => {
    setMasterLimiterEnabled(next);
    localDjEngine.setMasterLimiter(next);
  };

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 px-4 py-6 sm:px-6">
      <div className="border-b border-[#1c1e26] pb-4">
        <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          GRAPHICS &amp; AUDIO PREFERENCES
        </div>
        <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
          SETTINGS
        </h1>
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
      </div>
    </div>
  );
};

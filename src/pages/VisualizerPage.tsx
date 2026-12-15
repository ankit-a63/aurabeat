import React, { Suspense, lazy, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  Minimize2,
  Radio,
  Sparkles,
} from 'lucide-react';
import { VISUALIZER_THEMES } from '@/constants/catalog';
import { useSettingsStore } from '@/store/useSettingsStore';
import { QualityPreset } from '@/types/music';

const VisualizerStageScene = lazy(() =>
  import('@/three/VisualizerStageScene').then((m) => ({ default: m.VisualizerStageScene }))
);

export const VisualizerPage: React.FC = () => {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const {
    visualizerTheme,
    visualIntensity,
    qualityPreset,
    reducedMotion,
    cameraAutoOrbit,
    mobileQualityMode,
    activeEngine,
    activeEnginePlaying,
    setVisualizerTheme,
    setVisualIntensity,
    setQualityPreset,
    setReducedMotion,
    setCameraAutoOrbit,
    setMobileQualityMode,
  } = useSettingsStore();

  const toggleFullscreen = async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen may be blocked in embedded previews
    }
  };

  const isLocalReactive = activeEngine === 'local' && activeEnginePlaying;

  return (
    <div className="mx-auto max-w-[1380px] space-y-5 px-4 py-5 sm:px-6">
      {/* Minimal Condensed Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1c1e26] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-condensed text-xs font-bold tracking-wider text-[#c8ff00]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            3D VISUALIZER UNIVERSE
          </div>
          <h1 className="mt-0.5 font-condensed text-4xl font-extrabold text-white sm:text-5xl">
            3D DJ STAGE
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-condensed text-xs font-bold tracking-wider ${
              isLocalReactive
                ? 'border-[#c8ff00]/60 bg-[#c8ff00]/10 text-[#d4ff33]'
                : 'border-[#272a36] bg-[#0a0b10] text-slate-300'
            }`}
          >
            <Radio className="h-3.5 w-3.5 animate-pulse text-[#c8ff00]" aria-hidden="true" />
            {isLocalReactive
              ? 'LOCAL AUDIO FFT REACTIVE'
              : 'AMBIENT TIME-BASED (YOUTUBE AUDIO NOT ANALYZED)'}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#2a2d3a] bg-[#0a0b10] px-4 py-1.5 font-condensed text-xs font-bold text-white transition hover:border-[#c8ff00]"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> EXIT FULLSCREEN
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> FULLSCREEN
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3D Canvas Stage */}
      <div
        ref={stageContainerRef}
        className="relative h-[54dvh] min-h-[320px] w-full overflow-hidden rounded-2xl border border-[#22242e] bg-black lg:h-[62dvh]"
      >
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center font-condensed text-lg font-bold text-slate-500">
              LOADING 3D STAGE...
            </div>
          }
        >
          <VisualizerStageScene />
        </Suspense>
      </div>

      {/* Theme Selector + Hardware Tuning */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="ab-panel rounded-2xl p-4 lg:col-span-7">
          <h2 className="mb-3 font-condensed text-sm font-bold tracking-wider text-slate-400">
            SELECT 3D WORLD
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {VISUALIZER_THEMES.map((theme) => {
              const active = visualizerTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setVisualizerTheme(theme.id)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    active
                      ? 'border-[#c8ff00] bg-[#c8ff00]/15'
                      : 'border-[#23252e] bg-black hover:border-[#3d4152]'
                  }`}
                >
                  <div
                    className="mb-2 h-1 w-8 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />
                  <div className="font-condensed text-lg font-extrabold text-white">
                    {theme.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{theme.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="ab-panel space-y-4 rounded-2xl p-4 lg:col-span-5">
          <h2 className="font-condensed text-sm font-bold tracking-wider text-slate-400">
            STAGE &amp; HARDWARE TUNING
          </h2>

          <div>
            <div className="flex justify-between text-xs text-slate-300">
              <label htmlFor="vis-intensity" className="font-condensed text-sm font-bold">
                VISUAL INTENSITY
              </label>
              <span className="font-mono-tech text-[#c8ff00]">{Math.round(visualIntensity * 100)}%</span>
            </div>
            <input
              id="vis-intensity"
              type="range"
              min={0.2}
              max={1.6}
              step={0.05}
              value={visualIntensity}
              onChange={(e) => setVisualIntensity(Number(e.target.value))}
              className="ab-slider mt-1.5 w-full"
            />
          </div>

          <div>
            <span className="block font-condensed text-sm font-bold text-slate-300">
              GRAPHICS PRESET
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as QualityPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQualityPreset(preset)}
                  className={`ab-pill !py-1.5 !text-xs ${
                    qualityPreset === preset ? 'ab-pill-active' : ''
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCameraAutoOrbit(!cameraAutoOrbit)}
              aria-pressed={cameraAutoOrbit}
              className={`ab-pill !px-3 !py-1.5 !text-xs ${
                cameraAutoOrbit ? 'ab-pill-active' : ''
              }`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              AUTO-ORBIT: {cameraAutoOrbit ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setReducedMotion(!reducedMotion)}
              aria-pressed={reducedMotion}
              className={`ab-pill !px-3 !py-1.5 !text-xs ${
                reducedMotion ? 'ab-pill-active' : ''
              }`}
            >
              REDUCED MOTION: {reducedMotion ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setMobileQualityMode(!mobileQualityMode)}
              aria-pressed={mobileQualityMode}
              className={`ab-pill !px-3 !py-1.5 !text-xs ${
                mobileQualityMode ? 'ab-pill-active' : ''
              }`}
            >
              MOBILE ECO: {mobileQualityMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

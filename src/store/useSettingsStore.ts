import { create } from 'zustand';
import { EngineType, QualityPreset, VisualizerTheme } from '@/types/music';

interface SettingsState {
  visualizerTheme: VisualizerTheme;
  visualIntensity: number;
  qualityPreset: QualityPreset;
  reducedMotion: boolean;
  cameraAutoOrbit: boolean;
  mobileQualityMode: boolean;
  masterLimiterEnabled: boolean;
  activeEngine: EngineType | null;
  activeEnginePlaying: boolean;

  setVisualizerTheme: (theme: VisualizerTheme) => void;
  setVisualIntensity: (val: number) => void;
  setQualityPreset: (preset: QualityPreset) => void;
  setReducedMotion: (val: boolean) => void;
  setCameraAutoOrbit: (val: boolean) => void;
  setMobileQualityMode: (val: boolean) => void;
  setMasterLimiterEnabled: (val: boolean) => void;
  setEngineActivity: (engine: EngineType | null, playing: boolean) => void;
}

const STORAGE_KEY = 'aurabeat-settings-v1';

function loadInitialSettings() {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 768;

  const defaults = {
    visualizerTheme: 'neon-stage' as VisualizerTheme,
    visualIntensity: 1,
    qualityPreset: (isSmallScreen ? 'low' : 'medium') as QualityPreset,
    reducedMotion: Boolean(prefersReduced),
    cameraAutoOrbit: true,
    mobileQualityMode: isSmallScreen,
    masterLimiterEnabled: true,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function persistSettings(state: SettingsState) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        visualizerTheme: state.visualizerTheme,
        visualIntensity: state.visualIntensity,
        qualityPreset: state.qualityPreset,
        reducedMotion: state.reducedMotion,
        cameraAutoOrbit: state.cameraAutoOrbit,
        mobileQualityMode: state.mobileQualityMode,
        masterLimiterEnabled: state.masterLimiterEnabled,
      })
    );
  } catch {
    // Ignore storage quota issues for small settings
  }
}

const initial = loadInitialSettings();

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...initial,
  activeEngine: null,
  activeEnginePlaying: false,

  setVisualizerTheme: (visualizerTheme) => {
    set({ visualizerTheme });
    persistSettings(get());
  },
  setVisualIntensity: (visualIntensity) => {
    set({ visualIntensity: Math.max(0.2, Math.min(1.6, visualIntensity)) });
    persistSettings(get());
  },
  setQualityPreset: (qualityPreset) => {
    set({ qualityPreset });
    persistSettings(get());
  },
  setReducedMotion: (reducedMotion) => {
    set({ reducedMotion });
    persistSettings(get());
  },
  setCameraAutoOrbit: (cameraAutoOrbit) => {
    set({ cameraAutoOrbit });
    persistSettings(get());
  },
  setMobileQualityMode: (mobileQualityMode) => {
    set({ mobileQualityMode });
    persistSettings(get());
  },
  setMasterLimiterEnabled: (masterLimiterEnabled) => {
    set({ masterLimiterEnabled });
    persistSettings(get());
  },
  setEngineActivity: (activeEngine, activeEnginePlaying) => {
    set({ activeEngine, activeEnginePlaying });
  },
}));

export type EngineType = 'youtube' | 'local';

export type VisualizerTheme =
  | 'neon-stage'
  | 'cyber-tunnel'
  | 'cosmic-universe'
  | 'wave-universe'
  | 'minimal-light-room';

export type QualityPreset = 'low' | 'medium' | 'high';

export type EnergyLevel = 'Low' | 'Medium' | 'High' | 'Progressive';

export interface YouTubeTrack {
  videoId: string;
  title: string;
  artist: string;
  thumbnail: string;
  language: string;
  genre: string;
  mood: string;
  durationSeconds?: number;
  embeddable?: boolean;
  hookStartSeconds?: number;
  hookEndSeconds?: number;
  hookVerified: boolean;
  publishedAt?: string;
}

export interface YouTubeSessionConfig {
  language: string;
  genre: string;
  mood: string;
  occasion: string;
  crowd: string;
  energy: EnergyLevel;
  durationMinutes: number;
  artists?: string[];
}

export interface HotCue {
  id: number; // 0..3
  timeSeconds: number | null;
  label: string;
  color: string;
}

export interface LocalTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  fileName: string;
  fileSize: number;
  mimeType: string;
  artworkDataUrl?: string;
  genre: string;
  mood: string;
  energy: number; // 0-100 estimated
  bpm: number | null;
  bpmEstimated: boolean;
  beatMarkers: number[]; // timestamps in seconds (estimated)
  waveformPeaks: number[]; // normalized 0..1 array (~240 bins)
  introCueSeconds: number | null;
  outroCueSeconds: number | null;
  hotCues: HotCue[];
  favorite: boolean;
  playCount: number;
  lastPlayedAt?: string;
  addedAt: string;
  hasStoredBlob: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionHistoryItem {
  id: string;
  engine: EngineType;
  startedAt: string;
  endedAt?: string;
  label: string;
  configSummary: string;
  tracks: {
    id: string;
    title: string;
    artist: string;
    playedAt: string;
  }[];
}

export type FilterMode = 'off' | 'lowpass' | 'highpass';

export interface DeckState {
  deckId: 'A' | 'B';
  trackId: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number; // 0.85 .. 1.15
  volume: number; // 0 .. 1
  gain: number; // 0.5 .. 1.5
  eqBass: number; // -12 .. +12 dB
  eqMid: number; // -12 .. +12 dB
  eqTreble: number; // -12 .. +12 dB
  filterValue: number; // -1 (LPF) .. 0 (OFF) .. +1 (HPF)
  cueSeconds: number;
  cueMonitor: boolean;
  loopEnabled: boolean;
  loopStart: number | null;
  loopEnd: number | null;
  echoWet: number; // 0 .. 0.65
  echoFeedback: number; // 0 .. 0.65
  error: string | null;
}

export interface FrequencyBands {
  bass: number;   // 0..1
  mid: number;    // 0..1
  treble: number; // 0..1
  overall: number;// 0..1
  bins: Uint8Array | null;
}

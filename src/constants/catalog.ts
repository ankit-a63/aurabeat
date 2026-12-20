import { EnergyLevel, VisualizerTheme } from '@/types/music';

export const INDIAN_LANGUAGES = [
  'Hindi',
  'Punjabi',
  'Bhojpuri',
  'Haryanvi',
  'Tamil',
  'Telugu',
  'Marathi',
  'Gujarati',
  'Rajasthani',
  'Kannada',
  'Malayalam',
] as const;

export const INTERNATIONAL_LANGUAGES = [
  'English',
  'Spanish',
  'Korean',
  'Japanese',
  'Other',
] as const;

export const ALL_LANGUAGES = [...INDIAN_LANGUAGES, ...INTERNATIONAL_LANGUAGES] as const;

export const GENRES = [
  'Bollywood',
  'Bhakti',
  'Pop',
  'Hip-Hop',
  'EDM',
  'House',
  'Techno',
  'Retro',
  'Romantic',
  'Dance',
  'Wedding',
  'Folk',
  'Lo-fi',
  'Workout',
] as const;

export const MOODS = [
  'Party',
  'Chill',
  'Romantic',
  'Dance',
  'Energetic',
  'Emotional',
  'Relaxed',
  'Celebration',
] as const;

export const OCCASIONS = [
  'House Party',
  'Birthday',
  'Wedding',
  'College Party',
  'Road Trip',
  'Night Drive',
  'Festival',
  'Friends Gathering',
  'Workout',
] as const;

export const CROWD_TYPES = [
  'Solo',
  'Couple',
  'Small Group',
  'Friends',
  'Family',
  'Large Party',
] as const;

export const ENERGY_LEVELS: EnergyLevel[] = ['Low', 'Medium', 'High', 'Progressive'];

export const DURATION_PRESETS = [15, 30, 45, 60] as const;

export const VISUALIZER_THEMES: {
  id: VisualizerTheme;
  name: string;
  subtitle: string;
  accent: string;
}[] = [
  {
    id: 'neon-stage',
    name: 'NEON STAGE',
    subtitle: 'Virtual DJ Booth & Laser Beams',
    accent: '#c8ff00',
  },
  {
    id: 'cyber-tunnel',
    name: 'CYBER TUNNEL',
    subtitle: 'Hyperspace Geometric Rings',
    accent: '#c8ff00',
  },
  {
    id: 'cosmic-universe',
    name: 'COSMIC UNIVERSE',
    subtitle: 'Orbital Energy Core & Starfield',
    accent: '#3b82f6',
  },
  {
    id: 'wave-universe',
    name: 'WAVE UNIVERSE',
    subtitle: '3D Reactive Particle Terrain',
    accent: '#8b5cf6',
  },
  {
    id: 'minimal-light-room',
    name: 'MINIMAL LIGHT ROOM',
    subtitle: 'Architectural Monoliths & Beams',
    accent: '#f59e0b',
  },
];

export const HOT_CUE_COLORS = ['#c8ff00', '#8b5cf6', '#f59e0b', '#3b82f6'] as const;

export const SUPPORTED_AUDIO_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.ogg',
  '.flac',
  '.aac',
  '.m4a',
  '.webm',
] as const;

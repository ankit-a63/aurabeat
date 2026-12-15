import { LocalTrack } from '@/types/music';

export function formatTime(seconds: number | undefined | null): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function createId(prefix = 'ab'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (idx !== -1 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Rule-based compatibility score (0..100) between a reference local track and a candidate track.
 * Evaluates BPM proximity (including half/double time), energy alignment, genre, and mood.
 * Explicitly deterministic and rule-based — never labeled as AI.
 */
export function computeTrackCompatibility(
  reference: LocalTrack,
  candidate: LocalTrack
): { score: number; reasons: string[] } {
  if (reference.id === candidate.id) return { score: 0, reasons: [] };

  let score = 40;
  const reasons: string[] = [];

  if (reference.bpm && candidate.bpm) {
    const ratio = candidate.bpm / reference.bpm;
    const directDiff = Math.abs(reference.bpm - candidate.bpm);
    const halfDoubleDiff = Math.min(
      Math.abs(reference.bpm - candidate.bpm * 2),
      Math.abs(reference.bpm * 2 - candidate.bpm)
    );

    if (directDiff <= 4) {
      score += 32;
      reasons.push(`BPM lock (${candidate.bpm})`);
    } else if (directDiff <= 10) {
      score += 22;
      reasons.push(`Close BPM (${candidate.bpm})`);
    } else if (halfDoubleDiff <= 6 || (ratio >= 0.92 && ratio <= 1.08)) {
      score += 18;
      reasons.push('Harmonic tempo ratio');
    } else {
      score -= Math.min(18, Math.floor(directDiff / 3));
    }
  }

  const energyDelta = Math.abs(reference.energy - candidate.energy);
  if (energyDelta <= 12) {
    score += 14;
    reasons.push('Matched energy');
  } else if (energyDelta <= 25) {
    score += 7;
  }

  if (reference.genre && candidate.genre && reference.genre.toLowerCase() === candidate.genre.toLowerCase()) {
    score += 8;
    reasons.push(`Same genre (${candidate.genre})`);
  }

  if (reference.mood && candidate.mood && reference.mood.toLowerCase() === candidate.mood.toLowerCase()) {
    score += 6;
    reasons.push(`Same mood (${candidate.mood})`);
  }

  return {
    score: Math.max(5, Math.min(99, Math.round(score))),
    reasons,
  };
}

/**
 * Deterministic, track-varied DJ Set Mix Cut length (around basePreset seconds)
 * when a track has no curator-verified hookEndSeconds.
 * Starts from 0:00 cleanly without inventing hook start timestamps.
 */
export function getTrackMixOutSeconds(
  track: { videoId: string; durationSeconds?: number; hookVerified?: boolean; hookEndSeconds?: number },
  basePreset: number
): number {
  const dur = track.durationSeconds && track.durationSeconds > 30 ? track.durationSeconds : 210;
  if (track.hookVerified && typeof track.hookEndSeconds === 'number') {
    return track.hookEndSeconds;
  }
  let hash = 0;
  for (let i = 0; i < track.videoId.length; i += 1) {
    hash = (hash * 31 + track.videoId.charCodeAt(i)) % 997;
  }
  // Spread mix cut durations cleanly across 34s..112s scaled by preset & duration
  // so every track feels dynamically paced instead of cutting at the exact same timestamp.
  const baseAnchor = basePreset >= 60 ? basePreset : basePreset + 20;
  const spread = (hash % 68) - 24; // -24s .. +43s -> ~41s .. 108s when basePreset=45
  const durationNudge = Math.round((Math.min(360, dur) - 180) * 0.08);
  const target = Math.max(34, Math.min(115, baseAnchor + spread + durationNudge));
  return Math.min(dur - 12, target);
}

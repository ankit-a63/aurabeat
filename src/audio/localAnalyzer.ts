export interface LocalAnalysisResult {
  durationSeconds: number;
  waveformPeaks: number[];
  bpm: number | null;
  bpmEstimated: boolean;
  beatMarkers: number[];
  energy: number; // 0..100
  introCueSeconds: number | null;
  outroCueSeconds: number | null;
  suggestedMood: string;
}

const WAVEFORM_BINS = 220;

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function analyzeAudioBlob(blob: Blob): Promise<LocalAnalysisResult> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const tempCtx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await tempCtx.decodeAudioData(arrayBuffer);

    const durationSeconds = audioBuffer.duration;
    const sampleRate = audioBuffer.sampleRate;
    const channelData = audioBuffer.getChannelData(0);
    const totalSamples = channelData.length;

    // 1. Waveform peak extraction + RMS energy in chunks to avoid blocking UI
    const peaks = new Array<number>(WAVEFORM_BINS).fill(0);
    const samplesPerBin = Math.max(1, Math.floor(totalSamples / WAVEFORM_BINS));
    let sumSquares = 0;
    let sampledCount = 0;
    const stride = Math.max(1, Math.floor(samplesPerBin / 180));

    for (let bin = 0; bin < WAVEFORM_BINS; bin++) {
      const start = bin * samplesPerBin;
      const end = Math.min(totalSamples, start + samplesPerBin);
      let maxVal = 0;
      for (let i = start; i < end; i += stride) {
        const v = Math.abs(channelData[i]);
        if (v > maxVal) maxVal = v;
        sumSquares += v * v;
        sampledCount++;
      }
      peaks[bin] = Math.min(1, Number(maxVal.toFixed(3)));
      if (bin % 45 === 0) await yieldToMain();
    }

    const rms = sampledCount > 0 ? Math.sqrt(sumSquares / sampledCount) : 0.15;
    const energy = Math.max(8, Math.min(98, Math.round(rms * 280)));

    // 2. Intro & Outro cue suggestions from energy curve
    const peakMax = Math.max(...peaks, 0.01);
    const threshold = peakMax * 0.28;
    let introCueSeconds: number | null = 0;
    for (let i = 0; i < peaks.length; i++) {
      if (peaks[i] >= threshold) {
        introCueSeconds = Number(((i / peaks.length) * durationSeconds).toFixed(1));
        break;
      }
    }

    let outroCueSeconds: number | null = Math.max(0, Number((durationSeconds - 12).toFixed(1)));
    for (let i = peaks.length - 1; i >= 0; i--) {
      if (peaks[i] >= threshold) {
        outroCueSeconds = Number(
          Math.max(0, Math.min(durationSeconds - 2, (i / peaks.length) * durationSeconds)).toFixed(1)
        );
        break;
      }
    }

    // 3. Approximate BPM estimation via onset envelope autocorrelation (windowed 45s snippet)
    const bpmResult = await estimateBpmFromBuffer(channelData, sampleRate, durationSeconds);

    const suggestedMood =
      energy >= 72
        ? 'Energetic'
        : energy >= 52
          ? 'Dance'
          : energy >= 34
            ? 'Chill'
            : 'Relaxed';

    return {
      durationSeconds,
      waveformPeaks: peaks,
      bpm: bpmResult.bpm,
      bpmEstimated: bpmResult.bpm !== null,
      beatMarkers: bpmResult.beatMarkers,
      energy,
      introCueSeconds,
      outroCueSeconds,
      suggestedMood,
    };
  } finally {
    await tempCtx.close().catch(() => {});
  }
}

async function estimateBpmFromBuffer(
  samples: Float32Array,
  sampleRate: number,
  durationSeconds: number
): Promise<{ bpm: number | null; beatMarkers: number[] }> {
  if (durationSeconds < 8) {
    return { bpm: null, beatMarkers: [] };
  }

  // Analyze up to 40 seconds from ~20% into the track (skips quiet intros)
  const startSec = Math.min(durationSeconds * 0.2, Math.max(0, durationSeconds - 40));
  const analysisSec = Math.min(40, durationSeconds - startSec);
  const startSample = Math.floor(startSec * sampleRate);
  const endSample = Math.min(samples.length, startSample + Math.floor(analysisSec * sampleRate));

  const frameSize = Math.floor(sampleRate * 0.02); // 20ms frames => 50 Hz envelope
  const frameCount = Math.floor((endSample - startSample) / frameSize);
  if (frameCount < 100) return { bpm: null, beatMarkers: [] };

  const energies = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const base = startSample + f * frameSize;
    let acc = 0;
    for (let i = 0; i < frameSize; i += 4) {
      const v = samples[base + i];
      acc += v * v;
    }
    energies[f] = Math.sqrt(acc / (frameSize / 4));
  }

  await yieldToMain();

  // Spectral flux / positive onset differences
  const onsets = new Float32Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const diff = energies[f] - energies[f - 1];
    onsets[f] = diff > 0 ? diff : 0;
  }

  // Autocorrelation over BPM 70..175 (50 Hz frame rate -> lag in frames)
  const framesPerSec = sampleRate / frameSize;
  let bestBpm = 120;
  let bestScore = -1;

  for (let bpm = 72; bpm <= 174; bpm++) {
    const lag = Math.round((60 / bpm) * framesPerSec);
    let corr = 0;
    for (let i = 0; i < frameCount - lag; i++) {
      corr += onsets[i] * onsets[i + lag];
    }
    if (corr > bestScore) {
      bestScore = corr;
      bestBpm = bpm;
    }
  }

  if (bestScore <= 0) {
    return { bpm: null, beatMarkers: [] };
  }

  // Normalize obvious half/double-time outliers into common DJ range 85..160
  let normalizedBpm = bestBpm;
  if (normalizedBpm < 82) normalizedBpm *= 2;
  if (normalizedBpm > 165) normalizedBpm = Math.round(normalizedBpm / 2);

  // Generate approximate beat markers across duration (up to 400 beats)
  const beatInterval = 60 / normalizedBpm;
  const beatMarkers: number[] = [];
  for (let t = 0; t < durationSeconds && beatMarkers.length < 400; t += beatInterval) {
    beatMarkers.push(Number(t.toFixed(2)));
  }

  return { bpm: Math.round(normalizedBpm), beatMarkers };
}

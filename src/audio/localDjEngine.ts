import { FrequencyBands } from '@/types/music';

/**
 * ENGINE B — LOCAL DJ STUDIO AUDIO ENGINE
 * Pure Web Audio API dual-deck graph for user-uploaded local files only.
 * Strictly isolated from YouTube IFrame playback.
 */

export type DeckId = 'A' | 'B';

interface DeckGraph {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  trimGain: GainNode;
  lowEq: BiquadFilterNode;
  midEq: BiquadFilterNode;
  highEq: BiquadFilterNode;
  sweepFilter: BiquadFilterNode;
  dryGain: GainNode;
  delayNode: DelayNode;
  delayFeedback: GainNode;
  wetGain: GainNode;
  channelGain: GainNode;
  crossfadeGain: GainNode;
  cueMonitorGain: GainNode;
  objectUrl: string | null;
}

class LocalDjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private frequencyBins: Uint8Array<ArrayBuffer> | null = null;
  private decks: Record<DeckId, DeckGraph | null> = { A: null, B: null };
  private crossfader = 0; // -1 (A) .. 0 (center) .. +1 (B)
  private masterVolume = 0.85;
  private limiterEnabled = true;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'playback' });
      this.ctx.addEventListener('statechange', () => {
        if (
          this.ctx?.state === 'suspended' &&
          (!this.decks.A?.audio.paused || !this.decks.B?.audio.paused)
        ) {
          this.ctx.resume().catch(() => {});
        }
      });

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -2.5;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      this.frequencyBins = new Uint8Array(this.analyser.frequencyBinCount);

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureDeck(deckId: DeckId): DeckGraph {
    const existing = this.decks[deckId];
    if (existing) return existing;

    const ctx = this.ensureContext();
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.preservesPitch = true;

    const source = ctx.createMediaElementSource(audio);
    const trimGain = ctx.createGain();
    trimGain.gain.value = 1;

    const lowEq = ctx.createBiquadFilter();
    lowEq.type = 'lowshelf';
    lowEq.frequency.value = 250;
    lowEq.gain.value = 0;

    const midEq = ctx.createBiquadFilter();
    midEq.type = 'peaking';
    midEq.frequency.value = 1000;
    midEq.Q.value = 1.0;
    midEq.gain.value = 0;

    const highEq = ctx.createBiquadFilter();
    highEq.type = 'highshelf';
    highEq.frequency.value = 4000;
    highEq.gain.value = 0;

    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'allpass';
    sweepFilter.frequency.value = 1000;
    sweepFilter.Q.value = 1.2;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;

    const delayNode = ctx.createDelay(2.0);
    delayNode.delayTime.value = 0.375;

    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.32;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0;

    const channelGain = ctx.createGain();
    channelGain.gain.value = 0.85;

    const crossfadeGain = ctx.createGain();
    crossfadeGain.gain.value = this.computeCrossfadeGain(deckId);

    const cueMonitorGain = ctx.createGain();
    cueMonitorGain.gain.value = 0;

    // Routing: source -> trim -> low -> mid -> high -> sweepFilter -> (dry + delay) -> channel -> crossfade -> master
    source.connect(trimGain);
    trimGain.connect(lowEq);
    lowEq.connect(midEq);
    midEq.connect(highEq);
    highEq.connect(sweepFilter);

    sweepFilter.connect(dryGain);
    dryGain.connect(channelGain);

    sweepFilter.connect(delayNode);
    delayNode.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayNode.connect(wetGain);
    wetGain.connect(channelGain);

    channelGain.connect(crossfadeGain);
    crossfadeGain.connect(this.masterGain!);

    // Cue monitor pre-crossfader tap (routes to master when enabled in single-output browsers)
    channelGain.connect(cueMonitorGain);
    cueMonitorGain.connect(this.masterGain!);

    const graph: DeckGraph = {
      audio,
      source,
      trimGain,
      lowEq,
      midEq,
      highEq,
      sweepFilter,
      dryGain,
      delayNode,
      delayFeedback,
      wetGain,
      channelGain,
      crossfadeGain,
      cueMonitorGain,
      objectUrl: null,
    };

    this.decks[deckId] = graph;
    return graph;
  }

  private computeCrossfadeGain(deckId: DeckId): number {
    // Equal-power crossfade curve (-1 = full A, +1 = full B)
    const t = (this.crossfader + 1) * 0.5; // 0..1
    return deckId === 'A' ? Math.cos(t * Math.PI * 0.5) : Math.sin(t * Math.PI * 0.5);
  }

  public async loadBlob(deckId: DeckId, blob: Blob): Promise<number> {
    const deck = this.ensureDeck(deckId);
    deck.audio.pause();
    if (deck.objectUrl) {
      URL.revokeObjectURL(deck.objectUrl);
      deck.objectUrl = null;
    }

    const url = URL.createObjectURL(blob);
    deck.objectUrl = url;
    deck.audio.src = url;
    deck.audio.load();

    return new Promise<number>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve(Number.isFinite(deck.audio.duration) ? deck.audio.duration : 0);
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not load audio file into deck.'));
      };
      const cleanup = () => {
        deck.audio.removeEventListener('loadedmetadata', onLoaded);
        deck.audio.removeEventListener('error', onError);
      };
      deck.audio.addEventListener('loadedmetadata', onLoaded);
      deck.audio.addEventListener('error', onError);
    });
  }

  public unloadDeck(deckId: DeckId) {
    const deck = this.decks[deckId];
    if (!deck) return;
    deck.audio.pause();
    deck.audio.removeAttribute('src');
    deck.audio.load();
    if (deck.objectUrl) {
      URL.revokeObjectURL(deck.objectUrl);
      deck.objectUrl = null;
    }
  }

  public async play(deckId: DeckId): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const deck = this.ensureDeck(deckId);
    await deck.audio.play();
  }

  public pause(deckId: DeckId) {
    const deck = this.decks[deckId];
    if (deck) deck.audio.pause();
  }

  public seek(deckId: DeckId, seconds: number) {
    const deck = this.decks[deckId];
    if (!deck || !Number.isFinite(deck.audio.duration)) return;
    deck.audio.currentTime = Math.max(0, Math.min(deck.audio.duration, seconds));
  }

  public getCurrentTime(deckId: DeckId): number {
    return this.decks[deckId]?.audio.currentTime ?? 0;
  }

  public getDuration(deckId: DeckId): number {
    const d = this.decks[deckId]?.audio.duration ?? 0;
    return Number.isFinite(d) ? d : 0;
  }

  public isEnded(deckId: DeckId): boolean {
    return Boolean(this.decks[deckId]?.audio.ended);
  }

  public setPlaybackRate(deckId: DeckId, rate: number) {
    const deck = this.ensureDeck(deckId);
    deck.audio.playbackRate = Math.max(0.75, Math.min(1.25, rate));
  }

  public setChannelVolume(deckId: DeckId, vol: number) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    deck.channelGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), ctx.currentTime, 0.015);
  }

  public setGain(deckId: DeckId, gain: number) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    deck.trimGain.gain.setTargetAtTime(Math.max(0, Math.min(1.6, gain)), ctx.currentTime, 0.015);
  }

  public setEq(deckId: DeckId, band: 'low' | 'mid' | 'high', db: number) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    const clamped = Math.max(-18, Math.min(12, db));
    const node = band === 'low' ? deck.lowEq : band === 'mid' ? deck.midEq : deck.highEq;
    node.gain.setTargetAtTime(clamped, ctx.currentTime, 0.02);
  }

  /**
   * Sweepable filter: -1.0 = deep low-pass, 0 = bypass (allpass), +1.0 = steep high-pass
   */
  public setFilter(deckId: DeckId, value: number) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    const v = Math.max(-1, Math.min(1, value));
    if (Math.abs(v) < 0.04) {
      deck.sweepFilter.type = 'allpass';
      deck.sweepFilter.Q.setTargetAtTime(1, ctx.currentTime, 0.02);
    } else if (v < 0) {
      deck.sweepFilter.type = 'lowpass';
      const norm = 1 + v; // 0..1
      const freq = 180 * Math.pow(100, norm); // 180 Hz .. 18000 Hz
      deck.sweepFilter.frequency.setTargetAtTime(freq, ctx.currentTime, 0.02);
      deck.sweepFilter.Q.setTargetAtTime(1.8 + Math.abs(v) * 3.5, ctx.currentTime, 0.02);
    } else {
      deck.sweepFilter.type = 'highpass';
      const freq = 40 * Math.pow(200, v); // 40 Hz .. 8000 Hz
      deck.sweepFilter.frequency.setTargetAtTime(freq, ctx.currentTime, 0.02);
      deck.sweepFilter.Q.setTargetAtTime(1.8 + v * 3.5, ctx.currentTime, 0.02);
    }
  }

  public setEcho(deckId: DeckId, wet: number, feedback: number, delayTimeSec = 0.375) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    deck.wetGain.gain.setTargetAtTime(Math.max(0, Math.min(0.65, wet)), ctx.currentTime, 0.02);
    // Safety cap <= 0.68 to prevent runaway self-oscillation clipping
    deck.delayFeedback.gain.setTargetAtTime(
      Math.max(0, Math.min(0.68, feedback)),
      ctx.currentTime,
      0.02
    );
    deck.delayNode.delayTime.setTargetAtTime(
      Math.max(0.05, Math.min(1.5, delayTimeSec)),
      ctx.currentTime,
      0.02
    );
  }

  public triggerFade(deckId: DeckId, direction: 'in' | 'out', targetVolume: number, durationSec = 2.0) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    deck.channelGain.gain.cancelScheduledValues(now);
    deck.channelGain.gain.setValueAtTime(deck.channelGain.gain.value, now);
    if (direction === 'in') {
      deck.channelGain.gain.linearRampToValueAtTime(Math.max(0, Math.min(1, targetVolume)), now + durationSec);
    } else {
      deck.channelGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);
    }
  }

  public setCueMonitor(deckId: DeckId, enabled: boolean) {
    const deck = this.ensureDeck(deckId);
    const ctx = this.ensureContext();
    deck.cueMonitorGain.gain.setTargetAtTime(enabled ? 0.55 : 0, ctx.currentTime, 0.02);
  }

  public setCrossfader(val: number) {
    this.crossfader = Math.max(-1, Math.min(1, val));
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.decks.A) {
      this.decks.A.crossfadeGain.gain.setTargetAtTime(
        this.computeCrossfadeGain('A'),
        ctx.currentTime,
        0.015
      );
    }
    if (this.decks.B) {
      this.decks.B.crossfadeGain.gain.setTargetAtTime(
        this.computeCrossfadeGain('B'),
        ctx.currentTime,
        0.015
      );
    }
  }

  public setMasterVolume(val: number) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setMasterLimiter(enabled: boolean) {
    this.limiterEnabled = enabled;
    if (!this.limiter || !this.ctx) return;
    // Bypass gently by raising threshold to 0 and ratio to 1 when disabled
    this.limiter.threshold.setTargetAtTime(enabled ? -2.5 : 0, this.ctx.currentTime, 0.02);
    this.limiter.ratio.setTargetAtTime(enabled ? 12 : 1, this.ctx.currentTime, 0.02);
  }

  public getFrequencyBands(): FrequencyBands {
    if (!this.analyser || !this.frequencyBins) {
      return { bass: 0, mid: 0, treble: 0, overall: 0, bins: null };
    }
    this.analyser.getByteFrequencyData(this.frequencyBins);
    const bins = this.frequencyBins;
    const len = bins.length;
    if (len === 0) return { bass: 0, mid: 0, treble: 0, overall: 0, bins: null };

    // fftSize 256 -> 128 bins (~172 Hz per bin at 44.1kHz)
    let bassSum = 0;
    const bassEnd = Math.min(len, 4);
    for (let i = 0; i < bassEnd; i++) bassSum += bins[i];

    let midSum = 0;
    const midEnd = Math.min(len, 24);
    for (let i = bassEnd; i < midEnd; i++) midSum += bins[i];

    let trebleSum = 0;
    const trebleEnd = Math.min(len, 68);
    for (let i = midEnd; i < trebleEnd; i++) trebleSum += bins[i];

    const bass = bassSum / (Math.max(1, bassEnd) * 255);
    const mid = midSum / (Math.max(1, midEnd - bassEnd) * 255);
    const treble = trebleSum / (Math.max(1, trebleEnd - midEnd) * 255);
    const overall = bass * 0.45 + mid * 0.35 + treble * 0.2;

    return { bass, mid, treble, overall, bins };
  }

  public getDiagnostics() {
    return {
      contextState: this.ctx?.state ?? 'uninitialized',
      sampleRate: this.ctx?.sampleRate ?? null,
      baseLatency: this.ctx?.baseLatency ?? null,
      limiterEnabled: this.limiterEnabled,
    };
  }
}

export const localDjEngine = new LocalDjAudioEngine();

import React, { useEffect, useRef } from 'react';
import { HotCue } from '@/types/music';

interface WaveformDisplayProps {
  peaks: number[];
  duration: number;
  currentTime: number;
  beatMarkers?: number[];
  hotCues?: HotCue[];
  loopStart?: number | null;
  loopEnd?: number | null;
  loopEnabled?: boolean;
  cueSeconds?: number;
  accentColor: string;
  onSeek: (seconds: number) => void;
}

export const WaveformDisplay: React.FC<WaveformDisplayProps> = ({
  peaks,
  duration,
  currentTime,
  beatMarkers = [],
  hotCues = [],
  loopStart,
  loopEnd,
  loopEnabled,
  cueSeconds = 0,
  accentColor,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, width, height);

    // Subtle background
    ctx.fillStyle = '#070811';
    ctx.fillRect(0, 0, width, height);

    // Center line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Loop region highlight
    if (
      duration > 0 &&
      loopStart !== null &&
      loopStart !== undefined &&
      loopEnd !== null &&
      loopEnd !== undefined &&
      loopEnd > loopStart
    ) {
      const lx1 = (loopStart / duration) * width;
      const lx2 = (loopEnd / duration) * width;
      ctx.fillStyle = loopEnabled ? 'rgba(6, 182, 212, 0.22)' : 'rgba(148, 163, 184, 0.12)';
      ctx.fillRect(lx1, 0, Math.max(2, lx2 - lx1), height);
    }

    // Approximate beat markers
    if (duration > 0 && beatMarkers.length > 0) {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.08)';
      ctx.lineWidth = 1;
      const step = beatMarkers.length > 160 ? 2 : 1;
      for (let i = 0; i < beatMarkers.length; i += step) {
        const bx = (beatMarkers[i] / duration) * width;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx, height);
        ctx.stroke();
      }
    }

    // Waveform bars
    const count = peaks.length;
    if (count > 0) {
      const barStep = width / count;
      const barWidth = Math.max(1.2, barStep * 0.72);
      const progressRatio = duration > 0 ? currentTime / duration : 0;

      for (let i = 0; i < count; i++) {
        const ratio = i / count;
        const amp = Math.max(0.06, peaks[i]);
        const barHeight = amp * (height * 0.82);
        const x = i * barStep;
        const y = (height - barHeight) / 2;

        ctx.fillStyle = ratio <= progressRatio ? accentColor : 'rgba(148, 163, 184, 0.34)';
        ctx.fillRect(x, y, barWidth, barHeight);
      }
    }

    // Main cue marker
    if (duration > 0 && cueSeconds > 0) {
      const cx = (cueSeconds / duration) * width;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
    }

    // Hot cue markers
    if (duration > 0) {
      hotCues.forEach((cue) => {
        if (cue.timeSeconds === null) return;
        const hx = (cue.timeSeconds / duration) * width;
        ctx.strokeStyle = cue.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hx, 0);
        ctx.lineTo(hx, height);
        ctx.stroke();

        ctx.fillStyle = cue.color;
        ctx.fillRect(hx - 3, 0, 7, 7);
      });
    }

    // Playhead
    if (duration > 0) {
      const px = Math.max(1, Math.min(width - 1, (currentTime / duration) * width));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
    }
  }, [peaks, duration, currentTime, beatMarkers, hotCues, loopStart, loopEnd, loopEnabled, cueSeconds, accentColor]);

  const seekAtClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(ratio * duration);
  };

  return (
    <canvas
      ref={canvasRef}
      role="slider"
      aria-label="Track waveform seek bar"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration || 0)}
      aria-valuenow={Math.round(currentTime || 0)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (duration <= 0) return;
        if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 5));
        if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 5));
      }}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekAtClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) seekAtClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      className="h-20 w-full cursor-pointer rounded-xl border border-slate-800/90 touch-none sm:h-24"
    />
  );
};

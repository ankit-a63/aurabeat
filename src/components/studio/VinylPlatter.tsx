import React, { useEffect, useRef } from 'react';
import { Disc3 } from 'lucide-react';

interface VinylPlatterProps {
  isPlaying: boolean;
  playbackRate: number;
  artworkUrl?: string;
  deckLabel: 'A' | 'B';
  accentClass: string;
}

export const VinylPlatter: React.FC<VinylPlatterProps> = ({
  isPlaying,
  playbackRate,
  artworkUrl,
  deckLabel,
  accentClass,
}) => {
  const discRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef(0);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      // 33.3 RPM = 200 deg/sec
      angleRef.current = (angleRef.current + dt * 200 * playbackRate) % 360;
      if (discRef.current) {
        discRef.current.style.transform = `rotate(${angleRef.current}deg)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate]);

  return (
    <div className="relative mx-auto flex h-32 w-32 shrink-0 items-center justify-center rounded-full border border-slate-700/80 bg-[#080911] p-1.5 shadow-[inset_0_0_24px_rgba(0,0,0,0.85)] sm:h-36 sm:w-36">
      {/* Outer Strobe Ring */}
      <div
        className={`absolute inset-1 rounded-full border-2 border-dashed ${
          isPlaying ? 'opacity-80' : 'opacity-25'
        } ${accentClass}`}
      />

      {/* Rotating Vinyl Disc */}
      <div
        ref={discRef}
        className="relative flex h-full w-full items-center justify-center rounded-full bg-[radial-gradient(circle,#1e2235_0%,#0b0c14_48%,#131624_70%,#07080e_100%)] shadow-lg will-change-transform"
      >
        {/* Grooves */}
        <div className="absolute inset-3 rounded-full border border-white/10" />
        <div className="absolute inset-6 rounded-full border border-white/10" />

        {/* Center Label */}
        <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-slate-700 bg-slate-900">
          {artworkUrl ? (
            <img src={artworkUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <Disc3 className="h-6 w-6 text-slate-400" aria-hidden="true" />
          )}
          <span className="absolute h-2.5 w-2.5 rounded-full border border-slate-400 bg-[#06060b]" />
        </div>

        {/* Visual Rotation Marker */}
        <span className="absolute top-2.5 h-2 w-1 rounded-full bg-cyan-400" />
      </div>

      <span className="absolute -bottom-1 rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-slate-200">
        DECK {deckLabel}
      </span>
    </div>
  );
};

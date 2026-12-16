import React from 'react';
import { CheckCircle2, ExternalLink, Info, ShieldAlert, Sliders, User, Youtube } from 'lucide-react';

const PORTFOLIO_URL = (
  import.meta.env.VITE_PORTFOLIO_URL || 'https://ankixportfolio.vercel.app/'
).trim();

export const AboutPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-[920px] space-y-6 px-6 py-8">
      <div className="border-b border-white/10 pb-5">
        <div className="inline-flex items-center gap-1.5 font-condensed text-xs tracking-wider text-[#c8ff00]">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          ARCHITECTURE, PRIVACY &amp; COMPLIANCE
        </div>
        <h1 className="mt-1 font-display text-5xl text-white uppercase sm:text-6xl">
          ABOUT AURABEAT
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/65">
          AURABEAT (&ldquo;Where Music Comes Alive&rdquo;) pairs an automatic streaming party DJ
          with a client-side Web Audio dual-deck DJ studio inside an interactive 3D stage—keeping
          both audio engines strictly separated.
        </p>
      </div>

      {/* Developer Attribution Card */}
      <section
        id="developer"
        className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#c8ff00]/45 bg-[#070707] p-6 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#c8ff00] text-[#070707]">
            <User className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="font-condensed text-xs tracking-wider text-[#c8ff00]">
              CREATOR &amp; DEVELOPER
            </div>
            <h2 className="font-display text-3xl text-white uppercase">
              DEVELOPED BY ANKIT SINGH
            </h2>
            <p className="mt-1 text-xs text-white/60">
              Full-stack architecture, Three.js interactive visuals, Web Audio dual-deck studio,
              and NAUX-inspired party experience.
            </p>
          </div>
        </div>

        {PORTFOLIO_URL ? (
          <a
            href={PORTFOLIO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-[#c8ff00] px-6 py-3 font-display text-xl text-[#070707] hover:brightness-110"
          >
            VISIT PORTFOLIO <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : (
          <div className="shrink-0 rounded-xl border border-white/15 px-4 py-2 text-xs text-white/65">
            Set <code className="text-[#c8ff00]">VITE_PORTFOLIO_URL=</code> in{' '}
            <code className="text-white">.env</code> to link your portfolio directly.
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="ab-panel rounded-2xl p-5">
          <h2 className="flex items-center gap-2 font-display text-2xl text-white">
            <Youtube className="h-5 w-5 text-[#c8ff00]" aria-hidden="true" />
            ENGINE A: YOUTUBE AI DJ
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-white/75">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#c8ff00]" aria-hidden="true" />
              Uses official YouTube Data API v3 on the Node.js backend + free keyless iTunes trending suggestions.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#c8ff00]" aria-hidden="true" />
              Uses a single visible, unobstructed official YouTube IFrame Player instance with zero overlapping playback.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#c8ff00]" aria-hidden="true" />
              Plays full songs by default (with optional DJ Mix Cut toggle) or curator-verified IN/OUT hook windows.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#c8ff00]" aria-hidden="true" />
              100% free &amp; unlimited playback with no mandatory login wall; YouTube audio is never analyzed.
            </li>
          </ul>
        </section>

        <section className="ab-panel rounded-2xl p-5">
          <h2 className="flex items-center gap-2 font-display text-2xl text-white">
            <Sliders className="h-5 w-5 text-violet-400" aria-hidden="true" />
            ENGINE B: LOCAL DJ STUDIO
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-white/75">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" aria-hidden="true" />
              Processes only user-uploaded local files stored privately on-device in IndexedDB (always free, no login).
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" aria-hidden="true" />
              Dual-deck Web Audio DSP graph: Gain, 3-band EQ, sweepable HPF/LPF, Echo/Delay, equal-power crossfader, and Master Limiter.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" aria-hidden="true" />
              Client-side DSP estimates waveform peaks, RMS energy, BPM, beat markers, and intro/outro cues.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" aria-hidden="true" />
              Master AnalyserNode drives real-time bass, mid, and treble frequency reactivity in the 3D Stage.
            </li>
          </ul>
        </section>
      </div>

      <section className="ab-panel rounded-2xl border-amber-500/30 p-5">
        <h2 className="flex items-center gap-2 font-display text-xl text-amber-200">
          <ShieldAlert className="h-5 w-5 text-amber-400" aria-hidden="true" />
          DOCUMENTED TECHNICAL LIMITATIONS
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-white/70">
          <li>
            <strong>YouTube Audio Restrictions:</strong> Per YouTube API Services Terms and cross-origin iframe isolation, AURABEAT never applies EQ, BPM detection, crossfading, or audio frequency analysis to YouTube playback.
          </li>
          <li>
            <strong>Browser Autoplay Policy:</strong> Initial playback requires real user interaction; if a browser blocks automatic progression between YouTube tracks, AURABEAT surfaces an explicit Play/Resume button.
          </li>
          <li>
            <strong>Headphone Cue Routing:</strong> Standard browser audio output exposes one stereo destination by default; Cue Monitor taps the pre-crossfader deck signal into the active bus rather than splitting to a separate soundcard output.
          </li>
          <li>
            <strong>Estimated DSP Metrics:</strong> Client-side BPM and beat-marker values are algorithmic estimates; manual editing is provided in the Local Library metadata editor.
          </li>
        </ul>
      </section>
    </div>
  );
};

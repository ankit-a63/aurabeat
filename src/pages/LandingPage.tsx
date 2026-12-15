import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Disc3 } from 'lucide-react';
import { discoverYouTubeSession } from '@/api/youtubeApi';
import { BrandLogo } from '@/components/BrandLogo';
import { NauxSetWizard } from '@/components/youtube/NauxSetWizard';
import { useAuthStore, GUEST_LIMIT_SECONDS } from '@/store/useAuthStore';
import { useYouTubeStore } from '@/store/useYouTubeStore';
import { YouTubeSessionConfig } from '@/types/music';

const HeroTurntableScene = lazy(() =>
  import('@/three/HeroTurntableScene').then((m) => ({ default: m.HeroTurntableScene }))
);

const ROTATING_HOOKS = [
  'NO MORE "BHAI, EK GAANA LAGA DE".',
  'FROM SANGEET TO AFTER-PARTY, SORTED.',
  "YOUR PARTY'S DJ JUST WALKED IN.",
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [scrollProgress, setScrollProgress] = useState(0);
  const [hookIdx, setHookIdx] = useState(0);

  const {
    config,
    isDiscovering,
    discoverError,
    setConfig,
    setDiscovering,
    startSession,
  } = useYouTubeStore();
  const { user, guestSecondsUsed, openAuthGate } = useAuthStore();

  useEffect(() => {
    const onScroll = () => {
      const ratio = Math.min(1, window.scrollY / Math.max(400, window.innerHeight));
      setScrollProgress(ratio);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHookIdx((prev) => (prev + 1) % ROTATING_HOOKS.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  const handleFrontBuildSet = async (override?: YouTubeSessionConfig) => {
    if (!user && guestSecondsUsed >= GUEST_LIMIT_SECONDS) {
      openAuthGate();
      return;
    }
    const targetCfg = override || config;
    setConfig(targetCfg);
    setDiscovering(true, null);
    try {
      const res = await discoverYouTubeSession(targetCfg);
      if (res.tracks.length === 0) {
        setDiscovering(false, 'No verified tracks matched this language yet. Try another selection.');
        return;
      }
      startSession(res.tracks);
      setDiscovering(false, null);
      navigate('/youtube-dj?view=review');
    } catch (err) {
      setDiscovering(false, err instanceof Error ? err.message : 'Unable to discover tracks.');
    }
  };

  return (
    <div className="relative bg-[#070707]">
      {/* NAUX Front-Page Interactive Experience: 1/5 Wizard Right Above/With Minimal 3D Stage */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="pointer-events-none absolute inset-0 z-0 opacity-25">
          <Suspense fallback={<div className="h-full w-full bg-[#070707]" />}>
            <HeroTurntableScene scrollProgress={scrollProgress} />
          </Suspense>
          <div className="absolute inset-0 bg-gradient-to-b from-[#070707]/60 via-[#070707]/55 to-[#070707]" />
        </div>

        {/* Minimal Top Header matching NAUX landing (Wordmark left + quick route links right) */}
        <header className="relative z-10 mx-auto flex max-w-[920px] items-center justify-between px-6 pt-6 pb-3">
          <Link to="/" aria-label="AURABEAT Home">
            <BrandLogo compact />
          </Link>
          <div className="flex items-center gap-5 font-display text-xl tracking-wide text-white/55">
            <Link to="/discover" className="hidden hover:text-white sm:inline">
              SONG LISTS
            </Link>
            <Link to="/studio" className="hover:text-white">
              STUDIO
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('aurabeat:open-menu'))}
              className="rounded-full border border-white/15 px-3.5 py-1 font-condensed text-xs text-white/75 hover:border-[#c8ff00] hover:text-white"
            >
              MENU
            </button>
          </div>
        </header>

        {/* Hero Tagline + Direct 5-Step Party Setup */}
        <div className="relative z-10 mx-auto max-w-[920px] px-6 pt-2 pb-12">
          <div className="mb-6 flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
            <div>
              <h1 className="font-display text-[clamp(30px,4.6vw,54px)] leading-[0.9] text-[#c8ff00] uppercase">
                WHERE MUSIC COMES ALIVE.
              </h1>
              <p className="mt-1.5 font-display text-lg tracking-wide text-white/60 uppercase sm:text-xl">
                {ROTATING_HOOKS[hookIdx]}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <a
                href="#party-wizard"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#c8ff00] px-4 font-display text-xl tracking-wide text-[#070707] transition hover:brightness-110"
              >
                ENTER AURABEAT
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
              <Link
                to="/studio"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#070707] px-4 font-display text-xl tracking-wide text-white transition hover:border-[#c8ff00]"
              >
                <Disc3 className="h-4 w-4 shrink-0 text-[#c8ff00]" aria-hidden="true" />
                EXPLORE DJ EXPERIENCE
              </Link>
            </div>
          </div>

          <div id="party-wizard">
            <NauxSetWizard
              embedded
              config={config}
              isDiscovering={isDiscovering}
              discoverError={discoverError}
              onUpdateConfig={setConfig}
              onBuildSet={handleFrontBuildSet}
            />
          </div>
        </div>
      </section>
    </div>
  );
};

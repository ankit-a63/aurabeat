import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Compass,
  Disc3,
  Download,
  History,
  Info,
  Library,
  ListMusic,
  LucideIcon,
  Menu,
  Settings,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { DeveloperCredit } from './DeveloperCredit';
import { useAuthStore } from '@/store/useAuthStore';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
}

const ALL_PAGES: NavItem[] = [
  { to: '/youtube-dj', label: 'YouTube AI DJ', icon: Youtube, badge: 'Engine A' },
  { to: '/studio', label: 'Local DJ Studio', icon: Disc3, badge: 'Engine B' },
  { to: '/discover', label: 'Song Lists', icon: Compass },
  { to: '/library', label: 'Local Library', icon: Library },
  { to: '/playlists', label: 'My Playlists', icon: ListMusic },
  { to: '/visualizer', label: '3D Stage', icon: Sparkles },
  { to: '/history', label: 'Session History', icon: History },
  { to: '/settings', label: 'Settings & API Key', icon: Settings },
  { to: '/about', label: 'About AURABEAT', icon: Info },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const location = useLocation();
  const { user, openAuthGate, signOut } = useAuthStore();
  const [installReady, setInstallReady] = useState(
    () => typeof window !== 'undefined' && Boolean((window as Window & { __aurabeatInstallPrompt?: unknown }).__aurabeatInstallPrompt)
  );

  useEffect(() => {
    const onAvail = () => setInstallReady(true);
    window.addEventListener('aurabeat:install-available', onAvail);
    return () => window.removeEventListener('aurabeat:install-available', onAvail);
  }, []);

  const handleInstallApp = async () => {
    const w = window as Window & {
      __aurabeatInstallPrompt?: {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: string }>;
      };
    };
    const promptEv = w.__aurabeatInstallPrompt;
    if (!promptEv) return;
    await promptEv.prompt();
    await promptEv.userChoice.catch(() => null);
    w.__aurabeatInstallPrompt = undefined;
    setInstallReady(false);
    closeDrawer();
  };

  const isLanding = location.pathname === '/';
  const isYouTubeStage = location.pathname === '/youtube-dj';

  useEffect(() => {
    if (drawerRef.current?.open) {
      drawerRef.current.close();
    }
  }, [location.pathname]);

  const openDrawer = () => drawerRef.current?.showModal();
  const closeDrawer = () => drawerRef.current?.close();

  // Expose custom event so YouTubeDjPage can open the global MENU drawer from its own single top bar
  useEffect(() => {
    const handler = () => openDrawer();
    window.addEventListener('aurabeat:open-menu', handler);
    return () => window.removeEventListener('aurabeat:open-menu', handler);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[#070707] text-white">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-lg bg-[#c8ff00] px-4 py-2 text-sm font-semibold text-[#070707]"
      >
        Skip to main content
      </a>

      {/* Route-Contextual Header: LandingPage and YouTubeDjPage render their own single NAUX header */}
      {isLanding || isYouTubeStage ? null : (
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070707]/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <NavLink to="/" aria-label="AURABEAT Home" className="shrink-0">
              <span className="font-display text-3xl tracking-wide text-[#c8ff00]">
                AURABEAT
              </span>
            </NavLink>

            <div className="flex items-center gap-5">
              <nav aria-label="Primary" className="hidden items-center gap-5 sm:flex">
                <NavLink
                  to="/discover"
                  className={({ isActive }) =>
                    `font-display text-xl tracking-wide transition ${
                      isActive ? 'text-[#c8ff00]' : 'text-white/60 hover:text-white'
                    }`
                  }
                >
                  ALL LISTS
                </NavLink>
                <NavLink
                  to="/youtube-dj"
                  className={({ isActive }) =>
                    `font-display text-xl tracking-wide transition ${
                      isActive ? 'text-[#c8ff00]' : 'text-white/60 hover:text-white'
                    }`
                  }
                >
                  AI DJ
                </NavLink>
                <NavLink
                  to="/studio"
                  className={({ isActive }) =>
                    `font-display text-xl tracking-wide transition ${
                      isActive ? 'text-[#c8ff00]' : 'text-white/60 hover:text-white'
                    }`
                  }
                >
                  STUDIO
                </NavLink>
              </nav>

              <button
                type="button"
                onClick={openDrawer}
                aria-label="Open full navigation menu"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1 font-condensed text-xs tracking-wider text-white/75 transition hover:border-[#c8ff00] hover:text-white"
              >
                <Menu className="h-3.5 w-3.5" aria-hidden="true" />
                <span>MENU</span>
              </button>
            </div>
          </div>
        </header>
      )}

      <main id="main-content" tabIndex={-1} className="safe-pb flex-1 outline-none">
        {children}
      </main>

      <footer className="border-t border-white/10 bg-[#070707] px-4 py-4">
        <DeveloperCredit />
      </footer>

      {/* Native <dialog> Navigation Drawer */}
      <dialog
        ref={drawerRef}
        aria-label="AURABEAT Navigation Drawer"
        closedby="any"
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
        className="m-0 h-dvh max-h-dvh w-[min(86vw,340px)] max-w-none rounded-r-2xl border-r border-white/15 bg-[#070707] p-0"
        style={{ marginInlineStart: 0, marginBlock: 0 }}
      >
        <div className="flex h-full flex-col justify-between p-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <BrandLogo />
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close navigation menu"
                autoFocus
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-white/15 text-white/75 hover:border-[#c8ff00] hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Drawer Navigation" className="space-y-1">
              {ALL_PAGES.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={closeDrawer}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? 'border border-[#c8ff00]/60 bg-[#c8ff00]/10 text-[#c8ff00]'
                          : 'text-white/75 hover:bg-white/[0.04] hover:text-white'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-[#c8ff00]" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.badge && (
                      <span className="rounded border border-white/15 px-2 py-0.5 font-condensed text-[11px] text-white/70">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3">
            {installReady && (
              <button
                type="button"
                onClick={handleInstallApp}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#c8ff00] bg-[#c8ff00]/15 py-2.5 font-display text-base text-[#c8ff00] transition hover:bg-[#c8ff00] hover:text-[#070707]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                INSTALL AURABEAT APP
              </button>
            )}
            {user ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#0c0c0c] p-3 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-white">{user.name}</div>
                  <div className="truncate text-white/45">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="shrink-0 rounded-lg border border-white/15 px-2.5 py-1 font-condensed text-xs text-white/75 hover:border-[#c8ff00] hover:text-white"
                >
                  SIGN OUT
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  openAuthGate();
                }}
                className="w-full rounded-xl bg-[#c8ff00] py-2.5 font-display text-base text-[#070707] transition hover:brightness-110"
              >
                CONTINUE WITH GOOGLE
              </button>
            )}

            <DeveloperCredit compact className="justify-start" />
          </div>
        </div>
      </dialog>
    </div>
  );
};

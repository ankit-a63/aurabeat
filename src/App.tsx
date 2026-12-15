import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { AboutPage } from '@/pages/AboutPage';
import { GoogleAuthGate } from '@/components/GoogleAuthGate';
import { DiscoverPage } from '@/pages/DiscoverPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { LandingPage } from '@/pages/LandingPage';
import { LibraryPage } from '@/pages/LibraryPage';
import { LocalStudioPage } from '@/pages/LocalStudioPage';
import { PlaylistsPage } from '@/pages/PlaylistsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { VisualizerPage } from '@/pages/VisualizerPage';
import { YouTubeDjPage } from '@/pages/YouTubeDjPage';
import { GUEST_LIMIT_SECONDS, useAuthStore } from '@/store/useAuthStore';
import { useLocalLibraryStore } from '@/store/useLocalLibraryStore';

const PAGE_TITLES: Record<string, string> = {
  '/': 'AURABEAT · The beat, sorted',
  '/discover': 'Song Lists · AURABEAT',
  '/youtube-dj': 'AURABEAT · The beat, sorted',
  '/studio': 'Local DJ Studio · AURABEAT',
  '/library': 'Music Library · AURABEAT',
  '/playlists': 'My Playlists · AURABEAT',
  '/visualizer': '3D Stage · AURABEAT',
  '/history': 'Session History · AURABEAT',
  '/settings': 'Settings · AURABEAT',
  '/about': 'About · AURABEAT',
};

const RouteTitleSync: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = PAGE_TITLES[pathname] || 'AURABEAT · The beat, sorted';
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
};

const AuthGateMount: React.FC = () => {
  const { pathname } = useLocation();
  const { user, guestSecondsUsed, gateRequested, closeAuthGate } = useAuthStore();
  const hardLock = !user && guestSecondsUsed >= GUEST_LIMIT_SECONDS && pathname === '/youtube-dj';
  const isOpen = gateRequested || hardLock;

  if (!isOpen) return null;
  return <GoogleAuthGate hardLock={hardLock} onDismiss={closeAuthGate} />;
};

export const App: React.FC = () => {
  const initializeLibrary = useLocalLibraryStore((s) => s.initialize);
  const initAuth = useAuthStore((s) => s.initAuth);

  useEffect(() => {
    initializeLibrary();
    initAuth();
  }, [initializeLibrary, initAuth]);

  return (
    <BrowserRouter>
      <RouteTitleSync />
      <AppShell>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/discover" element={<DiscoverPage />} />
          <Route path="/youtube-dj" element={<YouTubeDjPage />} />
          <Route path="/studio" element={<LocalStudioPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/playlists" element={<PlaylistsPage />} />
          <Route path="/visualizer" element={<VisualizerPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <AuthGateMount />
    </BrowserRouter>
  );
};

export default App;

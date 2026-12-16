import { create } from 'zustand';

export const GUEST_LIMIT_SECONDS = 30 * 60; // 30 minutes (1800s) free without Google login

const USER_STORAGE_KEY = 'aurabeat_google_user_v1';
const GUEST_SEC_STORAGE_KEY = 'aurabeat_guest_seconds_v1';
const CLIENT_ID_STORAGE_KEY = 'aurabeat_google_client_id_v1';

export interface GoogleUser {
  sub: string;
  name: string;
  email: string;
  picture: string;
}

function loadStoredUser(): GoogleUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.email === 'string' && typeof parsed.name === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function loadGuestSeconds(): number {
  try {
    const raw = Number(localStorage.getItem(GUEST_SEC_STORAGE_KEY) || '0');
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  } catch {
    return 0;
  }
}

function sanitizeClientId(raw: string): string {
  const clean = String(raw || '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .trim();
  return /^[0-9]+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(clean) ? clean : '';
}

function loadFallbackClientId(): string {
  const envId = sanitizeClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID || '');
  if (envId) return envId;
  try {
    return sanitizeClientId(localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

interface AuthState {
  user: GoogleUser | null;
  guestSecondsUsed: number;
  googleClientId: string;
  authConfigured: boolean | null;
  gateRequested: boolean;
  authError: string | null;
  isVerifying: boolean;

  initAuth: () => Promise<void>;
  configureGoogleClientId: (clientId: string) => Promise<void>;
  verifyGoogleCredential: (credential: string) => Promise<void>;
  verifyGoogleAccessToken: (accessToken: string) => Promise<void>;
  signOut: () => void;
  incrementGuestSeconds: (delta?: number) => boolean;
  openAuthGate: () => void;
  closeAuthGate: () => void;
  clearAuthError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: typeof window !== 'undefined' ? loadStoredUser() : null,
  guestSecondsUsed: typeof window !== 'undefined' ? loadGuestSeconds() : 0,
  googleClientId: typeof window !== 'undefined' ? loadFallbackClientId() : '',
  authConfigured: typeof window !== 'undefined' && loadFallbackClientId() ? true : null,
  gateRequested: false,
  authError: null,
  isVerifying: false,

  initAuth: async () => {
    const localFallback = loadFallbackClientId();
    try {
      const res = await fetch('/api/auth/config');
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        set({
          authConfigured: Boolean(localFallback),
          googleClientId: localFallback,
        });
        return;
      }
      const data = await res.json();
      if (data?.ok) {
        const resolvedId = sanitizeClientId(data.googleClientId || '') || localFallback;
        set({
          authConfigured: Boolean(resolvedId),
          googleClientId: resolvedId,
        });
      }
    } catch {
      set({
        authConfigured: Boolean(localFallback),
        googleClientId: localFallback,
      });
    }
  },

  configureGoogleClientId: async (clientId: string) => {
    const clean = sanitizeClientId(clientId);
    if (!clean) {
      const err = new Error('Enter a valid Google OAuth Web Client ID (e.g. 123456-abc.apps.googleusercontent.com)');
      set({ authError: err.message });
      throw err;
    }
    set({ authError: null, isVerifying: true });
    try {
      try {
        localStorage.setItem(CLIENT_ID_STORAGE_KEY, clean);
      } catch {
        // ignore storage error
      }
      const res = await fetch('/api/auth/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: clean }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        set({
          authConfigured: true,
          googleClientId: String(data.googleClientId || clean),
          isVerifying: false,
        });
        return;
      }
      // On Vercel / remote deployments where .env writes are restricted, keep public Client ID in localStorage
      set({
        authConfigured: true,
        googleClientId: clean,
        isVerifying: false,
      });
    } catch {
      set({
        authConfigured: true,
        googleClientId: clean,
        isVerifying: false,
      });
    }
  },

  verifyGoogleCredential: async (credential: string) => {
    set({ isVerifying: true, authError: null });
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.user) {
        throw new Error(data.message || 'Google verification failed.');
      }
      try {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
      } catch {
        // ignore
      }
      set({
        user: data.user,
        gateRequested: false,
        isVerifying: false,
        authError: null,
      });
    } catch (err) {
      set({
        isVerifying: false,
        authError: err instanceof Error ? err.message : 'Sign-in failed.',
      });
    }
  },

  verifyGoogleAccessToken: async (accessToken: string) => {
    set({ isVerifying: true, authError: null });
    try {
      let verifiedUser: GoogleUser | null = null;
      const res = await fetch('/api/auth/google-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.ok && data.user) verifiedUser = data.user;
      } else {
        // Direct verification via Google OAuth2 userinfo endpoint
        const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const info = await infoRes.json().catch(() => ({}));
        if (infoRes.ok && info?.sub) {
          verifiedUser = {
            sub: String(info.sub),
            name: String(info.name || info.email || 'Party Host'),
            email: String(info.email || ''),
            picture: String(info.picture || ''),
          };
        }
      }

      if (!verifiedUser) {
        throw new Error('Could not verify your Google account.');
      }
      try {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(verifiedUser));
      } catch {
        // ignore
      }
      set({
        user: verifiedUser,
        gateRequested: false,
        isVerifying: false,
        authError: null,
      });
    } catch (err) {
      set({
        isVerifying: false,
        authError: err instanceof Error ? err.message : 'Google sign-in failed.',
      });
    }
  },

  signOut: () => {
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // ignore
    }
    set({ user: null });
  },

  incrementGuestSeconds: (delta = 1) => {
    const state = get();
    if (state.user) return false;
    const next = state.guestSecondsUsed + delta;
    try {
      localStorage.setItem(GUEST_SEC_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
    const hitLimit = next >= GUEST_LIMIT_SECONDS;
    set({
      guestSecondsUsed: next,
      gateRequested: hitLimit ? true : state.gateRequested,
    });
    return hitLimit;
  },

  openAuthGate: () => set({ gateRequested: true, authError: null }),
  closeAuthGate: () => set({ gateRequested: false, authError: null }),
  clearAuthError: () => set({ authError: null }),
}));

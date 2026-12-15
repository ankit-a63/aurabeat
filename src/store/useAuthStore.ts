import { create } from 'zustand';

export const GUEST_LIMIT_SECONDS = 30 * 60; // 30 minutes (1800s) free without Google login

const USER_STORAGE_KEY = 'aurabeat_google_user_v1';
const GUEST_SEC_STORAGE_KEY = 'aurabeat_guest_seconds_v1';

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
  signOut: () => void;
  incrementGuestSeconds: (delta?: number) => boolean;
  openAuthGate: () => void;
  closeAuthGate: () => void;
  clearAuthError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: typeof window !== 'undefined' ? loadStoredUser() : null,
  guestSecondsUsed: typeof window !== 'undefined' ? loadGuestSeconds() : 0,
  googleClientId: '',
  authConfigured: null,
  gateRequested: false,
  authError: null,
  isVerifying: false,

  initAuth: async () => {
    try {
      const res = await fetch('/api/auth/config');
      const data = await res.json();
      if (data?.ok) {
        set({
          authConfigured: Boolean(data.configured),
          googleClientId: String(data.googleClientId || ''),
        });
      }
    } catch {
      set({ authConfigured: false });
    }
  },

  configureGoogleClientId: async (clientId: string) => {
    set({ authError: null, isVerifying: true });
    try {
      const res = await fetch('/api/auth/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: clientId.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || 'Could not save Google Client ID.');
      }
      set({
        authConfigured: true,
        googleClientId: String(data.googleClientId || clientId.trim()),
        isVerifying: false,
      });
    } catch (err) {
      set({
        isVerifying: false,
        authError: err instanceof Error ? err.message : 'Failed to configure Google Client ID.',
      });
      throw err;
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
        // ignore storage failure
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

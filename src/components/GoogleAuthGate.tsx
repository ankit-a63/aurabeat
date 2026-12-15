import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Disc3, KeyRound, X } from 'lucide-react';
import { DeveloperCredit } from '@/components/DeveloperCredit';
import { GUEST_LIMIT_SECONDS, useAuthStore } from '@/store/useAuthStore';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: Record<string, string | number | boolean>
          ) => void;
          prompt: () => void;
        };
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

function ensureGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google Sign-In SDK.'));
    document.head.appendChild(script);
  });
}

interface GoogleAuthGateProps {
  hardLock: boolean;
  onDismiss?: () => void;
}

export const GoogleAuthGate: React.FC<GoogleAuthGateProps> = ({ hardLock, onDismiss }) => {
  const {
    guestSecondsUsed,
    googleClientId,
    authConfigured,
    authError,
    isVerifying,
    initAuth,
    configureGoogleClientId,
    verifyGoogleCredential,
    verifyGoogleAccessToken,
  } = useAuthStore();

  const gisBtnRef = useRef<HTMLDivElement | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [clientIdInput, setClientIdInput] = useState('');
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (!authConfigured || !googleClientId) return;
    let cancelled = false;
    ensureGoogleIdentityScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (resp) => {
            if (resp.credential) verifyGoogleCredential(resp.credential);
          },
        });
        if (gisBtnRef.current) {
          gisBtnRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(gisBtnRef.current, {
            theme: 'filled_black',
            size: 'large',
            shape: 'pill',
            text: 'continue_with',
            width: 320,
          });
        }
        setSdkReady(true);
      })
      .catch(() => setSdkReady(false));
    return () => {
      cancelled = true;
    };
  }, [authConfigured, googleClientId, verifyGoogleCredential]);

  const handleContinueWithGoogle = () => {
    if (authConfigured && googleClientId && sdkReady && window.google?.accounts) {
      if (window.google.accounts.oauth2?.initTokenClient) {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          callback: (resp) => {
            if (resp.access_token) {
              void verifyGoogleAccessToken(resp.access_token);
            }
          },
        });
        client.requestAccessToken({ prompt: 'select_account' });
        return;
      }
      if (window.google.accounts.id) {
        window.google.accounts.id.prompt();
        return;
      }
    }
    setShowSetup((v) => !v);
  };

  const remainingMin = Math.max(0, Math.ceil((GUEST_LIMIT_SECONDS - guestSecondsUsed) / 60));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-gate-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#070707] text-white"
    >
      <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 pt-10 pb-16 md:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="font-display text-3xl tracking-wide text-[#c8ff00]">
            AURABEAT
          </Link>
          {!hardLock && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close sign in"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 hover:border-[#c8ff00] hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center py-10">
          <h1
            id="google-gate-title"
            className="font-display text-[52px] leading-[0.9] uppercase md:text-[clamp(64px,8vw,120px)]"
          >
            KEEP THE
            <br />
            PARTY GOING.
          </h1>

          <p className="mt-6 max-w-2xl text-xl text-white/65 md:text-2xl">
            {hardLock
              ? 'Your 30 minutes on us are up. Sign in with Google to play unlimited sets, keep your playlists, and play anytime.'
              : `You have ${remainingMin} min left on your free 30-minute guest pass. Sign in with Google for unlimited sets anytime.`}
          </p>

          <div className="mt-10 flex flex-col gap-4 md:items-start">
            <button
              type="button"
              onClick={handleContinueWithGoogle}
              disabled={isVerifying}
              className="flex h-20 w-full cursor-pointer items-center justify-center gap-4 rounded-[24px] bg-[#c8ff00] px-8 font-display text-3xl tracking-wide text-[#070707] transition active:scale-[0.98] disabled:opacity-50 md:h-24 md:w-auto md:self-start md:px-12 md:text-4xl"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white p-1">
                <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.8-2.1 5.2-4.5 6.8l7 5.4c4.1-3.8 7.2-9.4 7.2-16.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C1 16.5 0 20.1 0 24s1 7.5 2.7 10.7l7.8-6z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.2 0 11.4-2 15.2-5.5l-7-5.4c-2 1.4-4.6 2.2-8.2 2.2-6.3 0-11.6-4.2-13.5-10l-7.8 6C6.6 42.6 14.6 48 24 48z"
                  />
                </svg>
              </span>
              {isVerifying ? 'SIGNING IN...' : 'CONTINUE WITH GOOGLE'}
            </button>

            {authConfigured && googleClientId && (
              <div ref={gisBtnRef} className="min-h-[44px]" />
            )}
          </div>

          {authError && (
            <p role="alert" className="mt-4 max-w-xl text-sm text-rose-300">
              {authError}
            </p>
          )}

          {showSetup && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!clientIdInput.trim()) return;
                await configureGoogleClientId(clientIdInput);
                setClientIdInput('');
                setShowSetup(false);
              }}
              className="mt-6 max-w-xl space-y-3 rounded-2xl border-2 border-white/15 bg-[#0d0d0d] p-5"
            >
              <div className="flex items-center gap-2 font-display text-xl text-[#c8ff00]">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                FREE GOOGLE SIGN-IN SETUP (GOOGLE CLOUD)
              </div>
              <p className="text-xs leading-relaxed text-white/65">
                {authConfigured
                  ? 'Google One-Tap prompt is blocked or loading—use the official Google pill above or update your Web Client ID below.'
                  : 'Add a 100% free Google OAuth 2.0 Web Client ID to .env (GOOGLE_CLIENT_ID=) so real Google accounts can sign in cleanly. Authorized origin: '}
                {!authConfigured && (
                  <code className="text-[#c8ff00]">{window.location.origin}</code>
                )}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="xxxxxx.apps.googleusercontent.com"
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={isVerifying}
                  className="rounded-xl bg-[#c8ff00] px-5 py-2.5 font-display text-base text-[#070707]"
                >
                  SAVE CLIENT ID
                </button>
              </div>
            </form>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-4 text-base text-white/40">
            <p>
              One tap. AURABEAT only gets your name, email and photo.{' '}
              <Link to="/about" className="underline hover:text-white">
                Privacy
              </Link>
            </p>
            {hardLock && (
              <Link
                to="/studio"
                className="inline-flex items-center gap-1.5 text-sm text-[#c8ff00] underline underline-offset-4 hover:text-white"
              >
                <Disc3 className="h-4 w-4" aria-hidden="true" />
                Use Local DJ Studio Offline (No Login)
              </Link>
            )}
          </div>
        </div>

        <DeveloperCredit className="justify-start pt-4" />
      </main>
    </div>
  );
};

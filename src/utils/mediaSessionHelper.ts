export interface MediaSessionTrackInfo {
  title: string;
  artist: string;
  album: string;
  artworkUrl?: string;
}

export interface MediaSessionHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onNextTrack?: () => void;
  onPreviousTrack?: () => void;
}

export function syncMediaSession(
  track: MediaSessionTrackInfo | null,
  playbackState: 'playing' | 'paused' | 'none',
  handlers: MediaSessionHandlers = {}
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  try {
    const ms = navigator.mediaSession;
    ms.playbackState = playbackState;

    if (track && typeof MediaMetadata !== 'undefined') {
      const artwork = track.artworkUrl
        ? [
            { src: track.artworkUrl, sizes: '480x360', type: 'image/jpeg' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          ]
        : [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          ];
      ms.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork,
      });
    } else if (!track) {
      ms.metadata = null;
    }

    const bind = (
      action: MediaSessionAction,
      fn?: (() => void) | undefined
    ) => {
      try {
        ms.setActionHandler(action, fn || null);
      } catch {
        // unsupported action in this browser
      }
    };

    bind('play', handlers.onPlay);
    bind('pause', handlers.onPause);
    bind('nexttrack', handlers.onNextTrack);
    bind('previoustrack', handlers.onPreviousTrack);
  } catch {
    // ignore MediaSession errors on unsupported WebViews
  }
}

export function clearMediaSession(): void {
  syncMediaSession(null, 'none', {});
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

let activeWakeLock: WakeLockSentinelLike | null = null;

export async function acquireScreenWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const wl = (
    navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    }
  ).wakeLock;
  if (!wl || typeof wl.request !== 'function') return false;
  if (activeWakeLock && !activeWakeLock.released) return true;
  try {
    activeWakeLock = await wl.request('screen');
    return true;
  } catch {
    return false;
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  if (!activeWakeLock) return;
  try {
    if (!activeWakeLock.released) {
      await activeWakeLock.release();
    }
  } catch {
    // ignore
  } finally {
    activeWakeLock = null;
  }
}

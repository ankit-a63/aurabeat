import { LocalTrack, Playlist, SessionHistoryItem } from '@/types/music';

const DB_NAME = 'aurabeat_local_db';
const DB_VERSION = 1;

const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';
const STORE_PLAYLISTS = 'playlists';
const STORE_HISTORY = 'history';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
        db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB operation failed.'));
        tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
      })
  );
}

export async function dbGetAllTracks(): Promise<LocalTrack[]> {
  return runTx<LocalTrack[]>(STORE_TRACKS, 'readonly', (s) => s.getAll());
}

export async function dbPutTrack(track: LocalTrack): Promise<void> {
  await runTx(STORE_TRACKS, 'readwrite', (s) => s.put(track));
}

export async function dbDeleteTrack(id: string): Promise<void> {
  await runTx(STORE_TRACKS, 'readwrite', (s) => s.delete(id));
  await runTx(STORE_BLOBS, 'readwrite', (s) => s.delete(id));
}

export async function dbPutAudioBlob(id: string, blob: Blob): Promise<void> {
  await runTx(STORE_BLOBS, 'readwrite', (s) => s.put({ id, blob, updatedAt: Date.now() }));
}

export async function dbGetAudioBlob(id: string): Promise<Blob | null> {
  const row = await runTx<{ id: string; blob: Blob } | undefined>(STORE_BLOBS, 'readonly', (s) =>
    s.get(id)
  );
  return row?.blob ?? null;
}

export async function dbGetAllPlaylists(): Promise<Playlist[]> {
  return runTx<Playlist[]>(STORE_PLAYLISTS, 'readonly', (s) => s.getAll());
}

export async function dbPutPlaylist(playlist: Playlist): Promise<void> {
  await runTx(STORE_PLAYLISTS, 'readwrite', (s) => s.put(playlist));
}

export async function dbDeletePlaylist(id: string): Promise<void> {
  await runTx(STORE_PLAYLISTS, 'readwrite', (s) => s.delete(id));
}

export async function dbGetAllHistory(): Promise<SessionHistoryItem[]> {
  return runTx<SessionHistoryItem[]>(STORE_HISTORY, 'readonly', (s) => s.getAll());
}

export async function dbPutHistory(item: SessionHistoryItem): Promise<void> {
  await runTx(STORE_HISTORY, 'readwrite', (s) => s.put(item));
}

export async function dbClearHistory(): Promise<void> {
  await runTx(STORE_HISTORY, 'readwrite', (s) => s.clear());
}

export async function dbClearAllAudioData(): Promise<void> {
  const db = await openDatabase();
  const stores = [STORE_TRACKS, STORE_BLOBS, STORE_PLAYLISTS, STORE_HISTORY];
  await Promise.all(
    stores.map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(name, 'readwrite');
          tx.objectStore(name).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    )
  );
}

export async function getStorageUsage(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}

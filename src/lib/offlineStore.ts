import type { DiaryEntry, QueuedAction, WeatherSnapshot } from '../shared/types.ts';

const DB_NAME = 'kisan_mitra_offline_v1';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('diary')) {
        db.createObjectStore('diary', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('queue')) {
        db.createObjectStore('queue', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheDiaryEntries(entries: DiaryEntry[]): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction('diary', 'readwrite');
    const store = tx.objectStore('diary');
    store.clear();
    for (const entry of entries) {
      store.put(entry);
    }
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Graceful no-op if IndexedDB is blocked in private mode
  }
}

export async function readCachedDiaryEntries(ownerId: string): Promise<DiaryEntry[]> {
  try {
    const db = await openDb();
    const tx = db.transaction('diary', 'readonly');
    const store = tx.objectStore('diary');
    const all = await new Promise<DiaryEntry[]>((res, rej) => {
      const req = store.getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
    return all
      .filter((e) => e.ownerId === ownerId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch {
    return [];
  }
}

export async function cacheWeatherSnapshot(snapshot: WeatherSnapshot): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put({ key: 'last_weather', value: snapshot });
  } catch {
    // ignore
  }
}

export async function readCachedWeatherSnapshot(): Promise<WeatherSnapshot | null> {
  try {
    const db = await openDb();
    const tx = db.transaction('kv', 'readonly');
    const rec = await new Promise<{ key: string; value: WeatherSnapshot } | undefined>((res, rej) => {
      const req = tx.objectStore('kv').get('last_weather');
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    return rec?.value ?? null;
  } catch {
    return null;
  }
}

export async function enqueueOfflineAction(
  kind: QueuedAction['kind'],
  payload: Record<string, unknown>
): Promise<QueuedAction> {
  const item: QueuedAction = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    kind,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  const db = await openDb();
  const tx = db.transaction('queue', 'readwrite');
  tx.objectStore('queue').put(item);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  return item;
}

export async function listOfflineQueue(): Promise<QueuedAction[]> {
  try {
    const db = await openDb();
    const tx = db.transaction('queue', 'readonly');
    return await new Promise<QueuedAction[]>((res, rej) => {
      const req = tx.objectStore('queue').getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineQueueItem(id: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction('queue', 'readwrite');
    tx.objectStore('queue').delete(id);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // ignore
  }
}

import type { Attempt, SavedJoke, TrainingSession } from '../types';

const DB_NAME = 'punch-trainer';
const DB_VERSION = 1;

export const STORE_SESSIONS = 'sessions';
export const STORE_ATTEMPTS = 'attempts';
export const STORE_JOKES = 'jokes';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB недоступен в этом браузере'));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Не удалось открыть хранилище'));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const store = db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
        store.createIndex('startedAt', 'startedAt');
      }
      if (!db.objectStoreNames.contains(STORE_ATTEMPTS)) {
        const store = db.createObjectStore(STORE_ATTEMPTS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
        store.createIndex('sessionId', 'sessionId');
      }
      if (!db.objectStoreNames.contains(STORE_JOKES)) {
        const store = db.createObjectStore(STORE_JOKES, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть хранилище'));
    request.onblocked = () => reject(new Error('Хранилище занято другой вкладкой'));
  });
  dbPromise = promise;
  // Если открыть не удалось — не кэшируем ошибку навсегда.
  promise.catch(() => {
    if (dbPromise === promise) dbPromise = null;
  });
  return promise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Ошибка записи в хранилище'));
    tx.onabort = () => reject(tx.error ?? new Error('Запись в хранилище отменена'));
  });
}

function reqResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Ошибка чтения хранилища'));
  });
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  const tx = db.transaction(storeName, 'readonly');
  return reqResult(tx.objectStore(storeName).getAll() as IDBRequest<T[]>);
}

async function putOne<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await txDone(tx);
}

async function deleteOne(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await txDone(tx);
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/** Проверка, что IndexedDB открывается (например, не заблокирован приватным режимом). */
export async function isStorageAvailable(): Promise<boolean> {
  try {
    await openDb();
    return true;
  } catch {
    return false;
  }
}

// ── Сессии ──────────────────────────────────────────────────────────────────

export async function loadSessions(): Promise<TrainingSession[]> {
  try {
    const rows = await getAll<TrainingSession>(STORE_SESSIONS);
    return rows.sort((a, b) => b.startedAt - a.startedAt);
  } catch (error) {
    console.warn('Не удалось прочитать сессии', asError(error));
    return [];
  }
}

export async function putSession(session: TrainingSession): Promise<boolean> {
  try {
    await putOne(STORE_SESSIONS, session);
    return true;
  } catch (error) {
    console.warn('Не удалось сохранить сессию', asError(error));
    return false;
  }
}

// ── Попытки ─────────────────────────────────────────────────────────────────

export async function loadAttempts(): Promise<Attempt[]> {
  try {
    const rows = await getAll<Attempt>(STORE_ATTEMPTS);
    return rows.sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    console.warn('Не удалось прочитать попытки', asError(error));
    return [];
  }
}

export async function putAttempt(attempt: Attempt): Promise<boolean> {
  try {
    await putOne(STORE_ATTEMPTS, attempt);
    return true;
  } catch (error) {
    console.warn('Не удалось сохранить попытку', asError(error));
    return false;
  }
}

// ── Копилка ─────────────────────────────────────────────────────────────────

export async function loadJokes(): Promise<SavedJoke[]> {
  try {
    const rows = await getAll<SavedJoke>(STORE_JOKES);
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    console.warn('Не удалось прочитать копилку', asError(error));
    return [];
  }
}

export async function putJoke(joke: SavedJoke): Promise<boolean> {
  try {
    await putOne(STORE_JOKES, joke);
    return true;
  } catch (error) {
    console.warn('Не удалось сохранить шутку', asError(error));
    return false;
  }
}

export async function removeJoke(id: string): Promise<boolean> {
  try {
    await deleteOne(STORE_JOKES, id);
    return true;
  } catch (error) {
    console.warn('Не удалось удалить шутку', asError(error));
    return false;
  }
}

// ── Массовые операции (импорт / сброс) ──────────────────────────────────────

export async function replaceAllData(data: {
  sessions: TrainingSession[];
  attempts: Attempt[];
  jokes: SavedJoke[];
}): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_SESSIONS, STORE_ATTEMPTS, STORE_JOKES], 'readwrite');
  tx.objectStore(STORE_SESSIONS).clear();
  tx.objectStore(STORE_ATTEMPTS).clear();
  tx.objectStore(STORE_JOKES).clear();
  for (const s of data.sessions) tx.objectStore(STORE_SESSIONS).put(s);
  for (const a of data.attempts) tx.objectStore(STORE_ATTEMPTS).put(a);
  for (const j of data.jokes) tx.objectStore(STORE_JOKES).put(j);
  await txDone(tx);
}

export async function clearAllData(): Promise<void> {
  await replaceAllData({ sessions: [], attempts: [], jokes: [] });
}

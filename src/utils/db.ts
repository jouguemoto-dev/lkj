import { BackupPayload, Song, UserPreferences } from '../types';
import { normalizeKey } from './chords';
import { createInitialSeedSongs, CURRENT_SEED_VERSION } from './seedSongs';

const DB_NAME = 'cifras-do-louvor-db';
const DB_VERSION = 1;
const SONGS_STORE = 'songs';
const PREFS_STORE = 'preferences';
const PREFS_KEY = 'user-prefs';

export const DEFAULT_PREFERENCES: UserPreferences = {
  fontSize: 16,
  scrollSpeed: 'medium',
  seeded: false,
  seedVersion: 0,
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SONGS_STORE)) {
        db.createObjectStore(SONGS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PREFS_STORE)) {
        db.createObjectStore(PREFS_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function normalizeTitleForMatch(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getPreferences(): Promise<UserPreferences> {
  const db = await openDatabase();
  const tx = db.transaction(PREFS_STORE, 'readonly');
  const store = tx.objectStore(PREFS_STORE);
  const stored = await txPromise<UserPreferences | undefined>(store.get(PREFS_KEY));
  db.close();
  return { ...DEFAULT_PREFERENCES, ...(stored || {}) };
}

export async function savePreferences(prefs: Partial<UserPreferences>): Promise<UserPreferences> {
  const current = await getPreferences();
  const updated: UserPreferences = { ...current, ...prefs };
  const db = await openDatabase();
  const tx = db.transaction(PREFS_STORE, 'readwrite');
  tx.objectStore(PREFS_STORE).put(updated, PREFS_KEY);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return updated;
}

export async function getAllSongs(): Promise<Song[]> {
  const db = await openDatabase();
  const tx = db.transaction(SONGS_STORE, 'readonly');
  const songs = await txPromise<Song[]>(tx.objectStore(SONGS_STORE).getAll());
  db.close();
  return songs || [];
}

export async function initializeDatabase(): Promise<{
  songs: Song[];
  preferences: UserPreferences;
}> {
  const prefs = await getPreferences();
  let songs = await getAllSongs();

  if (!prefs.seeded && songs.length === 0) {
    const seed = createInitialSeedSongs();
    await putSongsBulk(seed);
    await savePreferences({ seeded: true, seedVersion: CURRENT_SEED_VERSION });
    songs = seed;
  } else if ((prefs.seedVersion ?? 1) < CURRENT_SEED_VERSION) {
    const seed = createInitialSeedSongs();
    const existingIds = new Set(songs.map((s) => s.id));
    const existingTitles = new Set(songs.map((s) => normalizeTitleForMatch(s.title)));
    const additions = seed.filter(
      (s) => !existingIds.has(s.id) && !existingTitles.has(normalizeTitleForMatch(s.title))
    );
    if (additions.length > 0) {
      await putSongsBulk(additions);
      songs = [...songs, ...additions];
    }
    await savePreferences({ seeded: true, seedVersion: CURRENT_SEED_VERSION });
  }

  return {
    songs,
    preferences: { ...prefs, seeded: true, seedVersion: CURRENT_SEED_VERSION },
  };
}

export async function putSong(song: Song): Promise<Song> {
  const db = await openDatabase();
  const tx = db.transaction(SONGS_STORE, 'readwrite');
  tx.objectStore(SONGS_STORE).put(song);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return song;
}

export async function putSongsBulk(songs: Song[]): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(SONGS_STORE, 'readwrite');
  const store = tx.objectStore(SONGS_STORE);
  for (const s of songs) {
    store.put(s);
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function deleteSongById(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(SONGS_STORE, 'readwrite');
  tx.objectStore(SONGS_STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function replaceAllSongs(songs: Song[]): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(SONGS_STORE, 'readwrite');
  const store = tx.objectStore(SONGS_STORE);
  store.clear();
  for (const s of songs) {
    store.put(s);
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function createBackupJson(songs: Song[]): { filename: string; content: string } {
  const today = new Date().toISOString().slice(0, 10);
  const payload: BackupPayload = {
    app: 'cifras-do-louvor',
    version: 1,
    exportedAt: new Date().toISOString(),
    songs,
  };
  return {
    filename: `cifras-do-louvor-backup-${today}.json`,
    content: JSON.stringify(payload, null, 2),
  };
}

export function parseAndValidateBackup(rawJson: string): Song[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('O arquivo selecionado não é um JSON válido.');
  }

  let candidateList: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    candidateList = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    'songs' in parsed &&
    Array.isArray((parsed as { songs: unknown }).songs)
  ) {
    candidateList = (parsed as { songs: unknown[] }).songs;
  }

  if (!candidateList) {
    throw new Error('Estrutura de backup inválida. Nenhuma lista de músicas encontrada.');
  }

  const now = Date.now();
  const validated: Song[] = [];

  for (const item of candidateList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const content = typeof obj.content === 'string' ? obj.content : '';
    if (!title || !content) continue;

    validated.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : crypto.randomUUID(),
      title,
      artist: typeof obj.artist === 'string' ? obj.artist.trim() : '',
      group: typeof obj.group === 'string' && obj.group.trim() ? obj.group.trim() : 'Geral',
      originalKey:
        typeof obj.originalKey === 'string' && obj.originalKey.trim()
          ? normalizeKey(obj.originalKey)
          : 'C',
      content,
      isFavorite: Boolean(obj.isFavorite),
      referenceUrl:
        typeof obj.referenceUrl === 'string' && /^https?:\/\//i.test(obj.referenceUrl.trim())
          ? obj.referenceUrl.trim()
          : undefined,
      isProgressionOnly: Boolean(obj.isProgressionOnly),
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
    });
  }

  if (validated.length === 0) {
    throw new Error('O arquivo de backup não contém músicas válidas.');
  }

  return validated;
}

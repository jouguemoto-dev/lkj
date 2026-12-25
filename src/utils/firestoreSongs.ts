import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Song } from '../types';
import { normalizeKey } from './chords';

const SONGS_COLLECTION = 'songs';

function sanitizeId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || crypto.randomUUID();
}

function clampCapo(rawCapo: unknown): number {
  if (typeof rawCapo !== 'number' || !Number.isFinite(rawCapo)) return 0;
  return Math.min(11, Math.max(0, Math.round(rawCapo)));
}

function buildSanitizedFields(song: Song) {
  const id = sanitizeId(song.id);
  const title = song.title.trim().slice(0, 160) || 'Sem título';
  const artist = (song.artist || '').trim().slice(0, 120);
  const group = (song.group || '').trim().slice(0, 60) || 'Geral';
  const originalKey = normalizeKey(song.originalKey || 'C').slice(0, 6);
  const capo = clampCapo(song.capo);
  const content = (song.content || ' ').slice(0, 100000);
  const isFavorite = Boolean(song.isFavorite);
  const isProgressionOnly = Boolean(song.isProgressionOnly);
  const ref = song.referenceUrl?.trim().slice(0, 500);
  const validRef = ref && /^https?:\/\/.+/.test(ref) ? ref : undefined;

  return {
    id,
    title,
    artist,
    group,
    originalKey,
    capo,
    content,
    isFavorite,
    isProgressionOnly,
    validRef,
  };
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function subscribeSongs(
  onData: (songs: Song[], cloudIds: Set<string>) => void,
  onSyncError: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, SONGS_COLLECTION),
    orderBy('title'),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const songs: Song[] = [];
      const cloudIds = new Set<string>();

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        cloudIds.add(docSnap.id);
        songs.push({
          id: typeof data.id === 'string' ? data.id : docSnap.id,
          title: typeof data.title === 'string' ? data.title : 'Sem título',
          artist: typeof data.artist === 'string' ? data.artist : '',
          group: typeof data.group === 'string' ? data.group : 'Geral',
          originalKey: typeof data.originalKey === 'string' ? data.originalKey : 'C',
          capo: clampCapo(data.capo),
          content: typeof data.content === 'string' ? data.content : '',
          isFavorite: Boolean(data.isFavorite),
          referenceUrl: typeof data.referenceUrl === 'string' ? data.referenceUrl : undefined,
          isProgressionOnly: Boolean(data.isProgressionOnly),
          createdAt: timestampToMs(data.createdAt),
          updatedAt: timestampToMs(data.updatedAt),
        });
      });

      onData(songs, cloudIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, SONGS_COLLECTION);
      } catch (wrapped) {
        onSyncError(wrapped);
      }
    }
  );
}

export async function saveSongToFirestore(
  song: Song,
  existsInCloud: boolean
): Promise<void> {
  const f = buildSanitizedFields(song);
  const path = `${SONGS_COLLECTION}/${f.id}`;
  const docRef = doc(db, SONGS_COLLECTION, f.id);

  try {
    if (existsInCloud) {
      await updateDoc(docRef, {
        title: f.title,
        artist: f.artist,
        group: f.group,
        originalKey: f.originalKey,
        capo: f.capo,
        content: f.content,
        isFavorite: f.isFavorite,
        isProgressionOnly: f.isProgressionOnly,
        referenceUrl: f.validRef ? f.validRef : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: f.id,
        title: f.title,
        artist: f.artist,
        group: f.group,
        originalKey: f.originalKey,
        capo: f.capo,
        content: f.content,
        isFavorite: f.isFavorite,
        isProgressionOnly: f.isProgressionOnly,
        ...(f.validRef ? { referenceUrl: f.validRef } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteSongFromFirestore(songId: string): Promise<void> {
  const id = sanitizeId(songId);
  const path = `${SONGS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, SONGS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSongsBatchToFirestore(
  songs: Song[],
  existingCloudIds: Set<string>
): Promise<void> {
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < songs.length; i += CHUNK_SIZE) {
      const chunk = songs.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);

      for (const song of chunk) {
        const f = buildSanitizedFields(song);
        const docRef = doc(db, SONGS_COLLECTION, f.id);
        if (existingCloudIds.has(f.id)) {
          batch.update(docRef, {
            title: f.title,
            artist: f.artist,
            group: f.group,
            originalKey: f.originalKey,
            capo: f.capo,
            content: f.content,
            isFavorite: f.isFavorite,
            isProgressionOnly: f.isProgressionOnly,
            referenceUrl: f.validRef ? f.validRef : deleteField(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(docRef, {
            id: f.id,
            title: f.title,
            artist: f.artist,
            group: f.group,
            originalKey: f.originalKey,
            capo: f.capo,
            content: f.content,
            isFavorite: f.isFavorite,
            isProgressionOnly: f.isProgressionOnly,
            ...(f.validRef ? { referenceUrl: f.validRef } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SONGS_COLLECTION);
  }
}

export async function replaceAllSongsInFirestore(
  nextSongs: Song[],
  existingCloudIds: Set<string>
): Promise<void> {
  const nextIds = new Set(nextSongs.map((s) => sanitizeId(s.id)));
  const toDelete = Array.from(existingCloudIds).filter((id) => !nextIds.has(id));

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
      const chunk = toDelete.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, SONGS_COLLECTION, id));
      }
      await batch.commit();
    }

    if (nextSongs.length > 0) {
      await saveSongsBatchToFirestore(nextSongs, existingCloudIds);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SONGS_COLLECTION);
  }
}

import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SavedSetlist } from '../types';

const SETLIST_COLLECTION = 'setlists';
const CURRENT_SETLIST_ID = 'current';
const SETLIST_PATH = `${SETLIST_COLLECTION}/${CURRENT_SETLIST_ID}`;

const SAVED_SETLISTS_COLLECTION = 'savedSetlists';
const MAX_SAVED_SETLISTS = 50;

function sanitizeSongIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim() && !seen.has(item)) {
      seen.add(item);
      result.push(item);
      if (result.length >= 100) break;
    }
  }
  return result;
}

function toMillis(value: unknown, fallback: number): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function getTodayLabel(): string {
  return new Date()
    .toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    })
    .slice(0, 40);
}

export function subscribeCurrentSetlist(
  onData: (songIds: string[]) => void,
  onSyncError: (err: unknown) => void
): () => void {
  const docRef = doc(db, SETLIST_COLLECTION, CURRENT_SETLIST_ID);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData([]);
        return;
      }
      const data = snapshot.data();
      onData(sanitizeSongIds(data.songIds));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, SETLIST_PATH);
      } catch (wrapped) {
        onSyncError(wrapped);
      }
    }
  );
}

export async function saveCurrentSetlistToFirestore(songIds: string[]): Promise<void> {
  const cleaned = sanitizeSongIds(songIds);
  const docRef = doc(db, SETLIST_COLLECTION, CURRENT_SETLIST_ID);

  try {
    await setDoc(docRef, {
      id: CURRENT_SETLIST_ID,
      songIds: cleaned,
      dateLabel: getTodayLabel(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SETLIST_PATH);
  }
}

export function subscribeSavedSetlists(
  onData: (items: SavedSetlist[], cloudIds: Set<string>) => void,
  onSyncError: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, SAVED_SETLISTS_COLLECTION),
    orderBy('updatedAt', 'desc'),
    limit(MAX_SAVED_SETLISTS)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedSetlist[] = [];
      const cloudIds = new Set<string>();
      const now = Date.now();

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const id = typeof data.id === 'string' && data.id ? data.id : docSnap.id;
        const name = typeof data.name === 'string' ? data.name.trim() : '';
        const songIds = sanitizeSongIds(data.songIds);
        if (!name || songIds.length === 0) continue;

        cloudIds.add(id);
        items.push({
          id,
          name: name.slice(0, 80),
          songIds,
          dateLabel: typeof data.dateLabel === 'string' ? data.dateLabel.slice(0, 40) : '',
          createdAt: toMillis(data.createdAt, now),
          updatedAt: toMillis(data.updatedAt, now),
        });
      }

      onData(items, cloudIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, SAVED_SETLISTS_COLLECTION);
      } catch (wrapped) {
        onSyncError(wrapped);
      }
    }
  );
}

export async function saveNamedSetlistToFirestore(
  setlist: SavedSetlist,
  existsInCloud: boolean
): Promise<void> {
  const cleanedIds = sanitizeSongIds(setlist.songIds);
  const name = setlist.name.trim().slice(0, 80);
  if (!name || cleanedIds.length === 0) return;

  const docPath = `${SAVED_SETLISTS_COLLECTION}/${setlist.id}`;
  const docRef = doc(db, SAVED_SETLISTS_COLLECTION, setlist.id);

  try {
    if (existsInCloud) {
      await updateDoc(docRef, {
        name,
        songIds: cleanedIds,
        dateLabel: (setlist.dateLabel || getTodayLabel()).slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: setlist.id,
        name,
        songIds: cleanedIds,
        dateLabel: (setlist.dateLabel || getTodayLabel()).slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }
}

export async function deleteSavedSetlistFromFirestore(setlistId: string): Promise<void> {
  const docPath = `${SAVED_SETLISTS_COLLECTION}/${setlistId}`;
  const docRef = doc(db, SAVED_SETLISTS_COLLECTION, setlistId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

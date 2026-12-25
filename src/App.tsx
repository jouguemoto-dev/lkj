import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { SavedSetlist, ScrollSpeed, Song, ThemeMode, UserPreferences } from './types';
import {
  DEFAULT_PREFERENCES,
  deleteSongById,
  initializeDatabase,
  normalizeTitleForMatch,
  putSong,
  putSongsBulk,
  replaceAllSongs,
  savePreferences,
} from './utils/db';
import {
  deleteSongFromFirestore,
  replaceAllSongsInFirestore,
  saveSongsBatchToFirestore,
  saveSongToFirestore,
  subscribeSongs,
} from './utils/firestoreSongs';
import {
  deleteSavedSetlistFromFirestore,
  saveCurrentSetlistToFirestore,
  saveNamedSetlistToFirestore,
  subscribeCurrentSetlist,
  subscribeSavedSetlists,
} from './utils/firestoreSetlist';
import { importPdfChordSheet } from './utils/pdfImporter';
import { hasOnlyChordProgressions } from './utils/links';
import { HomeView } from './components/HomeView';
import { StageView } from './components/StageView';
import { EditorView, SaveSongInput } from './components/EditorView';
import { BackupModal } from './components/BackupModal';

type AppScreen =
  | { type: 'home' }
  | { type: 'stage'; songId: string }
  | { type: 'editor'; songId?: string; triggerPaste?: boolean; formKey?: number };

interface ToastMessage {
  kind: 'success' | 'error';
  text: string;
}

export default function App() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [isLoading, setIsLoading] = useState(true);
  const [screen, setScreen] = useState<AppScreen>({ type: 'home' });
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [setlistIds, setSetlistIds] = useState<string[]>([]);
  const [savedSetlists, setSavedSetlists] = useState<SavedSetlist[]>([]);
  const [activeQueueIds, setActiveQueueIds] = useState<string[]>([]);
  const [isSetlistQueue, setIsSetlistQueue] = useState(false);

  const cloudIdsRef = useRef<Set<string>>(new Set());
  const savedSetlistCloudIdsRef = useRef<Set<string>>(new Set());
  const initialLocalSongsRef = useRef<Song[]>([]);
  const hasMigratedLocalRef = useRef(false);

  useEffect(() => {
    let active = true;
    let unsubscribeFirestore: (() => void) | null = null;
    let unsubscribeSetlist: (() => void) | null = null;
    let unsubscribeSavedSetlists: (() => void) | null = null;

    initializeDatabase()
      .then(({ songs: loadedSongs, preferences }) => {
        if (!active) return;
        initialLocalSongsRef.current = loadedSongs;
        setSongs(loadedSongs);
        setPrefs(preferences);
        setSetlistIds(preferences.setlistIds ?? []);
        setSavedSetlists(preferences.savedSetlists ?? []);
        setIsLoading(false);

        unsubscribeSetlist = subscribeCurrentSetlist(
          (cloudSetlistIds) => {
            if (!active) return;
            setSetlistIds(cloudSetlistIds);
            void savePreferences({ setlistIds: cloudSetlistIds }).catch(() => {});
          },
          () => {
            // Keep local cached setlist silently if cloud read fails
          }
        );

        unsubscribeSavedSetlists = subscribeSavedSetlists(
          (cloudSaved, cloudIds) => {
            if (!active) return;
            savedSetlistCloudIdsRef.current = cloudIds;
            setSavedSetlists(cloudSaved);
            void savePreferences({ savedSetlists: cloudSaved }).catch(() => {});
          },
          () => {
            // Keep local cached saved setlists silently if cloud read fails
          }
        );

        unsubscribeFirestore = subscribeSongs(
          (cloudSongs, cloudIds) => {
            if (!active) return;
            cloudIdsRef.current = cloudIds;

            // One-time migration if user already created local songs before Firestore existed
            if (
              !hasMigratedLocalRef.current &&
              cloudSongs.length === 0 &&
              initialLocalSongsRef.current.length > 0
            ) {
              hasMigratedLocalRef.current = true;
              const toMigrate = initialLocalSongsRef.current;
              void saveSongsBatchToFirestore(toMigrate, new Set()).catch(() => {});
              return;
            }

            hasMigratedLocalRef.current = true;
            setSongs(cloudSongs);
            void replaceAllSongs(cloudSongs).catch(() => {});
          },
          (err) => {
            if (!active) return;
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('Quota exceeded')) {
              setToast({
                kind: 'error',
                text: 'Cota diária gratuita do banco de dados atingida. Os dados locais continuam disponíveis offline.',
              });
            }
          }
        );
      })
      .catch(() => {
        if (!active) return;
        setIsLoading(false);
        setToast({
          kind: 'error',
          text: 'Não foi possível acessar o armazenamento local do navegador.',
        });
      });

    return () => {
      active = false;
      if (unsubscribeFirestore) unsubscribeFirestore();
      if (unsubscribeSetlist) unsubscribeSetlist();
      if (unsubscribeSavedSetlists) unsubscribeSavedSetlists();
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeTheme: ThemeMode = prefs.theme ?? 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', activeTheme === 'dark' ? '#09090b' : '#fafafa');
    }
    try {
      localStorage.setItem('cifras-theme', activeTheme);
    } catch {
      // Ignore storage errors
    }
  }, [activeTheme]);

  const reportCloudError = useCallback((err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('Quota exceeded')) {
      setToast({
        kind: 'error',
        text: 'Cota diária gratuita do Firestore atingida. A alteração foi salva localmente.',
      });
    } else if (!navigator.onLine) {
      // Offline: local IndexedDB already persisted cleanly
    } else {
      setToast({
        kind: 'error',
        text: 'Não foi possível sincronizar com o banco de dados na nuvem.',
      });
    }
  }, []);

  const handleToggleFavorite = useCallback(
    async (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      if (!target) return;
      const updated: Song = {
        ...target,
        isFavorite: !target.isFavorite,
        updatedAt: Date.now(),
      };
      await putSong(updated);
      setSongs((prev) => prev.map((s) => (s.id === songId ? updated : s)));
      try {
        await saveSongToFirestore(updated, cloudIdsRef.current.has(updated.id));
      } catch (err) {
        reportCloudError(err);
      }
    },
    [songs, reportCloudError]
  );

  const persistSetlist = useCallback(
    async (nextIds: string[]) => {
      setSetlistIds(nextIds);
      await savePreferences({ setlistIds: nextIds });
      try {
        await saveCurrentSetlistToFirestore(nextIds);
      } catch (err) {
        reportCloudError(err);
      }
    },
    [reportCloudError]
  );

  const handleToggleSetlist = useCallback(
    async (songId: string) => {
      const exists = setlistIds.includes(songId);
      const next = exists ? setlistIds.filter((id) => id !== songId) : [...setlistIds, songId];
      await persistSetlist(next);
      setToast({
        kind: 'success',
        text: exists ? 'Removida do culto de hoje.' : 'Adicionada ao culto de hoje.',
      });
    },
    [setlistIds, persistSetlist]
  );

  const handleMoveSetlist = useCallback(
    async (songId: string, direction: 'up' | 'down') => {
      const idx = setlistIds.indexOf(songId);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= setlistIds.length) return;
      const next = [...setlistIds];
      const temp = next[idx];
      next[idx] = next[swapIdx];
      next[swapIdx] = temp;
      await persistSetlist(next);
    },
    [setlistIds, persistSetlist]
  );

  const handleClearSetlist = useCallback(async () => {
    await persistSetlist([]);
    setToast({ kind: 'success', text: 'Nova ordem do culto pronta.' });
  }, [persistSetlist]);

  const handleSaveCurrentSetlist = useCallback(
    async (rawName: string, createNewAfter: boolean) => {
      const name = rawName.trim().slice(0, 80);
      const validIds = setlistIds.filter((id) => songs.some((s) => s.id === id));
      if (!name || validIds.length === 0) return;

      const now = Date.now();
      const dateLabel = new Date().toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      });
      const record: SavedSetlist = {
        id: crypto.randomUUID(),
        name,
        songIds: validIds,
        dateLabel,
        createdAt: now,
        updatedAt: now,
      };

      const nextSaved = [record, ...savedSetlists];
      setSavedSetlists(nextSaved);
      await savePreferences({ savedSetlists: nextSaved });

      try {
        await saveNamedSetlistToFirestore(record, savedSetlistCloudIdsRef.current.has(record.id));
      } catch (err) {
        reportCloudError(err);
      }

      if (createNewAfter) {
        await persistSetlist([]);
        setToast({
          kind: 'success',
          text: `"${name}" salva e nova ordem iniciada.`,
        });
      } else {
        setToast({
          kind: 'success',
          text: `Ordem "${name}" salva.`,
        });
      }
    },
    [setlistIds, songs, savedSetlists, reportCloudError, persistSetlist]
  );

  const handleLoadSavedSetlist = useCallback(
    async (saved: SavedSetlist) => {
      const validIds = saved.songIds.filter((id) => songs.some((s) => s.id === id));
      await persistSetlist(validIds);
      setToast({
        kind: 'success',
        text:
          validIds.length === 0
            ? `As músicas de "${saved.name}" não estão mais no repertório.`
            : `Ordem "${saved.name}" carregada.`,
      });
    },
    [songs, persistSetlist]
  );

  const handleDeleteSavedSetlist = useCallback(
    async (setlistId: string) => {
      const nextSaved = savedSetlists.filter((item) => item.id !== setlistId);
      setSavedSetlists(nextSaved);
      await savePreferences({ savedSetlists: nextSaved });
      setToast({ kind: 'success', text: 'Ordem salva excluída.' });
      try {
        await deleteSavedSetlistFromFirestore(setlistId);
      } catch (err) {
        reportCloudError(err);
      }
    },
    [savedSetlists, reportCloudError]
  );

  const handleDeleteSong = useCallback(
    async (songId: string) => {
      await deleteSongById(songId);
      setSongs((prev) => prev.filter((s) => s.id !== songId));
      if (setlistIds.includes(songId)) {
        const nextSetlist = setlistIds.filter((id) => id !== songId);
        void persistSetlist(nextSetlist);
      }
      setToast({ kind: 'success', text: 'Música excluída.' });
      try {
        await deleteSongFromFirestore(songId);
      } catch (err) {
        reportCloudError(err);
      }
    },
    [reportCloudError, setlistIds, persistSetlist]
  );

  const handleDuplicateSong = useCallback(
    async (songId: string) => {
      const source = songs.find((s) => s.id === songId);
      if (!source) return;
      const now = Date.now();
      const copy: Song = {
        ...source,
        id: crypto.randomUUID(),
        title: `${source.title} (Cópia)`,
        isFavorite: false,
        createdAt: now,
        updatedAt: now,
      };
      await putSong(copy);
      setSongs((prev) => [...prev, copy]);
      setToast({ kind: 'success', text: `"${copy.title}" criada.` });
      try {
        await saveSongToFirestore(copy, false);
      } catch (err) {
        reportCloudError(err);
      }
    },
    [songs, reportCloudError]
  );

  const handleSaveSong = useCallback(
    async (data: SaveSongInput, createAnother = false) => {
      const now = Date.now();
      const existing = data.id ? songs.find((s) => s.id === data.id) : undefined;
      const saved: Song = {
        id: existing?.id || crypto.randomUUID(),
        title: data.title,
        artist: data.artist,
        group: data.group,
        originalKey: data.originalKey,
        capo: data.capo ?? 0,
        content: data.content,
        isFavorite: data.isFavorite,
        referenceUrl: data.referenceUrl,
        isProgressionOnly: data.isProgressionOnly,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      await putSong(saved);
      setSongs((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [...prev, saved];
      });

      try {
        await saveSongToFirestore(saved, cloudIdsRef.current.has(saved.id));
      } catch (err) {
        reportCloudError(err);
      }

      if (createAnother) {
        setToast({
          kind: 'success',
          text: `"${saved.title}" salva! Cadastre a próxima música.`,
        });
        setScreen({ type: 'editor', formKey: Date.now() });
      } else {
        setScreen({ type: 'stage', songId: saved.id });
      }
    },
    [songs, reportCloudError]
  );

  const handleBatchSave = useCallback(
    async (items: SaveSongInput[]) => {
      const now = Date.now();
      const created: Song[] = items.map((item, idx) => ({
        id: crypto.randomUUID(),
        title: item.title,
        artist: item.artist,
        group: item.group,
        originalKey: item.originalKey,
        capo: item.capo ?? 0,
        content: item.content,
        isFavorite: item.isFavorite,
        referenceUrl: item.referenceUrl,
        isProgressionOnly: item.isProgressionOnly,
        createdAt: now + idx,
        updatedAt: now + idx,
      }));

      await putSongsBulk(created);
      setSongs((prev) => [...prev, ...created]);
      setScreen({ type: 'home' });
      setToast({
        kind: 'success',
        text: `${created.length} ${
          created.length === 1 ? 'música cadastrada' : 'músicas cadastradas'
        } com sucesso.`,
      });

      try {
        await saveSongsBatchToFirestore(created, cloudIdsRef.current);
      } catch (err) {
        reportCloudError(err);
      }
    },
    [reportCloudError]
  );

  const handleImportPdfFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (files.length === 0) {
        setToast({ kind: 'error', text: 'Selecione um arquivo no formato .pdf.' });
        return;
      }

      setPdfBusy(true);
      try {
        let lastImportedId = '';
        let currentSongs = [...songs];
        const changedSongs: Song[] = [];

        for (const file of files) {
          const parsed = await importPdfChordSheet(file);
          const normalizedImportTitle = normalizeTitleForMatch(parsed.title);
          const match = currentSongs.find(
            (s) => normalizeTitleForMatch(s.title) === normalizedImportTitle
          );
          const now = Date.now();

          if (match) {
            const updated: Song = {
              ...match,
              artist: parsed.artist || match.artist,
              originalKey: parsed.originalKey,
              content: parsed.content,
              isProgressionOnly: hasOnlyChordProgressions(parsed.content),
              updatedAt: now,
            };
            await putSong(updated);
            currentSongs = currentSongs.map((s) => (s.id === updated.id ? updated : s));
            changedSongs.push(updated);
            lastImportedId = updated.id;
          } else {
            const created: Song = {
              id: crypto.randomUUID(),
              title: parsed.title,
              artist: parsed.artist,
              group: 'Geral',
              originalKey: parsed.originalKey,
              capo: 0,
              content: parsed.content,
              isFavorite: false,
              isProgressionOnly: hasOnlyChordProgressions(parsed.content),
              createdAt: now,
              updatedAt: now,
            };
            await putSong(created);
            currentSongs.push(created);
            changedSongs.push(created);
            lastImportedId = created.id;
          }
        }

        setSongs(currentSongs);

        if (changedSongs.length > 0) {
          try {
            await saveSongsBatchToFirestore(changedSongs, cloudIdsRef.current);
          } catch (err) {
            reportCloudError(err);
          }
        }

        if (lastImportedId) {
          setScreen({ type: 'stage', songId: lastImportedId });
          setToast({
            kind: 'success',
            text:
              files.length === 1
                ? 'PDF importado e pronto para tocar.'
                : `${files.length} PDFs importados com sucesso.`,
          });
        }
      } catch (err) {
        setToast({
          kind: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Não foi possível ler o arquivo PDF.',
        });
      } finally {
        setPdfBusy(false);
      }
    },
    [songs, reportCloudError]
  );

  const handleChangeFontSize = useCallback(async (next: number) => {
    setPrefs((prev) => ({ ...prev, fontSize: next }));
    await savePreferences({ fontSize: next });
  }, []);

  const handleChangeScrollSpeed = useCallback(async (next: ScrollSpeed) => {
    setPrefs((prev) => ({ ...prev, scrollSpeed: next }));
    await savePreferences({ scrollSpeed: next });
  }, []);

  const handleToggleTheme = useCallback(async () => {
    const next: ThemeMode = (prefs.theme ?? 'dark') === 'dark' ? 'light' : 'dark';
    setPrefs((prev) => ({ ...prev, theme: next }));
    await savePreferences({ theme: next });
  }, [prefs.theme]);

  const handleRestoreMerge = useCallback(
    async (imported: Song[]) => {
      const mergedMap = new Map<string, Song>();
      for (const s of songs) mergedMap.set(s.id, s);

      const touched: Song[] = [];
      for (const imp of imported) {
        const byId = mergedMap.get(imp.id);
        if (byId) {
          mergedMap.set(imp.id, imp);
          touched.push(imp);
          continue;
        }
        const byTitle = Array.from(mergedMap.values()).find(
          (s) => normalizeTitleForMatch(s.title) === normalizeTitleForMatch(imp.title)
        );
        if (byTitle) {
          const updated = { ...imp, id: byTitle.id };
          mergedMap.set(byTitle.id, updated);
          touched.push(updated);
        } else {
          mergedMap.set(imp.id, imp);
          touched.push(imp);
        }
      }

      const mergedList = Array.from(mergedMap.values());
      await putSongsBulk(mergedList);
      setSongs(mergedList);

      if (touched.length > 0) {
        try {
          await saveSongsBatchToFirestore(touched, cloudIdsRef.current);
        } catch (err) {
          reportCloudError(err);
        }
      }
    },
    [songs, reportCloudError]
  );

  const handleRestoreReplace = useCallback(
    async (imported: Song[]) => {
      await replaceAllSongs(imported);
      setSongs(imported);
      try {
        await replaceAllSongsInFirestore(imported, cloudIdsRef.current);
      } catch (err) {
        reportCloudError(err);
      }
    },
    [reportCloudError]
  );

  const handleClearAllSongs = useCallback(async () => {
    await replaceAllSongs([]);
    setSongs([]);
    await persistSetlist([]);
    try {
      await replaceAllSongsInFirestore([], cloudIdsRef.current);
    } catch (err) {
      reportCloudError(err);
    }
  }, [reportCloudError, persistSetlist]);

  const handleSaveKeyAndCapo = useCallback(
    async (songId: string, nextOriginalKey: string, nextContent: string, nextCapo: number) => {
      const target = songs.find((s) => s.id === songId);
      if (!target) return;
      const updated: Song = {
        ...target,
        originalKey: nextOriginalKey,
        content: nextContent,
        capo: nextCapo,
        updatedAt: Date.now(),
      };
      await putSong(updated);
      setSongs((prev) => prev.map((s) => (s.id === songId ? updated : s)));
      try {
        await saveSongToFirestore(updated, cloudIdsRef.current.has(updated.id));
      } catch (err) {
        reportCloudError(err);
      }
      setToast({
        kind: 'success',
        text:
          nextCapo > 0
            ? `Salvo: tom ${nextOriginalKey} com capotraste na ${nextCapo}ª casa.`
            : `Salvo: tom ${nextOriginalKey} (sem capotraste).`,
      });
    },
    [songs, reportCloudError]
  );

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-zinc-50 dark:bg-[#09090b] text-zinc-500 dark:text-zinc-400 flex items-center justify-center text-sm">
        Carregando repertório...
      </div>
    );
  }

  const activeSong =
    screen.type === 'stage' || (screen.type === 'editor' && screen.songId)
      ? songs.find((s) => s.id === screen.songId)
      : undefined;

  const validQueueIds = activeQueueIds.filter((id) => songs.some((s) => s.id === id));
  const currentQueueIndex =
    screen.type === 'stage' && activeSong ? validQueueIds.indexOf(activeSong.id) : -1;
  const prevSongId = currentQueueIndex > 0 ? validQueueIds[currentQueueIndex - 1] : undefined;
  const nextSongId =
    currentQueueIndex >= 0 && currentQueueIndex < validQueueIds.length - 1
      ? validQueueIds[currentQueueIndex + 1]
      : undefined;
  const stageQueueInfo =
    currentQueueIndex >= 0 && validQueueIds.length > 1
      ? {
          index: currentQueueIndex,
          total: validQueueIds.length,
          prevTitle: prevSongId ? songs.find((s) => s.id === prevSongId)?.title : undefined,
          nextTitle: nextSongId ? songs.find((s) => s.id === nextSongId)?.title : undefined,
          isSetlist: isSetlistQueue,
        }
      : undefined;

  return (
    <>
      {screen.type === 'stage' && activeSong ? (
        <StageView
          song={activeSong}
          theme={activeTheme}
          fontSize={prefs.fontSize}
          scrollSpeed={prefs.scrollSpeed}
          queueInfo={stageQueueInfo}
          onPrevSong={
            prevSongId ? () => setScreen({ type: 'stage', songId: prevSongId }) : undefined
          }
          onNextSong={
            nextSongId ? () => setScreen({ type: 'stage', songId: nextSongId }) : undefined
          }
          onToggleTheme={handleToggleTheme}
          onChangeFontSize={handleChangeFontSize}
          onChangeScrollSpeed={handleChangeScrollSpeed}
          onToggleFavorite={() => handleToggleFavorite(activeSong.id)}
          onSaveKeyAndCapo={(nextKey, nextContent, nextCapo) =>
            handleSaveKeyAndCapo(activeSong.id, nextKey, nextContent, nextCapo)
          }
          onBack={() => setScreen({ type: 'home' })}
          onEdit={(triggerPaste = false) =>
            setScreen({ type: 'editor', songId: activeSong.id, triggerPaste })
          }
        />
      ) : screen.type === 'editor' ? (
        <EditorView
          key={screen.songId || screen.formKey || 'new'}
          initialSong={activeSong}
          triggerPasteOnMount={screen.triggerPaste}
          onCancel={() =>
            activeSong
              ? setScreen({ type: 'stage', songId: activeSong.id })
              : setScreen({ type: 'home' })
          }
          onSave={handleSaveSong}
          onBatchSave={handleBatchSave}
        />
      ) : (
        <HomeView
          songs={songs}
          setlistIds={setlistIds}
          savedSetlists={savedSetlists}
          theme={activeTheme}
          onToggleTheme={handleToggleTheme}
          onOpenSong={(songId, queueIds, fromSetlist = false) => {
            setActiveQueueIds(queueIds);
            setIsSetlistQueue(fromSetlist);
            setScreen({ type: 'stage', songId });
          }}
          onNewSong={() => setScreen({ type: 'editor', formKey: Date.now() })}
          onEditSong={(songId) => setScreen({ type: 'editor', songId })}
          onDuplicateSong={handleDuplicateSong}
          onDeleteSong={handleDeleteSong}
          onToggleFavorite={handleToggleFavorite}
          onToggleSetlist={handleToggleSetlist}
          onMoveSetlist={handleMoveSetlist}
          onClearSetlist={handleClearSetlist}
          onSaveCurrentSetlist={handleSaveCurrentSetlist}
          onLoadSavedSetlist={handleLoadSavedSetlist}
          onDeleteSavedSetlist={handleDeleteSavedSetlist}
          onImportPdfFiles={handleImportPdfFiles}
          onOpenBackup={() => setShowBackupModal(true)}
          pdfBusy={pdfBusy}
        />
      )}

      {showBackupModal && (
        <BackupModal
          songs={songs}
          onClose={() => setShowBackupModal(false)}
          onRestoreMerge={handleRestoreMerge}
          onRestoreReplace={handleRestoreReplace}
          onClearAllSongs={handleClearAllSongs}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed top-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm rounded-xl border px-4 py-3 shadow-2xl flex items-start gap-2.5 text-xs sm:text-sm ${
            toast.kind === 'error'
              ? 'border-red-500/40 bg-white dark:bg-zinc-950 text-red-700 dark:text-red-200'
              : 'border-emerald-500/40 bg-white dark:bg-zinc-950 text-emerald-700 dark:text-emerald-200'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 -mr-1 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}

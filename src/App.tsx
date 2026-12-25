import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ScrollSpeed, Song, UserPreferences } from './types';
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
import { createInitialSeedSongs } from './utils/seedSongs';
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

  useEffect(() => {
    let active = true;
    initializeDatabase()
      .then(({ songs: loadedSongs, preferences }) => {
        if (!active) return;
        setSongs(loadedSongs);
        setPrefs(preferences);
        setIsLoading(false);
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
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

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
    },
    [songs]
  );

  const handleDeleteSong = useCallback(async (songId: string) => {
    await deleteSongById(songId);
    setSongs((prev) => prev.filter((s) => s.id !== songId));
    setToast({ kind: 'success', text: 'Música excluída.' });
  }, []);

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
    },
    [songs]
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
    [songs]
  );

  const handleBatchSave = useCallback(async (items: SaveSongInput[]) => {
    const now = Date.now();
    const created: Song[] = items.map((item, idx) => ({
      id: crypto.randomUUID(),
      title: item.title,
      artist: item.artist,
      group: item.group,
      originalKey: item.originalKey,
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
  }, []);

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
            lastImportedId = updated.id;
          } else {
            const created: Song = {
              id: crypto.randomUUID(),
              title: parsed.title,
              artist: parsed.artist,
              group: 'Geral',
              originalKey: parsed.originalKey,
              content: parsed.content,
              isFavorite: false,
              isProgressionOnly: hasOnlyChordProgressions(parsed.content),
              createdAt: now,
              updatedAt: now,
            };
            await putSong(created);
            currentSongs.push(created);
            lastImportedId = created.id;
          }
        }

        setSongs(currentSongs);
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
    [songs]
  );

  const handleChangeFontSize = useCallback(async (next: number) => {
    setPrefs((prev) => ({ ...prev, fontSize: next }));
    await savePreferences({ fontSize: next });
  }, []);

  const handleChangeScrollSpeed = useCallback(async (next: ScrollSpeed) => {
    setPrefs((prev) => ({ ...prev, scrollSpeed: next }));
    await savePreferences({ scrollSpeed: next });
  }, []);

  const handleRestoreMerge = useCallback(
    async (imported: Song[]) => {
      const mergedMap = new Map<string, Song>();
      for (const s of songs) mergedMap.set(s.id, s);

      for (const imp of imported) {
        const byId = mergedMap.get(imp.id);
        if (byId) {
          mergedMap.set(imp.id, imp);
          continue;
        }
        const byTitle = Array.from(mergedMap.values()).find(
          (s) => normalizeTitleForMatch(s.title) === normalizeTitleForMatch(imp.title)
        );
        if (byTitle) {
          mergedMap.set(byTitle.id, { ...imp, id: byTitle.id });
        } else {
          mergedMap.set(imp.id, imp);
        }
      }

      const mergedList = Array.from(mergedMap.values());
      await putSongsBulk(mergedList);
      setSongs(mergedList);
    },
    [songs]
  );

  const handleRestoreReplace = useCallback(async (imported: Song[]) => {
    await replaceAllSongs(imported);
    setSongs(imported);
  }, []);

  const handleIncludeSuggestedCatalog = useCallback(async () => {
    const catalog = createInitialSeedSongs();
    const existingIds = new Set(songs.map((s) => s.id));
    const existingTitles = new Set(songs.map((s) => normalizeTitleForMatch(s.title)));
    const additions = catalog.filter(
      (s) => !existingIds.has(s.id) && !existingTitles.has(normalizeTitleForMatch(s.title))
    );
    if (additions.length > 0) {
      await putSongsBulk(additions);
      setSongs((prev) => [...prev, ...additions]);
    }
    return additions.length;
  }, [songs]);

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-[#09090b] text-zinc-400 flex items-center justify-center text-sm">
        Carregando repertório...
      </div>
    );
  }

  const activeSong =
    screen.type === 'stage' || (screen.type === 'editor' && screen.songId)
      ? songs.find((s) => s.id === screen.songId)
      : undefined;

  return (
    <>
      {screen.type === 'stage' && activeSong ? (
        <StageView
          song={activeSong}
          fontSize={prefs.fontSize}
          scrollSpeed={prefs.scrollSpeed}
          onChangeFontSize={handleChangeFontSize}
          onChangeScrollSpeed={handleChangeScrollSpeed}
          onToggleFavorite={() => handleToggleFavorite(activeSong.id)}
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
          onOpenSong={(songId) => setScreen({ type: 'stage', songId })}
          onNewSong={() => setScreen({ type: 'editor', formKey: Date.now() })}
          onEditSong={(songId) => setScreen({ type: 'editor', songId })}
          onDuplicateSong={handleDuplicateSong}
          onDeleteSong={handleDeleteSong}
          onToggleFavorite={handleToggleFavorite}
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
          onIncludeSuggestedCatalog={handleIncludeSuggestedCatalog}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed top-4 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-2xl flex items-start gap-2.5 text-xs sm:text-sm ${
            toast.kind === 'error'
              ? 'border-red-500/40 bg-zinc-950 text-red-200'
              : 'border-emerald-500/40 bg-zinc-950 text-emerald-200'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-zinc-500 hover:text-zinc-200 -mr-1 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}

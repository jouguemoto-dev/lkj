import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileUp,
  HardDriveDownload,
  MoreVertical,
  Plus,
  Search,
  Star,
  X,
  Pencil,
  Copy,
  Trash2,
  WifiOff,
  Music2,
  Sun,
  Moon,
  ArrowUp,
  ArrowDown,
  ListMusic,
  Play,
  MinusCircle,
  BookmarkPlus,
  RotateCcw,
} from 'lucide-react';
import { SavedSetlist, Song, ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface HomeViewProps {
  songs: Song[];
  setlistIds: string[];
  savedSetlists: SavedSetlist[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSong: (songId: string, queueIds: string[], isSetlist?: boolean) => void;
  onNewSong: () => void;
  onEditSong: (songId: string) => void;
  onDuplicateSong: (songId: string) => void;
  onDeleteSong: (songId: string) => Promise<void>;
  onToggleFavorite: (songId: string) => Promise<void>;
  onToggleSetlist: (songId: string) => Promise<void>;
  onMoveSetlist: (songId: string, direction: 'up' | 'down') => Promise<void>;
  onClearSetlist: () => Promise<void>;
  onSaveCurrentSetlist: (name: string, createNewAfter: boolean) => Promise<void>;
  onLoadSavedSetlist: (saved: SavedSetlist) => Promise<void>;
  onDeleteSavedSetlist: (setlistId: string) => Promise<void>;
  onImportPdfFiles: (files: FileList | File[]) => Promise<void>;
  onOpenBackup: () => void;
  pdfBusy: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  songs,
  setlistIds,
  savedSetlists,
  theme,
  onToggleTheme,
  onOpenSong,
  onNewSong,
  onEditSong,
  onDuplicateSong,
  onDeleteSong,
  onToggleFavorite,
  onToggleSetlist,
  onMoveSetlist,
  onClearSetlist,
  onSaveCurrentSetlist,
  onLoadSavedSetlist,
  onDeleteSavedSetlist,
  onImportPdfFiles,
  onOpenBackup,
  pdfBusy,
}) => {
  const isOnline = useOnlineStatus();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'favorites' | 'setlist'>('all');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteSong, setConfirmDeleteSong] = useState<Song | null>(null);
  const [confirmClearSetlist, setConfirmClearSetlist] = useState(false);
  const [showSaveSetlistForm, setShowSaveSetlistForm] = useState(false);
  const [setlistNameInput, setSetlistNameInput] = useState('');
  const [savingSetlist, setSavingSetlist] = useState(false);
  const [confirmDeleteSavedId, setConfirmDeleteSavedId] = useState<string | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    if (openMenuId) {
      window.addEventListener('click', closeMenu);
      return () => window.removeEventListener('click', closeMenu);
    }
  }, [openMenuId]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const s of songs) {
      if (s.group && s.group.trim()) {
        set.add(s.group.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [songs]);

  const favoriteCount = useMemo(
    () => songs.filter((s) => s.isFavorite).length,
    [songs]
  );

  const songMap = useMemo(() => {
    const map = new Map<string, Song>();
    for (const s of songs) map.set(s.id, s);
    return map;
  }, [songs]);

  const setlistSongs = useMemo(() => {
    const list: Song[] = [];
    for (const id of setlistIds) {
      const s = songMap.get(id);
      if (s) list.push(s);
    }
    return list;
  }, [setlistIds, songMap]);

  const setlistPositionMap = useMemo(() => {
    const map = new Map<string, number>();
    setlistSongs.forEach((s, idx) => map.set(s.id, idx + 1));
    return map;
  }, [setlistSongs]);

  const filteredSongs = useMemo(() => {
    const q = search
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    if (viewMode === 'setlist') {
      return setlistSongs.filter((song) => {
        if (!q) return true;
        const haystack = [song.title, song.artist, song.group, song.originalKey]
          .join(' ')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    return songs
      .filter((song) => {
        if (viewMode === 'favorites' && !song.isFavorite) return false;
        if (selectedGroup !== 'ALL' && song.group !== selectedGroup) return false;
        if (!q) return true;

        const haystack = [song.title, song.artist, song.group, song.originalKey]
          .join(' ')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();

        return haystack.includes(q);
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }, [songs, setlistSongs, search, viewMode, selectedGroup]);

  const visibleQueueIds = useMemo(
    () => (viewMode === 'setlist' ? setlistSongs.map((s) => s.id) : filteredSongs.map((s) => s.id)),
    [viewMode, setlistSongs, filteredSongs]
  );

  const openSaveSetlistForm = () => {
    const today = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
    setSetlistNameInput(`Culto ${today}`);
    setConfirmClearSetlist(false);
    setShowSaveSetlistForm(true);
  };

  const submitSaveSetlist = async (createNewAfter: boolean) => {
    const trimmed = setlistNameInput.trim();
    if (!trimmed || savingSetlist) return;
    setSavingSetlist(true);
    try {
      await onSaveCurrentSetlist(trimmed, createNewAfter);
      setShowSaveSetlistForm(false);
      setSetlistNameInput('');
    } finally {
      setSavingSetlist(false);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingPdf(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingPdf(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingPdf(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onImportPdfFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="min-h-dvh bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 flex flex-col"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Minimalist 1-line Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-900 bg-zinc-50/90 dark:bg-[#09090b]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="Logo Cifras do Louvor"
              className="w-7 h-7 rounded-lg shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="text-sm sm:text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              Cifras do Louvor
            </span>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <PWAInstallButton variant="header" />

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
              className="inline-flex items-center justify-center min-h-[40px] min-w-[38px] sm:min-w-[40px] rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-900 transition-colors shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <input
              ref={pdfInputRef}
              type="file"
              multiple
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void onImportPdfFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={pdfBusy}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[38px] sm:min-w-[40px] px-1.5 sm:px-2.5 py-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-900 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              title="Importar cifra em PDF"
              aria-label="Importar cifra em PDF"
            >
              <FileUp className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{pdfBusy ? 'Lendo...' : 'Importar PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenBackup}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[38px] sm:min-w-[40px] px-1.5 sm:px-2.5 py-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-900 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Backup e restauração"
              aria-label="Backup e restauração"
            >
              <HardDriveDownload className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            <button
              type="button"
              onClick={onNewSong}
              className="ml-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden min-[410px]:inline">Nova música</span>
              <span className="min-[410px]:hidden">Nova</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 pb-12 sm:py-8">
        <PWAInstallButton variant="mobile-banner" />

        {/* Search & Clean Filter Strip */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar música, artista, grupo ou tom..."
                aria-label="Pesquisar músicas"
                className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/40 pl-10 pr-12 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-700 focus:bg-white dark:focus:bg-zinc-900/70 transition-colors"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  aria-label="Limpar pesquisa"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden md:inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-mono text-zinc-400 dark:text-zinc-500 border border-zinc-200 dark:border-zinc-800 rounded bg-zinc-50 dark:bg-zinc-950 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  /
                </kbd>
              )}
            </div>

            {/* Quiet Segmented View Filter */}
            <div className="flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-900/40 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`flex-1 sm:flex-initial min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  viewMode === 'all'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs dark:shadow-none'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Todas ({songs.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('favorites')}
                className={`flex-1 sm:flex-initial min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  viewMode === 'favorites'
                    ? 'bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-400 shadow-xs dark:shadow-none'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Favoritas ({favoriteCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('setlist');
                  setConfirmClearSetlist(false);
                  setShowSaveSetlistForm(false);
                  setConfirmDeleteSavedId(null);
                }}
                className={`flex-1 sm:flex-initial min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  viewMode === 'setlist'
                    ? 'bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-400 shadow-xs dark:shadow-none'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Culto ({setlistSongs.length})
              </button>
            </div>
          </div>

          {/* Minimal Horizontal Group Tabs (hidden while editing daily setlist) */}
          {viewMode !== 'setlist' && groups.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-zinc-200 dark:border-zinc-900 pb-2">
              <button
                type="button"
                onClick={() => setSelectedGroup('ALL')}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedGroup === 'ALL'
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-amber-700 dark:text-amber-300'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-900/50'
                }`}
              >
                Todos os grupos
              </button>
              {groups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setSelectedGroup(grp)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedGroup === grp
                      ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-amber-700 dark:text-amber-300'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-900/50'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Daily Setlist Compact Header Strip + Inline Save Form */}
        {viewMode === 'setlist' && setlistSongs.length > 0 && (
          <div className="mt-3 border-b border-zinc-200 dark:border-zinc-900 pb-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Ordem atual · {setlistSongs.length}{' '}
                {setlistSongs.length === 1 ? 'música' : 'músicas'}
              </span>
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {confirmClearSetlist ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmClearSetlist(false)}
                      className="min-h-[34px] px-2.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmClearSetlist(false);
                        setShowSaveSetlistForm(false);
                        await onClearSetlist();
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-500 cursor-pointer whitespace-nowrap"
                    >
                      Criar nova (limpar)
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (showSaveSetlistForm) {
                          setShowSaveSetlistForm(false);
                        } else {
                          openSaveSetlistForm();
                        }
                      }}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        showSaveSetlistForm
                          ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>Salvar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSaveSetlistForm(false);
                        setConfirmClearSetlist(true);
                      }}
                      title="Limpar a ordem atual para começar uma nova"
                      className="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Nova</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSong(setlistSongs[0].id, visibleQueueIds, true)}
                      className="min-h-[34px] px-3 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Iniciar</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {showSaveSetlistForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitSaveSetlist(false);
                }}
                className="mt-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-3 space-y-2.5"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="setlist-name-input"
                    className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Nome desta ordem
                  </label>
                  <input
                    id="setlist-name-input"
                    type="text"
                    maxLength={80}
                    value={setlistNameInput}
                    onChange={(e) => setSetlistNameInput(e.target.value)}
                    placeholder="Ex.: Culto de Domingo 28/12"
                    autoFocus
                    className="w-full min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSaveSetlistForm(false)}
                    disabled={savingSetlist}
                    className="min-h-[36px] px-3 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!setlistNameInput.trim() || savingSetlist}
                    className="min-h-[36px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    disabled={!setlistNameInput.trim() || savingSetlist}
                    onClick={() => void submitSaveSetlist(true)}
                    className="min-h-[36px] px-3 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Salvar e criar nova
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Empty State or Song List */}
        {filteredSongs.length === 0 ? (
          <div className="py-16 sm:py-20 flex flex-col items-center justify-center text-center px-4">
            <div className="w-11 h-11 rounded-2xl border border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/40 flex items-center justify-center text-zinc-400 dark:text-zinc-500 shadow-xs dark:shadow-none">
              {viewMode === 'setlist' ? (
                <ListMusic className="w-5 h-5" />
              ) : (
                <Music2 className="w-5 h-5" />
              )}
            </div>
            <h2 className="mt-4 text-base font-medium text-zinc-800 dark:text-zinc-200">
              {viewMode === 'setlist' && setlistSongs.length === 0
                ? 'Nenhuma música no culto de hoje'
                : songs.length === 0
                ? 'Seu repertório está vazio'
                : 'Nenhuma música encontrada'}
            </h2>
            <p className="mt-1.5 max-w-sm text-sm text-zinc-500">
              {viewMode === 'setlist' && setlistSongs.length === 0
                ? 'Na aba Todas, toque em ⋮ e escolha “Adicionar ao culto” para montar a ordem do dia.'
                : songs.length === 0
                ? 'Cadastre sua primeira cifra ou importe um arquivo PDF para começar.'
                : 'Tente limpar a pesquisa ou selecionar outro filtro.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {viewMode === 'setlist' && setlistSongs.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
                >
                  Ver todas as músicas
                </button>
              ) : (
                <>
                  {(search || viewMode !== 'all' || selectedGroup !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setViewMode('all');
                        setSelectedGroup('ALL');
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  )}
                  {songs.length === 0 && (
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      disabled={pdfBusy}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                    >
                      Importar PDF
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onNewSong}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
                  >
                    Cadastrar música
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div
            className={
              viewMode === 'setlist'
                ? 'mt-1.5 grid grid-cols-1'
                : 'mt-3 sm:mt-5 grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8'
            }
          >
            {filteredSongs.map((song) => {
              const subtitleParts = [song.artist, song.group].filter(Boolean);
              const menuOpen = openMenuId === song.id;
              const setlistPos = setlistPositionMap.get(song.id);
              const isInSetlist = setlistPos !== undefined;
              const setlistIndex = isInSetlist ? setlistPos - 1 : -1;
              const isSetlistView = viewMode === 'setlist';
              const canReorder = isSetlistView && !search.trim();

              return (
                <div
                  key={song.id}
                  className="group relative flex items-center justify-between gap-1.5 sm:gap-2 min-h-[48px] sm:min-h-[56px] py-1 sm:py-1.5 border-b border-zinc-200/80 dark:border-zinc-900/90 hover:bg-zinc-100/80 dark:hover:bg-zinc-900/35 rounded-lg px-1.5 -mx-1.5 sm:px-2.5 sm:-mx-2.5 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSong(song.id, visibleQueueIds, isSetlistView)}
                    className="flex-1 min-w-0 text-left py-0.5 flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                  >
                    {isInSetlist && (
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 ${
                          isSetlistView
                            ? 'w-5 text-center font-semibold text-amber-600 dark:text-amber-400'
                            : 'font-semibold text-amber-600/90 dark:text-amber-400/90'
                        }`}
                        title={`${setlistPos}ª música no culto`}
                      >
                        {setlistPos}.
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm sm:text-[15px] font-medium leading-snug text-zinc-900 dark:text-zinc-100 group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors truncate">
                        {song.title}
                      </div>
                      {subtitleParts.length > 0 && (
                        <div className="flex items-center gap-1 text-[11px] sm:text-xs leading-tight text-zinc-500 truncate">
                          {subtitleParts.map((part, i) => (
                            <React.Fragment key={i}>
                              {i > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="text-zinc-300 dark:text-zinc-700"
                                >
                                  ·
                                </span>
                              )}
                              <span className="truncate">{part}</span>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <span
                      className="font-mono text-xs sm:text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums px-1 sm:px-2 text-right whitespace-nowrap"
                      title={
                        song.capo && song.capo > 0
                          ? `Tom: ${song.originalKey} · Capo ${song.capo}ª casa`
                          : `Tom original: ${song.originalKey}`
                      }
                    >
                      {song.originalKey}
                      {song.capo && song.capo > 0 ? (
                        <span className="text-[11px] font-normal text-zinc-400 dark:text-zinc-500 ml-1">
                          · C{song.capo}
                        </span>
                      ) : null}
                    </span>

                    {isSetlistView ? (
                      <>
                        {canReorder && (
                          <>
                            <button
                              type="button"
                              disabled={setlistIndex <= 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                void onMoveSetlist(song.id, 'up');
                              }}
                              aria-label={`Subir ${song.title} na ordem`}
                              className="min-h-[38px] min-w-[32px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={setlistIndex >= setlistSongs.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                void onMoveSetlist(song.id, 'down');
                              }}
                              aria-label={`Descer ${song.title} na ordem`}
                              className="min-h-[38px] min-w-[32px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleSetlist(song.id);
                          }}
                          aria-label={`Remover ${song.title} do culto`}
                          title="Remover do culto"
                          className="min-h-[38px] min-w-[34px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleFavorite(song.id);
                          }}
                          aria-label={
                            song.isFavorite ? 'Remover das favoritas' : 'Marcar como favorita'
                          }
                          className={`min-h-[38px] min-w-[36px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                            song.isFavorite
                              ? 'text-amber-500 dark:text-amber-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70'
                              : 'text-zinc-400 sm:text-zinc-300 dark:text-zinc-500 dark:sm:text-zinc-700 group-hover:text-zinc-600 dark:group-hover:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/50'
                          }`}
                        >
                          <Star
                            className="w-4 h-4"
                            fill={song.isFavorite ? 'currentColor' : 'none'}
                          />
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId(menuOpen ? null : song.id);
                            }}
                            aria-label={`Opções para ${song.title}`}
                            aria-expanded={menuOpen}
                            className="min-h-[38px] min-w-[34px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-lg text-zinc-400 sm:text-zinc-400 dark:text-zinc-500 dark:sm:text-zinc-600 group-hover:text-zinc-700 dark:group-hover:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-full mt-1 z-40 w-48 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1.5 shadow-2xl"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void onToggleSetlist(song.id);
                                }}
                                className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/10 cursor-pointer"
                              >
                                {isInSetlist ? (
                                  <>
                                    <MinusCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Remover do culto</span>
                                  </>
                                ) : (
                                  <>
                                    <ListMusic className="w-3.5 h-3.5 shrink-0" />
                                    <span>Adicionar ao culto</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onEditSong(song.id);
                                }}
                                className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onDuplicateSong(song.id);
                                }}
                                className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                <span>Duplicar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmDeleteSong(song);
                                }}
                                className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Excluir</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Saved Setlists Archive inside Culto tab */}
        {viewMode === 'setlist' && savedSetlists.length > 0 && (
          <section className="mt-8 pt-5 border-t border-zinc-200 dark:border-zinc-900">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2 tabular-nums">
              Ordens salvas ({savedSetlists.length})
            </h2>
            <div className="divide-y divide-zinc-200/80 dark:divide-zinc-900">
              {savedSetlists.map((saved) => {
                const validCount = saved.songIds.filter((id) => songMap.has(id)).length;
                const confirmingDelete = confirmDeleteSavedId === saved.id;

                return (
                  <div
                    key={saved.id}
                    className="flex items-center justify-between gap-2 py-2.5 min-h-[50px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {saved.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 tabular-nums truncate">
                        {validCount} {validCount === 1 ? 'música' : 'músicas'}
                        {saved.dateLabel ? ` · ${saved.dateLabel}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {confirmingDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSavedId(null)}
                            className="min-h-[34px] px-2 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            Não
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setConfirmDeleteSavedId(null);
                              await onDeleteSavedSetlist(saved.id);
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-500 cursor-pointer"
                          >
                            Excluir
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setShowSaveSetlistForm(false);
                              setConfirmClearSetlist(false);
                              void onLoadSavedSetlist(saved);
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-300 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3 shrink-0" />
                            <span>Carregar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSavedId(saved.id)}
                            aria-label={`Excluir ordem salva ${saved.name}`}
                            title="Excluir ordem salva"
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Discreet Offline Indicator only when disconnected */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-300 shadow-lg">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Modo offline ativo</span>
        </div>
      )}

      {/* Drag & Drop PDF Overlay */}
      {isDraggingPdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-6 pointer-events-none">
          <div className="w-full max-w-md rounded-2xl border-2 border-dashed border-amber-400 bg-white/95 dark:bg-zinc-950/90 p-8 text-center">
            <FileUp className="w-10 h-10 text-amber-500 dark:text-amber-400 mx-auto" />
            <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Solte o PDF da cifra aqui
            </h3>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              A importação acontece 100% offline direto no seu aparelho.
            </p>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (no window.confirm) */}
      {confirmDeleteSong && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl">
            <h3
              id="delete-modal-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Excluir música?
            </h3>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              Tem certeza que deseja excluir{' '}
              <strong className="text-zinc-900 dark:text-zinc-200">
                {confirmDeleteSong.title}
              </strong>
              ? Essa ação não pode ser desfeita.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteSong(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const targetId = confirmDeleteSong.id;
                  setConfirmDeleteSong(null);
                  await onDeleteSong(targetId);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

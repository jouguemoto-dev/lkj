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
} from 'lucide-react';
import { Song } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface HomeViewProps {
  songs: Song[];
  onOpenSong: (songId: string) => void;
  onNewSong: () => void;
  onEditSong: (songId: string) => void;
  onDuplicateSong: (songId: string) => void;
  onDeleteSong: (songId: string) => Promise<void>;
  onToggleFavorite: (songId: string) => Promise<void>;
  onImportPdfFiles: (files: FileList | File[]) => Promise<void>;
  onOpenBackup: () => void;
  pdfBusy: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  songs,
  onOpenSong,
  onNewSong,
  onEditSong,
  onDuplicateSong,
  onDeleteSong,
  onToggleFavorite,
  onImportPdfFiles,
  onOpenBackup,
  pdfBusy,
}) => {
  const isOnline = useOnlineStatus();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'favorites'>('all');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteSong, setConfirmDeleteSong] = useState<Song | null>(null);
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

  const filteredSongs = useMemo(() => {
    const q = search
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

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
  }, [songs, search, viewMode, selectedGroup]);

  const groupedByLetter = useMemo(() => {
    const map = new Map<string, Song[]>();
    for (const song of filteredSongs) {
      const firstChar = song.title
        .trim()
        .charAt(0)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
      const letter = /[A-Z]/.test(firstChar) ? firstChar : '#';
      const existing = map.get(letter);
      if (existing) {
        existing.push(song);
      } else {
        map.set(letter, [song]);
      }
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
  }, [filteredSongs]);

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
      className="min-h-dvh bg-[#09090b] text-zinc-100 flex flex-col"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Compact 1-line Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <img
              src="/icon.svg"
              alt="Logo Cifras do Louvor"
              className="w-8 h-8 rounded-lg shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="text-base sm:text-lg font-semibold tracking-tight text-zinc-100 whitespace-nowrap">
              Cifras do Louvor
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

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
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:bg-zinc-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              title="Importar cifra em PDF"
            >
              <FileUp className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="hidden md:inline">{pdfBusy ? 'Lendo PDF...' : 'Importar PDF'}</span>
              <span className="md:hidden">PDF</span>
            </button>

            <button
              type="button"
              onClick={onOpenBackup}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:bg-zinc-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Backup e restauração"
            >
              <HardDriveDownload className="w-4 h-4 text-zinc-400 shrink-0" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            <button
              type="button"
              onClick={onNewSong}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Nova música</span>
              <span className="sm:hidden">Nova</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {/* Search & Filters */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar música, artista, grupo ou tom..."
                aria-label="Buscar músicas"
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900/60 pl-10 pr-16 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70 transition-colors"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  aria-label="Limpar busca"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden md:inline-flex items-center justify-center px-2 py-0.5 text-[11px] font-mono text-zinc-500 border border-zinc-800 rounded bg-zinc-950 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  /
                </kbd>
              )}
            </div>

            {/* Segmented Toggle: Todas | Favoritas */}
            <div className="flex items-center p-1 rounded-xl border border-zinc-800 bg-zinc-900/60 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`flex-1 sm:flex-initial min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  viewMode === 'all'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todas ({songs.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('favorites')}
                className={`flex-1 sm:flex-initial min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  viewMode === 'favorites'
                    ? 'bg-zinc-800 text-amber-400'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Favoritas ({favoriteCount})
              </button>
            </div>
          </div>

          {/* Dynamic Group Filter Bar */}
          {groups.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedGroup('ALL')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedGroup === 'ALL'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    : 'bg-zinc-900/50 text-zinc-400 border border-zinc-800/80 hover:text-zinc-200'
                }`}
              >
                Todos os grupos
              </button>
              {groups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setSelectedGroup(grp)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedGroup === grp
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                      : 'bg-zinc-900/50 text-zinc-400 border border-zinc-800/80 hover:text-zinc-200'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Song List */}
        {groupedByLetter.length === 0 ? (
          <div className="mt-14 flex flex-col items-center justify-center text-center px-4">
            <div className="w-12 h-12 rounded-2xl border border-zinc-800 bg-zinc-900/60 flex items-center justify-center text-zinc-500">
              <Music2 className="w-6 h-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-zinc-200">
              {songs.length === 0 ? 'Seu repertório está vazio' : 'Nenhuma música encontrada'}
            </h2>
            <p className="mt-1.5 max-w-sm text-sm text-zinc-400">
              {songs.length === 0
                ? 'Cadastre sua primeira cifra manualmente, cole do texto ou importe arquivos PDF.'
                : 'Tente limpar a pesquisa ou trocar o filtro selecionado.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {(search || viewMode !== 'all' || selectedGroup !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setViewMode('all');
                    setSelectedGroup('ALL');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
              {songs.length === 0 && (
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  disabled={pdfBusy}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                >
                  Importar PDF
                </button>
              )}
              <button
                type="button"
                onClick={onNewSong}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
              >
                Cadastrar música
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-7">
            {groupedByLetter.map(([letter, letterSongs]) => (
              <section key={letter} aria-label={`Letra ${letter}`}>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5 mb-2">
                  <h2 className="text-xs font-semibold tracking-wider text-zinc-500 font-mono">
                    {letter}
                  </h2>
                  <span className="text-xs text-zinc-600 tabular-nums">
                    {letterSongs.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 divide-y divide-zinc-900 lg:divide-y-0">
                  {letterSongs.map((song) => {
                    const subtitleParts = [song.artist, song.group].filter(Boolean);
                    const menuOpen = openMenuId === song.id;

                    return (
                      <div
                        key={song.id}
                        className="group relative flex items-center justify-between gap-2 py-2.5 lg:py-3 lg:border-b lg:border-zinc-900 hover:bg-zinc-900/40 rounded-lg px-2 -mx-2 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenSong(song.id)}
                          className="flex-1 min-w-0 text-left py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                        >
                          <div className="text-sm sm:text-[15px] font-medium text-zinc-100 group-hover:text-amber-300 transition-colors truncate">
                            {song.title}
                          </div>
                          {subtitleParts.length > 0 && (
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400 truncate">
                              {subtitleParts.map((part, i) => (
                                <React.Fragment key={i}>
                                  {i > 0 && (
                                    <span aria-hidden="true" className="text-zinc-600">
                                      ·
                                    </span>
                                  )}
                                  <span className="truncate">{part}</span>
                                </React.Fragment>
                              ))}
                            </div>
                          )}
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="font-mono text-xs sm:text-sm font-semibold text-amber-400 tabular-nums px-2 text-right whitespace-nowrap"
                            title={
                              song.capo && song.capo > 0
                                ? `Tom: ${song.originalKey} · Capo ${song.capo}ª casa`
                                : `Tom original: ${song.originalKey}`
                            }
                          >
                            {song.originalKey}
                            {song.capo && song.capo > 0 ? (
                              <span className="text-[11px] font-normal text-zinc-400 ml-1">
                                · C{song.capo}
                              </span>
                            ) : null}
                          </span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onToggleFavorite(song.id);
                            }}
                            aria-label={
                              song.isFavorite ? 'Remover das favoritas' : 'Marcar como favorita'
                            }
                            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                              song.isFavorite
                                ? 'text-amber-400 hover:bg-zinc-800/80'
                                : 'text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800/60'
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
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {menuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-full mt-1 z-40 w-44 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEditSong(song.id);
                                  }}
                                  className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-zinc-900 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDuplicateSong(song.id);
                                  }}
                                  className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-zinc-900 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                                  <span>Duplicar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setConfirmDeleteSong(song);
                                  }}
                                  className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Excluir</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Discreet Offline Indicator only when disconnected */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/95 px-3 py-1.5 text-xs text-amber-300 shadow-lg">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Modo offline ativo</span>
        </div>
      )}

      {/* Drag & Drop PDF Overlay */}
      {isDraggingPdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6 pointer-events-none">
          <div className="w-full max-w-md rounded-2xl border-2 border-dashed border-amber-400 bg-zinc-950/90 p-8 text-center">
            <FileUp className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="mt-3 text-lg font-semibold text-zinc-100">
              Solte o PDF da cifra aqui
            </h3>
            <p className="mt-1 text-sm text-zinc-400">
              A importação acontece 100% offline direto no seu aparelho.
            </p>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (no window.confirm) */}
      {confirmDeleteSong && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <h3 id="delete-modal-title" className="text-base font-semibold text-zinc-100">
              Excluir música?
            </h3>
            <p className="mt-2 text-sm text-zinc-400">
              Tem certeza que deseja excluir{' '}
              <strong className="text-zinc-200">{confirmDeleteSong.title}</strong>? Essa ação não pode
              ser desfeita.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteSong(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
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

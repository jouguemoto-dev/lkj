import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ClipboardPaste,
  ExternalLink,
  FileUp,
  Save,
  Star,
  AlertCircle,
  Sparkles,
  PlusCircle,
  ListPlus,
  X,
} from 'lucide-react';
import { Song } from '../types';
import {
  ALL_KEYS,
  detectOriginalKey,
  normalizeKey,
  normalizePastedChordText,
  transposeChordSheet,
  transposeKeyName,
} from '../utils/chords';
import {
  buildCifraClubSearchUrl,
  extractMetadataFromReferenceUrl,
  hasOnlyChordProgressions,
  isValidHttpUrl,
} from '../utils/links';
import { importPdfChordSheet } from '../utils/pdfImporter';
import { ChordSheetRenderer } from './ChordSheetRenderer';

export interface SaveSongInput {
  id?: string;
  title: string;
  artist: string;
  group: string;
  originalKey: string;
  capo?: number;
  content: string;
  isFavorite: boolean;
  referenceUrl?: string;
  isProgressionOnly?: boolean;
}

interface EditorViewProps {
  initialSong?: Song | null;
  triggerPasteOnMount?: boolean;
  onCancel: () => void;
  onSave: (songData: SaveSongInput, createAnother?: boolean) => Promise<void>;
  onBatchSave: (songsData: SaveSongInput[]) => Promise<void>;
}

const GROUP_SUGGESTIONS = [
  'Geral',
  'Igreja',
  'Adoração',
  'Celebração',
  'Senhoras',
  'Senhores',
  'Jovens',
  'Crianças',
  '30+',
  'Santa Ceia',
  'Comunhão',
  'Oração',
];

export const EditorView: React.FC<EditorViewProps> = ({
  initialSong,
  triggerPasteOnMount = false,
  onCancel,
  onSave,
  onBatchSave,
}) => {
  const [title, setTitle] = useState(initialSong?.title || '');
  const [artist, setArtist] = useState(initialSong?.artist || '');
  const [originalKey, setOriginalKey] = useState(initialSong?.originalKey || 'C');
  const [capo, setCapo] = useState(initialSong?.capo ?? 0);
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(Boolean(initialSong));
  const [group, setGroup] = useState(initialSong?.group || 'Geral');
  const [isFavorite, setIsFavorite] = useState(initialSong?.isFavorite || false);
  const [referenceUrl, setReferenceUrl] = useState(initialSong?.referenceUrl || '');
  const [content, setContent] = useState(initialSong?.content || '');

  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isReadingPdf, setIsReadingPdf] = useState(false);

  // Batch quick-add modal state
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [batchDefaultGroup, setBatchDefaultGroup] = useState('Geral');
  const [batchDefaultKey, setBatchDefaultKey] = useState('G');

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const detectedKey = useMemo(() => detectOriginalKey(content), [content]);

  const handlePasteFromClipboard = async () => {
    setError(null);
    setStatusNotice(null);
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        textareaRef.current?.focus();
        setStatusNotice(
          'Cole diretamente no campo abaixo usando Ctrl+V ou toque longo > Colar.'
        );
        return;
      }
      const raw = await navigator.clipboard.readText();
      if (!raw || !raw.trim()) {
        setError('A área de transferência está vazia.');
        return;
      }
      const normalized = normalizePastedChordText(raw);
      setContent(normalized);
      const foundKey = detectOriginalKey(normalized);
      if (foundKey && !keyManuallyEdited) {
        setOriginalKey(foundKey);
      }
      setStatusNotice(
        foundKey
          ? `Cifra colada e alinhada. Tom detectado: ${foundKey}.`
          : 'Cifra colada e formatada.'
      );
    } catch {
      textareaRef.current?.focus();
      setStatusNotice(
        'Permissão da área de transferência bloqueada. Use Ctrl+V ou toque longo > Colar no campo de texto.'
      );
    }
  };

  useEffect(() => {
    if (triggerPasteOnMount) {
      textareaRef.current?.focus();
      void handlePasteFromClipboard();
    }
  }, [triggerPasteOnMount]);

  const handleReferenceUrlChange = (value: string) => {
    setReferenceUrl(value);
    if (isValidHttpUrl(value)) {
      const meta = extractMetadataFromReferenceUrl(value);
      if (!title.trim() && meta.title) {
        setTitle(meta.title);
      }
      if (!artist.trim() && meta.artist) {
        setArtist(meta.artist);
      }
    }
  };

  const handleAttachPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsReadingPdf(true);
    setError(null);
    setStatusNotice(null);
    try {
      const imported = await importPdfChordSheet(file);
      if (!title.trim()) setTitle(imported.title);
      if (!artist.trim() && imported.artist) setArtist(imported.artist);
      setOriginalKey(imported.originalKey);
      setKeyManuallyEdited(true);
      setContent(imported.content);
      setStatusNotice(
        `PDF importado (${imported.pageCount} ${
          imported.pageCount === 1 ? 'página' : 'páginas'
        }). Confira a visualização antes de salvar.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler o arquivo PDF.');
    } finally {
      setIsReadingPdf(false);
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = content.slice(0, start) + '    ' + content.slice(end);
      setContent(nextValue);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 4;
          textareaRef.current.selectionEnd = start + 4;
        }
      });
    }
  };

  const submitForm = async (createAnother: boolean) => {
    setError(null);

    if (!title.trim()) {
      setError('Informe o nome da música.');
      return;
    }

    const trimmedUrl = referenceUrl.trim();
    if (trimmedUrl && !isValidHttpUrl(trimmedUrl)) {
      setError('O link de referência deve começar com http:// ou https://.');
      return;
    }

    if (!content.trim()) {
      setError('Insira a letra com os acordes ou uma progressão base.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          id: initialSong?.id,
          title: title.trim(),
          artist: artist.trim(),
          group: group.trim() || 'Geral',
          originalKey: normalizeKey(originalKey),
          capo,
          content: content.replace(/\r\n/g, '\n'),
          isFavorite,
          referenceUrl: trimmedUrl || undefined,
          isProgressionOnly: hasOnlyChordProgressions(content),
        },
        createAnother
      );
    } catch {
      setError('Erro ao salvar a música.');
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitForm(false);
  };

  const handleBatchSubmit = async () => {
    const lines = batchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setError('Informe pelo menos uma música na lista para cadastrar.');
      return;
    }

    const items: SaveSongInput[] = lines.map((line) => {
      const parts = line.split(/[|;]/).map((p) => p.trim());
      const songTitle = parts[0];
      const songArtist = parts[1] || '';
      const rawKey = parts[2] ? normalizeKey(parts[2]) : normalizeKey(batchDefaultKey);
      const songGroup = parts[3] || batchDefaultGroup.trim() || 'Geral';

      return {
        title: songTitle,
        artist: songArtist,
        group: songGroup,
        originalKey: rawKey,
        content: `[Intro]\n${rawKey}\n\n[Verso]\n${rawKey}\n\n[Refrão]\n${rawKey}`,
        isFavorite: false,
        isProgressionOnly: true,
      };
    });

    setIsSaving(true);
    try {
      await onBatchSave(items);
    } catch {
      setError('Erro ao cadastrar a lista de músicas.');
      setIsSaving(false);
    }
  };

  const validRefLink = isValidHttpUrl(referenceUrl)
    ? referenceUrl.trim()
    : buildCifraClubSearchUrl(title || 'louvor', artist);

  const keyOptions = useMemo(() => {
    const norm = normalizeKey(originalKey);
    return ALL_KEYS.includes(norm) ? ALL_KEYS : [norm, ...ALL_KEYS];
  }, [originalKey]);

  const previewContent = useMemo(() => {
    if (!capo || capo <= 0) return content;
    return transposeChordSheet(content, -capo, originalKey);
  }, [content, capo, originalKey]);

  const previewKey = useMemo(() => {
    const norm = normalizeKey(originalKey);
    return capo > 0 ? transposeKeyName(norm, -capo) : norm;
  }, [originalKey, capo]);

  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/95 dark:bg-[#09090b]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[40px] min-w-[40px] -ml-1.5 flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {initialSong ? 'Editar música' : 'Nova música'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!initialSong && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void submitForm(true)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Salvar e cadastrar outra</span>
                <span className="sm:hidden">+ Outra</span>
              </button>
            )}

            <button
              type="submit"
              form="song-editor-form"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3 sm:px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span className="hidden min-[430px]:inline">
                {isSaving ? 'Salvando...' : 'Salvar música'}
              </span>
              <span className="min-[430px]:hidden">{isSaving ? 'Salvando' : 'Salvar'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-10">
        <form id="song-editor-form" onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
          {/* Quick Actions Bar (2x2 clean grid on mobile, wrap row on desktop) */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <input
              ref={pdfInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={handleAttachPdf}
            />
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={isReadingPdf}
              className="inline-flex items-center justify-center sm:justify-start gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileUp className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{isReadingPdf ? 'Lendo PDF...' : 'Anexar PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="inline-flex items-center justify-center sm:justify-start gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Colar cifra</span>
            </button>

            {!initialSong && (
              <button
                type="button"
                onClick={() => setShowBatchModal(true)}
                className="inline-flex items-center justify-center sm:justify-start gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ListPlus className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Cadastrar várias em lote</span>
                <span className="sm:hidden">Em lote</span>
              </button>
            )}

            <a
              href={validRefLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center sm:justify-start gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
              <span className="truncate">
                {isValidHttpUrl(referenceUrl) ? 'Abrir link salvo' : 'Cifra Club'}
              </span>
            </a>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {statusNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{statusNotice}</span>
            </div>
          )}

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4">
            <div className="md:col-span-5">
              <label
                htmlFor="song-title"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Nome da música <span className="text-amber-600 dark:text-amber-400">*</span>
              </label>
              <input
                id="song-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Bondade de Deus"
                className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="song-artist"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Artista ou ministério
              </label>
              <input
                id="song-artist"
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Ex.: Morada, Isaías Saad"
                className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
              />
            </div>

            {/* Key & Capo side by side on mobile */}
            <div className="grid grid-cols-2 gap-3 md:col-span-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="song-key"
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Tom real
                  </label>
                  {detectedKey && normalizeKey(detectedKey) !== normalizeKey(originalKey) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOriginalKey(detectedKey);
                        setKeyManuallyEdited(true);
                      }}
                      className="text-[11px] font-mono text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 underline cursor-pointer"
                    >
                      Usar {detectedKey}
                    </button>
                  )}
                </div>
                <select
                  id="song-key"
                  value={normalizeKey(originalKey)}
                  onChange={(e) => {
                    setOriginalKey(e.target.value);
                    setKeyManuallyEdited(true);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3 py-2.5 text-sm font-mono font-semibold text-amber-600 dark:text-amber-400 focus:outline-none focus:border-amber-500/70"
                >
                  {keyOptions.map((k) => (
                    <option
                      key={k}
                      value={k}
                      className="bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                    >
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="song-capo"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Capotraste
                </label>
                <select
                  id="song-capo"
                  value={capo}
                  onChange={(e) => setCapo(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3 py-2.5 text-sm font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500/70"
                >
                  <option
                    value={0}
                    className="bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                  >
                    Sem capo
                  </option>
                  {Array.from({ length: 11 }, (_, i) => i + 1).map((fret) => {
                    const shape = transposeKeyName(normalizeKey(originalKey), -fret);
                    return (
                      <option
                        key={fret}
                        value={fret}
                        className="bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      >
                        {fret}ª casa ({shape})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="song-group"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Categoria / Grupo
              </label>
              <input
                id="song-group"
                type="text"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                placeholder="Ex.: Adoração, Jovens, Senhoras"
                className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
              />
              <div className="mt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
                {GROUP_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setGroup(suggestion)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      group === suggestion
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                        : 'bg-white dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="song-url"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Link de referência (opcional)
              </label>
              <input
                id="song-url"
                type="url"
                value={referenceUrl}
                onChange={(e) => handleReferenceUrlChange(e.target.value)}
                placeholder="https://www.cifraclub.com.br/..."
                className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70"
              />
            </div>

            <div className="md:col-span-3 flex items-start md:pt-6">
              <button
                type="button"
                onClick={() => setIsFavorite((prev) => !prev)}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isFavorite
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Star className="w-4 h-4 shrink-0" fill={isFavorite ? 'currentColor' : 'none'} />
                <span>Favorita</span>
              </button>
            </div>
          </div>

          {/* Mobile Tab Switcher: Editar | Visualizar */}
          <div className="lg:hidden flex items-center p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60">
            <button
              type="button"
              onClick={() => setMobileTab('edit')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                mobileTab === 'edit'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs dark:shadow-none'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                mobileTab === 'preview'
                  ? 'bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-300 shadow-xs dark:shadow-none'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Visualizar
            </button>
          </div>

          {/* Side-by-Side Editor & Live Preview on Desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={mobileTab === 'edit' ? 'block' : 'hidden lg:block'}>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="song-content"
                  className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Letra com acordes (fonte monoespaçada · Tab insere 4 espaços)
                </label>
              </div>
              <textarea
                id="song-content"
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                spellCheck={false}
                placeholder={`[Intro]\nG  D/F#  Em  C\n\n[Verso]\nG           D/F#\nExemplo de alinhamento de acordes\nEm          C\nSobre cada sílaba da música`}
                className="w-full h-[48dvh] min-h-[280px] sm:h-[55dvh] sm:min-h-[340px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 sm:p-4 font-mono text-sm leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70 whitespace-pre overflow-x-auto resize-y"
              />
            </div>

            <div className={mobileTab === 'preview' ? 'block' : 'hidden lg:block'}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Pré-visualização ao vivo
                </span>
                <span className="text-xs font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                  {capo > 0
                    ? `Formas em ${previewKey} · Capo ${capo}ª (soa ${normalizeKey(originalKey)})`
                    : `Tom: ${normalizeKey(originalKey)}`}
                </span>
              </div>
              <div className="w-full h-[48dvh] min-h-[280px] sm:h-[55dvh] sm:min-h-[340px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-black p-3.5 sm:p-4 overflow-y-auto">
                {content.trim() ? (
                  <ChordSheetRenderer content={previewContent} fontSize={15} />
                ) : (
                  <p className="text-sm text-zinc-400 dark:text-zinc-600 font-mono">
                    Os acordes aparecerão em âmbar aqui para você conferir o alinhamento sobre as
                    sílabas.
                  </p>
                )}
              </div>
            </div>
          </div>
        </form>
      </main>

      {/* Batch Registration Modal */}
      {showBatchModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-modal-title"
        >
          <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="batch-modal-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  Cadastrar várias músicas em lote
                </h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Digite uma música por linha. Você pode informar só o nome ou usar{' '}
                  <span className="font-mono text-zinc-800 dark:text-zinc-300">
                    Nome | Artista | Tom | Grupo
                  </span>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Grupo padrão
                </label>
                <input
                  type="text"
                  value={batchDefaultGroup}
                  onChange={(e) => setBatchDefaultGroup(e.target.value)}
                  placeholder="Ex.: Jovens, Igreja"
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500/70"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Tom padrão
                </label>
                <select
                  value={batchDefaultKey}
                  onChange={(e) => setBatchDefaultKey(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 px-3 py-2 text-xs font-mono font-semibold text-amber-600 dark:text-amber-400 focus:outline-none focus:border-amber-500/70"
                >
                  {ALL_KEYS.map((k) => (
                    <option
                      key={k}
                      value={k}
                      className="bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                    >
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              rows={7}
              placeholder={`Santo Espírito | Laura Souguellis | E | Adoração\nOh Quão Lindo Esse Nome É | Kemuel | D | Igreja\nTua Graça Me Basta | Davi Sacer | G | Geral`}
              className="mt-3 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 font-mono text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />

            <div className="mt-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleBatchSubmit}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
              >
                Cadastrar lista
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

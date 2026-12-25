import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardPaste,
  ExternalLink,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Star,
  WifiOff,
} from 'lucide-react';
import { ScrollSpeed, Song } from '../types';
import { transposeChordSheet, transposeKeyName } from '../utils/chords';
import { buildCifraClubSearchUrl, hasOnlyChordProgressions } from '../utils/links';
import { ChordSheetRenderer } from './ChordSheetRenderer';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface StageViewProps {
  song: Song;
  fontSize: number;
  scrollSpeed: ScrollSpeed;
  onChangeFontSize: (next: number) => void;
  onChangeScrollSpeed: (next: ScrollSpeed) => void;
  onToggleFavorite: () => Promise<void>;
  onSaveKeyAndCapo: (nextOriginalKey: string, nextContent: string, nextCapo: number) => Promise<void>;
  onBack: () => void;
  onEdit: (triggerPaste?: boolean) => void;
}

const SPEED_PX_PER_SEC: Record<ScrollSpeed, number> = {
  slow: 14,
  medium: 26,
  fast: 44,
};

const SPEED_LABELS: Record<ScrollSpeed, string> = {
  slow: 'Lenta',
  medium: 'Média',
  fast: 'Rápida',
};

// Keys with comfortable open guitar chord shapes
const EASY_OPEN_GUITAR_KEYS = new Set(['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em']);

export const StageView: React.FC<StageViewProps> = ({
  song,
  fontSize,
  scrollSpeed,
  onChangeFontSize,
  onChangeScrollSpeed,
  onToggleFavorite,
  onSaveKeyAndCapo,
  onBack,
  onEdit,
}) => {
  const isOnline = useOnlineStatus();
  const savedCapo = song.capo ?? 0;

  const [semitones, setSemitones] = useState(0);
  const [capo, setCapo] = useState(savedCapo);
  const [showControls, setShowControls] = useState(false);
  const [showCapoPicker, setShowCapoPicker] = useState(false);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSavingTuning, setIsSavingTuning] = useState(false);

  const accumRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Reset transposition & capo to song defaults when switching songs
  useEffect(() => {
    setSemitones(0);
    setCapo(song.capo ?? 0);
    setShowCapoPicker(false);
    setIsAutoScrolling(false);
    window.scrollTo({ top: 0 });
  }, [song.id, song.capo]);

  // Sounding key (what the congregation sings)
  const soundingKey = useMemo(
    () => transposeKeyName(song.originalKey, semitones),
    [song.originalKey, semitones]
  );

  // Effective chord shape transposition = sounding transposition minus capo fret
  const effectiveSemitones = semitones - capo;

  const shapesKey = useMemo(
    () => transposeKeyName(song.originalKey, effectiveSemitones),
    [song.originalKey, effectiveSemitones]
  );

  const transposedContent = useMemo(
    () => transposeChordSheet(song.content, effectiveSemitones, song.originalKey),
    [song.content, effectiveSemitones, song.originalKey]
  );

  const showProgressionBanner = useMemo(
    () => hasOnlyChordProgressions(song.content),
    [song.content]
  );

  const externalLookupUrl = song.referenceUrl || buildCifraClubSearchUrl(song.title, song.artist);
  const isModifiedFromSaved = semitones !== 0 || capo !== savedCapo;

  // Smooth requestAnimationFrame auto-scroll accumulator
  useEffect(() => {
    if (!isAutoScrolling) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastFrameRef.current = null;
      accumRef.current = 0;
      return;
    }

    const step = (timestamp: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = timestamp;
      }
      const dt = Math.min((timestamp - lastFrameRef.current) / 1000, 0.1);
      lastFrameRef.current = timestamp;

      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;

      if (atBottom) {
        setIsAutoScrolling(false);
        return;
      }

      accumRef.current += SPEED_PX_PER_SEC[scrollSpeed] * dt;
      const wholePx = Math.floor(accumRef.current);
      if (wholePx >= 1) {
        window.scrollBy(0, wholePx);
        accumRef.current -= wholePx;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isAutoScrolling, scrollSpeed]);

  // Track Fullscreen API state
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by browser/iframe policy
    }
  }, []);

  const adjustTranspose = useCallback((delta: number) => {
    setSemitones((prev) => {
      const next = prev + delta;
      if (next > 11) return next - 12;
      if (next < -11) return next + 12;
      return next;
    });
  }, []);

  const adjustCapo = useCallback((delta: number) => {
    setCapo((prev) => {
      const next = prev + delta;
      if (next > 11) return 0;
      if (next < 0) return 11;
      return next;
    });
  }, []);

  const resetAll = useCallback(() => {
    setSemitones(0);
    setCapo(savedCapo);
    setShowCapoPicker(false);
  }, [savedCapo]);

  const handleSavePreferredTuning = async () => {
    setIsSavingTuning(true);
    try {
      const bakedContent = transposeChordSheet(song.content, semitones, song.originalKey);
      await onSaveKeyAndCapo(soundingKey, bakedContent, capo);
      setSemitones(0);
    } finally {
      setIsSavingTuning(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        setIsAutoScrolling((prev) => !prev);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        adjustTranspose(1);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        adjustTranspose(-1);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetAll();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setShowControls((prev) => !prev);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (showCapoPicker) {
          setShowCapoPicker(false);
        } else {
          onBack();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [adjustTranspose, onBack, resetAll, showCapoPicker]);

  const semitoneLabel = semitones > 0 ? `+${semitones}` : `${semitones}`;

  return (
    <div className="min-h-dvh bg-black text-zinc-100 flex flex-col">
      {/* Ultra-thin Stage Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-900 bg-black/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-2 sm:px-4 h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
              aria-label="Voltar ao repertório"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0 flex items-baseline gap-2">
              <h1 className="text-sm sm:text-base font-semibold text-zinc-100 truncate">
                {song.title}
              </h1>
              {song.artist && (
                <span className="hidden md:inline text-xs text-zinc-500 truncate">
                  {song.artist}
                </span>
              )}
              {(semitones !== 0 || capo > 0) && (
                <span className="text-[11px] font-mono text-amber-400/90 tabular-nums whitespace-nowrap shrink-0">
                  {capo > 0 ? (
                    <>
                      Capo {capo}ª · Formas {shapesKey} (soa {soundingKey})
                    </>
                  ) : (
                    <>
                      {semitoneLabel} {Math.abs(semitones) === 1 ? 'semitom' : 'semitons'} · Orig.{' '}
                      {song.originalKey}
                    </>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => void onToggleFavorite()}
              aria-label={song.isFavorite ? 'Remover dos favoritos' : 'Favoritar música'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                song.isFavorite
                  ? 'text-amber-400 hover:bg-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              <Star className="w-4 h-4" fill={song.isFavorite ? 'currentColor' : 'none'} />
            </button>

            {song.referenceUrl && (
              <a
                href={song.referenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir link de referência"
                title="Abrir link de referência"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-amber-300 hover:bg-zinc-900 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <button
              type="button"
              onClick={() => onEdit(false)}
              className="min-h-[44px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Editar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Chord Canvas */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-36">
        {showProgressionBanner && (
          <div className="mb-5 rounded-xl border border-zinc-800/90 bg-zinc-950/90 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              Esta música contém apenas a progressão base de acordes. Você pode colar a letra
              completa ou anexar seu PDF no editor.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={externalLookupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                <span>{song.referenceUrl ? 'Abrir link salvo' : 'Buscar no Cifra Club'}</span>
              </a>
              <button
                type="button"
                onClick={() => onEdit(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg bg-amber-500 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Colar letra</span>
              </button>
            </div>
          </div>
        )}

        <ChordSheetRenderer content={transposedContent} fontSize={fontSize} />
      </main>

      {/* Discreet Offline Indicator only when disconnected */}
      {!isOnline && !showControls && (
        <div className="fixed bottom-5 left-4 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md px-2.5 py-1.5 text-[11px] text-amber-300">
          <WifiOff className="w-3 h-3 shrink-0" />
          <span>Offline</span>
        </div>
      )}

      {/* Translucent Floating Toggle (bottom-right when bar is hidden) */}
      {!showControls && (
        <div className="fixed bottom-5 right-4 z-40 flex items-center gap-2">
          {isAutoScrolling && (
            <button
              type="button"
              onClick={() => setIsAutoScrolling(false)}
              className="min-h-[44px] px-3.5 rounded-full border border-amber-500/40 bg-zinc-900/75 backdrop-blur-md text-amber-300 hover:bg-zinc-800/90 shadow-lg flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              aria-label="Pausar rolagem automática"
            >
              <Pause className="w-4 h-4 fill-current" />
              <span>Pausar</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowControls(true)}
            aria-label="Mostrar controles de palco (C)"
            title="Controles (C)"
            className="min-h-[46px] min-w-[46px] px-3 rounded-full border border-zinc-700/60 bg-zinc-900/65 hover:bg-zinc-800/85 backdrop-blur-md text-zinc-200 shadow-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4 text-amber-400" />
            <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums">
              {shapesKey}
              {capo > 0 ? ` · C${capo}` : ''}
            </span>
          </button>
        </div>
      )}

      {/* Expandable Floating Bottom Control Bar */}
      {showControls && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1rem)] max-w-4xl">
          {/* Capo Fret Picker Popover */}
          {showCapoPicker && (
            <div className="mb-2 rounded-2xl border border-zinc-800 bg-zinc-950/95 backdrop-blur-xl shadow-2xl p-3">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div>
                  <span className="text-xs font-semibold text-zinc-100">
                    Capotraste (tom que soa: <span className="font-mono text-amber-400">{soundingKey}</span>)
                  </span>
                  <p className="text-[11px] text-zinc-400">
                    Casas em destaque geram formas abertas fáceis no violão.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCapoPicker(false)}
                  className="text-xs text-zinc-400 hover:text-zinc-100 px-2 py-1 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {Array.from({ length: 12 }, (_, fret) => {
                  const previewShape = transposeKeyName(song.originalKey, semitones - fret);
                  const isEasy = fret > 0 && EASY_OPEN_GUITAR_KEYS.has(previewShape);
                  const isSelected = capo === fret;
                  return (
                    <button
                      key={fret}
                      type="button"
                      onClick={() => {
                        setCapo(fret);
                        setShowCapoPicker(false);
                      }}
                      className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-mono transition-colors flex items-center justify-between gap-1 cursor-pointer tabular-nums ${
                        isSelected
                          ? 'border-amber-500 bg-amber-500/20 text-amber-300 font-semibold'
                          : isEasy
                          ? 'border-amber-500/35 bg-zinc-900/90 text-zinc-100 hover:border-amber-400'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span>{fret === 0 ? 'Sem' : `${fret}ª`}</span>
                      <span className={isEasy || isSelected ? 'text-amber-400 font-semibold' : ''}>
                        {previewShape}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/92 backdrop-blur-xl shadow-2xl px-2.5 sm:px-3.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Font size A- / A+ */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChangeFontSize(Math.max(12, fontSize - 1))}
                  disabled={fontSize <= 12}
                  aria-label="Diminuir fonte"
                  className="min-h-[40px] min-w-[38px] px-2 rounded-lg border border-zinc-800 bg-zinc-900/80 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  A-
                </button>
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums w-6 text-center">
                  {fontSize}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeFontSize(Math.min(30, fontSize + 1))}
                  disabled={fontSize >= 30}
                  aria-label="Aumentar fonte"
                  className="min-h-[40px] min-w-[38px] px-2 rounded-lg border border-zinc-800 bg-zinc-900/80 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  A+
                </button>
              </div>

              {/* Transpose Sounding Key: - / Tom / + */}
              <div className="flex items-center gap-1" title="Mudar tom da música">
                <button
                  type="button"
                  onClick={() => adjustTranspose(-1)}
                  aria-label="Descer meio tom"
                  className="min-h-[40px] min-w-[38px] rounded-lg border border-zinc-800 bg-zinc-900/80 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() => setSemitones(0)}
                  title="Tom que soa (clique para voltar ao tom salvo)"
                  className="min-h-[40px] px-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 font-mono text-xs font-bold text-amber-400 hover:bg-amber-500/20 tabular-nums cursor-pointer whitespace-nowrap"
                >
                  Tom {soundingKey}
                </button>
                <button
                  type="button"
                  onClick={() => adjustTranspose(1)}
                  aria-label="Subir meio tom"
                  className="min-h-[40px] min-w-[38px] rounded-lg border border-zinc-800 bg-zinc-900/80 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  +
                </button>
              </div>

              {/* Capo Selector: - / Capo Xª / + */}
              <div className="flex items-center gap-1" title="Definir capotraste">
                <button
                  type="button"
                  onClick={() => adjustCapo(-1)}
                  aria-label="Diminuir casa do capotraste"
                  className="min-h-[40px] min-w-[36px] rounded-lg border border-zinc-800 bg-zinc-900/80 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() => setShowCapoPicker((prev) => !prev)}
                  className={`min-h-[40px] px-2.5 rounded-lg border font-mono text-xs font-semibold tabular-nums cursor-pointer whitespace-nowrap transition-colors ${
                    capo > 0 || showCapoPicker
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {capo > 0 ? `Capo ${capo}ª (${shapesKey})` : 'Sem capo'}
                </button>
                <button
                  type="button"
                  onClick={() => adjustCapo(1)}
                  aria-label="Subir casa do capotraste"
                  className="min-h-[40px] min-w-[36px] rounded-lg border border-zinc-800 bg-zinc-900/80 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  +
                </button>
              </div>

              {/* Auto-scroll Play/Pause + Speed */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsAutoScrolling((prev) => !prev)}
                  aria-label={isAutoScrolling ? 'Pausar rolagem' : 'Iniciar rolagem automática'}
                  className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isAutoScrolling
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                      : 'border border-zinc-800 bg-zinc-900/80 text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  {isAutoScrolling ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>

                <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/80 p-0.5">
                  {(['slow', 'medium', 'fast'] as ScrollSpeed[]).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onChangeScrollSpeed(spd)}
                      className={`min-h-[34px] px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        scrollSpeed === spd
                          ? 'bg-zinc-800 text-amber-300'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {SPEED_LABELS[spd]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Save / Reset / Fullscreen / Hide Bar */}
              <div className="flex items-center gap-1 ml-auto">
                {isModifiedFromSaved && (
                  <>
                    <button
                      type="button"
                      disabled={isSavingTuning}
                      onClick={handleSavePreferredTuning}
                      title="Salvar este tom e capotraste na música"
                      className="min-h-[40px] px-2.5 flex items-center gap-1 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Salvar</span>
                    </button>

                    <button
                      type="button"
                      onClick={resetAll}
                      aria-label="Restaurar tom e capo salvos"
                      title="Voltar ao tom e capo salvos (R)"
                      className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                  title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                  className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCapoPicker(false);
                    setShowControls(false);
                  }}
                  aria-label="Ocultar barra de controles"
                  title="Ocultar barra (C)"
                  className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

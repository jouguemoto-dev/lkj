import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  ExternalLink,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Sun,
  WifiOff,
} from 'lucide-react';
import { ScrollSpeed, Song, ThemeMode } from '../types';
import { transposeChordSheet, transposeKeyName } from '../utils/chords';
import { buildCifraClubSearchUrl, hasOnlyChordProgressions } from '../utils/links';
import { ChordSheetRenderer } from './ChordSheetRenderer';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useWakeLock } from '../hooks/useWakeLock';

interface QueueInfo {
  index: number;
  total: number;
  prevTitle?: string;
  nextTitle?: string;
  isSetlist?: boolean;
}

interface StageViewProps {
  song: Song;
  theme: ThemeMode;
  fontSize: number;
  scrollSpeed: ScrollSpeed;
  queueInfo?: QueueInfo;
  onPrevSong?: () => void;
  onNextSong?: () => void;
  onToggleTheme: () => void;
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

const SPEED_ORDER: ScrollSpeed[] = ['slow', 'medium', 'fast'];

// Keys with comfortable open guitar chord shapes
const EASY_OPEN_GUITAR_KEYS = new Set(['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em']);

export const StageView: React.FC<StageViewProps> = ({
  song,
  theme,
  fontSize,
  scrollSpeed,
  queueInfo,
  onPrevSong,
  onNextSong,
  onToggleTheme,
  onChangeFontSize,
  onChangeScrollSpeed,
  onToggleFavorite,
  onSaveKeyAndCapo,
  onBack,
  onEdit,
}) => {
  // Keep phone/tablet screen awake automatically while viewing a chord sheet
  useWakeLock(true);

  const isOnline = useOnlineStatus();
  const savedCapo = song.capo ?? 0;
  const hasQueue = Boolean(queueInfo && queueInfo.total > 1);
  const canGoPrev = Boolean(hasQueue && onPrevSong && queueInfo && queueInfo.index > 0);
  const canGoNext = Boolean(hasQueue && onNextSong && queueInfo && queueInfo.index < queueInfo.total - 1);

  const [semitones, setSemitones] = useState(0);
  const [capo, setCapo] = useState(savedCapo);
  const [showControls, setShowControls] = useState(false);
  const [showCapoPicker, setShowCapoPicker] = useState(false);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSavingTuning, setIsSavingTuning] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const pendingScrollTopRef = useRef<number | null>(null);
  const prevFullscreenRef = useRef(false);
  const accumRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Reset transposition & capo to song defaults when switching songs
  useEffect(() => {
    setSemitones(0);
    setCapo(song.capo ?? 0);
    setShowCapoPicker(false);
    setIsAutoScrolling(false);
    setScrollProgress(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0 });
  }, [song.id, song.capo]);

  // Preserve scroll offset cleanly when entering/exiting fullscreen
  useEffect(() => {
    const wasFullscreen = prevFullscreenRef.current;
    prevFullscreenRef.current = isFullscreen;

    if (pendingScrollTopRef.current !== null) {
      const targetTop = pendingScrollTopRef.current;
      pendingScrollTopRef.current = null;
      requestAnimationFrame(() => {
        if (isFullscreen && scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = targetTop;
        } else if (!isFullscreen && wasFullscreen) {
          window.scrollTo({ top: targetTop });
        }
      });
    }
  }, [isFullscreen]);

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

  // Track scroll progress for hairline scroll bar indicator in fullscreen
  const updateFullscreenScrollProgress = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setScrollProgress(0);
      return;
    }
    setScrollProgress(Math.min(100, Math.max(0, (el.scrollTop / maxScroll) * 100)));
  }, []);

  useEffect(() => {
    if (isFullscreen) {
      updateFullscreenScrollProgress();
    }
  }, [isFullscreen, transposedContent, fontSize, showControls, updateFullscreenScrollProgress]);

  // Smooth requestAnimationFrame auto-scroll accumulator (works in both window and fullscreen flex container)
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

      const container = isFullscreen ? scrollContainerRef.current : null;
      const atBottom = container
        ? container.scrollTop + container.clientHeight >= container.scrollHeight - 2
        : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

      if (atBottom) {
        setIsAutoScrolling(false);
        return;
      }

      accumRef.current += SPEED_PX_PER_SEC[scrollSpeed] * dt;
      const wholePx = Math.floor(accumRef.current);
      if (wholePx >= 1) {
        if (container) {
          container.scrollTop += wholePx;
        } else {
          window.scrollBy(0, wholePx);
        }
        accumRef.current -= wholePx;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isAutoScrolling, isFullscreen, scrollSpeed]);

  // Track native Fullscreen API state (e.g., if user exits via browser ESC or system gesture)
  useEffect(() => {
    const handleFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      if (!active && prevFullscreenRef.current && scrollContainerRef.current) {
        pendingScrollTopRef.current = scrollContainerRef.current.scrollTop;
      }
      setIsFullscreen(active);
      if (active) {
        setShowControls(false);
        setShowCapoPicker(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const enterFullscreen = useCallback(async () => {
    pendingScrollTopRef.current = window.scrollY;
    setShowControls(false);
    setShowCapoPicker(false);

    // On installed PWAs and mobile touch browsers, avoid native requestFullscreen()
    // so Android Chrome does not show its system "drag down to exit fullscreen" toast over the lyrics.
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: fullscreen)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;

    if (isStandalone || isCoarsePointer) {
      setIsFullscreen(true);
      return;
    }

    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen(true);
      }
    } catch {
      // Fallback to in-app stage fullscreen when native Fullscreen API is blocked (iOS Safari / iframe)
      setIsFullscreen(true);
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    if (scrollContainerRef.current) {
      pendingScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    setShowControls(false);
    setShowCapoPicker(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore native exit errors
    } finally {
      setIsFullscreen(false);
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen, isFullscreen]);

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

  const cycleScrollSpeed = useCallback(() => {
    const idx = SPEED_ORDER.indexOf(scrollSpeed);
    const next = SPEED_ORDER[(idx + 1) % SPEED_ORDER.length];
    onChangeScrollSpeed(next);
  }, [onChangeScrollSpeed, scrollSpeed]);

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
      } else if ((e.key === '[' || (e.altKey && e.key === 'ArrowLeft')) && canGoPrev && onPrevSong) {
        e.preventDefault();
        onPrevSong();
      } else if ((e.key === ']' || (e.altKey && e.key === 'ArrowRight')) && canGoNext && onNextSong) {
        e.preventDefault();
        onNextSong();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (showCapoPicker) {
          setShowCapoPicker(false);
        } else if (isFullscreen && showControls) {
          setShowControls(false);
        } else if (isFullscreen) {
          void exitFullscreen();
        } else {
          onBack();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    adjustTranspose,
    canGoNext,
    canGoPrev,
    exitFullscreen,
    isFullscreen,
    onBack,
    onNextSong,
    onPrevSong,
    resetAll,
    showCapoPicker,
    showControls,
  ]);

  const semitoneLabel = semitones > 0 ? `+${semitones}` : `${semitones}`;

  const renderCapoPickerPopover = (docked: boolean) => (
    <div
      className={
        docked
          ? 'mb-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 shadow-lg dark:shadow-none'
          : 'mb-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl shadow-2xl p-3'
      }
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Capotraste (tom que soa:{' '}
            <span className="font-mono text-amber-600 dark:text-amber-400">{soundingKey}</span>)
          </span>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Casas em destaque geram formas abertas fáceis no violão.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCapoPicker(false)}
          className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 px-2 py-1 cursor-pointer"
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
                  ? 'border-amber-500 bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold'
                  : isEasy
                  ? 'border-amber-500/40 bg-zinc-50 dark:bg-zinc-900/90 text-zinc-900 dark:text-zinc-100 hover:border-amber-500'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <span>{fret === 0 ? 'Sem' : `${fret}ª`}</span>
              <span
                className={
                  isEasy || isSelected ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''
                }
              >
                {previewShape}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderFullControlsBar = (docked: boolean) => (
    <div
      className={
        docked
          ? 'px-2.5 sm:px-4 py-2'
          : 'rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/92 backdrop-blur-xl shadow-2xl px-2.5 sm:px-3.5 py-2'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Font size A- / A+ */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeFontSize(Math.max(12, fontSize - 1))}
            disabled={fontSize <= 12}
            aria-label="Diminuir fonte"
            className="min-h-[40px] min-w-[38px] px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
          >
            A-
          </button>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums w-6 text-center">
            {fontSize}
          </span>
          <button
            type="button"
            onClick={() => onChangeFontSize(Math.min(30, fontSize + 1))}
            disabled={fontSize >= 30}
            aria-label="Aumentar fonte"
            className="min-h-[40px] min-w-[38px] px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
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
            className="min-h-[40px] min-w-[38px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setSemitones(0)}
            title="Tom que soa (clique para voltar ao tom salvo)"
            className="min-h-[40px] px-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 font-mono text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 tabular-nums cursor-pointer whitespace-nowrap"
          >
            Tom {soundingKey}
          </button>
          <button
            type="button"
            onClick={() => adjustTranspose(1)}
            aria-label="Subir meio tom"
            className="min-h-[40px] min-w-[38px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
            className="min-h-[40px] min-w-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setShowCapoPicker((prev) => !prev)}
            className={`min-h-[40px] px-2.5 rounded-lg border font-mono text-xs font-semibold tabular-nums cursor-pointer whitespace-nowrap transition-colors ${
              capo > 0 || showCapoPicker
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {capo > 0 ? `Capo ${capo}ª (${shapesKey})` : 'Sem capo'}
          </button>
          <button
            type="button"
            onClick={() => adjustCapo(1)}
            aria-label="Subir casa do capotraste"
            className="min-h-[40px] min-w-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
                : 'border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {isAutoScrolling ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </button>

          <div className="flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/80 p-0.5">
            {SPEED_ORDER.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeScrollSpeed(spd)}
                className={`min-h-[34px] px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  scrollSpeed === spd
                    ? 'bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-300 shadow-xs dark:shadow-none'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {SPEED_LABELS[spd]}
              </button>
            ))}
          </div>
        </div>

        {/* Save / Reset / Theme / Fullscreen / Hide Bar */}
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
                className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
            className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // FULLSCREEN STAGE MODE:
  // Exact viewport flex layout so neither top strip nor bottom minimalist dock
  // ever overlaps or obstructs the lyrics, paired with a slim right scrollbar.
  // =========================================================================
  if (isFullscreen) {
    return (
      <div className="h-dvh overflow-hidden bg-white dark:bg-black text-zinc-900 dark:text-zinc-100 flex flex-col">
        {/* Ultra-minimalist 1-line title strip */}
        <header className="shrink-0 h-9 border-b border-zinc-200/80 dark:border-zinc-900/70 bg-white dark:bg-black px-2 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer shrink-0"
              aria-label="Voltar ao repertório"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <h1 className="text-xs font-medium text-zinc-600 dark:text-zinc-400 truncate">
              {song.title}
            </h1>
            {capo > 0 && (
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
                · Capo {capo}ª ({shapesKey})
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400/80 px-1.5">
                <WifiOff className="w-3 h-3" />
                <span className="hidden sm:inline">Offline</span>
              </span>
            )}
            {hasQueue && queueInfo && (
              <div className="flex items-center gap-0.5 mr-0.5">
                <button
                  type="button"
                  disabled={!canGoPrev}
                  onClick={onPrevSong}
                  aria-label="Música anterior"
                  title={queueInfo.prevTitle ? `Anterior: ${queueInfo.prevTitle} ([)` : 'Música anterior'}
                  className="min-h-[34px] min-w-[30px] flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums px-0.5">
                  {queueInfo.index + 1}/{queueInfo.total}
                </span>
                <button
                  type="button"
                  disabled={!canGoNext}
                  onClick={onNextSong}
                  aria-label="Próxima música"
                  title={queueInfo.nextTitle ? `Próxima: ${queueInfo.nextTitle} (])` : 'Próxima música'}
                  className="min-h-[34px] min-w-[30px] flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => void exitFullscreen()}
              aria-label="Sair da tela cheia"
              title="Sair da tela cheia (Esc)"
              className="min-h-[36px] px-2 flex items-center gap-1 rounded-md text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        {/* Dedicated scrollable lyric canvas (never overlapped by bottom controls) */}
        <main
          ref={scrollContainerRef}
          onScroll={updateFullscreenScrollProgress}
          className="flex-1 min-h-0 overflow-y-auto stage-minimal-scroll w-full"
        >
          <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-2.5 sm:pt-4 pb-6 sm:pb-8">
            <ChordSheetRenderer content={transposedContent} fontSize={fontSize} />
          </div>
        </main>

        {/* Docked Bottom Bar: never floats over lyrics */}
        <footer className="shrink-0 relative bg-white dark:bg-black border-t border-zinc-200 dark:border-zinc-900 pb-[env(safe-area-inset-bottom)]">
          {/* Hairline scroll progress track */}
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 h-[1.5px] bg-amber-500/80 transition-[width] duration-75"
            style={{ width: `${scrollProgress}%` }}
          />

          {showControls ? (
            <div className="max-w-5xl mx-auto">
              {showCapoPicker && (
                <div className="px-2.5 sm:px-4 pt-2">{renderCapoPickerPopover(true)}</div>
              )}
              {renderFullControlsBar(true)}
            </div>
          ) : (
            <div className="max-w-5xl mx-auto px-2 sm:px-4 h-11 flex items-center justify-between gap-2">
              {/* Minimalist Key Switcher */}
              <div className="flex items-center gap-0.5 shrink-0" title="Mudar tom da música">
                <button
                  type="button"
                  onClick={() => adjustTranspose(-1)}
                  aria-label="Descer meio tom"
                  className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-md text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isModifiedFromSaved) resetAll();
                  }}
                  title={
                    isModifiedFromSaved
                      ? 'Tom atual (clique para voltar ao original)'
                      : `Tom ${soundingKey}`
                  }
                  className="min-h-[40px] px-2 flex items-center justify-center rounded-md font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 tabular-nums whitespace-nowrap cursor-pointer"
                >
                  <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500 font-normal mr-1">
                    Tom
                  </span>
                  <span>{soundingKey}</span>
                </button>
                <button
                  type="button"
                  onClick={() => adjustTranspose(1)}
                  aria-label="Subir meio tom"
                  className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-md text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                >
                  +
                </button>
                {isModifiedFromSaved && (
                  <button
                    type="button"
                    onClick={resetAll}
                    aria-label="Voltar ao tom salvo"
                    title="Restaurar tom salvo (R)"
                    className="min-h-[40px] min-w-[32px] flex items-center justify-center rounded-md text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Minimalist Auto-Scroll Bar */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAutoScrolling((prev) => !prev)}
                  aria-label={isAutoScrolling ? 'Pausar rolagem' : 'Iniciar rolagem automática'}
                  className={`min-h-[36px] px-2.5 rounded-md flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isAutoScrolling
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900/70'
                  }`}
                >
                  {isAutoScrolling ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span className="hidden sm:inline">
                    {isAutoScrolling ? 'Pausar' : 'Rolar'}
                  </span>
                </button>

                {/* Mobile: compact speed cycler; Desktop/Tablet: subtle inline speed options */}
                <button
                  type="button"
                  onClick={cycleScrollSpeed}
                  aria-label={`Velocidade da rolagem: ${SPEED_LABELS[scrollSpeed]}. Toque para alternar`}
                  title="Alterar velocidade da rolagem"
                  className="sm:hidden min-h-[36px] px-2 rounded-md text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {SPEED_LABELS[scrollSpeed]}
                </button>

                <div className="hidden sm:flex items-center gap-0.5">
                  {SPEED_ORDER.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onChangeScrollSpeed(spd)}
                      className={`min-h-[32px] px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        scrollSpeed === spd
                          ? 'text-amber-600 dark:text-amber-400 bg-zinc-100 dark:bg-zinc-900/90'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                      }`}
                    >
                      {SPEED_LABELS[spd]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Extra options (font/capo/save) + Exit fullscreen */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowControls(true)}
                  aria-label="Mais controles (fonte, capotraste)"
                  title="Fonte e capotraste (C)"
                  className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-md text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void exitFullscreen()}
                  aria-label="Sair da tela cheia"
                  title="Sair da tela cheia (Esc)"
                  className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-md text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </footer>
      </div>
    );
  }

  // =========================================================================
  // STANDARD STAGE MODE
  // =========================================================================
  return (
    <div className="min-h-dvh bg-white dark:bg-black text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Ultra-thin Stage Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-900 bg-white/90 dark:bg-black/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-2 sm:px-4 h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
              aria-label="Voltar ao repertório"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0 flex items-baseline gap-2">
              <h1 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {song.title}
              </h1>
              {song.artist && (
                <span className="hidden md:inline text-xs text-zinc-500 truncate">
                  {song.artist}
                </span>
              )}
              {(semitones !== 0 || capo > 0) && (
                <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400/90 tabular-nums whitespace-nowrap shrink-0">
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
            {hasQueue && queueInfo && (
              <div className="flex items-center gap-0 mr-0.5 sm:mr-1">
                <button
                  type="button"
                  disabled={!canGoPrev}
                  onClick={onPrevSong}
                  aria-label="Música anterior"
                  title={queueInfo.prevTitle ? `Anterior: ${queueInfo.prevTitle} ([)` : 'Música anterior'}
                  className="min-h-[38px] min-w-[30px] sm:min-h-[40px] sm:min-w-[34px] flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="hidden sm:inline font-mono text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums px-0.5">
                  {queueInfo.index + 1}/{queueInfo.total}
                </span>
                <button
                  type="button"
                  disabled={!canGoNext}
                  onClick={onNextSong}
                  aria-label="Próxima música"
                  title={queueInfo.nextTitle ? `Próxima: ${queueInfo.nextTitle} (])` : 'Próxima música'}
                  className="min-h-[38px] min-w-[30px] sm:min-h-[40px] sm:min-w-[34px] flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => void onToggleFavorite()}
              aria-label={song.isFavorite ? 'Remover dos favoritos' : 'Favoritar música'}
              className={`min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                song.isFavorite
                  ? 'text-amber-500 dark:text-amber-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'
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
                className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-amber-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Tela cheia"
              title="Modo tela cheia"
              className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onEdit(false)}
              className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Editar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Chord Canvas */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-28 sm:pb-36">
        {showProgressionBanner && (
          <div className="mb-5 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-zinc-50 dark:bg-zinc-950/90 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Esta música contém apenas a progressão base de acordes. Você pode colar a letra
              completa ou anexar seu PDF no editor.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={externalLookupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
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
        <div className="fixed bottom-5 left-4 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/80 backdrop-blur-md px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300 shadow-sm dark:shadow-none">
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
              className="min-h-[44px] px-3.5 rounded-full border border-amber-500/40 bg-white/85 dark:bg-zinc-900/75 backdrop-blur-md text-amber-700 dark:text-amber-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/90 shadow-lg flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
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
            className="min-h-[46px] min-w-[46px] px-3 rounded-full border border-zinc-300 dark:border-zinc-700/60 bg-white/80 dark:bg-zinc-900/65 hover:bg-zinc-100 dark:hover:bg-zinc-800/85 backdrop-blur-md text-zinc-800 dark:text-zinc-200 shadow-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              {shapesKey}
              {capo > 0 ? ` · C${capo}` : ''}
            </span>
          </button>
        </div>
      )}

      {/* Expandable Floating Bottom Control Bar */}
      {showControls && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1rem)] max-w-4xl">
          {showCapoPicker && renderCapoPickerPopover(false)}
          {renderFullControlsBar(false)}
        </div>
      )}
    </div>
  );
};

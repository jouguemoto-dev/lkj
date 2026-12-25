import React, { useRef, useState } from 'react';
import { Download, Upload, X, AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { Song } from '../types';
import { createBackupJson, parseAndValidateBackup } from '../utils/db';

interface BackupModalProps {
  songs: Song[];
  onClose: () => void;
  onRestoreMerge: (imported: Song[]) => Promise<void>;
  onRestoreReplace: (imported: Song[]) => Promise<void>;
  onClearAllSongs: () => Promise<void>;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  songs,
  onClose,
  onRestoreMerge,
  onRestoreReplace,
  onClearAllSongs,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingSongs, setPendingSongs] = useState<Song[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const handleExport = () => {
    const { filename, content } = createBackupJson(songs);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSuccessMsg(`Backup salvo com ${songs.length} ${songs.length === 1 ? 'música' : 'músicas'}.`);
    setError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const validated = parseAndValidateBackup(text);
      setPendingSongs(validated);
      setConfirmClear(false);
      setError(null);
      setSuccessMsg(null);
    } catch (err) {
      setPendingSongs(null);
      setError(err instanceof Error ? err.message : 'Erro ao ler o arquivo de backup.');
    }
  };

  const applyMerge = async () => {
    if (!pendingSongs) return;
    setIsBusy(true);
    try {
      await onRestoreMerge(pendingSongs);
      setSuccessMsg(`${pendingSongs.length} músicas mescladas com seu repertório.`);
      setPendingSongs(null);
    } catch {
      setError('Não foi possível mesclar o backup.');
    } finally {
      setIsBusy(false);
    }
  };

  const applyReplace = async () => {
    if (!pendingSongs) return;
    setIsBusy(true);
    try {
      await onRestoreReplace(pendingSongs);
      setSuccessMsg(`Repertório substituído por ${pendingSongs.length} músicas.`);
      setPendingSongs(null);
    } catch {
      setError('Não foi possível substituir o repertório.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleClearAll = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await onClearAllSongs();
      setConfirmClear(false);
      setSuccessMsg('Todas as músicas foram removidas. O repertório está limpo.');
    } catch {
      setError('Não foi possível limpar o repertório.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="backup-modal-title"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Backup do Repertório
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Exporte ou restaure suas cifras em arquivo JSON offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={songs.length === 0}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar backup ({songs.length})</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 px-4 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Restaurar arquivo .json</span>
          </button>

          {songs.length > 0 && !confirmClear && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setConfirmClear(true);
                setPendingSongs(null);
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-500/15 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar todas as músicas</span>
            </button>
          )}
        </div>

        {confirmClear && (
          <div className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
            <p className="text-xs sm:text-sm text-red-700 dark:text-red-200">
              Deseja apagar todas as {songs.length} músicas cadastradas? Essa ação não pode ser
              desfeita.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleClearAll}
                className="min-h-[40px] rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
              >
                Confirmar limpeza
              </button>
            </div>
          </div>
        )}

        {pendingSongs && (
          <div className="mt-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4">
            <p className="text-sm text-zinc-800 dark:text-zinc-200">
              Arquivo válido com{' '}
              <strong className="text-amber-600 dark:text-amber-400 tabular-nums">
                {pendingSongs.length}
              </strong>{' '}
              {pendingSongs.length === 1 ? 'música' : 'músicas'}. Como deseja restaurar?
            </p>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={applyMerge}
                className="min-h-[44px] rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                Mesclar com atuais
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={applyReplace}
                className="min-h-[44px] rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-500/20 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Substituir tudo
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
};

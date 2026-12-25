import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'mobile-banner';
}

const DISMISS_KEY = 'cifras-mobile-install-dismissed';

function buildAndroidChromeIntentUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const scheme = parsed.protocol.replace(':', '');
    return `intent://${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return null;
  }
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const {
    isInstallable,
    isInstalled,
    isInstalling,
    isIOS,
    isAndroid,
    isAndroidWebView,
    isInIframe,
    install,
  } = usePWAInstall();

  const [showGuide, setShowGuide] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    try {
      setBannerDismissed(localStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setBannerDismissed(false);
    }
  }, []);

  if (isInstalled) {
    return null;
  }

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const androidChromeIntent = isAndroid ? buildAndroidChromeIntentUrl(currentUrl) : null;
  const needsExternalBrowser = isInIframe || isAndroidWebView;

  const handleAction = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentUrl);
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2500);
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDismissBanner = () => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const renderGuideModal = () =>
    showGuide ? (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-guide-title"
      >
        <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h3
                  id="pwa-install-guide-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  Instalar aplicativo
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Instalação nativa sem loja, 100% offline
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isInstallable && (
            <button
              type="button"
              disabled={isInstalling}
              onClick={async () => {
                const outcome = await install();
                if (outcome === 'accepted') setShowGuide(false);
              }}
              className="mt-4 w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 text-zinc-950 hover:bg-amber-400 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{isInstalling ? 'Abrindo instalação...' : 'Instalar agora no Android'}</span>
            </button>
          )}

          {needsExternalBrowser && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-3">
              <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                {isAndroidWebView
                  ? 'Você abriu o app dentro de outro aplicativo. Para ativar a instalação real no Android, abra este link diretamente no Google Chrome.'
                  : 'Você está vendo a prévia incorporada. Para ativar a instalação real no Android, abra o aplicativo direto no navegador do celular.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={androidChromeIntent || currentUrl}
                  target={isAndroidWebView ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isAndroid ? 'Abrir no Chrome' : 'Abrir no navegador'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-amber-500/40 bg-white/80 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 hover:bg-white dark:hover:bg-zinc-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {isIOS ? (
            <ol className="mt-4 space-y-3 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                  1.
                </span>
                <span>
                  Toque no botão{' '}
                  <span className="inline-flex items-center gap-1 font-medium text-zinc-900 dark:text-zinc-100">
                    Compartilhar <Share className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  </span>{' '}
                  na barra do Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                  2.
                </span>
                <span>
                  Role as opções e toque em{' '}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    Adicionar à Tela de Início
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                  3.
                </span>
                <span>
                  Toque em <strong className="text-zinc-900 dark:text-zinc-100">Adicionar</strong>{' '}
                  para finalizar.
                </span>
              </li>
            </ol>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                  Android (Google Chrome)
                </p>
                <ol className="space-y-2.5 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                      1.
                    </span>
                    <span>
                      Toque no menu{' '}
                      <span className="inline-flex items-center rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-1 py-0.5 text-zinc-900 dark:text-zinc-100 align-middle">
                        <MoreVertical className="w-3.5 h-3.5" />
                      </span>{' '}
                      no canto superior direito do Chrome.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                      2.
                    </span>
                    <span>
                      Toque em{' '}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        Instalar aplicativo
                      </strong>{' '}
                      e confirme em <strong className="text-zinc-900 dark:text-zinc-100">Instalar</strong>.
                    </span>
                  </li>
                </ol>
              </div>

              {!isAndroid && (
                <div className="border-t border-zinc-200 dark:border-zinc-800/80 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                    iPhone / iPad (Safari)
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Toque em <strong className="text-zinc-800 dark:text-zinc-200">Compartilhar</strong>{' '}
                    e depois em{' '}
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      Adicionar à Tela de Início
                    </strong>
                    .
                  </p>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="mt-5 w-full min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    ) : null;

  if (variant === 'mobile-banner') {
    // Always re-show mobile banner when Chrome makes real 1-tap installation available
    if (bannerDismissed && !isInstallable) {
      return null;
    }

    return (
      <>
        <div className="md:hidden mb-3 rounded-xl border border-amber-500/30 dark:border-amber-500/25 bg-white dark:bg-zinc-900/70 px-3 py-2 flex items-center justify-between gap-2.5 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {isInstallable
                  ? 'Instalar Cifras do Louvor'
                  : 'Instalar app no celular'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {isInstallable
                  ? 'Instalação direta · funciona offline'
                  : 'Tela inicial e acesso 100% offline'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={isInstalling}
              onClick={() => void handleAction()}
              className="min-h-[36px] px-3 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {isInstalling ? '...' : isInstallable ? 'Instalar agora' : 'Instalar'}
            </button>
            {!isInstallable && (
              <button
                type="button"
                onClick={handleDismissBanner}
                aria-label="Ocultar aviso de instalação"
                className="min-h-[36px] min-w-[30px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {renderGuideModal()}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={isInstalling}
        onClick={() => void handleAction()}
        className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[38px] sm:min-w-[40px] px-2 sm:px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
          isInstallable
            ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20'
            : 'text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
        }`}
        title={isInstallable ? 'Instalar aplicativo no Android' : 'Instalar app no celular'}
        aria-label={isInstallable ? 'Instalar aplicativo no Android' : 'Instalar app no celular'}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">
          {isInstalling ? 'Instalando...' : 'Instalar'}
        </span>
      </button>
      {renderGuideModal()}
    </>
  );
};

import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

interface PWAStoreState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isInstalling: boolean;
}

const listeners = new Set<() => void>();
let initialized = false;

const store: PWAStoreState = {
  deferredPrompt: null,
  isInstalled: false,
  isInstalling: false,
};

function emit() {
  listeners.forEach((cb) => cb());
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function initStore() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  store.isInstalled = checkStandalone();
  if (window.__deferredInstallPrompt) {
    store.deferredPrompt = window.__deferredInstallPrompt;
  }

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  mediaQuery.addEventListener?.('change', () => {
    store.isInstalled = checkStandalone();
    if (store.isInstalled) {
      store.deferredPrompt = null;
      window.__deferredInstallPrompt = null;
    }
    emit();
  });

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    window.__deferredInstallPrompt = promptEvent;
    store.deferredPrompt = promptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    store.isInstalled = true;
    store.deferredPrompt = null;
    store.isInstalling = false;
    window.__deferredInstallPrompt = null;
    emit();
  });
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [platform, setPlatform] = useState({
    isIOS: false,
    isAndroid: false,
    isAndroidWebView: false,
    isInIframe: false,
  });

  useEffect(() => {
    initStore();
    const onChange = () => setTick((t) => t + 1);
    listeners.add(onChange);

    // Sync right after mount in case beforeinstallprompt fired before useEffect
    if (window.__deferredInstallPrompt && !store.deferredPrompt) {
      store.deferredPrompt = window.__deferredInstallPrompt;
    }
    onChange();

    const ua = window.navigator.userAgent || '';
    const uaLower = ua.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(uaLower) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isAndroidDevice = /android/.test(uaLower);
    const isWebView =
      isAndroidDevice && (/; wv\)|fbav|fban|instagram|line\/|whatsapp/i.test(ua));

    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }

    setPlatform({
      isIOS: isIOSDevice,
      isAndroid: isAndroidDevice,
      isAndroidWebView: isWebView,
      isInIframe: inIframe,
    });

    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    initStore();
    const promptEvent = store.deferredPrompt || window.__deferredInstallPrompt || null;
    if (!promptEvent) return 'unavailable';

    store.isInstalling = true;
    emit();
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      // Consumed BeforeInstallPromptEvent cannot be reused per spec
      store.deferredPrompt = null;
      window.__deferredInstallPrompt = null;
      if (outcome === 'accepted') {
        store.isInstalled = true;
      }
      return outcome;
    } catch {
      store.deferredPrompt = null;
      window.__deferredInstallPrompt = null;
      return 'unavailable';
    } finally {
      store.isInstalling = false;
      emit();
    }
  }, []);

  return {
    isInstallable: Boolean(store.deferredPrompt || (typeof window !== 'undefined' && window.__deferredInstallPrompt)),
    isInstalled: store.isInstalled,
    isInstalling: store.isInstalling,
    isIOS: platform.isIOS,
    isAndroid: platform.isAndroid,
    isAndroidWebView: platform.isAndroidWebView,
    isInIframe: platform.isInIframe,
    install,
  };
}

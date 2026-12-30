/**
 * Ponto de entrada do PWA Cartão → Sheets.
 */

import { store } from './state/store.js';
import { syncPendingQueue } from './services/sheetsApi.js';
import { renderHeader } from './components/header.js';
import { renderBottomNav } from './components/bottomNav.js';
import { renderPurchaseForm } from './components/purchaseForm.js';
import { renderHistoryView } from './components/historyView.js';
import { renderSettingsView } from './components/settingsView.js';
import { showToast } from './components/toast.js';

const headerRoot = document.getElementById('app-header');
const mainRoot = document.getElementById('app-main');
const navRoot = document.getElementById('app-nav');
const metaThemeColor = document.getElementById('meta-theme-color');

let activeTab = 'form'; // 'form' | 'history' | 'settings'
let isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
let isSyncing = false;
let deferredInstallPrompt = null;

function applyTheme(theme) {
  const mode = theme || 'auto';
  document.documentElement.setAttribute('data-theme', mode);

  const prefersLight =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  const isLight = mode === 'light' || (mode === 'auto' && prefersLight);
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', isLight ? '#f3f6fb' : '#0b0f17');
  }
}

function renderAll() {
  renderHeader(headerRoot, {
    isOnline,
    isSyncing,
    onOpenSettings: () => setTab('settings'),
    onSyncNow: handleSyncQueue
  });

  renderBottomNav(navRoot, {
    activeTab,
    onChangeTab: setTab
  });

  if (activeTab === 'form') {
    renderPurchaseForm(mainRoot, {
      isOnline,
      onOpenSettings: () => setTab('settings'),
      onSaved: renderAll
    });
  } else if (activeTab === 'history') {
    renderHistoryView(mainRoot, {
      isSyncing,
      onSyncAll: handleSyncQueue,
      onChanged: renderAll
    });
  } else {
    renderSettingsView(mainRoot, {
      canInstallPwa: Boolean(deferredInstallPrompt),
      onInstallPwa: handleInstallPwa,
      onThemeChange: applyTheme,
      onChanged: renderAll
    });
  }
}

function setTab(nextTab) {
  activeTab = nextTab;
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderAll();
}

async function handleSyncQueue() {
  if (isSyncing) return;
  if (!isOnline) {
    showToast('Você está sem internet. A fila será enviada ao reconectar.', 'warning');
    return;
  }

  isSyncing = true;
  renderAll();

  try {
    const res = await syncPendingQueue();
    if (res.synced > 0 && res.failed === 0) {
      showToast(`${res.synced} compra(s) enviada(s) para o Google Sheets!`, 'success');
    } else if (res.synced > 0 && res.failed > 0) {
      showToast(
        `${res.synced} enviada(s), mas ${res.failed} falhou(aram): ${res.error || ''}`,
        'warning',
        4500
      );
    } else if (res.failed > 0) {
      showToast(res.error || 'Não foi possível enviar os itens pendentes.', 'error', 4500);
    }
  } finally {
    isSyncing = false;
    renderAll();
  }
}

async function handleInstallPwa() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice?.outcome === 'accepted') {
    showToast('App instalado na tela inicial!', 'success');
  }
  deferredInstallPrompt = null;
  renderAll();
}

// Eventos de conectividade + auto-sincronização da fila offline
window.addEventListener('online', () => {
  isOnline = true;
  renderAll();
  if (store.getPendingCount() > 0 && store.getState().settings.scriptUrl) {
    showToast('Conexão restaurada! Enviando fila offline...', 'success', 2500);
    handleSyncQueue();
  }
});

window.addEventListener('offline', () => {
  isOnline = false;
  showToast('Modo offline ativo — novos registros ficarão na fila local.', 'warning', 3200);
  renderAll();
});

// Prompt nativo de instalação PWA no Android Chrome
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  renderAll();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  renderAll();
});

// Atualiza cor da barra do sistema quando o tema do SO mudar (no modo Auto)
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    applyTheme(store.getState().settings.theme);
  });
}

// Registra Service Worker para funcionamento offline e instalação PWA
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker não registrado:', err);
    });
  });
}

// Inicialização
applyTheme(store.getState().settings.theme);
renderAll();

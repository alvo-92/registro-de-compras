/**
 * Cabeçalho compacto com status de conexão, fila offline e planilha ativa.
 */

import { store } from '../state/store.js';
import { icons, escapeHtml } from '../utils/icons.js';

export function renderHeader(root, { isOnline, isSyncing, onOpenSettings, onSyncNow }) {
  const state = store.getState();
  const activeSheet = store.getActiveSheet();
  const pendingCount = store.getPendingCount();
  const hasScript = Boolean(state.settings.scriptUrl);

  let statusHtml = '';
  if (!isOnline) {
    statusHtml = `
      <button type="button" class="status-pill offline" data-action="sync-info" title="Sem internet">
        ${icons.wifiOff(14)}
        <span>Offline${pendingCount > 0 ? ` (${pendingCount})` : ''}</span>
      </button>
    `;
  } else if (pendingCount > 0) {
    statusHtml = `
      <button type="button" class="status-pill warn" data-action="sync-now" ${isSyncing ? 'disabled' : ''}>
        <span class="${isSyncing ? 'spin' : ''}" style="display:inline-flex">${icons.refresh(14)}</span>
        <span>${isSyncing ? 'Enviando...' : `Enviar (${pendingCount})`}</span>
      </button>
    `;
  } else if (!hasScript) {
    statusHtml = `
      <button type="button" class="status-pill warn" data-action="open-settings">
        <span class="status-dot"></span>
        <span>Conectar</span>
      </button>
    `;
  } else {
    statusHtml = `
      <button type="button" class="status-pill ok" data-action="open-settings" title="Planilha conectada">
        <span class="status-dot"></span>
        <span>Online</span>
      </button>
    `;
  }

  root.innerHTML = `
    <div class="header-brand">
      <div class="brand-mark">${icons.creditCard(20)}</div>
      <div class="header-title-wrap">
        <h1 class="header-title">Cartão → Sheets</h1>
        <button type="button" class="header-sheet-pill" data-action="open-settings" title="Trocar planilha">
          ${icons.sheet(13)}
          <strong>${escapeHtml(activeSheet.alias)}</strong>
          <span>• ${escapeHtml(activeSheet.sheetName || 'Registro_App')}</span>
        </button>
      </div>
    </div>
    <div class="header-actions">
      ${statusHtml}
    </div>
  `;

  root.querySelectorAll('[data-action="open-settings"]').forEach((btn) => {
    btn.addEventListener('click', onOpenSettings);
  });

  const syncBtn = root.querySelector('[data-action="sync-now"]');
  if (syncBtn) {
    syncBtn.addEventListener('click', onSyncNow);
  }
}

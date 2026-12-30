/**
 * Tela de Histórico Rápido: resumo mensal, busca, filtros, status de sync e fila offline.
 */

import { store } from '../state/store.js';
import { sendPurchaseToSheets } from '../services/sheetsApi.js';
import { formatBRL } from '../utils/currency.js';
import { formatDateBR, formatDateFriendly, getTodayISO, getYearMonth } from '../utils/date.js';
import { icons, escapeHtml } from '../utils/icons.js';
import { haptic, showToast } from './toast.js';

let filterState = {
  query: '',
  status: 'all', // 'all' | 'pending' | 'synced'
  card: 'all'
};

export function renderHistoryView(root, { isSyncing, onSyncAll, onChanged }) {
  const state = store.getState();
  const currentMonth = getYearMonth(getTodayISO());
  const pendingCount = store.getPendingCount();

  const monthPurchases = state.history.filter((h) => getYearMonth(h.date) === currentMonth);
  const monthTotal = monthPurchases.reduce((acc, h) => acc + (Number(h.amount) || 0), 0);

  const filtered = state.history.filter((item) => {
    if (filterState.status === 'pending' && item.syncStatus === 'synced') return false;
    if (filterState.status === 'synced' && item.syncStatus !== 'synced') return false;
    if (filterState.card !== 'all' && item.card !== filterState.card) return false;
    if (filterState.query.trim()) {
      const q = filterState.query.trim().toLowerCase();
      const hay = `${item.description || ''} ${item.card} ${item.forWhom} ${item.modality} ${
        item.splitDetails
      } ${item.targetSheetAlias}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const uniqueCards = [...new Set(state.history.map((h) => h.card))];

  root.innerHTML = `
    <div class="summary-grid">
      <div class="stat-card">
        <div class="stat-label">Gasto neste mês</div>
        <div class="stat-value accent">${formatBRL(monthTotal)}</div>
        <div class="field-hint">${monthPurchases.length} lançamento(s)</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Fila de envio</div>
        <div class="stat-value" style="color:${pendingCount > 0 ? 'var(--warning)' : 'var(--text)'}">
          ${pendingCount > 0 ? `${pendingCount} pendente(s)` : 'Tudo em dia'}
        </div>
        <div class="field-hint">${state.history.length} no cache local</div>
      </div>
    </div>

    ${
      pendingCount > 0
        ? `
      <button type="button" class="btn btn-outline" id="btn-sync-queue-all" ${isSyncing ? 'disabled' : ''}>
        <span class="${isSyncing ? 'spin' : ''}" style="display:inline-flex">${icons.refresh(17)}</span>
        <span>${isSyncing ? 'Sincronizando fila...' : `Sincronizar ${pendingCount} pendente(s) agora`}</span>
      </button>
    `
        : ''
    }

    <div class="card">
      <div class="field-group">
        <input
          type="search"
          id="history-search"
          class="input input-sm"
          placeholder="Buscar por descrição, cartão ou pessoa..."
          value="${escapeHtml(filterState.query)}"
        />
      </div>
      <div class="chip-list mt-8">
        <button type="button" class="chip subtle ${
          filterState.status === 'all' ? 'selected' : ''
        }" data-filter-status="all">Todos</button>
        <button type="button" class="chip subtle ${
          filterState.status === 'pending' ? 'selected' : ''
        }" data-filter-status="pending">Pendentes (${pendingCount})</button>
        <button type="button" class="chip subtle ${
          filterState.status === 'synced' ? 'selected' : ''
        }" data-filter-status="synced">Sincronizados</button>
        ${uniqueCards
          .map(
            (cardName) => `
          <button type="button" class="chip subtle ${
            filterState.card === cardName ? 'selected' : ''
          }" data-filter-card="${escapeHtml(cardName)}">${escapeHtml(cardName)}</button>
        `
          )
          .join('')}
      </div>
    </div>

    ${
      filtered.length === 0
        ? `
      <div class="empty-state">
        ${icons.clock(36)}
        <h3>${state.history.length === 0 ? 'Nenhuma compra registrada ainda' : 'Nenhum resultado encontrado'}</h3>
        <p>${
          state.history.length === 0
            ? 'Seus lançamentos aparecerão aqui para conferência rápida mesmo sem internet.'
            : 'Tente limpar a busca ou trocar o filtro acima.'
        }</p>
      </div>
    `
        : `
      <div class="history-list">
        ${filtered.map((item) => renderHistoryItem(item)).join('')}
      </div>
    `
    }

    ${
      state.history.length > 0
        ? `
      <div class="row-gap mt-8">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-csv" style="flex:1">
          ${icons.download(15)} Exportar CSV
        </button>
      </div>
    `
        : ''
    }
  `;

  root.querySelector('#btn-sync-queue-all')?.addEventListener('click', onSyncAll);

  const searchInput = root.querySelector('#history-search');
  searchInput?.addEventListener('input', (e) => {
    filterState.query = e.target.value;
    const caret = e.target.selectionStart;
    renderHistoryView(root, { isSyncing, onSyncAll, onChanged });
    const nextInput = root.querySelector('#history-search');
    if (nextInput) {
      nextInput.focus();
      if (caret !== null) nextInput.setSelectionRange(caret, caret);
    }
  });

  root.querySelectorAll('[data-filter-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterState.status = btn.dataset.filterStatus;
      renderHistoryView(root, { isSyncing, onSyncAll, onChanged });
    });
  });

  root.querySelectorAll('[data-filter-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cardName = btn.dataset.filterCard;
      filterState.card = filterState.card === cardName ? 'all' : cardName;
      renderHistoryView(root, { isSyncing, onSyncAll, onChanged });
    });
  });

  root.querySelectorAll('[data-retry-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.retryId;
      const item = store.getState().history.find((h) => h.id === id);
      if (!item) return;

      btn.disabled = true;
      btn.textContent = 'Enviando...';
      try {
        const res = await sendPurchaseToSheets(item);
        store.updatePurchaseSync(id, {
          syncStatus: 'synced',
          syncError: null,
          syncDetail: res.message || null,
          sheetRow: res.row || null
        });
        haptic(20);
        showToast(res.message || 'Enviado para a planilha com sucesso!', 'success');
      } catch (err) {
        store.updatePurchaseSync(id, {
          syncStatus: err.isOffline || err.isNetworkError ? 'pending' : 'error',
          syncError: err.message
        });
        showToast(err.message, 'error', 4200);
      } finally {
        onChanged();
      }
    });
  });

  root.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.deleteId;
      if (confirm('Remover este registro do histórico local? (Não apaga linhas já salvas no Google Sheets.)')) {
        store.deletePurchase(id);
        showToast('Removido do histórico local.', 'success', 2200);
        onChanged();
      }
    });
  });

  root.querySelector('#btn-export-csv')?.addEventListener('click', () => {
    exportHistoryToCsv(store.getState().history);
    showToast('Arquivo CSV exportado!', 'success');
  });
}

function renderHistoryItem(item) {
  const statusClass =
    item.syncStatus === 'synced' ? 'synced' : item.syncStatus === 'pending' ? 'pending' : 'error';
  const statusLabel =
    item.syncStatus === 'synced'
      ? item.syncDetail || `Na planilha${item.sheetRow ? ` • Linha ${item.sheetRow}` : ''}`
      : item.syncStatus === 'pending'
      ? 'Fila offline'
      : 'Falha no envio';

  const titlePrimary = item.description ? item.description : item.card;

  return `
    <article class="history-item">
      <div class="history-top">
        <div class="history-left">
          <div class="history-card-badge" style="background:${escapeHtml(item.cardColor || '#10b981')}"></div>
          <div>
            <div class="history-title">
              <span>${escapeHtml(titlePrimary)}</span>
              <span class="field-hint">• ${escapeHtml(item.card)}</span>
            </div>
            <div class="history-meta">
              ${escapeHtml(formatDateFriendly(item.date))} (${escapeHtml(formatDateBR(item.date))}) •
              ${escapeHtml(item.modality)} • ${escapeHtml(item.paymentType)}
              ${item.paymentType === 'Parcelado' ? ` (${escapeHtml(item.installmentsLabel)})` : ''}
              • <strong>${escapeHtml(item.forWhom)}</strong>
            </div>
          </div>
        </div>
        <div>
          <div class="history-amount">${formatBRL(item.amount)}</div>
          <div class="history-sub-amount">${escapeHtml(item.targetSheetAlias || 'Planilha')}</div>
        </div>
      </div>

      ${
        item.splitType === 'Dividido'
          ? `
        <div class="history-split-box">
          <strong>Dividido:</strong> ${escapeHtml(item.splitDetails)}
        </div>
      `
          : ''
      }

      ${
        item.syncError && item.syncStatus !== 'synced'
          ? `
        <div class="history-split-box" style="color:var(--danger)">
          ${escapeHtml(item.syncError)}
        </div>
      `
          : ''
      }

      <div class="history-footer">
        <span class="sync-badge ${statusClass}">
          ${item.syncStatus === 'synced' ? icons.check(13) : icons.alertTriangle(13)}
          ${escapeHtml(statusLabel)}
        </span>
        <div class="row-gap">
          ${
            item.syncStatus !== 'synced'
              ? `<button type="button" class="btn btn-secondary btn-sm" data-retry-id="${escapeHtml(
                  item.id
                )}">${icons.refresh(13)} Reenviar</button>`
              : ''
          }
          <button type="button" class="icon-btn" data-delete-id="${escapeHtml(
            item.id
          )}" aria-label="Remover do histórico local">
            ${icons.trash(15)}
          </button>
        </div>
      </div>
    </article>
  `;
}

function exportHistoryToCsv(history) {
  const headers = [
    'Data',
    'Descrição',
    'Cartão',
    'Modalidade',
    'Valor Total',
    'Tipo (À vista/Parcelado)',
    'Parcelas',
    'Para Quem',
    'Divisão',
    'Detalhes da Divisão',
    'Data/Hora do Registro'
  ];

  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = history.map((h) => [
    formatDateBR(h.date),
    h.description || h.card,
    h.card,
    h.modality,
    Number(h.amount || 0).toFixed(2).replace('.', ','),
    h.paymentType,
    h.installmentsLabel || '1x',
    h.forWhom,
    h.splitType,
    h.splitDetails || '-',
    h.registeredAt
  ]);

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `compras-cartao-${getTodayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

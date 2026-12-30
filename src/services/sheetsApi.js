/**
 * Cliente HTTP para a ponte Google Apps Script Web App v2.0.
 * Usa Content-Type: text/plain;charset=utf-8 para evitar CORS preflight OPTIONS.
 */

import { extractSpreadsheetId, validateAppsScriptUrl } from '../utils/sheetsUrl.js';
import { store } from '../state/store.js';

const REQUEST_TIMEOUT_MS = 20000;

async function postToAppsScript(scriptUrl, bodyObj) {
  const check = validateAppsScriptUrl(scriptUrl);
  if (!check.valid) {
    throw new Error(check.message);
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new Error('Sem conexão com a internet.');
    err.isOffline = true;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(check.url, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(bodyObj),
      signal: controller.signal
    });

    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      if (!response.ok) {
        throw new Error(`Erro HTTP ${response.status} ao falar com o Google Apps Script.`);
      }
      throw new Error(
        'Resposta inesperada do Apps Script. Confira se o Web App foi implantado com acesso para "Qualquer pessoa".'
      );
    }

    if (!json.ok) {
      throw new Error(json.error || 'Erro desconhecido ao gravar na planilha.');
    }

    return json;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Tempo limite excedido ao conectar com o Google Sheets.');
      timeoutErr.isNetworkError = true;
      throw timeoutErr;
    }
    if (err instanceof TypeError) {
      const netErr = new Error(
        'Não foi possível conectar ao Google Apps Script. Verifique sua internet ou a URL do Web App.'
      );
      netErr.isNetworkError = true;
      throw netErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Testa a conexão com a planilha configurada.
 */
export async function testSheetsConnection({
  scriptUrl,
  scriptToken,
  spreadsheetIdOrUrl,
  sheetName,
  syncMode
}) {
  return postToAppsScript(scriptUrl, {
    action: 'ping',
    token: scriptToken || '',
    spreadsheetId: extractSpreadsheetId(spreadsheetIdOrUrl),
    sheetName: sheetName || 'Registro_App',
    syncMode: syncMode || 'dashboard_mensal'
  });
}

/**
 * Envia uma compra para a planilha de destino.
 */
export async function sendPurchaseToSheets(record) {
  const { settings } = store.getState();
  const activeSheet = store.getActiveSheet();

  const spreadsheetId =
    record.targetSpreadsheetId !== undefined
      ? record.targetSpreadsheetId
      : extractSpreadsheetId(activeSheet.spreadsheetIdOrUrl);
  const sheetName = record.targetSheetName || activeSheet.sheetName || 'Registro_App';
  const syncMode = record.targetSyncMode || activeSheet.syncMode || 'dashboard_mensal';

  return postToAppsScript(settings.scriptUrl, {
    action: 'append',
    token: settings.scriptToken || '',
    spreadsheetId,
    sheetName,
    syncMode,
    purchase: {
      date: record.date,
      description: record.description || record.card,
      card: record.card,
      modality: record.modality,
      amount: record.amount,
      paymentType: record.paymentType,
      installments: record.installments,
      forWhom: record.forWhom,
      splitType: record.splitType,
      splitParts: Array.isArray(record.splitParts) ? record.splitParts : [],
      splitDetails: record.splitDetails,
      registeredAt: record.registeredAt
    }
  });
}

/**
 * Tenta sincronizar todas as compras pendentes ou com erro da fila offline.
 */
export async function syncPendingQueue() {
  const { history, settings } = store.getState();
  const pending = history
    .filter((item) => item.syncStatus === 'pending' || item.syncStatus === 'error')
    .reverse();

  if (pending.length === 0) {
    return { synced: 0, failed: 0, total: 0 };
  }

  if (!settings.scriptUrl) {
    return {
      synced: 0,
      failed: pending.length,
      total: pending.length,
      error: 'Configure a URL do Google Apps Script em Ajustes.'
    };
  }

  let synced = 0;
  let failed = 0;
  let lastError = null;

  for (const item of pending) {
    try {
      const result = await sendPurchaseToSheets(item);
      store.updatePurchaseSync(item.id, {
        syncStatus: 'synced',
        syncError: null,
        syncDetail: result.message || null,
        sheetRow: result.row || null
      });
      synced++;
    } catch (err) {
      failed++;
      lastError = err.message;
      store.updatePurchaseSync(item.id, {
        syncStatus: err.isOffline || err.isNetworkError ? 'pending' : 'error',
        syncError: err.message
      });
      if (err.isOffline) break;
    }
  }

  return { synced, failed, total: pending.length, error: lastError };
}

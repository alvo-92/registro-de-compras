/**
 * Gerenciador de estado local com persistência em localStorage.
 * Pré-configurado para a planilha "Dashboard de Gastos 2027" (Gravação Dupla Inteligente).
 */

import { extractSpreadsheetId } from '../utils/sheetsUrl.js';

const STORAGE_KEY = 'cartao_sheets_pwa_v2';
const LEGACY_STORAGE_KEY = 'cartao_sheets_pwa_v1';

export const CARD_COLORS = [
  '#ec7000', // Laranja (Itaú)
  '#eab308', // Amarelo (BBrasil)
  '#10b981', // Verde (Picpay)
  '#2563eb', // Azul (Caixa)
  '#dc2626', // Vermelho (Bradesco)
  '#009ee3', // Azul Claro (MP)
  '#475569', // Grafite (C&A)
  '#8b5cf6', // Roxo (Despesas Fixas)
  '#db2777'  // Rosa (Despesas Variáveis)
];

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_STATE = {
  settings: {
    scriptUrl: '',
    scriptToken: '',
    theme: 'auto', // 'auto' | 'dark' | 'light'
    activeSheetId: 'sheet_dashboard_2027',
    sheets: [
      {
        id: 'sheet_dashboard_2027',
        alias: 'Dashboard de Gastos 2027',
        spreadsheetIdOrUrl:
          'https://docs.google.com/spreadsheets/d/1PbeSxPpNppZl0Np_QcfwHf33lJGOzhuhdqdxT9dKlWA/edit',
        sheetName: 'Registro_App',
        syncMode: 'dashboard_mensal' // 'dashboard_mensal' | 'tabela_unica'
      }
    ]
  },
  cards: [
    { id: 'card_itau', name: 'Itaú', color: '#ec7000' },
    { id: 'card_bbrasil', name: 'BBrasil', color: '#eab308' },
    { id: 'card_picpay', name: 'Picpay', color: '#10b981' },
    { id: 'card_caixa', name: 'Caixa', color: '#2563eb' },
    { id: 'card_bradesco', name: 'Bradesco', color: '#dc2626' },
    { id: 'card_mp', name: 'MP', color: '#009ee3' },
    { id: 'card_cea', name: 'C&A', color: '#475569' },
    { id: 'card_fixas', name: 'Despesas Fixas', color: '#8b5cf6' },
    { id: 'card_variaveis', name: 'Despesas Variáveis', color: '#db2777' }
  ],
  people: ['Alexandre', 'Paloma'],
  lastCardId: 'card_itau',
  history: []
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        settings: {
          ...DEFAULT_STATE.settings,
          ...(parsed.settings || {}),
          sheets:
            Array.isArray(parsed.settings?.sheets) && parsed.settings.sheets.length > 0
              ? parsed.settings.sheets.map((s) => ({
                  syncMode: 'dashboard_mensal',
                  ...s
                }))
              : structuredClone(DEFAULT_STATE.settings.sheets)
        },
        cards:
          Array.isArray(parsed.cards) && parsed.cards.length > 0
            ? parsed.cards
            : structuredClone(DEFAULT_STATE.cards),
        people:
          Array.isArray(parsed.people) && parsed.people.length > 0
            ? parsed.people
            : structuredClone(DEFAULT_STATE.people),
        lastCardId: parsed.lastCardId || parsed.cards?.[0]?.id || 'card_itau',
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
    }

    // Migração suave da v1 preservando URL do script, token, tema e histórico
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    const fresh = structuredClone(DEFAULT_STATE);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy?.settings?.scriptUrl) fresh.settings.scriptUrl = legacy.settings.scriptUrl;
      if (legacy?.settings?.scriptToken) fresh.settings.scriptToken = legacy.settings.scriptToken;
      if (legacy?.settings?.theme) fresh.settings.theme = legacy.settings.theme;
      if (Array.isArray(legacy?.history) && legacy.history.length > 0) {
        fresh.history = legacy.history;
      }
    }
    return fresh;
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

let state = loadState();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Falha ao salvar no localStorage:', err);
  }
  listeners.forEach((fn) => fn(state));
}

export const store = {
  getState() {
    return state;
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  getActiveSheet() {
    const { sheets, activeSheetId } = state.settings;
    return sheets.find((s) => s.id === activeSheetId) || sheets[0];
  },

  updateSettings(partial) {
    state = {
      ...state,
      settings: {
        ...state.settings,
        ...partial
      }
    };
    persist();
  },

  setActiveSheet(sheetId) {
    if (!state.settings.sheets.some((s) => s.id === sheetId)) return;
    state = {
      ...state,
      settings: {
        ...state.settings,
        activeSheetId: sheetId
      }
    };
    persist();
  },

  upsertSheetPreset({ id, alias, spreadsheetIdOrUrl, sheetName, syncMode }) {
    const cleanAlias = String(alias || '').trim() || 'Nova Planilha';
    const cleanSheetName = String(sheetName || '').trim() || 'Registro_App';
    const cleanInput = String(spreadsheetIdOrUrl || '').trim();
    const cleanMode = syncMode === 'tabela_unica' ? 'tabela_unica' : 'dashboard_mensal';
    const sheets = [...state.settings.sheets];

    if (id) {
      const idx = sheets.findIndex((s) => s.id === id);
      if (idx !== -1) {
        sheets[idx] = {
          ...sheets[idx],
          alias: cleanAlias,
          spreadsheetIdOrUrl: cleanInput,
          sheetName: cleanSheetName,
          syncMode: cleanMode
        };
      }
      state = { ...state, settings: { ...state.settings, sheets } };
      persist();
      return id;
    }

    const newId = uid('sheet');
    sheets.push({
      id: newId,
      alias: cleanAlias,
      spreadsheetIdOrUrl: cleanInput,
      sheetName: cleanSheetName,
      syncMode: cleanMode
    });
    state = {
      ...state,
      settings: {
        ...state.settings,
        sheets,
        activeSheetId: newId
      }
    };
    persist();
    return newId;
  },

  deleteSheetPreset(sheetId) {
    if (state.settings.sheets.length <= 1) return false;
    const sheets = state.settings.sheets.filter((s) => s.id !== sheetId);
    const activeSheetId =
      state.settings.activeSheetId === sheetId ? sheets[0].id : state.settings.activeSheetId;
    state = { ...state, settings: { ...state.settings, sheets, activeSheetId } };
    persist();
    return true;
  },

  addCard(name, color = CARD_COLORS[0]) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const newCard = { id: uid('card'), name: clean, color };
    state = {
      ...state,
      cards: [...state.cards, newCard],
      lastCardId: newCard.id
    };
    persist();
    return newCard;
  },

  updateCard(id, name, color) {
    const clean = String(name || '').trim();
    if (!clean) return;
    state = {
      ...state,
      cards: state.cards.map((c) => (c.id === id ? { ...c, name: clean, color } : c))
    };
    persist();
  },

  deleteCard(id) {
    if (state.cards.length <= 1) return false;
    const cards = state.cards.filter((c) => c.id !== id);
    const lastCardId = state.lastCardId === id ? cards[0].id : state.lastCardId;
    state = { ...state, cards, lastCardId };
    persist();
    return true;
  },

  setLastCardId(id) {
    state = { ...state, lastCardId: id };
    persist();
  },

  rememberPerson(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const exists = state.people.some((p) => p.toLowerCase() === clean.toLowerCase());
    if (exists) return;
    state = {
      ...state,
      people: [...state.people, clean]
    };
    persist();
  },

  deletePerson(name) {
    if (state.people.length <= 1) return false;
    state = {
      ...state,
      people: state.people.filter((p) => p !== name)
    };
    persist();
    return true;
  },

  addPurchase(purchase) {
    const activeSheet = this.getActiveSheet();
    const record = {
      id: uid('buy'),
      ...purchase,
      targetSheetAlias: activeSheet.alias,
      targetSpreadsheetId: extractSpreadsheetId(activeSheet.spreadsheetIdOrUrl),
      targetSheetName: activeSheet.sheetName || 'Registro_App',
      targetSyncMode: activeSheet.syncMode || 'dashboard_mensal',
      syncStatus: purchase.syncStatus || 'pending',
      syncError: purchase.syncError || null,
      syncDetail: purchase.syncDetail || null,
      sheetRow: purchase.sheetRow || null
    };
    state = {
      ...state,
      history: [record, ...state.history].slice(0, 300)
    };
    persist();
    return record;
  },

  updatePurchaseSync(id, updates) {
    state = {
      ...state,
      history: state.history.map((item) => (item.id === id ? { ...item, ...updates } : item))
    };
    persist();
  },

  deletePurchase(id) {
    state = {
      ...state,
      history: state.history.filter((item) => item.id !== id)
    };
    persist();
  },

  getPendingCount() {
    return state.history.filter((h) => h.syncStatus === 'pending' || h.syncStatus === 'error')
      .length;
  },

  clearSyncedHistory() {
    state = {
      ...state,
      history: state.history.filter((h) => h.syncStatus !== 'synced')
    };
    persist();
  }
};

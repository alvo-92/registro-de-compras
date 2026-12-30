/**
 * Gerenciador de estado local com persistência em localStorage.
 */

import { extractSpreadsheetId } from '../utils/sheetsUrl.js';

const STORAGE_KEY = 'cartao_sheets_pwa_v1';

export const CARD_COLORS = [
  '#820ad1', // Roxo (Nubank)
  '#ec7000', // Laranja (Itaú)
  '#ff7a00', // Inter
  '#2563eb', // Azul
  '#059669', // Esmeralda
  '#dc2626', // Vermelho
  '#db2777', // Rosa
  '#475569'  // Grafite (C6 / Black)
];

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_STATE = {
  settings: {
    scriptUrl: '',
    scriptToken: '',
    theme: 'auto', // 'auto' | 'dark' | 'light'
    activeSheetId: 'sheet_default',
    sheets: [
      {
        id: 'sheet_default',
        alias: 'Planilha Principal',
        spreadsheetIdOrUrl: '',
        sheetName: 'Compras'
      }
    ]
  },
  cards: [
    { id: 'card_nubank', name: 'Nubank', color: '#820ad1' },
    { id: 'card_itau', name: 'Itaú', color: '#ec7000' },
    { id: 'card_inter', name: 'Inter', color: '#ff7a00' },
    { id: 'card_c6', name: 'C6 Bank', color: '#475569' }
  ],
  people: ['Eu', 'Casa', 'Família'],
  lastCardId: 'card_nubank',
  history: []
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      settings: {
        ...DEFAULT_STATE.settings,
        ...(parsed.settings || {}),
        sheets:
          Array.isArray(parsed.settings?.sheets) && parsed.settings.sheets.length > 0
            ? parsed.settings.sheets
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
      lastCardId: parsed.lastCardId || parsed.cards?.[0]?.id || 'card_nubank',
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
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

  upsertSheetPreset({ id, alias, spreadsheetIdOrUrl, sheetName }) {
    const cleanAlias = String(alias || '').trim() || 'Nova Planilha';
    const cleanSheetName = String(sheetName || '').trim() || 'Compras';
    const cleanInput = String(spreadsheetIdOrUrl || '').trim();
    const sheets = [...state.settings.sheets];

    if (id) {
      const idx = sheets.findIndex((s) => s.id === id);
      if (idx !== -1) {
        sheets[idx] = {
          ...sheets[idx],
          alias: cleanAlias,
          spreadsheetIdOrUrl: cleanInput,
          sheetName: cleanSheetName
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
      sheetName: cleanSheetName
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
      targetSheetName: activeSheet.sheetName || 'Compras',
      syncStatus: purchase.syncStatus || 'pending',
      syncError: purchase.syncError || null,
      sheetRow: purchase.sheetRow || null
    };
    // Limita histórico local a 300 itens mais recentes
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

/**
 * Tela de Configurações: conexão Google Sheets, modo Dashboard mensal/tabela única,
 * múltiplas planilhas, cartões, pessoas frequentes e tema.
 */

import { store, CARD_COLORS } from '../state/store.js';
import { testSheetsConnection } from '../services/sheetsApi.js';
import { APPS_SCRIPT_CODE } from '../utils/appsScriptCode.js';
import { buildSpreadsheetUrl, extractSpreadsheetId } from '../utils/sheetsUrl.js';
import { icons, escapeHtml } from '../utils/icons.js';
import { haptic, showToast } from './toast.js';

let uiState = {
  editingSheetId: null,
  showSheetForm: false,
  editingCardId: null,
  selectedCardColor: CARD_COLORS[0],
  testingConnection: false,
  testResult: null
};

export function renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged }) {
  const state = store.getState();
  const activeSheet = store.getActiveSheet();

  const editingSheet = uiState.editingSheetId
    ? state.settings.sheets.find((s) => s.id === uiState.editingSheetId)
    : null;

  const editingCard = uiState.editingCardId
    ? state.cards.find((c) => c.id === uiState.editingCardId)
    : null;

  const cardColorSelected = editingCard ? editingCard.color : uiState.selectedCardColor;

  root.innerHTML = `
    ${
      canInstallPwa
        ? `
      <div class="card" style="border-color:color-mix(in srgb, var(--accent) 45%, transparent)">
        <div class="row-between">
          <div>
            <strong>Instalar na tela inicial</strong>
            <div class="field-hint">Abra em tela cheia como um app nativo do Android.</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-install-pwa" style="width:auto;min-height:42px">
            ${icons.download(16)} Instalar
          </button>
        </div>
      </div>
    `
        : ''
    }

    <!-- 1. Conexão Google Sheets -->
    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">${icons.sheet(18)} Planilha Google Sheets</h2>
      </div>

      <div class="field-group">
        <label class="field-label" for="input-script-url">URL do Google Apps Script (Web App)</label>
        <input
          id="input-script-url"
          type="url"
          class="input input-sm"
          placeholder="https://script.google.com/macros/s/.../exec"
          value="${escapeHtml(state.settings.scriptUrl)}"
        />
      </div>

      <div class="field-group">
        <label class="field-label" for="input-script-token">Token de segurança (opcional)</label>
        <input
          id="input-script-token"
          type="password"
          class="input input-sm"
          placeholder="Deixe vazio se não definiu SECRET_TOKEN"
          value="${escapeHtml(state.settings.scriptToken)}"
        />
      </div>

      <div class="field-group">
        <div class="field-label-row">
          <span class="field-label">Planilha de destino ativa</span>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-add-sheet-preset">
            ${icons.plus(14)} Nova planilha
          </button>
        </div>

        <div class="preset-list">
          ${state.settings.sheets
            .map((sheet) => {
              const isActive = sheet.id === activeSheet.id;
              const extractedId = extractSpreadsheetId(sheet.spreadsheetIdOrUrl);
              const openUrl = buildSpreadsheetUrl(extractedId);
              const modeLabel =
                (sheet.syncMode || 'dashboard_mensal') === 'dashboard_mensal'
                  ? 'Dashboard mensal + log'
                  : 'Tabela única';
              return `
                <div class="preset-item ${isActive ? 'active' : ''}">
                  <button type="button" class="preset-info" data-select-sheet="${escapeHtml(sheet.id)}">
                    <div class="preset-name">
                      ${isActive ? `<span style="color:var(--accent-text)">${icons.checkCircle(15)}</span>` : ''}
                      <span>${escapeHtml(sheet.alias)}</span>
                    </div>
                    <div class="preset-sub">
                      ${escapeHtml(modeLabel)} • Log: ${escapeHtml(sheet.sheetName || 'Registro_App')}
                    </div>
                  </button>
                  <div class="row-gap">
                    ${
                      openUrl
                        ? `<a href="${escapeHtml(
                            openUrl
                          )}" target="_blank" rel="noopener noreferrer" class="icon-btn" title="Abrir planilha">${icons.externalLink(
                            15
                          )}</a>`
                        : ''
                    }
                    <button type="button" class="icon-btn" data-edit-sheet="${escapeHtml(
                      sheet.id
                    )}" title="Editar planilha">${icons.edit(15)}</button>
                    ${
                      state.settings.sheets.length > 1
                        ? `<button type="button" class="icon-btn danger" data-delete-sheet="${escapeHtml(
                            sheet.id
                          )}" title="Excluir">${icons.trash(15)}</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        ${
          uiState.showSheetForm
            ? `
          <div class="sub-panel">
            <div class="field-group">
              <label class="field-label" for="sheet-alias">Apelido da planilha</label>
              <input
                id="sheet-alias"
                type="text"
                class="input input-sm"
                placeholder="Ex: Dashboard de Gastos 2027"
                value="${escapeHtml(editingSheet ? editingSheet.alias : '')}"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="sheet-url">Link ou ID do Google Sheets</label>
              <input
                id="sheet-url"
                type="text"
                class="input input-sm"
                placeholder="https://docs.google.com/spreadsheets/d/..."
                value="${escapeHtml(editingSheet ? editingSheet.spreadsheetIdOrUrl : '')}"
              />
            </div>
            <div class="field-group">
              <label class="field-label" for="sheet-sync-mode">Modo de gravação</label>
              <select id="sheet-sync-mode" class="select input-sm">
                <option value="dashboard_mensal" ${
                  (editingSheet?.syncMode || 'dashboard_mensal') === 'dashboard_mensal' ? 'selected' : ''
                }>Dashboard mensal (aba do cartão + log completo)</option>
                <option value="tabela_unica" ${
                  editingSheet?.syncMode === 'tabela_unica' ? 'selected' : ''
                }>Tabela única (apenas 1 aba vertical)</option>
              </select>
            </div>
            <div class="field-group">
              <label class="field-label" for="sheet-tab-name">Nome da aba de histórico (log)</label>
              <input
                id="sheet-tab-name"
                type="text"
                class="input input-sm"
                placeholder="Registro_App"
                value="${escapeHtml(editingSheet ? editingSheet.sheetName : 'Registro_App')}"
              />
            </div>
            <div class="row-gap mt-12">
              <button type="button" class="btn btn-primary btn-sm" id="btn-save-sheet-preset" style="min-height:42px;flex:1">
                ${editingSheet ? 'Atualizar planilha' : 'Salvar planilha'}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-cancel-sheet-preset" style="min-height:42px">
                Cancelar
              </button>
            </div>
          </div>
        `
            : ''
        }
      </div>

      <div class="row-gap mt-12">
        <button
          type="button"
          class="btn btn-outline btn-sm"
          id="btn-test-connection"
          style="flex:1;min-height:44px"
          ${uiState.testingConnection ? 'disabled' : ''}
        >
          <span class="${uiState.testingConnection ? 'spin' : ''}" style="display:inline-flex">
            ${icons.refresh(15)}
          </span>
          <span>${uiState.testingConnection ? 'Testando...' : 'Testar conexão com a planilha'}</span>
        </button>
      </div>

      ${
        uiState.testResult
          ? `
        <div class="test-result ${uiState.testResult.ok ? 'ok' : 'error'}">
          ${escapeHtml(uiState.testResult.message)}
        </div>
      `
          : ''
      }

      <details class="code-details">
        <summary>
          <span>Como conectar (código Google Apps Script v2.0)</span>
          ${icons.chevronDown(16)}
        </summary>
        <div class="code-details-body">
          <ol>
            <li>Abra sua planilha <strong>Dashboard de Gastos 2027</strong> e clique em <strong>Extensões → Apps Script</strong>.</li>
            <li>Apague o conteúdo inicial, cole o código v2.0 abaixo e salve.</li>
            <li>Clique em <strong>Implantar → Nova implantação → App da Web</strong>.</li>
            <li>Em <strong>Executar como</strong> deixe <em>Eu</em> e em <strong>Quem pode acessar</strong> escolha <em>Qualquer pessoa</em>.</li>
            <li>Autorize e cole a URL terminada em <code>/exec</code> no campo acima!</li>
          </ol>
          <pre class="code-preview">${escapeHtml(APPS_SCRIPT_CODE.slice(0, 680))}\n... (código completo copiado no botão abaixo)</pre>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-script" style="width:100%">
            ${icons.copy(15)} Copiar código completo do Apps Script v2.0
          </button>
        </div>
      </details>
    </section>

    <!-- 2. Gerenciar Cartões / Abas -->
    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">${icons.creditCard(18)} Cartões e Abas de Destino</h2>
      </div>
      <p class="field-hint" style="margin-top:-4px;margin-bottom:10px">
        No modo Dashboard mensal, o nome deve corresponder exatamente ao nome da aba na planilha.
      </p>

      <div class="manage-list">
        ${state.cards
          .map(
            (card) => `
          <div class="manage-row">
            <div class="row-gap">
              <span class="card-dot" style="background:${escapeHtml(card.color)};width:14px;height:14px"></span>
              <strong>${escapeHtml(card.name)}</strong>
            </div>
            <div class="row-gap">
              <button type="button" class="icon-btn" data-edit-card="${escapeHtml(card.id)}" title="Editar">
                ${icons.edit(15)}
              </button>
              ${
                state.cards.length > 1
                  ? `<button type="button" class="icon-btn danger" data-delete-card="${escapeHtml(
                      card.id
                    )}" title="Excluir">${icons.trash(15)}</button>`
                  : ''
              }
            </div>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="sub-panel">
        <div class="field-group">
          <label class="field-label" for="input-card-name">
            ${editingCard ? `Editando "${escapeHtml(editingCard.name)}"` : 'Adicionar cartão / aba'}
          </label>
          <input
            id="input-card-name"
            type="text"
            class="input input-sm"
            placeholder="Ex: Itaú, BBrasil, Picpay, Nubank..."
            value="${escapeHtml(editingCard ? editingCard.name : '')}"
            maxlength="32"
          />
        </div>
        <div class="field-group mt-8">
          <span class="field-label">Cor</span>
          <div class="color-swatches">
            ${CARD_COLORS.map(
              (hex) => `
              <button
                type="button"
                class="color-swatch ${cardColorSelected === hex ? 'selected' : ''}"
                style="background:${hex}"
                data-pick-color="${hex}"
                aria-label="Cor ${hex}"
              ></button>
            `
            ).join('')}
          </div>
        </div>
        <div class="row-gap mt-12">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-save-card" style="flex:1;min-height:40px">
            ${editingCard ? 'Salvar alteração' : `${icons.plus(15)} Adicionar cartão`}
          </button>
          ${
            editingCard
              ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-cancel-card-edit" style="min-height:40px">Cancelar</button>`
              : ''
          }
        </div>
      </div>
    </section>

    <!-- 3. Pessoas Frequentes -->
    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">${icons.users(18)} Pessoas Frequentes</h2>
      </div>
      <p class="field-hint" style="margin-top:-4px;margin-bottom:10px">
        Aparecem como sugestões rápidas em "Para quem" e "Dividido".
      </p>
      <div class="chip-list">
        ${state.people
          .map(
            (person) => `
          <span class="chip subtle">
            ${escapeHtml(person)}
            ${
              state.people.length > 1
                ? `<button type="button" data-delete-person="${escapeHtml(
                    person
                  )}" aria-label="Remover ${escapeHtml(person)}" style="display:inline-flex;color:var(--text-muted)">${icons.x(
                    14
                  )}</button>`
                : ''
            }
          </span>
        `
          )
          .join('')}
      </div>
      <div class="inline-add-row">
        <input id="input-new-person" type="text" class="input input-sm" placeholder="Adicionar pessoa..." />
        <button type="button" class="btn btn-secondary btn-sm" id="btn-add-person">
          ${icons.plus(15)} Adicionar
        </button>
      </div>
    </section>

    <!-- 4. Aparência e Cache -->
    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">Aparência</h2>
      </div>
      <div class="segmented cols-3">
        ${[
          { id: 'auto', label: 'Auto' },
          { id: 'dark', label: 'Escuro' },
          { id: 'light', label: 'Claro' }
        ]
          .map(
            (t) => `
          <button type="button" class="seg-btn ${state.settings.theme === t.id ? 'active' : ''}" data-theme-choice="${
              t.id
            }">
            ${t.label}
          </button>
        `
          )
          .join('')}
      </div>

      <div class="row-gap mt-12">
        <button type="button" class="btn btn-danger-soft btn-sm" id="btn-clear-synced" style="width:100%;min-height:42px">
          ${icons.trash(15)} Limpar histórico local já sincronizado
        </button>
      </div>
    </section>
  `;

  root.querySelector('#btn-install-pwa')?.addEventListener('click', onInstallPwa);

  root.querySelector('#input-script-url')?.addEventListener('change', (e) => {
    store.updateSettings({ scriptUrl: e.target.value.trim() });
    uiState.testResult = null;
    showToast('URL do Apps Script salva!', 'success', 2000);
    onChanged();
  });

  root.querySelector('#input-script-token')?.addEventListener('change', (e) => {
    store.updateSettings({ scriptToken: e.target.value.trim() });
    showToast('Token salvo!', 'success', 2000);
  });

  root.querySelectorAll('[data-select-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setActiveSheet(btn.dataset.selectSheet);
      uiState.testResult = null;
      haptic(10);
      showToast('Planilha ativa alterada!', 'success', 2000);
      onChanged();
    });
  });

  root.querySelector('#btn-add-sheet-preset')?.addEventListener('click', () => {
    uiState.editingSheetId = null;
    uiState.showSheetForm = true;
    renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
  });

  root.querySelectorAll('[data-edit-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.editingSheetId = btn.dataset.editSheet;
      uiState.showSheetForm = true;
      renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
    });
  });

  root.querySelectorAll('[data-delete-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('Excluir esta configuração de planilha?')) {
        store.deleteSheetPreset(btn.dataset.deleteSheet);
        onChanged();
      }
    });
  });

  root.querySelector('#btn-cancel-sheet-preset')?.addEventListener('click', () => {
    uiState.showSheetForm = false;
    uiState.editingSheetId = null;
    renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
  });

  root.querySelector('#btn-save-sheet-preset')?.addEventListener('click', () => {
    const alias = root.querySelector('#sheet-alias')?.value || '';
    const spreadsheetIdOrUrl = root.querySelector('#sheet-url')?.value || '';
    const sheetName = root.querySelector('#sheet-tab-name')?.value || 'Registro_App';
    const syncMode = root.querySelector('#sheet-sync-mode')?.value || 'dashboard_mensal';
    store.upsertSheetPreset({
      id: uiState.editingSheetId,
      alias,
      spreadsheetIdOrUrl,
      sheetName,
      syncMode
    });
    uiState.showSheetForm = false;
    uiState.editingSheetId = null;
    uiState.testResult = null;
    showToast('Configuração de planilha salva!', 'success');
    onChanged();
  });

  root.querySelector('#btn-test-connection')?.addEventListener('click', async () => {
    const scriptUrl = root.querySelector('#input-script-url')?.value.trim() || '';
    const scriptToken = root.querySelector('#input-script-token')?.value.trim() || '';
    store.updateSettings({ scriptUrl, scriptToken });

    const currentSheet = store.getActiveSheet();
    uiState.testingConnection = true;
    uiState.testResult = null;
    renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });

    try {
      const res = await testSheetsConnection({
        scriptUrl,
        scriptToken,
        spreadsheetIdOrUrl: currentSheet.spreadsheetIdOrUrl,
        sheetName: currentSheet.sheetName,
        syncMode: currentSheet.syncMode
      });
      const tabsText =
        Array.isArray(res.availableSheets) && res.availableSheets.length > 0
          ? ` Abas detectadas: ${res.availableSheets.join(', ')}.`
          : '';
      uiState.testResult = {
        ok: true,
        message: `Conectado à planilha "${res.spreadsheetName}"!${tabsText}`
      };
      haptic(20);
      showToast('Conexão com Google Sheets confirmada!', 'success');
    } catch (err) {
      uiState.testResult = {
        ok: false,
        message: err.message
      };
      showToast('Falha ao conectar. Veja o detalhe abaixo.', 'error');
    } finally {
      uiState.testingConnection = false;
      renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
    }
  });

  root.querySelector('#btn-copy-script')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      haptic(15);
      showToast('Código Code.gs v2.0 copiado!', 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente. Abra google-apps-script/Code.gs.', 'warning');
    }
  });

  root.querySelectorAll('[data-pick-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.selectedCardColor = btn.dataset.pickColor;
      if (uiState.editingCardId) {
        const card = store.getState().cards.find((c) => c.id === uiState.editingCardId);
        if (card) {
          store.updateCard(
            card.id,
            root.querySelector('#input-card-name')?.value || card.name,
            uiState.selectedCardColor
          );
        }
      }
      renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
    });
  });

  root.querySelectorAll('[data-edit-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.editingCardId = btn.dataset.editCard;
      const card = store.getState().cards.find((c) => c.id === uiState.editingCardId);
      if (card) uiState.selectedCardColor = card.color;
      renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
      root.querySelector('#input-card-name')?.focus();
    });
  });

  root.querySelector('#btn-cancel-card-edit')?.addEventListener('click', () => {
    uiState.editingCardId = null;
    renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
  });

  root.querySelector('#btn-save-card')?.addEventListener('click', () => {
    const name = root.querySelector('#input-card-name')?.value.trim() || '';
    if (!name) {
      showToast('Digite o nome do cartão ou aba.', 'warning');
      return;
    }
    if (uiState.editingCardId) {
      store.updateCard(uiState.editingCardId, name, uiState.selectedCardColor);
      uiState.editingCardId = null;
      showToast('Cartão atualizado!', 'success');
    } else {
      store.addCard(name, uiState.selectedCardColor);
      showToast(`"${name}" adicionado!`, 'success');
    }
    onChanged();
  });

  root.querySelectorAll('[data-delete-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('Excluir este cartão/aba?')) {
        store.deleteCard(btn.dataset.deleteCard);
        onChanged();
      }
    });
  });

  const addPerson = () => {
    const input = root.querySelector('#input-new-person');
    const name = input?.value.trim() || '';
    if (!name) return;
    store.rememberPerson(name);
    showToast(`"${name}" adicionado às sugestões.`, 'success', 2000);
    onChanged();
  };

  root.querySelector('#btn-add-person')?.addEventListener('click', addPerson);
  root.querySelector('#input-new-person')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addPerson();
    }
  });

  root.querySelectorAll('[data-delete-person]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deletePerson(btn.dataset.deletePerson);
      onChanged();
    });
  });

  root.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = btn.dataset.themeChoice;
      store.updateSettings({ theme });
      onThemeChange(theme);
      haptic(10);
      renderSettingsView(root, { canInstallPwa, onInstallPwa, onThemeChange, onChanged });
    });
  });

  root.querySelector('#btn-clear-synced')?.addEventListener('click', () => {
    if (confirm('Limpar os itens já sincronizados do histórico local? (Nada será apagado no Google Sheets.)')) {
      store.clearSyncedHistory();
      showToast('Cache local limpo.', 'success');
      onChanged();
    }
  });
}

/**
 * Tela principal: Formulário mobile-first rápido para registrar compras com uma mão.
 * Compatível com o "Dashboard de Gastos 2027" (Descrição, Cartão/Aba, Parcelas e Divisão).
 */

import { store, CARD_COLORS } from '../state/store.js';
import { sendPurchaseToSheets } from '../services/sheetsApi.js';
import {
  centsToReais,
  extractCentsFromInput,
  formatBRL,
  formatCentsToInput
} from '../utils/currency.js';
import { getOffsetDateISO, getNowTimestampBR, getTodayISO } from '../utils/date.js';
import { icons, escapeHtml } from '../utils/icons.js';
import {
  applyEqualSplit,
  formatSplitDetailsForSheet,
  renderSplitEditor,
  syncAmountsFromPercents,
  validateSplit
} from './splitEditor.js';
import { haptic, showToast } from './toast.js';

const QUICK_INSTALLMENTS = [2, 3, 4, 6, 10, 12];

function createInitialDraft() {
  const state = store.getState();
  const defaultCard =
    state.cards.find((c) => c.id === state.lastCardId) || state.cards[0];
  const firstPerson = state.people[0] || 'Alexandre';
  const secondPerson = state.people[1] || 'Paloma';

  return {
    date: getTodayISO(),
    description: '',
    cardId: defaultCard ? defaultCard.id : '',
    modality: 'Crédito', // 'Crédito' | 'Débito'
    amountCents: 0,
    paymentType: 'À vista', // 'À vista' | 'Parcelado'
    installments: 2,
    forWhom: firstPerson,
    splitType: 'Pago por uma pessoa só', // 'Pago por uma pessoa só' | 'Dividido'
    splitMode: 'amount', // 'amount' | 'percent'
    isEqualSplit: true,
    splitParts: [
      { name: firstPerson, amountCents: 0, percent: 50 },
      { name: secondPerson, amountCents: 0, percent: 50 }
    ],
    showQuickCardForm: false,
    isSubmitting: false
  };
}

let draft = createInitialDraft();

export function renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved }) {
  const state = store.getState();
  const activeSheet = store.getActiveSheet();
  const hasScript = Boolean(state.settings.scriptUrl);

  if (!state.cards.some((c) => c.id === draft.cardId) && state.cards[0]) {
    draft.cardId = state.cards[0].id;
  }

  // Regra condicional: Débito trava como À vista
  if (draft.modality === 'Débito') {
    draft.paymentType = 'À vista';
  }

  const today = getTodayISO();
  const yesterday = getOffsetDateISO(-1);
  const amountReais = centsToReais(draft.amountCents);
  const installmentValue =
    draft.paymentType === 'Parcelado' && draft.installments > 1
      ? amountReais / draft.installments
      : amountReais;

  const cardsHtml = state.cards
    .map(
      (card) => `
      <button
        type="button"
        class="chip ${draft.cardId === card.id ? 'selected' : ''}"
        data-card-id="${escapeHtml(card.id)}"
      >
        <span class="card-dot" style="background:${escapeHtml(card.color)}"></span>
        <span>${escapeHtml(card.name)}</span>
      </button>
    `
    )
    .join('');

  const peopleChipsHtml = state.people
    .map(
      (person) => `
      <button
        type="button"
        class="chip subtle ${
          draft.forWhom.trim().toLowerCase() === person.toLowerCase() ? 'selected' : ''
        }"
        data-for-whom-chip="${escapeHtml(person)}"
      >
        ${escapeHtml(person)}
      </button>
    `
    )
    .join('');

  const submitLabel = draft.isSubmitting
    ? 'Salvando...'
    : !isOnline
    ? 'Salvar na Fila Offline'
    : !hasScript
    ? 'Salvar Localmente (Configurar Sheets)'
    : 'Salvar na Planilha';

  const isDashboardMode = (activeSheet.syncMode || 'dashboard_mensal') === 'dashboard_mensal';

  root.innerHTML = `
    ${
      !hasScript
        ? `
      <div class="setup-banner">
        <div class="setup-banner-text">
          <strong>Conecte sua planilha "${escapeHtml(activeSheet.alias)}"</strong>
          Cole a URL do Google Apps Script em Ajustes para gravar automaticamente nas abas mensais.
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="banner-open-settings">
          Configurar
        </button>
      </div>
    `
        : ''
    }

    <form id="purchase-form" novalidate autocomplete="off">
      <!-- 1. Valor (destaque principal para 1 mão) -->
      <div class="amount-hero">
        <div class="field-label-row">
          <label class="field-label" for="input-amount">Valor da compra</label>
          <span class="field-hint">Digite apenas números</span>
        </div>
        <div class="amount-input-wrap">
          <span class="amount-prefix">R$</span>
          <input
            id="input-amount"
            type="text"
            inputmode="numeric"
            enterkeyhint="next"
            class="amount-input"
            placeholder="0,00"
            value="${draft.amountCents > 0 ? formatCentsToInput(draft.amountCents) : ''}"
          />
          <button
            type="button"
            id="btn-clear-amount"
            class="amount-clear-btn"
            aria-label="Limpar valor"
            style="${draft.amountCents > 0 ? '' : 'visibility:hidden'}"
          >
            ${icons.x(16)}
          </button>
        </div>
      </div>

      <!-- 2. Descrição, Data e Cartão/Aba -->
      <div class="card mt-12">
        <div class="field-group">
          <label class="field-label" for="input-description">${icons.edit(14)} Descrição da despesa</label>
          <input
            id="input-description"
            type="text"
            enterkeyhint="done"
            class="input"
            placeholder="Ex: Farmácia, Mercado, Prime video, Aluguel..."
            maxlength="80"
            value="${escapeHtml(draft.description)}"
          />
        </div>

        <div class="field-group">
          <label class="field-label" for="input-date">${icons.calendar(14)} Data</label>
          <div class="date-row">
            <input id="input-date" type="date" class="input" value="${escapeHtml(draft.date)}" />
            <button type="button" class="chip subtle ${
              draft.date === today ? 'selected' : ''
            }" data-quick-date="${today}">Hoje</button>
            <button type="button" class="chip subtle ${
              draft.date === yesterday ? 'selected' : ''
            }" data-quick-date="${yesterday}">Ontem</button>
          </div>
        </div>

        <div class="field-group">
          <div class="field-label-row">
            <span class="field-label">${icons.creditCard(14)} Cartão / Aba de destino</span>
          </div>
          <div class="chip-list">
            ${cardsHtml}
            <button type="button" class="chip chip-dashed" id="btn-toggle-quick-card">
              ${icons.plus(15)} Novo
            </button>
          </div>
          ${
            draft.showQuickCardForm
              ? `
            <div class="inline-add-row">
              <input
                type="text"
                id="quick-card-name"
                class="input input-sm"
                placeholder="Nome do cartão ou aba"
                maxlength="32"
              />
              <button type="button" class="btn btn-secondary btn-sm" id="btn-save-quick-card">
                Salvar
              </button>
            </div>
          `
              : ''
          }
        </div>
      </div>

      <!-- 3. Modalidade e Pagamento -->
      <div class="card mt-12">
        <div class="field-group">
          <span class="field-label">Modalidade</span>
          <div class="segmented" role="group" aria-label="Modalidade do cartão">
            <button
              type="button"
              class="seg-btn ${draft.modality === 'Crédito' ? 'active' : ''}"
              data-modality="Crédito"
            >
              Crédito
            </button>
            <button
              type="button"
              class="seg-btn ${draft.modality === 'Débito' ? 'active' : ''}"
              data-modality="Débito"
            >
              Débito
            </button>
          </div>
        </div>

        <div class="field-group">
          <span class="field-label">Tipo de pagamento</span>
          <div class="segmented" role="group" aria-label="Tipo de pagamento">
            <button
              type="button"
              class="seg-btn ${draft.paymentType === 'À vista' ? 'active' : ''}"
              data-payment-type="À vista"
            >
              À vista
            </button>
            <button
              type="button"
              class="seg-btn ${draft.paymentType === 'Parcelado' ? 'active' : ''}"
              data-payment-type="Parcelado"
              ${draft.modality === 'Débito' ? 'disabled' : ''}
            >
              ${draft.modality === 'Débito' ? icons.lock(14) : ''} Parcelado
            </button>
          </div>

          ${
            draft.modality === 'Débito'
              ? `<div class="locked-note">${icons.lock(13)} No débito o pagamento é sempre à vista.</div>`
              : ''
          }

          ${
            draft.modality === 'Crédito' && draft.paymentType === 'Parcelado'
              ? `
            <div class="sub-panel">
              <span class="field-label" style="margin-bottom:8px;display:block">Número de parcelas</span>
              <div class="chip-list">
                ${QUICK_INSTALLMENTS.map(
                  (n) => `
                  <button
                    type="button"
                    class="chip subtle ${draft.installments === n ? 'selected' : ''}"
                    data-installment-preset="${n}"
                  >
                    ${n}x
                  </button>
                `
                ).join('')}
              </div>
              <div class="stepper-row">
                <div class="stepper">
                  <button type="button" class="stepper-btn" id="btn-inst-minus" aria-label="Diminuir parcelas">
                    ${icons.minus(16)}
                  </button>
                  <input
                    type="number"
                    id="input-installments"
                    class="stepper-input"
                    min="2"
                    max="48"
                    inputmode="numeric"
                    value="${draft.installments}"
                  />
                  <button type="button" class="stepper-btn" id="btn-inst-plus" aria-label="Aumentar parcelas">
                    ${icons.plus(16)}
                  </button>
                </div>
                <div class="installment-calc" id="installment-calc-display">
                  <span>Valor por parcela</span>
                  <strong>${draft.installments}x de ${formatBRL(installmentValue)}</strong>
                </div>
              </div>
              ${
                isDashboardMode
                  ? `<div class="field-hint mt-8">No Dashboard, cada parcela será distribuída automaticamente no mês correspondente.</div>`
                  : ''
              }
            </div>
          `
              : ''
          }
        </div>
      </div>

      <!-- 4. Responsável / Para quem e Divisão -->
      <div class="card mt-12">
        <div class="field-group">
          <label class="field-label" for="input-for-whom">${icons.user(14)} Para quem foi a compra (Responsável)</label>
          <input
            id="input-for-whom"
            type="text"
            class="input"
            placeholder="Ex: Alexandre, Paloma..."
            value="${escapeHtml(draft.forWhom)}"
          />
          <div class="chip-list" id="for-whom-chips">
            ${peopleChipsHtml}
          </div>
        </div>

        <div class="field-group">
          <span class="field-label">${icons.users(14)} Divisão de pagamento</span>
          <div class="segmented" role="group" aria-label="Divisão de pagamento">
            <button
              type="button"
              class="seg-btn ${draft.splitType === 'Pago por uma pessoa só' ? 'active' : ''}"
              data-split-type="Pago por uma pessoa só"
            >
              1 pessoa só
            </button>
            <button
              type="button"
              class="seg-btn ${draft.splitType === 'Dividido' ? 'active' : ''}"
              data-split-type="Dividido"
            >
              Dividido
            </button>
          </div>

          ${
            draft.splitType === 'Dividido'
              ? `
                <div class="sub-panel" id="split-editor-mount"></div>
                ${
                  isDashboardMode
                    ? `<div class="field-hint mt-8" id="split-dashboard-hint">Divisão 50/50 lança como <strong>"Dividir"</strong> no Dashboard; divisão desigual lança uma linha por pessoa.</div>`
                    : ''
                }
              `
              : ''
          }
        </div>
      </div>

      <!-- Botão principal -->
      <div class="mt-12">
        <button
          type="submit"
          class="btn btn-primary"
          id="btn-submit-purchase"
          ${draft.isSubmitting ? 'disabled' : ''}
        >
          ${
            draft.isSubmitting
              ? `<span class="spin" style="display:inline-flex">${icons.refresh(19)}</span>`
              : isOnline
              ? icons.send(19)
              : icons.cloudUpload(19)
          }
          <span>${submitLabel}</span>
        </button>
      </div>
    </form>
  `;

  // --- Event Listeners ---
  root.querySelector('#banner-open-settings')?.addEventListener('click', onOpenSettings);

  // Descrição sem perder foco
  root.querySelector('#input-description')?.addEventListener('input', (e) => {
    draft.description = e.target.value;
  });

  // Valor com máscara de moeda em tempo real sem perder foco
  const amountInput = root.querySelector('#input-amount');
  const clearAmountBtn = root.querySelector('#btn-clear-amount');

  const updateDependentDisplaysAfterAmountChange = () => {
    const reais = centsToReais(draft.amountCents);

    if (clearAmountBtn) {
      clearAmountBtn.style.visibility = draft.amountCents > 0 ? 'visible' : 'hidden';
    }

    const calcEl = root.querySelector('#installment-calc-display strong');
    if (calcEl && draft.paymentType === 'Parcelado') {
      calcEl.textContent = `${draft.installments}x de ${formatBRL(reais / draft.installments)}`;
    }

    if (draft.splitType === 'Dividido') {
      if (draft.isEqualSplit) {
        draft.splitParts = applyEqualSplit(draft.splitParts, draft.amountCents);
      } else if (draft.splitMode === 'percent') {
        draft.splitParts = syncAmountsFromPercents(draft.splitParts, draft.amountCents);
      }
      mountSplitEditor();
    }
  };

  amountInput?.addEventListener('input', (e) => {
    draft.amountCents = extractCentsFromInput(e.target.value);
    e.target.value = draft.amountCents > 0 ? formatCentsToInput(draft.amountCents) : '';
    updateDependentDisplaysAfterAmountChange();
  });

  clearAmountBtn?.addEventListener('click', () => {
    draft.amountCents = 0;
    if (amountInput) {
      amountInput.value = '';
      amountInput.focus();
    }
    updateDependentDisplaysAfterAmountChange();
  });

  // Data e atalhos Hoje/Ontem
  root.querySelector('#input-date')?.addEventListener('change', (e) => {
    draft.date = e.target.value || getTodayISO();
    renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
  });

  root.querySelectorAll('[data-quick-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draft.date = btn.dataset.quickDate;
      haptic(10);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    });
  });

  // Cartões
  root.querySelectorAll('[data-card-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draft.cardId = btn.dataset.cardId;
      store.setLastCardId(draft.cardId);
      haptic(10);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    });
  });

  root.querySelector('#btn-toggle-quick-card')?.addEventListener('click', () => {
    draft.showQuickCardForm = !draft.showQuickCardForm;
    renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    if (draft.showQuickCardForm) {
      root.querySelector('#quick-card-name')?.focus();
    }
  });

  const saveQuickCard = () => {
    const input = root.querySelector('#quick-card-name');
    const name = String(input?.value || '').trim();
    if (!name) return;
    const nextColor = CARD_COLORS[store.getState().cards.length % CARD_COLORS.length];
    const created = store.addCard(name, nextColor);
    if (created) {
      draft.cardId = created.id;
      draft.showQuickCardForm = false;
      showToast(`Cartão "${created.name}" adicionado!`, 'success', 2400);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    }
  };

  root.querySelector('#btn-save-quick-card')?.addEventListener('click', saveQuickCard);
  root.querySelector('#quick-card-name')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveQuickCard();
    }
  });

  // Modalidade (Crédito / Débito)
  root.querySelectorAll('[data-modality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draft.modality = btn.dataset.modality;
      if (draft.modality === 'Débito') {
        draft.paymentType = 'À vista';
      }
      haptic(10);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    });
  });

  // Tipo de pagamento (À vista / Parcelado)
  root.querySelectorAll('[data-payment-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      draft.paymentType = btn.dataset.paymentType;
      if (draft.paymentType === 'Parcelado' && draft.installments < 2) {
        draft.installments = 2;
      }
      haptic(10);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    });
  });

  // Parcelas presets e stepper
  root.querySelectorAll('[data-installment-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draft.installments = Number(btn.dataset.installmentPreset);
      haptic(10);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    });
  });

  root.querySelector('#btn-inst-minus')?.addEventListener('click', () => {
    draft.installments = Math.max(2, draft.installments - 1);
    renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
  });

  root.querySelector('#btn-inst-plus')?.addEventListener('click', () => {
    draft.installments = Math.min(48, draft.installments + 1);
    renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
  });

  root.querySelector('#input-installments')?.addEventListener('change', (e) => {
    const val = Math.max(2, Math.min(48, parseInt(e.target.value, 10) || 2));
    draft.installments = val;
    renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
  });

  // Para quem foi a compra (sem perder foco ao digitar)
  const forWhomInput = root.querySelector('#input-for-whom');
  forWhomInput?.addEventListener('input', (e) => {
    draft.forWhom = e.target.value;
    const normalized = draft.forWhom.trim().toLowerCase();
    root.querySelectorAll('[data-for-whom-chip]').forEach((chip) => {
      chip.classList.toggle(
        'selected',
        chip.dataset.forWhomChip.toLowerCase() === normalized
      );
    });
  });

  root.querySelectorAll('[data-for-whom-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      draft.forWhom = chip.dataset.forWhomChip;
      if (forWhomInput) forWhomInput.value = draft.forWhom;
      root.querySelectorAll('[data-for-whom-chip]').forEach((c) => {
        c.classList.toggle('selected', c === chip);
      });
      haptic(10);
    });
  });

  // Divisão de pagamento
  root.querySelectorAll('[data-split-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.splitType;
      draft.splitType = next;
      if (next === 'Dividido') {
        const people = store.getState().people;
        const first = people[0] || 'Alexandre';
        const second =
          draft.forWhom.trim() && draft.forWhom.trim().toLowerCase() !== first.toLowerCase()
            ? draft.forWhom.trim()
            : people[1] || 'Paloma';
        const hasTwoNamed =
          draft.splitParts.length >= 2 &&
          draft.splitParts[0].name.trim() &&
          draft.splitParts[1].name.trim();
        if (!hasTwoNamed) {
          draft.splitParts = [
            { name: first, amountCents: 0, percent: 50 },
            { name: second, amountCents: 0, percent: 50 }
          ];
        }
        draft.isEqualSplit = true;
        draft.splitParts = applyEqualSplit(draft.splitParts, draft.amountCents);
      }
      haptic(10);
      renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });
    });
  });

  function mountSplitEditor() {
    const mount = root.querySelector('#split-editor-mount');
    if (!mount) return;
    renderSplitEditor(mount, {
      parts: draft.splitParts,
      totalCents: draft.amountCents,
      splitMode: draft.splitMode,
      isEqualMode: draft.isEqualSplit,
      knownPeople: store.getState().people,
      onChange: ({ parts, splitMode, isEqualMode, silent }) => {
        draft.splitParts = parts;
        draft.splitMode = splitMode;
        draft.isEqualSplit = isEqualMode;
        if (!silent) {
          mountSplitEditor();
        }
      }
    });
  }

  if (draft.splitType === 'Dividido') {
    mountSplitEditor();
  }

  // Envio do formulário
  root.querySelector('#purchase-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (draft.isSubmitting) return;

    if (draft.amountCents <= 0) {
      showToast('Informe um valor maior que R$ 0,00.', 'warning');
      root.querySelector('#input-amount')?.focus();
      return;
    }

    const descriptionClean = draft.description.trim();
    if (!descriptionClean) {
      showToast('Informe uma descrição para a despesa (ex: Farmácia, Mercado).', 'warning');
      root.querySelector('#input-description')?.focus();
      return;
    }

    const selectedCard = store.getState().cards.find((c) => c.id === draft.cardId);
    if (!selectedCard) {
      showToast('Selecione um cartão ou aba.', 'warning');
      return;
    }

    const forWhomClean = draft.forWhom.trim() || store.getState().people[0] || 'Alexandre';

    if (draft.splitType === 'Dividido') {
      const check = validateSplit(draft.splitParts, draft.amountCents, draft.splitMode);
      if (!check.ok) {
        showToast(check.message, 'warning', 4000);
        return;
      }
    }

    draft.isSubmitting = true;
    renderPurchaseForm(root, { isOnline, onOpenSettings, onSaved });

    const amount = centsToReais(draft.amountCents);
    const paymentType = draft.modality === 'Débito' ? 'À vista' : draft.paymentType;
    const installments = paymentType === 'Parcelado' ? Math.max(2, draft.installments) : 1;
    const installmentsLabel =
      paymentType === 'Parcelado'
        ? `${installments}x de ${formatBRL(amount / installments)}`
        : '1x';

    const normalizedSplitParts =
      draft.splitType === 'Dividido'
        ? draft.splitParts
            .filter((p) => String(p.name || '').trim())
            .map((p) => {
              const partCents =
                draft.splitMode === 'percent'
                  ? Math.round((draft.amountCents * (Number(p.percent) || 0)) / 100)
                  : Math.round(p.amountCents || 0);
              const partPercent =
                draft.splitMode === 'percent'
                  ? Number(p.percent || 0)
                  : draft.amountCents > 0
                  ? Math.round((partCents / draft.amountCents) * 1000) / 10
                  : 0;
              return {
                name: String(p.name).trim(),
                amount: centsToReais(partCents),
                percent: partPercent
              };
            })
        : [];

    const splitDetails =
      draft.splitType === 'Dividido'
        ? formatSplitDetailsForSheet(draft.splitParts, draft.amountCents, draft.splitMode)
        : '-';

    store.rememberPerson(forWhomClean);
    normalizedSplitParts.forEach((p) => store.rememberPerson(p.name));

    const record = store.addPurchase({
      date: draft.date || getTodayISO(),
      description: descriptionClean,
      card: selectedCard.name,
      cardColor: selectedCard.color,
      modality: draft.modality,
      amount,
      paymentType,
      installments,
      installmentsLabel,
      forWhom: forWhomClean,
      splitType: draft.splitType,
      splitParts: normalizedSplitParts,
      splitDetails,
      registeredAt: getNowTimestampBR(),
      syncStatus: 'pending'
    });

    const hasConfiguredScript = Boolean(store.getState().settings.scriptUrl);

    if (!hasConfiguredScript) {
      draft = { ...createInitialDraft(), cardId: selectedCard.id, date: draft.date };
      haptic([20, 40, 20]);
      showToast('Salvo no histórico local! Cole a URL do Apps Script em Ajustes para enviar.', 'warning', 4500);
      onSaved();
      return;
    }

    try {
      const result = await sendPurchaseToSheets(record);
      store.updatePurchaseSync(record.id, {
        syncStatus: 'synced',
        syncError: null,
        syncDetail: result.message || null,
        sheetRow: result.row || null
      });
      haptic([18, 35, 25]);
      showToast(
        result.message || 'Compra gravada com sucesso na planilha!',
        result.dashboard?.warning ? 'warning' : 'success',
        result.dashboard?.warning ? 5500 : 3800
      );
    } catch (err) {
      const isOfflineLike = Boolean(err.isOffline || err.isNetworkError);
      store.updatePurchaseSync(record.id, {
        syncStatus: isOfflineLike ? 'pending' : 'error',
        syncError: err.message
      });
      haptic([35, 30, 35]);
      showToast(
        isOfflineLike
          ? 'Sem internet — salvo na fila offline! Enviaremos assim que reconectar.'
          : `Salvo na fila local. Erro no Sheets: ${err.message}`,
        isOfflineLike ? 'warning' : 'error',
        5000
      );
    } finally {
      draft = {
        ...createInitialDraft(),
        cardId: selectedCard.id,
        date: getTodayISO()
      };
      onSaved();
    }
  });
}

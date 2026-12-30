/**
 * Editor de divisão de pagamento (igualitária por padrão, editável em R$ ou %).
 */

import {
  centsToReais,
  formatBRL,
  parseFlexibleNumber,
  reaisToCents,
  splitCentsEqually,
  splitPercentEqually
} from '../utils/currency.js';
import { icons, escapeHtml } from '../utils/icons.js';

/**
 * Recalcula todas as partes igualmente com base no valor total (em centavos).
 */
export function applyEqualSplit(parts, totalCents) {
  const count = parts.length;
  if (count === 0) return [];
  const equalCents = splitCentsEqually(totalCents, count);
  const equalPercents = splitPercentEqually(count);
  return parts.map((part, idx) => ({
    ...part,
    amountCents: equalCents[idx],
    percent: equalPercents[idx]
  }));
}

/**
 * Recalcula valores em reais a partir dos percentuais quando o total muda no modo '%'.
 */
export function syncAmountsFromPercents(parts, totalCents) {
  return parts.map((part) => ({
    ...part,
    amountCents: Math.round((totalCents * (Number(part.percent) || 0)) / 100)
  }));
}

/**
 * Valida se a soma da divisão bate com o total (tolerância de R$ 0,02 ou 0,2%).
 */
export function validateSplit(parts, totalCents, splitMode) {
  const validPeople = parts.filter((p) => String(p.name || '').trim().length > 0);
  if (validPeople.length < 2) {
    return {
      ok: false,
      message: 'Informe pelo menos 2 pessoas com nome para dividir.'
    };
  }

  if (splitMode === 'percent') {
    const sumPercent = parts.reduce((acc, p) => acc + (Number(p.percent) || 0), 0);
    const diff = Math.round((100 - sumPercent) * 10) / 10;
    if (Math.abs(diff) > 0.2) {
      return {
        ok: false,
        sumPercent,
        diff,
        message:
          diff > 0
            ? `Faltam ${diff.toFixed(1).replace('.', ',')}% (soma: ${sumPercent
                .toFixed(1)
                .replace('.', ',')}%)`
            : `Excede ${Math.abs(diff).toFixed(1).replace('.', ',')}% (soma: ${sumPercent
                .toFixed(1)
                .replace('.', ',')}%)`
      };
    }
    return {
      ok: true,
      sumPercent,
      message: `Divisão exata: ${formatBRL(centsToReais(totalCents))} (100%)`
    };
  }

  // Modo R$
  const sumCents = parts.reduce((acc, p) => acc + (Math.round(p.amountCents) || 0), 0);
  const diffCents = totalCents - sumCents;
  if (totalCents > 0 && Math.abs(diffCents) > 2) {
    return {
      ok: false,
      sumCents,
      diffCents,
      message:
        diffCents > 0
          ? `Faltam ${formatBRL(centsToReais(diffCents))} para fechar ${formatBRL(
              centsToReais(totalCents)
            )}`
          : `Excede ${formatBRL(centsToReais(Math.abs(diffCents)))} do total`
    };
  }

  return {
    ok: true,
    sumCents,
    message: `Soma exata: ${formatBRL(centsToReais(sumCents))}`
  };
}

/**
 * Monta string organizada para a coluna "Detalhes da Divisão" do Google Sheets.
 * Ex: "Eu: R$ 60,00 (50%) | Maria: R$ 60,00 (50%)"
 */
export function formatSplitDetailsForSheet(parts, totalCents, splitMode) {
  return parts
    .filter((p) => String(p.name || '').trim())
    .map((p) => {
      const name = String(p.name).trim();
      const amountCents =
        splitMode === 'percent'
          ? Math.round((totalCents * (Number(p.percent) || 0)) / 100)
          : Math.round(p.amountCents || 0);
      const percent =
        splitMode === 'percent'
          ? Number(p.percent || 0)
          : totalCents > 0
          ? (amountCents / totalCents) * 100
          : 0;
      const pctText = Number.isInteger(Math.round(percent * 10) / 10)
        ? `${Math.round(percent)}%`
        : `${percent.toFixed(1).replace('.', ',')}%`;
      return `${name}: ${formatBRL(centsToReais(amountCents))} (${pctText})`;
    })
    .join(' | ');
}

/**
 * Renderiza o painel interativo de divisão dentro de um container DOM.
 */
export function renderSplitEditor(container, {
  parts,
  totalCents,
  splitMode,
  isEqualMode,
  knownPeople,
  onChange
}) {
  const validation = validateSplit(parts, totalCents, splitMode);
  const activeNamesLower = new Set(parts.map((p) => p.name.trim().toLowerCase()));

  const quickPeopleHtml = knownPeople
    .filter((name) => !activeNamesLower.has(name.toLowerCase()))
    .map(
      (name) => `
      <button type="button" class="chip subtle" data-quick-add-person="${escapeHtml(name)}">
        ${icons.plus(13)} ${escapeHtml(name)}
      </button>
    `
    )
    .join('');

  const rowsHtml = parts
    .map((part, idx) => {
      const displayVal =
        splitMode === 'percent'
          ? String(Number(part.percent || 0).toFixed(1)).replace('.', ',').replace(',0', '')
          : (Math.round(part.amountCents || 0) / 100).toFixed(2).replace('.', ',');

      const secondaryVal =
        splitMode === 'percent'
          ? formatBRL(centsToReais(Math.round((totalCents * (Number(part.percent) || 0)) / 100)))
          : totalCents > 0
          ? `${((Math.round(part.amountCents || 0) / totalCents) * 100)
              .toFixed(1)
              .replace('.', ',')
              .replace(',0', '')}%`
          : '0%';

      return `
        <div class="split-row" data-split-index="${idx}">
          <input
            type="text"
            class="split-name-input"
            placeholder="Nome da pessoa"
            value="${escapeHtml(part.name)}"
            data-split-name="${idx}"
          />
          <div class="split-value-box">
            <div class="split-value-input-wrap">
              ${splitMode === 'amount' ? '<span class="split-unit">R$</span>' : ''}
              <input
                type="text"
                inputmode="decimal"
                class="split-num-input"
                value="${escapeHtml(displayVal)}"
                data-split-val="${idx}"
                aria-label="Parte de ${escapeHtml(part.name || `Pessoa ${idx + 1}`)}"
              />
              ${splitMode === 'percent' ? '<span class="split-unit">%</span>' : ''}
            </div>
            <span class="split-secondary-val" data-split-sec="${idx}">${escapeHtml(secondaryVal)}</span>
          </div>
          ${
            parts.length > 2
              ? `<button type="button" class="icon-btn danger" data-remove-split="${idx}" aria-label="Remover">${icons.x(
                  15
                )}</button>`
              : `<span style="width:36px"></span>`
          }
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="split-toolbar">
      <div class="split-mode-pills">
        <button type="button" class="split-mode-btn ${
          splitMode === 'amount' ? 'active' : ''
        }" data-split-mode="amount">Por Valor (R$)</button>
        <button type="button" class="split-mode-btn ${
          splitMode === 'percent' ? 'active' : ''
        }" data-split-mode="percent">Por %</button>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" data-action="equalize">
        ${icons.scale(14)} Dividir igual
      </button>
    </div>

    ${
      quickPeopleHtml
        ? `<div class="chip-list" style="margin-bottom:8px">${quickPeopleHtml}</div>`
        : ''
    }

    <div class="split-rows">${rowsHtml}</div>

    <div class="inline-add-row">
      <input
        type="text"
        class="input input-sm"
        id="split-new-person-input"
        placeholder="Adicionar outra pessoa..."
      />
      <button type="button" class="btn btn-secondary btn-sm" data-action="add-person">
        ${icons.plus(15)} Incluir
      </button>
    </div>

    <div class="split-summary ${validation.ok ? 'valid' : 'invalid'}" id="split-validation-bar">
      <span>${escapeHtml(validation.message)}</span>
      ${
        !validation.ok
          ? `<button type="button" class="btn btn-secondary btn-sm" data-action="equalize" style="min-height:30px;padding:4px 9px">Igualar</button>`
          : ''
      }
    </div>
  `;

  // Trocar modo R$ <-> %
  container.querySelectorAll('[data-split-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.splitMode;
      if (nextMode === splitMode) return;
      let nextParts = parts;
      if (isEqualMode) {
        nextParts = applyEqualSplit(parts, totalCents);
      } else if (nextMode === 'percent' && totalCents > 0) {
        nextParts = parts.map((p) => ({
          ...p,
          percent: Math.round(((p.amountCents || 0) / totalCents) * 1000) / 10
        }));
      } else if (nextMode === 'amount') {
        nextParts = syncAmountsFromPercents(parts, totalCents);
      }
      onChange({ parts: nextParts, splitMode: nextMode, isEqualMode });
    });
  });

  // Botão Dividir igual
  container.querySelectorAll('[data-action="equalize"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onChange({
        parts: applyEqualSplit(parts, totalCents),
        splitMode,
        isEqualMode: true
      });
    });
  });

  // Chips rápidos de pessoas
  container.querySelectorAll('[data-quick-add-person]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.quickAddPerson;
      const nextParts = applyEqualSplit([...parts, { name, amountCents: 0, percent: 0 }], totalCents);
      onChange({ parts: nextParts, splitMode, isEqualMode: true });
    });
  });

  // Adicionar nova pessoa manualmente
  const addPerson = () => {
    const input = container.querySelector('#split-new-person-input');
    const name = String(input?.value || '').trim();
    if (!name) return;
    const nextParts = applyEqualSplit([...parts, { name, amountCents: 0, percent: 0 }], totalCents);
    onChange({ parts: nextParts, splitMode, isEqualMode: true });
  };

  container.querySelector('[data-action="add-person"]')?.addEventListener('click', addPerson);
  container.querySelector('#split-new-person-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addPerson();
    }
  });

  // Remover participante
  container.querySelectorAll('[data-remove-split]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.removeSplit);
      const filtered = parts.filter((_, i) => i !== idx);
      const nextParts = isEqualMode ? applyEqualSplit(filtered, totalCents) : filtered;
      onChange({ parts: nextParts, splitMode, isEqualMode });
    });
  });

  // Edição inline de nome (sem perder foco!)
  container.querySelectorAll('[data-split-name]').forEach((input) => {
    input.addEventListener('input', () => {
      const idx = Number(input.dataset.splitName);
      parts[idx].name = input.value;
      updateValidationBarOnly(container, parts, totalCents, splitMode);
    });
  });

  // Edição inline de valor ou percentual (sem perder foco!)
  container.querySelectorAll('[data-split-val]').forEach((input) => {
    input.addEventListener('input', () => {
      const idx = Number(input.dataset.splitVal);
      const parsed = parseFlexibleNumber(input.value);
      const secEl = container.querySelector(`[data-split-sec="${idx}"]`);

      if (splitMode === 'percent') {
        parts[idx].percent = Math.max(0, parsed);
        parts[idx].amountCents = Math.round((totalCents * parts[idx].percent) / 100);
        if (secEl) secEl.textContent = formatBRL(centsToReais(parts[idx].amountCents));
      } else {
        parts[idx].amountCents = Math.max(0, reaisToCents(parsed));
        parts[idx].percent =
          totalCents > 0 ? Math.round((parts[idx].amountCents / totalCents) * 1000) / 10 : 0;
        if (secEl) {
          secEl.textContent = `${parts[idx].percent
            .toFixed(1)
            .replace('.', ',')
            .replace(',0', '')}%`;
        }
      }

      onChange({ parts, splitMode, isEqualMode: false, silent: true });
      updateValidationBarOnly(container, parts, totalCents, splitMode);
    });
  });
}

function updateValidationBarOnly(container, parts, totalCents, splitMode) {
  const bar = container.querySelector('#split-validation-bar');
  if (!bar) return;
  const validation = validateSplit(parts, totalCents, splitMode);
  bar.className = `split-summary ${validation.ok ? 'valid' : 'invalid'}`;
  const span = bar.querySelector('span');
  if (span) span.textContent = validation.message;
}

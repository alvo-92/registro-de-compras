/**
 * Utilitários de formatação e máscara de moeda brasileira (BRL).
 */

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const numberFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

/**
 * Formata um número (em reais) como "R$ 1.234,56".
 */
export function formatBRL(value) {
  const safe = Number.isFinite(Number(value)) ? Number(value) : 0;
  return brlFormatter.format(safe);
}

/**
 * Formata centavos inteiros como "1.234,56" (sem prefixo R$, ideal para input).
 */
export function formatCentsToInput(cents) {
  const safeCents = Math.max(0, Math.round(Number(cents) || 0));
  return numberFormatter.format(safeCents / 100);
}

/**
 * Converte centavos inteiros para valor decimal em reais (ex: 1250 -> 12.5).
 */
export function centsToReais(cents) {
  return Math.round(Number(cents) || 0) / 100;
}

/**
 * Converte valor decimal em reais para centavos inteiros.
 */
export function reaisToCents(reais) {
  return Math.round((Number(reais) || 0) * 100);
}

/**
 * Extrai apenas dígitos de uma string para máscara estilo caixa eletrônico.
 * Limita a 10 dígitos (até R$ 99.999.999,99).
 */
export function extractCentsFromInput(rawValue) {
  const digits = String(rawValue || '').replace(/\D/g, '').slice(0, 10);
  return digits ? parseInt(digits, 10) : 0;
}

/**
 * Faz parse de valor digitado pelo usuário com vírgula ou ponto (ex: "45,50" -> 45.5).
 */
export function parseFlexibleNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/^R\$/i, '')
    .replace(/\.(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Divide um total em centavos igualmente entre N participantes,
 * distribuindo centavos residuais nos primeiros itens para soma exata.
 */
export function splitCentsEqually(totalCents, count) {
  if (count <= 0) return [];
  const safeTotal = Math.max(0, Math.round(totalCents));
  const base = Math.floor(safeTotal / count);
  const remainder = safeTotal - base * count;
  return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

/**
 * Divide 100% igualmente entre N participantes (com 1 casa decimal exata).
 */
export function splitPercentEqually(count) {
  if (count <= 0) return [];
  const totalTenths = 1000;
  const base = Math.floor(totalTenths / count);
  const remainder = totalTenths - base * count;
  return Array.from({ length: count }, (_, idx) => (base + (idx < remainder ? 1 : 0)) / 10);
}

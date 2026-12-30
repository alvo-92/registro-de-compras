/**
 * Utilitários de data usando fuso horário local (evita erro de "dia anterior" via UTC).
 */

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Retorna a data de hoje em formato "YYYY-MM-DD" no fuso local.
 */
export function getTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Retorna a data com deslocamento de dias (ex: -1 para ontem) em "YYYY-MM-DD".
 */
export function getOffsetDateISO(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Converte "YYYY-MM-DD" para "DD/MM/YYYY".
 */
export function formatDateBR(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Converte "YYYY-MM-DD" para formato amigável curto ("Hoje", "Ontem" ou "17 dez").
 */
export function formatDateFriendly(isoDate) {
  if (!isoDate) return '';
  if (isoDate === getTodayISO()) return 'Hoje';
  if (isoDate === getOffsetDateISO(-1)) return 'Ontem';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${parts[2]} ${months[monthIdx]}`;
}

/**
 * Retorna data/hora atual formatada em "DD/MM/YYYY HH:mm:ss".
 */
export function getNowTimestampBR() {
  const d = new Date();
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/**
 * Retorna chave do mês "YYYY-MM" para agrupamentos no histórico.
 */
export function getYearMonth(isoDate) {
  return String(isoDate || getTodayISO()).slice(0, 7);
}

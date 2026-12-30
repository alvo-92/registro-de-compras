/**
 * Helpers para extrair IDs de links do Google Sheets e validar URL do Apps Script.
 */

/**
 * Aceita tanto o link completo do Google Sheets quanto o ID puro.
 * Ex: https://docs.google.com/spreadsheets/d/1AbC.../edit#gid=0 -> "1AbC..."
 */
export function extractSpreadsheetId(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '';

  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }

  // Se o usuário colou apenas o ID (alfanumérico com hífen/underscore)
  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return trimmed;
}

/**
 * Gera link direto para abrir a planilha no navegador/app Google Sheets.
 */
export function buildSpreadsheetUrl(spreadsheetIdOrUrl) {
  const id = extractSpreadsheetId(spreadsheetIdOrUrl);
  if (!id) return '';
  return `https://docs.google.com/spreadsheets/d/${id}/edit`;
}

/**
 * Valida se a URL informada parece ser uma URL de Web App do Google Apps Script.
 */
export function validateAppsScriptUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) {
    return { valid: false, message: 'Informe a URL do Web App do Google Apps Script.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, message: 'A URL deve começar com https://' };
    }
    if (!parsed.hostname.includes('script.google.com') && !parsed.hostname.includes('script.googleusercontent.com')) {
      return {
        valid: false,
        message: 'A URL não parece ser do Google Apps Script (script.google.com).'
      };
    }
    if (!trimmed.includes('/exec')) {
      return {
        valid: false,
        message: 'Use a URL de implantação terminada em /exec (não a URL /dev do editor).'
      };
    }
    return { valid: true, url: trimmed };
  } catch {
    return { valid: false, message: 'URL inválida. Cole o link completo gerado ao implantar o Web App.' };
  }
}

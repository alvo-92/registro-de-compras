/**
 * Cópia pronta do código Google Apps Script v2.0 (igual a google-apps-script/Code.gs)
 * para copiar diretamente pela tela de Configurações do app.
 */
export const APPS_SCRIPT_CODE = `/**
 * Cartão → Google Sheets | Ponte Web App (Google Apps Script) v2.0
 * Implante como App da Web: Executar como "Eu" | Acesso: "Qualquer pessoa"
 * Suporta Gravação Dupla Inteligente (abas mensais do Dashboard + log Registro_App).
 */

const SECRET_TOKEN = '';
const DEFAULT_LOG_SHEET_NAME = 'Registro_App';

const LOG_HEADERS = [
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

function doGet() {
  return jsonResponse({ ok: true, service: 'Cartão → Sheets Bridge', version: '2.0.0' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Corpo da requisição vazio.' });
    }
    const payload = JSON.parse(e.postData.contents);
    if (SECRET_TOKEN && String(payload.token || '') !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Token de segurança inválido.' });
    }

    const spreadsheet = resolveSpreadsheet_(payload.spreadsheetId);
    const logSheetName = sanitizeSheetName_(payload.sheetName || DEFAULT_LOG_SHEET_NAME);
    const syncMode = String(payload.syncMode || 'dashboard_mensal');

    if (payload.action === 'ping') {
      const existingSheets = spreadsheet.getSheets().map(function (s) { return s.getName(); });
      return jsonResponse({
        ok: true,
        action: 'ping',
        spreadsheetName: spreadsheet.getName(),
        spreadsheetId: spreadsheet.getId(),
        spreadsheetUrl: spreadsheet.getUrl(),
        sheetName: logSheetName,
        syncMode: syncMode,
        sheetExists: existingSheets.indexOf(logSheetName) !== -1,
        availableSheets: existingSheets,
        message: 'Conectado à planilha "' + spreadsheet.getName() + '"'
      });
    }

    const data = payload.purchase || payload;
    const purchaseDate = parseLocalDate_(data.date);
    const description = String(data.description || '').trim() || String(data.card || 'Compra');
    const cardName = String(data.card || '').trim();
    const modality = String(data.modality || 'Crédito');
    const amountNumber = round2_(Number(data.amount || 0));
    const paymentType = modality === 'Débito' ? 'À vista' : String(data.paymentType || 'À vista');
    const installments = paymentType === 'Parcelado' ? Math.max(2, parseInt(data.installments, 10) || 2) : 1;
    const installmentsLabel = formatInstallmentsLabel_(paymentType, installments, amountNumber);
    const forWhom = String(data.forWhom || 'Alexandre').trim();
    const splitType = String(data.splitType || 'Pago por uma pessoa só');
    const splitParts = Array.isArray(data.splitParts) ? data.splitParts : [];
    const splitDetails = String(data.splitDetails || '-');
    const registeredAt = String(
      data.registeredAt ||
        Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss')
    );

    const logSheet = getOrCreateLogSheet_(spreadsheet, logSheetName);
    logSheet.appendRow([
      purchaseDate, description, cardName, modality, amountNumber,
      paymentType, installmentsLabel, forWhom, splitType, splitDetails, registeredAt
    ]);
    const logRowIndex = logSheet.getLastRow();
    logSheet.getRange(logRowIndex, 1).setNumberFormat('dd/MM/yyyy');
    logSheet.getRange(logRowIndex, 5).setNumberFormat('"R$ "#,##0.00');

    let dashboardInfo = null;
    if (syncMode === 'dashboard_mensal') {
      dashboardInfo = writeToMonthlyCardSheet_(spreadsheet, {
        purchaseDate: purchaseDate,
        description: description,
        cardName: cardName,
        amountNumber: amountNumber,
        paymentType: paymentType,
        installments: installments,
        forWhom: forWhom,
        splitType: splitType,
        splitParts: splitParts
      });
    }

    let message = 'Salvo em ' + logSheet.getName() + ' (linha ' + logRowIndex + ')';
    if (dashboardInfo) {
      if (dashboardInfo.writtenRows > 0) {
        message = 'Lançado em "' + dashboardInfo.cardSheetName + '" (' + dashboardInfo.writtenRows + ' linha(s)) + ' + logSheet.getName() + '!';
      }
      if (dashboardInfo.warning) message += ' Aviso: ' + dashboardInfo.warning;
    }

    return jsonResponse({
      ok: true,
      action: 'append',
      row: logRowIndex,
      spreadsheetName: spreadsheet.getName(),
      sheetName: logSheet.getName(),
      dashboard: dashboardInfo,
      message: message
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function writeToMonthlyCardSheet_(spreadsheet, item) {
  const cardSheet = findSheetCaseInsensitive_(spreadsheet, item.cardName);
  if (!cardSheet) {
    return { cardSheetName: item.cardName, writtenRows: 0, warning: 'Aba "' + item.cardName + '" não encontrada; salvo apenas no log.' };
  }
  const headerA2 = String(cardSheet.getRange(2, 1).getValue() || '').toLowerCase();
  if (headerA2.indexOf('data') === -1) {
    return { cardSheetName: cardSheet.getName(), writtenRows: 0, warning: 'Aba "' + cardSheet.getName() + '" não segue o formato mensal.' };
  }
  const titleA1 = String(cardSheet.getRange(1, 1).getValue() || '');
  const yearMatch = titleA1.match(/(20\\d{2})/);
  const sheetYear = yearMatch ? parseInt(yearMatch[1], 10) : null;

  const totalCents = Math.round(item.amountNumber * 100);
  const installmentCentsList = splitCentsEqually_(totalCents, item.installments);
  let writtenRows = 0;
  const skippedMonths = [];
  const writtenMonths = [];

  for (let k = 0; k < item.installments; k++) {
    const instDate = addMonthsClamped_(item.purchaseDate, k);
    const instYear = instDate.getFullYear();
    const instMonth = instDate.getMonth() + 1;
    if (sheetYear && instYear !== sheetYear) {
      skippedMonths.push(pad2_(instMonth) + '/' + instYear);
      continue;
    }
    const instAmount = installmentCentsList[k] / 100;
    const baseDesc = item.installments > 1 ? item.description + ' (' + (k + 1) + '/' + item.installments + ')' : item.description;
    const entries = buildMonthlyEntries_(item, baseDesc, instAmount);
    const startCol = (instMonth - 1) * 5 + 1;
    let nextRow = findNextFreeRowInBlock_(cardSheet, startCol);

    for (let j = 0; j < entries.length; j++) {
      const entry = entries[j];
      cardSheet.getRange(nextRow, startCol, 1, 4).setValues([[instDate, entry.description, entry.amount, entry.responsible]]);
      cardSheet.getRange(nextRow, startCol).setNumberFormat('dd/MM/yyyy');
      cardSheet.getRange(nextRow, startCol + 2).setNumberFormat('"R$ "#,##0.00');
      nextRow++;
      writtenRows++;
    }
    writtenMonths.push(pad2_(instMonth) + '/' + instYear);
  }

  let warning = null;
  if (skippedMonths.length > 0) {
    warning = 'Parcela(s) fora do ano ' + sheetYear + ' (' + skippedMonths.join(', ') + ') salvas apenas em ' + DEFAULT_LOG_SHEET_NAME + '.';
  }
  return { cardSheetName: cardSheet.getName(), sheetYear: sheetYear, writtenRows: writtenRows, writtenMonths: writtenMonths, skippedMonths: skippedMonths, warning: warning };
}

function buildMonthlyEntries_(item, desc, instAmount) {
  if (item.splitType !== 'Dividido' || !item.splitParts || item.splitParts.length < 2) {
    return [{ description: desc, amount: round2_(instAmount), responsible: item.forWhom }];
  }
  const validParts = item.splitParts.filter(function (p) { return p && String(p.name || '').trim().length > 0; });
  if (validParts.length < 2) return [{ description: desc, amount: round2_(instAmount), responsible: item.forWhom }];

  if (validParts.length === 2) {
    const p0 = Number(validParts[0].percent || 0);
    const p1 = Number(validParts[1].percent || 0);
    const a0 = Number(validParts[0].amount || 0);
    const a1 = Number(validParts[1].amount || 0);
    if ((Math.abs(p0 - 50) <= 0.6 && Math.abs(p1 - 50) <= 0.6) || (a0 > 0 && a1 > 0 && Math.abs(a0 - a1) <= 0.02)) {
      return [{ description: desc, amount: round2_(instAmount), responsible: 'Dividir' }];
    }
  }

  const totalBase = validParts.reduce(function (acc, p) { return acc + (Number(p.amount) || 0); }, 0);
  const instCents = Math.round(instAmount * 100);
  let remainingCents = instCents;
  const rows = [];
  for (let i = 0; i < validParts.length; i++) {
    const part = validParts[i];
    let shareCents;
    if (i === validParts.length - 1) shareCents = Math.max(0, remainingCents);
    else if (totalBase > 0) { shareCents = Math.round(instCents * ((Number(part.amount) || 0) / totalBase)); remainingCents -= shareCents; }
    else { shareCents = Math.round(instCents * ((Number(part.percent) || 0) / 100)); remainingCents -= shareCents; }
    rows.push({ description: desc + ' (div.)', amount: shareCents / 100, responsible: String(part.name).trim() });
  }
  return rows;
}

function findNextFreeRowInBlock_(sheet, startCol) {
  const maxRows = Math.min(sheet.getMaxRows(), 1001);
  if (maxRows < 3) return 3;
  const values = sheet.getRange(3, startCol, maxRows - 2, 4).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    const r = values[i];
    if (r[0] !== '' || r[1] !== '' || r[2] !== '' || r[3] !== '') return i + 4;
  }
  return 3;
}

function findSheetCaseInsensitive_(spreadsheet, targetName) {
  const exact = spreadsheet.getSheetByName(targetName);
  if (exact) return exact;
  const lower = String(targetName || '').trim().toLowerCase();
  const sheets = spreadsheet.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toLowerCase() === lower) return sheets[i];
  }
  return null;
}

function resolveSpreadsheet_(spreadsheetId) {
  const cleanId = extractSpreadsheetId_(spreadsheetId);
  if (cleanId) return SpreadsheetApp.openById(cleanId);
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('Nenhuma planilha informada. Cole o link ou ID nas Configurações do app.');
}

function extractSpreadsheetId_(input) {
  if (!input) return '';
  const trimmed = String(input).trim();
  const match = trimmed.match(/\\/spreadsheets\\/d\\/([a-zA-Z0-9-_]+)/);
  return match && match[1] ? match[1] : trimmed;
}

function getOrCreateLogSheet_(spreadsheet, sheetName) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(LOG_HEADERS);
    sheet.getRange(1, 1, 1, LOG_HEADERS.length)
      .setFontWeight('bold').setBackground('#0f172a').setFontColor('#ffffff')
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 32);
    [110, 200, 140, 110, 130, 165, 145, 140, 175, 280, 165].forEach(function (w, idx) {
      sheet.setColumnWidth(idx + 1, w);
    });
  }
  return sheet;
}

function parseLocalDate_(dateStr) {
  if (!dateStr) return new Date();
  const parts = String(dateStr).split('-');
  if (parts.length === 3) {
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

function addMonthsClamped_(date, monthsToAdd) {
  const targetFirst = new Date(date.getFullYear(), date.getMonth() + monthsToAdd, 1);
  const lastDay = new Date(targetFirst.getFullYear(), targetFirst.getMonth() + 1, 0).getDate();
  return new Date(targetFirst.getFullYear(), targetFirst.getMonth(), Math.min(date.getDate(), lastDay));
}

function splitCentsEqually_(totalCents, count) {
  const safeCount = Math.max(1, count);
  const base = Math.floor(totalCents / safeCount);
  const rem = totalCents - base * safeCount;
  const list = [];
  for (let i = 0; i < safeCount; i++) list.push(base + (i < rem ? 1 : 0));
  return list;
}

function formatInstallmentsLabel_(paymentType, installments, totalAmount) {
  if (paymentType !== 'Parcelado' || installments <= 1) return '1x';
  return totalAmount > 0
    ? installments + 'x de R$ ' + (totalAmount / installments).toFixed(2).replace('.', ',')
    : installments + 'x';
}

function sanitizeSheetName_(name) {
  return String(name || DEFAULT_LOG_SHEET_NAME).replace(/[\\[\\]\\*\\?\\/\\\\:]/g, '').trim() || DEFAULT_LOG_SHEET_NAME;
}

function round2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function pad2_(n) { return String(n).padStart(2, '0'); }
function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;

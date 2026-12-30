/**
 * Cópia pronta do código Google Apps Script (igual a google-apps-script/Code.gs)
 * para permitir copiar diretamente pela tela de Configurações do app.
 */
export const APPS_SCRIPT_CODE = `/**
 * Cartão → Google Sheets | Ponte Web App (Google Apps Script)
 * Implante como App da Web: Executar como "Eu" | Acesso: "Qualquer pessoa"
 */

const SECRET_TOKEN = '';
const DEFAULT_SHEET_NAME = 'Compras';

const HEADERS = [
  'Data',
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
  return jsonResponse({
    ok: true,
    service: 'Cartão → Sheets Bridge',
    version: '1.0.0',
    message: 'Web App ativo.'
  });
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
    const sheetName = sanitizeSheetName_(payload.sheetName || DEFAULT_SHEET_NAME);

    if (payload.action === 'ping') {
      const existingSheets = spreadsheet.getSheets().map(function (s) { return s.getName(); });
      return jsonResponse({
        ok: true,
        action: 'ping',
        spreadsheetName: spreadsheet.getName(),
        spreadsheetId: spreadsheet.getId(),
        spreadsheetUrl: spreadsheet.getUrl(),
        sheetName: sheetName,
        sheetExists: existingSheets.indexOf(sheetName) !== -1,
        availableSheets: existingSheets,
        message: 'Conectado à planilha "' + spreadsheet.getName() + '"'
      });
    }

    const data = payload.purchase || payload;
    const sheet = getOrCreateSheetWithHeaders_(spreadsheet, sheetName);

    const purchaseDate = parseLocalDate_(data.date);
    const amountNumber = Number(data.amount || 0);
    const modality = String(data.modality || 'Crédito');
    const paymentType = modality === 'Débito' ? 'À vista' : String(data.paymentType || 'À vista');
    const installmentsLabel = formatInstallmentsLabel_(paymentType, data.installments, amountNumber);
    const forWhom = String(data.forWhom || 'Eu');
    const splitType = String(data.splitType || 'Pago por uma pessoa só');
    const splitDetails = String(data.splitDetails || '-');
    const registeredAt = String(
      data.registeredAt ||
        Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss')
    );

    sheet.appendRow([
      purchaseDate,
      String(data.card || ''),
      modality,
      amountNumber,
      paymentType,
      installmentsLabel,
      forWhom,
      splitType,
      splitDetails,
      registeredAt
    ]);

    const newRowIndex = sheet.getLastRow();
    sheet.getRange(newRowIndex, 1).setNumberFormat('dd/MM/yyyy');
    sheet.getRange(newRowIndex, 4).setNumberFormat('"R$ "#,##0.00');

    return jsonResponse({
      ok: true,
      action: 'append',
      row: newRowIndex,
      spreadsheetName: spreadsheet.getName(),
      sheetName: sheet.getName(),
      message: 'Compra registrada na linha ' + newRowIndex + '!'
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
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

function getOrCreateSheetWithHeaders_(spreadsheet, sheetName) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 32);
    [110, 140, 110, 130, 165, 145, 150, 180, 280, 165].forEach(function (w, idx) {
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
  return String(dateStr);
}

function formatInstallmentsLabel_(paymentType, installments, totalAmount) {
  if (paymentType !== 'Parcelado') return '1x';
  const qty = Math.max(2, parseInt(installments, 10) || 2);
  if (totalAmount > 0) {
    return qty + 'x de R$ ' + (totalAmount / qty).toFixed(2).replace('.', ',');
  }
  return qty + 'x';
}

function sanitizeSheetName_(name) {
  return String(name || DEFAULT_SHEET_NAME).replace(/[\\[\\]\\*\\?\\/\\\\:]/g, '').trim() || DEFAULT_SHEET_NAME;
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;

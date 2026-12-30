/**
 * Cartão → Google Sheets | Ponte Web App (Google Apps Script)
 *
 * Como implantar:
 * 1. Acesse https://script.google.com (ou na sua planilha: Extensões > Apps Script)
 * 2. Cole todo este código no arquivo Code.gs e salve (Ctrl+S)
 * 3. Clique em "Implantar" > "Nova implantação"
 * 4. Tipo: "App da Web"
 *    - Executar como: "Eu" (sua conta Google)
 *    - Quem pode acessar: "Qualquer pessoa"
 * 5. Autorize o acesso às planilhas e copie a "URL do app da Web" gerada
 * 6. Cole essa URL nas Configurações do aplicativo Cartão → Sheets
 */

// (Opcional) Defina uma senha/token para proteger seu endpoint.
// Se preencher aqui, informe exatamente o mesmo token nas Configurações do app.
const SECRET_TOKEN = '';

// Nome padrão da aba caso o app não informe uma aba específica.
const DEFAULT_SHEET_NAME = 'Compras';

// Colunas exatas da planilha (ordem fixa).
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

/**
 * Responde a requisições GET (útil para testar no navegador se o Web App está ativo).
 */
function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Cartão → Sheets Bridge',
    version: '1.0.0',
    message: 'Web App ativo. Use POST a partir do aplicativo para registrar compras.'
  });
}

/**
 * Recebe requisições POST do PWA.
 * O app envia Content-Type: text/plain;charset=utf-8 para evitar preflight CORS.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Corpo da requisição vazio.' });
    }

    const payload = JSON.parse(e.postData.contents);

    // Validação opcional de token de segurança
    if (SECRET_TOKEN && String(payload.token || '') !== SECRET_TOKEN) {
      return jsonResponse({
        ok: false,
        error: 'Token de segurança inválido. Verifique o token nas Configurações do app.'
      });
    }

    const spreadsheet = resolveSpreadsheet_(payload.spreadsheetId);
    const sheetName = sanitizeSheetName_(payload.sheetName || DEFAULT_SHEET_NAME);

    // Ação de teste de conexão
    if (payload.action === 'ping') {
      const existingSheets = spreadsheet.getSheets().map(function (s) {
        return s.getName();
      });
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

    // Ação principal: gravar nova compra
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

    const rowValues = [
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
    ];

    sheet.appendRow(rowValues);
    const newRowIndex = sheet.getLastRow();

    // Formata data e moeda na linha recém-inserida para permitir SOMA() e filtros nativos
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
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {
      // ignora se o lock não foi obtido
    }
  }
}

/**
 * Abre a planilha informada pelo ID ou usa a planilha vinculada ao script.
 */
function resolveSpreadsheet_(spreadsheetId) {
  const cleanId = extractSpreadsheetId_(spreadsheetId);
  if (cleanId) {
    return SpreadsheetApp.openById(cleanId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  throw new Error(
    'Nenhuma planilha informada. Cole o link ou ID da planilha nas Configurações do app (ou crie o Apps Script dentro da planilha via Extensões > Apps Script).'
  );
}

/**
 * Extrai o ID caso o usuário passe o link completo da planilha.
 */
function extractSpreadsheetId_(input) {
  if (!input) return '';
  const trimmed = String(input).trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}

/**
 * Garante que a aba existe e possui cabeçalho formatado na linha 1.
 */
function getOrCreateSheetWithHeaders_(spreadsheet, sheetName) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
  }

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

    const widths = [110, 140, 110, 130, 165, 145, 150, 180, 280, 165];
    widths.forEach(function (w, idx) {
      sheet.setColumnWidth(idx + 1, w);
    });
  }

  return sheet;
}

/**
 * Converte "YYYY-MM-DD" em Date local sem deslocamento de fuso horário.
 */
function parseLocalDate_(dateStr) {
  if (!dateStr) return new Date();
  const parts = String(dateStr).split('-');
  if (parts.length === 3) {
    const year = Number(parts[0]);
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
      return new Date(year, month, day);
    }
  }
  return String(dateStr);
}

/**
 * Formata a coluna Parcelas (ex: "1x" ou "6x de R$ 41,67").
 */
function formatInstallmentsLabel_(paymentType, installments, totalAmount) {
  if (paymentType !== 'Parcelado') {
    return '1x';
  }
  const qty = Math.max(2, parseInt(installments, 10) || 2);
  if (totalAmount > 0) {
    const each = (totalAmount / qty).toFixed(2).replace('.', ',');
    return qty + 'x de R$ ' + each;
  }
  return qty + 'x';
}

function sanitizeSheetName_(name) {
  const cleaned = String(name || DEFAULT_SHEET_NAME)
    .replace(/[\[\]\*\?\/\\:]/g, '')
    .trim();
  return cleaned || DEFAULT_SHEET_NAME;
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

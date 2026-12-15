/**
 * Serve a aba de membros como CSV, só para quem enviar o token certo.
 * Colar em: planilha → Extensões → Apps Script.
 *
 * Propriedades do script (Configurações do projeto → Propriedades do script):
 *   SYNC_TOKEN  (obrigatória) valor secreto; o mesmo vai na Vercel em MEMBERS_SHEET_APPS_SCRIPT_TOKEN
 *   SHEET_TAB   (opcional)    nome exato da aba; sem ela, usa a primeira aba
 *
 * Observação: o Apps Script não consegue devolver o código HTTP 403. Quando o token
 * não bate, responde 200 com o texto "forbidden" e nenhum dado da planilha; o sistema
 * trata esse texto como recusa.
 */
function doGet(e) {
  var props = PropertiesService.getScriptProperties();
  var expected = props.getProperty('SYNC_TOKEN');
  var given = (e && e.parameter && e.parameter.token) || '';

  // Sem token configurado o script recusa tudo (nunca fica aberto por esquecimento)
  if (!expected || !safeEqual_(given, expected)) {
    return text_('forbidden');
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tab = props.getProperty('SHEET_TAB');
    var sheet = tab ? ss.getSheetByName(tab) : ss.getSheets()[0];
    if (!sheet) return text_('error');

    // getDisplayValues: o texto como aparece na planilha (datas formatadas), igual ao CSV publicado
    var rows = sheet.getDataRange().getDisplayValues();
    var csv = rows.map(function (row) { return row.map(cell_).join(','); }).join('\r\n');
    return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
  } catch (err) {
    return text_('error');
  }
}

function cell_(v) {
  var s = String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function text_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT);
}

// Comparação sem parar no primeiro caractere diferente
function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

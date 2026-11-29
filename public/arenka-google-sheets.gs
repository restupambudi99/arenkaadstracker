const SPREADSHEET_ID = 'PASTE_SPREADSHEET_ID_HERE';
const SHARED_SECRET = 'PASTE_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS_HERE';
const SHEET_NAME = 'Leads Arenka';
const HEADERS = ['Event ID', 'Waktu', 'Landing page', 'Nama', 'Nomor WhatsApp', 'Alamat lengkap', 'Sumber', 'Campaign', 'Medium', 'Content', 'Term', 'Lead ID'];

function doPost(e) {
  try {
    const request = JSON.parse(e && e.postData && e.postData.contents || '{}');
    if (!constantTimeEqual_(String(request.secret || ''), SHARED_SECRET)) return json_({ ok: false, error: 'unauthorized' });
    if (request.spreadsheet_id !== SPREADSHEET_ID) return json_({ ok: false, error: 'spreadsheet_mismatch' });

    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (request.action === 'verify') return json_({ ok: true, spreadsheet_id: SPREADSHEET_ID, spreadsheet_name: spreadsheet.getName() });
    if (request.action !== 'lead' || !request.data || !request.data.event_id) return json_({ ok: false, error: 'invalid_request' });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
      if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
      const eventIds = sheet.getRange(1, 1, sheet.getLastRow(), 1);
      if (eventIds.createTextFinder(String(request.data.event_id)).matchEntireCell(true).findNext()) return json_({ ok: true, duplicate: true });

      const data = request.data;
      sheet.appendRow([
        String(data.event_id), String(data.created_at || new Date().toISOString()), String(data.landing_page || ''),
        String(data.name || ''), String(data.phone || ''), String(data.address || ''), String(data.source || ''),
        String(data.campaign || ''), String(data.medium || ''), String(data.content || ''), String(data.term || ''), String(data.lead_id || '')
      ].map(safeCell_));
      return json_({ ok: true, duplicate: false });
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    console.error('Arenka sheet sync failed', error && error.name || 'Error');
    return json_({ ok: false, error: 'sheet_write_failed' });
  }
}

function constantTimeEqual_(left, right) {
  if (left.length !== right.length || !left.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

function safeCell_(value) {
  return /^[=+@\-]/.test(value) ? "'" + value : value;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

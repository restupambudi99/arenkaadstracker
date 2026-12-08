export type SummaryExportData = {
  from: string; to: string; offset: number; generated_at?: string;
  leads: number; closing: number; revenue: number; spend: number; roas: number | null; events: number;
  daily: { day: string; leads: number; closing: number }[];
  monthly: { month: string; leads: number; closing: number }[];
  sources: { source: string; count: number }[];
  stages: { status: string; count: number }[];
};
export type ExportMode = 'day' | 'month' | 'year';
type Cell = string | number | null;
const calendar = (day: string) => {
  const date = new Date(day + 'T12:00:00Z');
  return {
    weekday: date.toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'UTC' }),
    month: date.toLocaleDateString('id-ID', { month: 'long', timeZone: 'UTC' }),
    day: date.getUTCDate(), year: date.getUTCFullYear(),
  };
};
export const exportZone = (offset: number) => ({ 420: 'WIB (UTC+7)', 480: 'WITA (UTC+8)', 540: 'WIT (UTC+9)' }[offset] ?? `UTC+${offset / 60}`);

export function summaryExportTable(data: SummaryExportData, mode: ExportMode): Cell[][] {
  const context = [data.from, data.to, exportZone(data.offset)];
  if (mode === 'year') {
    return [
      ['Bulan', 'Tahun', 'Leads masuk', 'Closing', 'Periode mulai', 'Periode akhir', 'Zona waktu'],
      ...data.monthly.map(row => {
        const date = calendar(row.month + '-01');
        return [date.month, date.year, row.leads, row.closing, ...context];
      }),
    ];
  }
  return [
    ['Tanggal ISO', 'Hari', 'Tanggal', 'Bulan', 'Tahun', 'Leads masuk', 'Closing', 'Periode mulai', 'Periode akhir', 'Zona waktu'],
    ...data.daily.map(row => {
      const date = calendar(row.day);
      return [row.day, date.weekday, date.day, date.month, date.year, row.leads, row.closing, ...context];
    }),
  ];
}

// CSV/clipboard text must remain text when a spreadsheet opens it as a formula-capable cell.
const safeText = (value: Cell) => {
  if (value === null) return '';
  const text = String(value);
  return typeof value === 'string' && /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
};
export function summaryCsv(data: SummaryExportData, mode: ExportMode) {
  return '\uFEFF' + summaryExportTable(data, mode).map(row => row.map(value => '"' + safeText(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
}
export function summaryTsv(data: SummaryExportData, mode: ExportMode) {
  return summaryExportTable(data, mode).map(row => row.map(value => safeText(value).replace(/[\t\r\n]/g, ' ')).join('\t')).join('\r\n');
}
export const summaryExportFilename = (data: SummaryExportData, extension: string) => `arenka-ringkasan-${data.from}_${data.to}-UTC${data.offset / 60}.${extension}`;

export async function summaryExcel(data: SummaryExportData) {
  const writeExcelFile = (await import('write-excel-file/universal')).default;
  type XCell = import('write-excel-file/universal').Cell;
  type XRow = import('write-excel-file/universal').Row;
  const typed = (value: Cell | Date): XCell => {
    if (value === null) return null;
    if (value instanceof Date) return { type: Date, value, format: 'dd/mm/yyyy' };
    if (typeof value === 'number') return { type: Number, value, format: '#,##0', align: 'right' };
    return { type: String, value, wrap: true };
  };
  const sheet = (name: string, rows: (Cell | Date)[][], widths: number[], headerRow = 0, totalRow = false) => ({
    sheet: name,
    columns: widths.map(width => ({ width })),
    stickyRowsCount: headerRow + 1,
    showGridLines: false,
    data: rows.map((row, index): XRow => row.map((value, col) => {
      const cell = typed(value);
      if (!cell || typeof cell !== 'object') return cell;
      if (index === headerRow) return { ...cell, backgroundColor: '#1E45FB', textColor: '#FFFFFF', fontWeight: 'bold', height: 28 };
      if (totalRow && index === rows.length - 1) return { ...cell, backgroundColor: '#CDF22B', textColor: '#181A20', fontWeight: 'bold', height: 25 };
      if ((name === 'Leads harian' && col === 4) || (name === 'Riwayat bulanan' && col === 1)) return { ...cell, format: '0' };
      if (name === 'Ringkasan' && index === 0) return { ...cell, fontSize: 16, fontWeight: 'bold', textColor: '#1E45FB', height: 32 };
      if (name === 'Ringkasan' && index === 11 && col === 1) return { ...cell, format: '0.00"×"' };
      return { ...cell, height: name === 'Ringkasan' ? 30 : 23 };
    })),
  });
  const overview = sheet('Ringkasan', [
    ['Ringkasan Arenka Trackers'],
    ['Periode mulai', data.from], ['Periode akhir', data.to], ['Zona waktu', exportZone(data.offset)],
    ['Data dimuat pada (UTC)', data.generated_at ?? 'Tidak tersedia'],
    ['Dasar perhitungan', 'Tanggal pertama lead masuk; closing mengikuti status terkini cohort.'],
    ['Metrik', 'Nilai', 'Satuan'],
    ['Leads masuk', data.leads, 'leads'], ['Closing', data.closing, 'leads'],
    ['Revenue closing', data.revenue, 'Rp'], ['Ad spend', data.spend, 'Rp'],
    ['ROAS', data.roas, 'kali; kosong bila belum dapat dihitung'], ['Event tracking', data.events, 'events'],
    ['Catatan', 'Biaya berasal dari biaya manual yang tercatat; ROAS bukan laba bersih.'],
    ['Riwayat bulanan', 'Tab riwayat berisi seluruh tahun periode mulai, meski periode utama hanya satu hari/bulan.'],
  ], [31, 74, 39], 6);
  const daily = sheet('Leads harian', [
    ['Tanggal', 'Hari', 'Tanggal (angka)', 'Bulan', 'Tahun', 'Leads masuk', 'Closing'],
    ...data.daily.map(row => {
      const date = calendar(row.day);
      return [new Date(row.day + 'T00:00:00Z'), date.weekday, date.day, date.month, date.year, row.leads, row.closing];
    }),
    ['Total periode', null, null, null, null, data.leads, data.closing],
  ], [16, 16, 18, 18, 12, 16, 16], 0, true);
  const monthly = sheet('Riwayat bulanan', [
    ['Bulan', 'Tahun', 'Leads masuk', 'Closing'],
    ...data.monthly.map(row => { const date = calendar(row.month + '-01'); return [date.month, date.year, row.leads, row.closing]; }),
    ['Total setahun', null, data.monthly.reduce((sum, row) => sum + row.leads, 0), data.monthly.reduce((sum, row) => sum + row.closing, 0)],
  ], [20, 14, 18, 18], 0, true);
  const sources = sheet('Sumber dan tahap', [
    ['Jenis', 'Nama', 'Jumlah leads'],
    ...data.sources.map(row => ['Sumber', row.source, row.count]),
    ...data.stages.map(row => ['Tahap', row.status, row.count]),
  ], [18, 48, 20]);
  const blob = await writeExcelFile([overview, daily, monthly, sources], { fontFamily: 'Aptos', fontSize: 11 }).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

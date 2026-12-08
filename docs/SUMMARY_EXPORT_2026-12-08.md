# Export Ringkasan — 8 Desember 2026

Status: selesai dan deployed. Worker e63250ef-9ae0-4cc4-aad6-14b7a767db8e; migration tetap 0031.

## Penggunaan
Ringkasan → pilih Hari/Bulan/Tahun dan zona waktu → Export.
- Excel (.xlsx): Ringkasan, Leads harian, Riwayat bulanan, Sumber dan tahap.
- CSV untuk Google Sheets: rincian harian pada mode hari/bulan, bulanan pada mode tahun. Impor melalui File → Import → Upload.
- Salin tabel: TSV untuk ditempel mulai A1. Jika izin clipboard ditolak, tersedia pesan kesalahan dan alternatif CSV.

Ini ekspor agregat Ringkasan; bukan ekspor kontak atau transkrip pelanggan dan bukan sinkronisasi langsung Google Sheets. Riwayat bulanan mencakup tahun periode, sehingga total tahun dapat berbeda dengan total periode terpilih. Closing mengikuti status terkini cohort first_seen, bukan snapshot status masa lalu.

## Implementasi
src/features/summary/summary-export.ts menyusun tabel, serialisasi CSV/TSV dan workbook. SummaryExport.tsx menangani menu, unduh Blob dan clipboard. Filter mencegah ekspor respons periode lama ketika sedang memuat. Tidak mengubah worker, shared, services, database, AI atau CAPI.

Excel mempertahankan angka/tanggal asli; ROAS belum tersedia tetap kosong dan ROAS nol tetap angka nol. Semua sumber bertipe string literal; CSV/TSV melindungi awalan formula. Nama file mencantumkan rentang tanggal dan UTC offset. Workbook memuat keterangan periode dan zona waktu.

write-excel-file dipin 4.1.1 dan dimuat lazy (~20KB gzip). Versi ini memakai fflate; npm audit --omit=dev menghasilkan 0 kerentanan. Reader independen read-excel-file hanya dependency pengembangan untuk validasi hasil.

## Bukti validasi
- npm run test:summary-export: 3 tes lulus, file XLSX dibuka kembali memakai reader independen; tipe nilai, jumlah tab, total, tanggal, formula literal, null/zero dan CSV/TSV teruji.
- npm run build berhasil; warning ukuran bundle lama tetap ada.
- Unduhan nyata browser XLSX/CSV berhasil dan total konsisten dengan dashboard. Clipboard diuji dengan stub success/denied, bukan bukti izin clipboard OS pengguna.
- Inspector 1440/768/390: horizontal overflow 0, console error 0, FAIL 0. Satu WARN tinggi panel lama sumber/tahap mengikuti isi; tidak menambah data palsu.
- Menu desktop dan fresh mobile ditinjau visual; menu ponsel berada di dalam viewport.
- Produksi HTTP 200, index-B6GWr3me.js memuat menu Excel dan lazy writer tersedia.

## Penyimpanan
Perubahan disimpan dalam commit fitur export (lihat git log). Notion TERTUNDA: konektor object_not_found pada halaman proyek 42e8d523-635c-81f3-a5de-cbf3b9708b9d. Jangan buat proyek duplikat. Sinkronkan catatan ini setelah akses pulih.

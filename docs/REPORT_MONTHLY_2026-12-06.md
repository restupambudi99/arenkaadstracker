# Report bulanan dan rekonsiliasi CTWA

## Tujuan dan penggunaan
Menu baru Report berada di /reports/daily, terpisah dari Campaign report dan Offline Tracking. Pilih bulan dan tahun; tabel mencatat Tanggal, Hari, Bulan, Tahun secara terpisah. Zona waktu WIB/WITA/WIT dan scope WhatsApp/CTWA atau semua leads tersedia di Filter laporan.

Isi data Meta menerima XLSX (sheet pertama), CSV, TSV, atau tabel hasil salin dari Google Sheets/Excel. Satu baris total per tanggal: tanggal, biaya aktual, anggaran, dan leads di Meta. Header dapat dipetakan sebelum simpan. Baris tanggal berulang ditolak agar total campaign/iklan tidak tanpa sengaja terhitung ganda; gunakan total harian akun dengan scope yang sama. Tidak ada OAuth Ads Manager baru atau klaim menarik biaya secara otomatis.

Impor pengiriman menerima ID pesanan, resi, atau nomor WhatsApp; tanggal status, nominal diterima, dan status. Urutan pencocokan ID > resi > nomor WhatsApp. Bila satu nomor memiliki beberapa pesanan, gunakan ID/resi. Pratinjau wajib diperiksa lalu simpan; seluruh impor ditahan bila satu baris tidak valid. Nominal adalah rupiah bulat, misalnya 149000 atau 149.000. Status: diterima/received/delivered, dikirim/shipped, retur/returned, batal/cancelled. Impor ulang mengganti status/nominal pada order yang sama, bukan menambah order.

## Definisi perhitungan
- Cohort adalah tanggal first_seen lead dalam zona waktu terpilih, bukan tanggal pesan terakhir. Hasil pesanan berikutnya diatribusikan ke tanggal pertama lead masuk.
- Leads = kontak unik dalam cohort. Kontak lama yang kembali chat tidak dihitung lead baru. Ini tidak sama dengan jumlah seluruh pesan atau jumlah klik.
- Closing = lead mempunyai pesanan terkonfirmasi yang tidak dibatalkan, atau pesanan legacy diterima. Status lead Closing tanpa order tidak dianggap bukti nominal pesanan.
- Belum closing dipisah: tanpa alamat/pesanan dan alamat belum closing. Ini tidak mengklaim pelanggan tidak membalas; tidak semua histori pesan tersedia di D1.
- CAPI diterima = status sent, respons HTTP 2xx, events_received > 0, tanpa test_event_code. Hitungan lead unik, bukan jumlah event/order. Diterima API bukan bukti atribusi Ads Manager.
- Omzet konfirmasi = jumlah nilai order terkonfirmasi/legacy diterima. Order batal serta receipt retur/batal dikeluarkan dari omzet.
- Omzet diterima = net_value impor berstatus received; bila belum ada receipt, memakai nilai order yang sudah received. Receipt retur/batal mengalahkan status received lama untuk perhitungan report.
- Biaya aktual mengutamakan report_meta_daily.spend; jika kosong, memakai jumlah biaya Meta/Facebook/Instagram dari ad_costs pada Campaign report. Dua sumber tidak dijumlahkan. Anggaran dipakai hanya bila pengguna memilih proyeksi.
- ROAS sementara = omzet konfirmasi / biaya. ROAS asli = omzet diterima / biaya. Biaya nol menghasilkan dash, bukan infinity. ROAS bulanan memerlukan biaya lengkap setiap hari yang sudah berlalu pada bulan terpilih; tanggal mendatang tidak diwajibkan. Hari tanpa iklan harus diisi 0. ROAS bukan profit setelah HPP.
- Impor received menyinkronkan ctwa_orders menjadi received, tanpa membuat event Purchase lagi. Retur/batal pada receipt adalah koreksi report; status legacy di Leads tidak otomatis diubah kembali. Tidak mengirim pembatalan/CAPI baru melalui impor ini.

## Implementasi dan batas
- src/features/report/Report.tsx dan report.css: UI, grafik G2, dialog mapping dan paste.
- worker/reconciliation.ts: GET /api/reconciliation?from=YYYY-MM-DD&to=YYYY-MM-DD&offset=420&scope=ctwa&basis=actual.
- POST /api/reconciliation/meta-daily: rows berisi day, spend?, budget?, meta_leads?. Maksimal 367 hari unik; nilai tanggal yang sama diganti.
- POST /api/reconciliation/receipts: rows berisi order_id?/tracking_number?/phone?, day, net_value, status; preview:true untuk periksa, source_name untuk provenance. Maksimal 500 baris.
- migrations/0031_daily_reconciliation.sql sudah diterapkan remote. Semua pembacaan/penulisan dibatasi workspace terautentikasi. Receipt dikaitkan ke pesanan yang benar-benar ada dalam workspace.
- readReportTable/reportTableText menambah jalur generik di parser XLSX/CSV yang sudah ada; parser Meta asli tetap dipertahankan.
- Grafik dimuat lewat lazy route; chunk AntV sekitar 400 KB gzip. Tidak menambah beban unduhan grafik ke panel login.

## Skill dan keputusan desain
Mengikuti design-taste-frontend, app screens. Achromatic ledger, seed 1175644197; tanpa redraw. DM Sans dan hijau Arenka tetap; warna utama pada batang lead, angka/tabel di tinta. Shell lama dipertahankan, koreksi label/shadow hanya ketika menu Report dibuka. Unsur khas adalah buku harian lead → konfirmasi → penerimaan, bukan KPI contoh.

Skill AntV dipelajari dari https://github.com/antvis/chart-visualization-skills/tree/master/skills/antv-g2-chart. Gunakan G2 v5 Spec Mode: Chart dengan container, chart.options(spec), chart.render(), cleanup chart.destroy(). Data dihitung dari API; tidak menggunakan angka buatan. Interval chart membandingkan jumlah per tanggal, tanpa gradient/rainbow. Future agent perlu membaca dokumen ini sebelum mengubah definisi ROAS/cohort.

## Bukti validasi — 6 Desember 2026
- npm run build berhasil; peringatan chunk besar masih ada.
- npm run test:cspoint: 33 lulus. Meliputi cohort lintas UTC/WIB, isolasi workspace, event test, biaya override, impor pratinjau, duplikasi, retur, tanpa Purchase ganda.
- npm run test:offline: 19 lulus; parser spreadsheet generik dan regresi Meta export ikut diuji.
- npm audit --omit=dev: nol kerentanan dependency produksi saat pemeriksaan.
- UI browser build lokal dengan API agregat produksi hanya baca: tabel 31 hari, kolom pertama Tanggal/Hari/Bulan/Tahun, dialog buka/tutup, mapping paste dan filter berjalan; console error kosong. Tidak menulis data percobaan ke produksi.
- Inspector 1440/768/390: 0 FAIL, 1 WARN no-data-hue. Dipertahankan karena hanya ada satu lead sehingga batang hijau memang kecil (0,1% pixel); memperbesar/menambah data akan menyesatkan. Keenam screenshot final sudah diperiksa. Lint: 0 FAIL, 2 WARN zero-padding tanggal, sesuai format tanggal yang diperlukan.
- Produksi saat diuji: satu lead, satu konfirmasi Rp259.000, satu Purchase diterima Meta; belum ada biaya atau penerimaan sehingga ROAS dash. Angka ini snapshot, bukan fixture produksi.
- Worker final 98e8f760-843f-48c8-ba11-ad76b1502f59, trackers.arenka.biz.id.

## Kritik visual akhir
1. Pertanyaan jumlah lead terbaca pertama dari angka terbesar; ROAS dibedakan berdasarkan jenis omzet.
2. Panel berbagi tepi; tabel lebar digeser dalam frame, kolom tanggal tetap. Pada ponsel tabel memang memerlukan geser horizontal.
3. Hijau muncul pada data lead; seri Purchase netral, tindakan utama tinta. Shell hanya disesuaikan pada Report.
4. Angka ringkasan/tabel/grafik memakai response yang sama; totals berasal dari baris dan diuji backend.
5. Nilai nol tetap nol, biaya/ROAS yang belum tersedia dash. Tanggal mendatang tetap ditampilkan sebagai kalender bulan.
6. Tidak ada legend ganda; tooltip grafik memberi tanggal/nilai. Skala count kecil masih dapat menampilkan tick pecahan dari G2; data integer tetap benar.
7. Navigasi ponsel terlipat, form dan mapping satu kolom. Tablet mempertahankan shell lama agar halaman lain tidak berubah. Grafik dapat berada di bawah fold ponsel setelah ringkasan.

## Lanjutan
Jika ingin biaya otomatis, implementasikan OAuth/token Insights Meta dan definisi akun/campaign bersama; jangan memakai token CAPI untuk mengklaim akses biaya Ads Manager. Jika ingin Google Sheet otomatis terbaca, perlu integrasi baca privat tersendiri; jalur sekarang upload/paste tanpa mengubah akses Sheet menjadi publik. Pemulihan email dari tugas sebelumnya tetap belum selesai (503) dan tidak diubah oleh fitur Report.

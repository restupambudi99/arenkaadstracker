# Ringkasan berdasarkan periode — 8 Desember 2026

## Hasil dan penggunaan
Pada Ringkasan tersedia mode Hari, Bulan, Tahun, pemilih tanggal/bulan/tahun, zona WIB/WITA/WIT, tombol sebelumnya/berikutnya dan Hari ini. Default adalah bulan berjalan.

Semua metrik utama mengikuti periode yang ditampilkan. Sebelumnya total leads menghitung seluruh riwayat, sedangkan ad spend/events memakai 30 hari. Label lama 30 hari dihapus agar tidak menyesatkan.

Panel Leads per tanggal berisi grafik dan tabel tanggal lengkap, nama hari, jumlah leads, closing, serta total periode. Klik tanggal untuk membuka satu hari. Dalam mode Tahun, tabel berisi 12 bulan; klik bulan untuk membuka rincian tanggalnya. Panel Riwayat bulanan menampilkan jumlah leads setiap bulan di tahun yang dipilih; klik kartu bulan untuk berpindah periode. Tahun historis yang memiliki leads tersedia dari API. Panah periode dapat membuka tahun/bulan kosong lainnya.

## Definisi data
- Lead dihitung satu kali dari first_seen pada zona waktu terpilih. Bukan jumlah pesan dan bukan jumlah kontak yang kembali chatting hari itu.
- Closing/revenue adalah status terkini dari leads yang pertama masuk pada periode tersebut, mengikuti perhitungan Ringkasan sebelumnya. Ini bukan snapshot status pada akhir tanggal historis.
- Ad spend tetap dari ad_costs (biaya manual), difilter spend_date dalam periode yang sama. Tidak menambah OAuth Meta atau mengubah sumber biaya ke report_meta_daily.
- Event memakai created_at dalam zona/periode terpilih. Sumber dan tahapan mengikuti cohort lead yang sama.
- Daily menjumlah ke total periode. Monthly pada API/riwayat selalu meliputi 12 bulan tahun from, meski periode utama hanya satu hari/bulan. Label Total setahun menjelaskan perbedaannya.
- Periode/hari tanpa leads diisi 0. Mengganti periode tidak menulis atau menghapus data.

## Implementasi
- worker/summary.ts: handler read-only untuk /api/summary. Query from/to (YYYY-MM-DD), offset 420/480/540. Default tanpa query adalah awal bulan sampai hari ini pada zona terpilih. Rentang maksimal 367 hari inklusif.
- Semua SQL tetap dibatasi workspace_id. Response mempertahankan field utama dan menambah from/to/offset, daily, monthly, available_years, history_year, generated_at.
- worker/index.ts menghubungkan handler pengganti.
- src/features/summary/summary-period.tsx: hook periode, filter, grafik, tabel dan kartu riwayat. Request dibatalkan ketika pengguna mengganti periode; loading/error/retry tersedia.
- src/features/summary/summary-period.css: mengikuti Geist, cobalt/lime, data tabular, fokus keyboard. Pada ponsel grafik/tabel dapat digeser; target grafik 44 px.
- src/App.tsx mengintegrasikan komponen di DashboardPage dan menyembunyikan angka saat belum berhasil dimuat.
- Tidak ada migration, perubahan data, auth, gateway, instruksi AI atau event Meta yang dilakukan.

## Bukti validasi
- npm run test:cspoint: 34 tes lulus. Tes baru memeriksa batas UTC/WIB, daily/monthly/yearly, periode kosong, penjumlahan, metrik yang konsisten, data historis, workspace isolation, validasi tanggal/zona dan autentikasi.
- npm run build berhasil; peringatan ukuran chunk lama tetap ada.
- Verifikasi agregat produksi 8 Desember 2026 WIB: 6 Desember 1 lead, 7 Desember 31, 8 Desember 3, total Desember/tahun 2026 35; closing 4. November 0. Ini snapshot saat diperiksa, dapat berubah dengan lead baru.
- Browser build lokal + API produksi hanya baca: bulan berjalan 35/31 baris; November 0/30 baris; tahun 35/12 baris; drilldown 7 Desember 31/1 baris; periode sebelumnya 6 Desember 1/1 baris; detail grafik berfungsi. Console errors kosong.
- Inspector final 1440/768/390: 0 FAIL, 1 WARN ragged-row yang sudah ada pada panel sumber vs funnel. Panel sumber mengikuti satu sumber nyata, funnel lima tahap; tidak menambah data/filler untuk menyamakan tinggi.
- Lint fitur 0 FAIL; satu WARN padStart yang memang memformat bulan ISO.
- Keenam screenshot final dilihat, tersimpan lokal .taste-skill/summary-period/final dan diabaikan Git.
- Deployment final 86439d73-211b-4577-a7b3-e4980f221611, trackers.arenka.biz.id.

## Kritik visual
Periode tertulis jelas di atas metrik; angka, grafik dan tanggal menggunakan response yang sama. Desktop menempatkan rincian harian dan riwayat bulanan berdampingan; ponsel bertumpuk. Nama bulan, tahun dan zona tidak terpotong pada ponsel. Nol tetap nol dan loading tidak menampilkan total palsu. Tabel menyebut tanggal penuh dan weekday, sehingga grafik angka tanggal tidak menjadi satu-satunya cara identifikasi. Riwayat dapat dibuka dengan keyboard. Tinggi panel lama yang berbeda tetap menjadi batas visual yang diterima.

## Penyimpanan Notion tertunda
Konektor kembali menolak halaman proyek yang sama 42e8d523-635c-81f3-a5de-cbf3b9708b9d dengan object_not_found. Tidak membuat proyek duplikat. Dokumen ini, PROGRESS.md dan HANDOVER.md disimpan ke GitHub sebagai checkpoint pengganti; sinkronkan ke halaman lama setelah akses pulih.

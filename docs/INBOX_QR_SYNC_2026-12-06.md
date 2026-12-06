# Sinkronisasi Inbox dengan koneksi WhatsApp QR — 6 Desember 2026

## Masalah
Inbox utama sebelumnya hanya memeriksa status WhatsApp Cloud API. Status itu terpisah dari nomor yang dipasangkan dengan QR di CSPoint, sehingga Inbox menampilkan ajakan menghubungkan kembali walau sesi QR aktif.

## Perubahan
- `useQrConnection` menjadi sumber status gateway dan nomor workspace bersama untuk Inbox serta halaman koneksi/Sessions. Status diperbarui berkala saat tab terlihat dan saat fokus kembali.
- Inbox kini menggunakan WhatsApp QR otomatis ketika gateway QR dikonfigurasi. Jika Cloud API juga tersedia, pengguna dapat memilih sumber percakapan secara eksplisit.
- Status Inbox menunjukkan jumlah serta label/nomor yang terhubung, menyediakan muat ulang dan tautan Kelola koneksi. Kegagalan pemeriksaan tampil sebagai status tidak diketahui; tindakan kirim dinonaktifkan agar gangguan jaringan tidak disalahartikan sebagai koneksi putus.
- Halaman Sessions memakai komponen status nomor yang sama; konfigurasi Cloud API tetap tersedia sebagai koneksi tambahan.
- Pemilihan nomor inbox otomatis beralih ke nomor tersambung pertama, sehingga tidak tertahan memilih slot kosong.

## Pemeriksaan manual lokal
Fixture `tests/fixtures/whatsapp-workspace.mjs` hanya berjalan di loopback dan tidak meneruskan pesan ke WhatsApp atau layanan luar.

1. Jalankan `npm run build`.
2. Jalankan `node tests/fixtures/whatsapp-workspace.mjs`.
3. Buka `http://127.0.0.1:8791/__qa`, pilih skenario lalu `Open Inbox`.
4. Skenario connected memuat dua slot (satu tersambung) dan thread contoh pada slot itu; balasan fixture hanya tercatat di halaman lokal.
5. Skenario disconnected menampilkan belum tersambung dan menonaktifkan pengiriman. Skenario offline menampilkan kegagalan pemeriksaan dan menonaktifkan pengiriman. Skenario both memastikan Cloud API dapat dipilih sementara QR menjadi sumber awal.

`npm run test:cspoint` menghasilkan 24 pemeriksaan lulus; `npm run build` berhasil. Pada deploy, Inbox utama dan halaman koneksi sama-sama membaca satu nomor QR terhubung di workspace. Tidak ada pesan yang dikirim ke pelanggan saat verifikasi produksi.

## Deploy
Worker Cloudflare untuk `trackers.arenka.biz.id` diperbarui dengan versi `3e33d291-6d35-4ea1-81a9-32621c45b0cb`. Perubahan ini pada UI dan pembacaan status; tidak ada migration D1 baru.

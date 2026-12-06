# Login dan admin — 6 Desember 2026

## Hasil
Panel autentikasi baru di src/features/auth memakai design-taste-frontend, arah Editorial greeting seed 100634501. Warna dan DM Sans mengikuti merek. Login, registrasi, lupa kata sandi, konfirmasi password, tampil/sembunyikan password, status proses, dan tampilan ponsel tersedia.

Dua email pemilik yang diminta telah diprovisikan sebagai admin workspace yang sama. Kredensial awal hanya diberikan melalui stdin saat provisioning; tidak disimpan di repo atau Notion. Password tersimpan sebagai PBKDF2 dengan salt terpisah. Sesi lama dibatalkan. Kebijakan reset/registrasi tetap minimal 12 karakter.

Migration 0030_workspace_admins.sql sudah diterapkan remote. Middleware menerima owner atau keanggotaan admin tanpa mengubah data lama. CLI scripts/provision-workspace-admins.mjs hanya untuk provisioning administratif yang diotorisasi.

## Validasi dan deployment
- Build TypeScript/Vite berhasil; peringatan ukuran chunk lama masih ada.
- 32 tes mencakup isolasi workspace, admin kedua, reset sekali pakai, dan pencabutan sesi.
- Inspector desain sebelum: 3 FAIL/5 WARN. Setelah: 0 FAIL/0 WARN pada desktop/tablet/ponsel; lint auth 0 FAIL/0 WARN. Screenshot lokal di .taste-skill (diabaikan Git).
- Login produksi kedua akun: HTTP 200; /api/me HTTP 200, role admin, workspace identik.
- Worker: 6da0c6a6-22cf-499a-aaaa-c7c076bb77fc, domain trackers.arenka.biz.id.

## Belum selesai: email reset
RESET_EMAIL_FROM dan binding dua penerima sudah dikonfigurasi. Kedua uji pengiriman menghasilkan HTTP 503 dari kegagalan provider. Jangan mengklaim email reset berfungsi di produksi. Token gagal kirim langsung dinonaktifkan; API tidak mengekspos token. Tes lokal alur reset berhasil menggunakan pengirim mock.

Pembacaan wrangler tail ditolak auto-review karena potensi log pelanggan sensitif. Memerlukan persetujuan spesifik untuk diagnosis log produksi. Periksa onboarding domain Email Service dan verifikasi penerima; jangan menganggap allowlist berarti alamat terverifikasi. Diagnostik email menyamarkan URL dan token panjang. Jangan mengirim reset berulang untuk melewati rate limit.

## Catatan desain
Panel lama memakai bidang hijau luas dan grafik dekoratif. Panel baru memprioritaskan form dan penjelasan alur kerja faktual; form didahulukan di ponsel. Tidak mengganti bagian dashboard lain.

Pengulangan inspector setelah koreksi spasi judul ponsel timeout pada CDP Page.enable; angka 0 FAIL/0 WARN berasal dari pemeriksaan sebelum koreksi spasi dan callback kembali login. Build final dan seluruh 32 tes setelah perubahan tetap lulus.

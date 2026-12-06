# Arenka Ads Tracker

## Wajib simpan progres dan handover (instruksi pemilik)
- Notion proyek: https://app.notion.com/p/42e8d523635c81f3a5decbf3b9708b9d (arenka trackers). Perbarui progres manusia pada halaman yang sama; jangan membuat proyek duplikat.
- Sebelum melanjutkan pekerjaan, baca `docs/HANDOVER.md` dan `docs/PROGRESS.md`, lalu periksa git status dan commit terbaru.
- Setiap unit perubahan kode, konfigurasi, migration, deploy, perbaikan data, dan keputusan alur harus dicatat dan disimpan. Perubahan kode/dokumentasi wajib di-commit dan di-push ke GitHub; tambahkan progres dan dampaknya ke Notion. Simpan checkpoint saat berpindah tugas atau menyerahkan ke agen lain.
- Catatan minimal: perubahan, alasan, status (sedang dikerjakan/selesai/terhambat), bukti validasi, commit/versi deployment, serta langkah berikutnya. Jangan menyatakan selesai jika belum diverifikasi.
- Jika Notion tidak tersedia, simpan pembaruan pengganti di `docs/PROGRESS.md`, commit/push, dan tandai sinkronisasi Notion tertunda. Jika push gagal, laporkan commit lokal dan hambatan; jangan mengaku sudah tersimpan di GitHub.
- Jangan masukkan token, password, sesi WhatsApp, nomor pelanggan, alamat lengkap, atau transkrip privat ke Git/Notion. Jangan ikut commit perubahan lokal yang tidak terkait.
- Aturan ini bagian dari setiap pekerjaan agen, bukan klaim sinkronisasi otomatis di latar belakang. Terapkan tanpa meminta ulang izin pencatatan yang sudah diberikan pemilik.


## Bahasa dan konteks
- Jelaskan pekerjaan kepada pemilik repo dalam Bahasa Indonesia.
- Ikuti `design-system/arenka-ads-tracker/MASTER.md` untuk perubahan UI.
- UI memakai React + Vite + Tailwind v4 dan komponen lokal bergaya shadcn/ui di `src/components/ui`.
- Backend berjalan sebagai Cloudflare Worker dengan Hono dan D1. Jangan menganggap konektor Emdash CMS sebagai runtime Worker.

## Arsitektur
- `src/App.tsx`: dashboard, leads, integrasi, mapping, tracker, UTM, report, event log.
- `worker/index.ts`: API, auth, event ingestion, dan static asset fallback.
- `migrations/`: skema D1. Buat migration baru; jangan ubah migration yang sudah diterapkan.
- Semua data aplikasi dibatasi `workspace_id`; query baru harus mengikuti batas ini.
- Secret `SESSION_SECRET` hanya lewat `.dev.vars` lokal atau `wrangler secret put`; jangan masukkan secret ke source/config yang di-commit.

## Batas fitur saat ini
- Login/registrasi dan tracking pihak pertama berfungsi setelah Worker dan D1 dikonfigurasi.
- Integrasi OAuth Meta, Google Ads, TikTok, GA4, LinkedIn, dan ChatGPT Ads belum dibuat. UI hanya menyimpan ID/nama akun tanpa access token.
- Ad spend dapat dimasukkan manual. Report saat ini mengagregasi event lead dan biaya manual.
- Tracker script mengirim page view dan klik CTA WhatsApp/elemen `data-track`; `window.arenkaTrack(event, payload)` tersedia untuk custom event.
- Sebelum mengumpulkan data pengunjung di situs publik, pemilik situs harus memberi pemberitahuan dan mengatur consent sesuai kebijakan yang berlaku.

## Pengembangan dan deployment
- `npm install` lalu `npm run dev` untuk pengembangan lokal.
- `npm run db:local` menerapkan migration ke D1 lokal.
- `npm run build` memeriksa TypeScript dan membangun asset produksi.
- Database Cloudflare D1 `arenka-tracker` sudah dibuat dan ID tersimpan di `wrangler.jsonc`; buat secret Worker `SESSION_SECRET` sebelum deploy.
- Terapkan migration remote, deploy Worker, lalu pasang route/domain `trackers.arenka.biz.id` pada Worker.
- Setiap perubahan yang diminta pemilik repo harus dicatat dengan commit Git.

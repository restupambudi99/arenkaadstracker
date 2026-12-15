# Handover Arenka Ads Tracker

## Mulai di sini

- Baca AGENTS.md dan docs/PROGRESS.md. Semua komunikasi kepada pemilik memakai Bahasa Indonesia.
- Progres manusia: [arenka trackers di Notion](https://app.notion.com/p/42e8d523635c81f3a5decbf3b9708b9d).
- Repository: https://github.com/restupambudi99/arenkaadstracker. Branch aktif saat handover: codex/cspoint-additions. Periksa ulang branch/status sebelum bekerja.
- Aplikasi: https://trackers.arenka.biz.id. Jangan menyamakan akun EmDash CMS dengan runtime tracker.

## Arsitektur dan jalur penting

| Area | Lokasi |
| --- | --- |
| Dashboard dan Leads, Meta CAPI | src/App.tsx |
| Inbox/status QR bersama | src/features/cspoint/WhatsAppWorkspace.tsx, useQrConnection.ts, WhatsApp.tsx |
| API, workspace, pesanan, pengiriman CAPI | worker/index.ts, worker/meta-capi.ts |
| Bridge gateway dan AI Agent | worker/cspoint/index.ts |
| Balasan AI, pengamanan rekap | shared/cspoint/compose-reply.mjs, prompt.mjs, reply-rules.mjs, confirmed-order.mjs |
| Kode creative, alamat, tarif | shared/cspoint/ctwa-codes.mjs, address-context.mjs, shipping.mjs |
| Gateway Baileys | services/cspoint-gateway/server.mjs |
| Landing page dan spreadsheet | worker/landing-pages.ts, worker/google-sheets.ts |
| UI bersama | design-system/arenka-ads-tracker/MASTER.md |

Semua query aplikasi wajib mengikuti workspace_id. Secret hanya di environment privat; jangan mencetaknya. Migration yang sudah diterapkan tidak diedit, selalu tambah migration baru.

## Keputusan produk terkini

Greeting Ads + produk + V/C/G + nomor dan kode manual dikenali tanpa membedakan kapital. QR mengirim ViewContent via CAPI untuk sinyal awal tanpa menunggu alamat. LeadSubmitted tetap untuk jalur resmi WABA/referral. Kode Ads adalah atribusi creative internal, tidak diubah menjadi ctwa_clid.

Purchase berarti pelanggan menyetujui rekap lengkap (produk, jumlah, alamat/patokan, nominal), termasuk COD; bukan uang sudah diterima. Konfirmasi YA PESAN membentuk satu order dan Purchase. ID rekap menjadi confirmation_key dan ID event stabil mencegah duplikasi. Resi/diterima tidak menambah Purchase/nilai kedua. Pesanan lama tanpa confirmed_at tetap mempunyai jalur legacy saat diterima.

AI memakai instruksi tersimpan, katalog, knowledge, dan hasil tarif PDF. Parser mendukung format panah dan tabel empat kolom. Memori alamat mencegah pertanyaan berulang; lookup kode pos Emsifa hanya referensi bila satu kandidat lengkap cocok. Alamat asli tidak ditimpa otomatis. Percakapan gateway dibatasi 30 pesan, bukan ingatan tak terbatas.

## Kondisi terverifikasi terakhir

Commit aplikasi b0ad63d. Worker 7c4f2415-4f11-4dea-99f9-707a40200f8c. Migration terakhir 0029_meta_view_content.sql. Gateway sudah diperbarui dan tersambung kembali; service khusus arenka-qr-gateway terpisah dari CSPoint lama.

31 tes CSPoint/CAPI lulus, build berhasil. Purchase uji percakapan ADSKYG1 senilai 259000 untuk 40 pcs sudah diterima Meta (sent, HTTP 200, events_received 1). ViewContent sebelumnya diterima. Penerimaan API tidak membuktikan atribusi iklan atau perbaikan kualitas leads.

Model workspace sempat hermes (404), diperbaiki menjadi combo Fallback yang benar. Agent kemudian disimpan/diaktifkan pemilik dan uji Node bridge menghasilkan balasan HTTP 200. Jangan mengganti instruksi privat atau model tanpa konteks baru.

## Validasi dan deploy

npm run test:cspoint untuk regresi AI/gateway/CAPI; npm run build untuk TypeScript dan asset. Pilih tes sesuai perubahan. npm run db:remote hanya bila ada migration baru; npm run deploy untuk Worker. Login Wrangler mungkin perlu diperbarui.

Gateway VPS bukan Worker: deployment modul memerlukan backup sumber dan restart hanya service Arenka. Pertahankan direktori sesi/data dan environment. Baca docs/DEPLOY_QR_2026-12-06.md sebelum menyentuh gateway. Jangan mengirim pesan pelanggan atau konversi palsu sebagai tes tanpa instruksi yang sesuai.

## Pekerjaan yang belum terbukti selesai

Pantau chat pelanggan berikutnya serta pencocokan/atribusi Meta. Tinjau pembatalan/retur dan pelaporan Purchase. Audit integrasi Google Sheets/landing page/Offline Tracking sesuai kasus pengguna; tidak semua modul telah diaudit ulang dalam sesi terakhir. Tampilan ponsel belum terverifikasi penuh karena override viewport sebelumnya tidak diterapkan.

Saat handover terdapat perubahan lokal tak terkait pada migrations 0006–0011 (baris kosong) dan worker-configuration.d.ts untracked. Jangan stage/reset massal. Periksa status aktual karena keadaan ini dapat berubah.

## Penyimpanan wajib

Perbarui docs/PROGRESS.md dan Notion sesudah setiap unit perubahan yang berarti, termasuk konfigurasi/deploy/perbaikan data. Commit/push hanya file terkait. Tulis hash, hasil validasi, versi deploy, risiko/batas dan langkah berikutnya. Jika salah satu tujuan simpan gagal, gunakan catatan pengganti di Git, nyatakan tertunda, dan sinkronkan kembali saat akses pulih. Tidak ada integrasi sinkronisasi latar belakang yang dibuat.

## Pembaruan autentikasi 6 Desember 2026
Migration terakhir 0030; Worker 6da0c6a6-22cf-499a-aaaa-c7c076bb77fc. Dua akun pemilik sudah admin pada workspace sama dan login produksi teruji. Panel login baru di src/features/auth. Email reset belum berhasil dikirim (503); jangan menyatakan tuntas. Diagnosis log produksi memerlukan persetujuan setelah auto-review menolak wrangler tail. Baca docs/AUTH_ADMIN_2026-12-06.md untuk bukti dan langkah berikutnya. Jangan memprovisikan ulang password tanpa permintaan pemilik.

## Report bulanan terbaru
Menu Report /reports/daily; migration terakhir 0031, Worker 98e8f760-843f-48c8-ba11-ad76b1502f59. Baca docs/REPORT_MONTHLY_2026-12-06.md sebelum mengubah perhitungan cohort/ROAS dan impor penerimaan. Biaya Meta masih import/paste, tidak ada OAuth Insights baru. Impor pengiriman tidak mengirim Purchase ulang. Kredensial dan data pelanggan tidak dicatat dalam dokumen ini. Tugas email reset sebelumnya masih 503.

## Tema UI terbaru
Palet pemilik sekarang biru #1E45FB / lime #CDF22B, font Geist Variable, diimplementasikan lewat src/saas-theme.css dan token CSS modul. Aturan ini menggantikan warna hijau/DM Sans lama pada MASTER.md. Backend tidak diubah. Deployment terbaru da6dce4d-a72d-40d6-89cb-748bc129514f, migration tetap 0031. Baca docs/UI_THEME_2026-12-06.md. Sinkronisasi Notion tertunda karena object_not_found pada halaman proyek lama; jangan buat proyek duplikat. Semua perubahan UI disimpan ke Git sebagai checkpoint. Reset email lama masih 503.

## Ringkasan per periode terbaru — 8 Desember 2026
Filter Hari/Bulan/Tahun dan rincian tanggal lengkap tersedia di Ringkasan, berikut riwayat bulanan. API /api/summary sekarang menerima from/to/offset dan mengembalikan daily/monthly/available_years; default API tanpa query awal bulan sampai hari ini, UI meminta bulan penuh. Closing historis adalah status terkini cohort first_seen, bukan snapshot masa lalu. Baca docs/SUMMARY_PERIOD_2026-12-08.md. Deploy 86439d73-211b-4577-a7b3-e4980f221611; migration tetap 0031. Build dan 34 tes lulus. Notion masih tertunda (object_not_found); sinkronkan catatan Git ke halaman proyek lama setelah akses dipulihkan.

## Export Ringkasan terbaru — 8 Desember 2026
Ringkasan → Export menyediakan XLSX empat tab, CSV dan salin tabel TSV; mengikuti periode/zona waktu. Hanya frontend, migration tetap 0031. Worker e63250ef-9ae0-4cc4-aad6-14b7a767db8e, build dan 3 tes ekspor lulus, unduhan browser serta asset produksi diverifikasi. Baca docs/SUMMARY_EXPORT_2026-12-08.md. write-excel-file dipin 4.1.1 untuk dependency minimal, dimuat lazy. Tidak ada koneksi langsung Google Sheets baru. Notion tetap tertunda object_not_found. Perubahan migrations 0006–0011 dan worker-configuration.d.ts tak terkait tetap tidak ikut commit.

## Kolaborasi admin/AI terbaru — 8 Desember 2026
Baca docs/AI_ADMIN_COLLAB_2026-12-08.md. Balasan manual tidak auto-pause lagi; source CS dikenali untuk pesan ponsel baru. Jeda eksplisit tetap memblokir AI, konteks bukan training lintas pelanggan. Worker 1945b3b2-4733-41ba-b782-2d0a7a0fae9d dan tiga modul gateway deployed; 36 tes lulus, koneksi pulih, uji internal 200. Snapshot 6 jeda lama masih ada; pelepasan massal ditolak auto-review karena belum ada izin spesifik. Jangan bypass penolakan dengan SQL/SSH. Minta izin pemilik lalu buka hanya chat yang disetujui, tanpa replay pesan. Backup privat tersedia di VPS. Notion tertunda object_not_found.

## Pembaruan status jeda lama
Izin eksplisit pemilik sudah diberikan dan keenam chat diaktifkan kembali pada 8 Desember 2026. API memverifikasi 0 paused dari 53 percakapan, gateway connected, uji AI internal 200. Tidak replay pesan lama. Catatan tunggu persetujuan sebelumnya telah terselesaikan; jangan membuka jeda baru tanpa instruksi pengguna. Lihat bagian terakhir docs/AI_ADMIN_COLLAB_2026-12-08.md.

## 14 Desember 2026 — Label native dan Fallback: verifikasi produksi
Worker 2d3b5227-2226-4b7f-9baa-b5d16b580203 dan migration 0032–0033 live; gateway active/connected. 41 tes dan build lulus. Label native terverifikasi di browser (26 definisi, filter Penting), 30 Purchase label berstatus sent di D1 dengan HTTP 200/events_received >=1. Mapping kontak lama dan nominal yang belum tersedia tetap pending; tidak mengarang transaksi. Binding pesan/order mencegah duplikasi dengan alur AI. Fallback masih aktif, uji internal balasan 200/nonkosong, 0 paused dari 200 chat terakhir; end-to-end balasan pelanggan belum diuji. Detail docs/WHATSAPP_BUSINESS_LABELS_2026-12-14.md. Notion object_not_found, sinkronisasi tertunda; checkpoint Git pengganti. Checkpoint awal c82566a; commit berikutnya menyimpan penyempurnaan ini.

## 14 Desember 2026 — Insiden AI: diagnosis, pemulihan dan monitoring
Worker f37b7da9-a400-41d6-9e72-0871cbbf3215 live; gateway diperbarui dengan backup pipeline-20261214-120146. Migration D1 tetap 0033. 46 tes dan build lulus. Balasan sebelum insiden terakhir 10.45.13 WIB; WA 503/500 berulang dan guard pesan >120 detik melewatkan pesan tanpa claim/alert. Penyebab upstream 500 per pesan historis belum terbukti karena log lama tidak mencatat waktu penerimaan. Model Fallback berhasil dari VPS dalam 3,454 detik. Monitoring ingress→model→send, retry transien sebelum send, failed/interrupted visibility, health/backlog >3 menit, status AI historis dan ping/reconnect aman ditambahkan. Logger protokol disaring agar tidak membocorkan chat/nomor. Bug ctwa_clid:null yang menyebabkan /lead 400 diperbaiki dan tes regresi lulus. Observasi setelah deploy: tujuh balasan AI normal terkirim, receipt diterima/dibaca, sampel fresh 2,69–7,60 detik; dua lead_sync_complete setelah nullable fix. Snapshot 19.10 WIB: 25 perlu tinjauan (18 unread/7 read, termasuk 4 chat lama), tanpa replay backlog. Tes khusus internal baru submitted, belum ada balasan; tidak boleh klaim E2E internal selesai. Pengecualian nomor tes ada di env privat agar tidak menghasilkan konversi palsu. Detail/rollback: docs/AI_PIPELINE_INCIDENT_2026-12-14.md; daftar backlog privat .wrangler/AI_BACKLOG_2026-12-14.md. Notion fetch kembali object_not_found; checkpoint Git pengganti, jangan buat proyek duplikat. Alert saat browser tertutup berupa journal, belum email/SMS/push. Tindak lanjut: validasi balasan nomor internal dan diagnosis protokol saat gangguan berikutnya; jangan mengubah model atau membalas backlog massal.
Pemeriksaan akhir 19.22.46 WIB: gateway active/connected, buffering false; hash keenam modul produksi cocok sumber lokal. Backlog kini 14 (5 unread/9 read; 10 hari ini, 4 histori lama), AI terakhir terkirim 19.18.58. Snapshot privat diperbarui, tanpa replay backlog. Perubahan jumlah juga dapat berasal dari aktivitas admin/pelanggan, bukan semuanya AI.

## 15 Desember 2026 — Batas Tracker vs Reni Agent Muse (menggantikan checkpoint sebelumnya)
Instruksi pemilik terbaru: lead dengan kode iklan terdaftar dikirim sebagai AddToCart, bukan Purchase. Backend QR mengganti ViewContent menjadi AddToCart ber-event_id stabil per lead/kode; currency IDR tanpa value tebakan, referral/ad_code diteruskan. Prompt inti AI secara eksplisit melarang Purchase dari alamat, YA PESAN, label Penting atau resi; hanya Reni Agent Muse mengurus Purchase/value setelah Selesai. Pemicu Purchase otomatis queueOrderPurchase, label Penting, CTWA pengiriman/penerimaan, dan queueMetaEvent non-force diblokir. Cron/endpoint Reni tidak dibuat sesuai pembatasan cakupan terbaru. Build dan 4 tes payload Meta lulus (termasuk AddToCart tanpa nilai tebakan). Tes integrasi lama yang mengharapkan AI/label Purchase belum disesuaikan, jangan mengklaim suite penuh lulus. Worker 945e0b73-7dbe-4f0b-961f-e4be0cf743d4 deployed. Tidak replay histori, tidak mengirim konversi tes produksi, tidak menghapus Purchase terdahulu. Dedupe per lead/kode, bukan rekonstruksi sesi iklan terpisah bila kode sama. Notion masih tertunda object_not_found dari pemeriksaan sebelumnya; checkpoint Git pengganti.

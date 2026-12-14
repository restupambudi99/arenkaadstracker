# AI tidak membalas — diagnosis dan pemulihan 14 Desember 2026

Status: perbaikan dan pemantauan deployed; pemrosesan pesan baru terbukti pulih. Uji khusus dua arah pada nomor internal belum selesai. Penyebab mendasar penolakan protokol WhatsApp kode 500 belum dapat dibuktikan dari log lama. Jangan menyebut seluruh kriteria prompt.md tuntas.

## 1. Ringkasan kejadian

Semua waktu di laporan ini WIB (UTC+7). Database gateway menunjukkan balasan AI terakhir sebelum gangguan **10.45.13**, bukan hanya 10.43 yang terlihat di UI. Pesan masuk setelah itu tersimpan tetapi tidak memiliki claim AI. Website hidup, toggle aktif, dan tulisan Terhubung ternyata tidak membuktikan pipeline sehat.

| Sampel anonim | Masuk | Balasan / hasil |
|---|---|---|
| Berhasil A | 10.43.52 | AI 10.43.55, claim sent |
| Berhasil B | 10.45.09 | AI 10.45.13, claim sent |
| Belum ditanggapi C | 11.15.16 | Tersimpan, tidak ada claim AI |
| Belum ditanggapi D | 13.45.25 | Tersimpan, tidak ada claim AI |
| Belum ditanggapi E | 18.30.40 | Tersimpan, tidak ada claim AI |

Snapshot 19.10.22: 25 percakapan terakhir berisi pesan masuk yang belum disusul pesan keluar selama >3 menit: 18 belum dibaca, 7 sudah dibaca; 21 bertanggal hari ini, 4 histori lama. Angka berubah saat pelanggan/admin berkirim pesan. Ini daftar perlu tinjauan, bukan klaim bahwa semua chat pasti wajib dibalas AI. Tidak mengirim balasan backlog.

## 2. Akar masalah dan batas bukti

**Terbukti:**

- Tidak ada claim AI setelah 10.45 sampai pemulihan. Jadi masalah pesan-pesan tersebut berhenti sebelum request model, bukan bukti bahwa Fallback menolak semua request.
- Journal service: disconnect 503 pada 11.07.45; berikutnya 500 Connection Failure mulai 11.08.00 dan berulang. Rentang 03.00–04.30 UTC memiliki 28 penutupan 500 dan satu 503. Rentang sesudah 04.05 UTC hingga pemeriksaan memiliki 169 Connection Failure 500 dan lima Stream Errored ack 500; jangan menjumlahkan rentang yang saling tumpang tindih.
- Kode ingress hanya menjalankan responder untuk pesan fresh dengan usia <120 detik. Pesan lama disimpan tanpa claim, reason, atau alert. Setelah reconnect, log baru membuktikan tujuh pesan masuk history_review, termasuk delay minimum 145.356 ms pada snapshot lima pesan pertama. Ini menjelaskan mekanisme pesan terlambat tidak masuk antrean.
- Logger protokol sebelumnya silent; error lead hanya mencetak nama Error. Responder sebelumnya tidak retry dan tidak mencatat tahap; antrean hanya di memori. Dashboard hanya membaca status koneksi, tidak memeriksa respons server WA atau chat menunggu.
- Bug terpisah terbukti: gateway mengirim ctwa_clid:null, validator text menolak null dengan HTTP 400. Request tanpa click ID gagal pada /lead, sementara /reply dapat berhasil karena memanggil penerimaan lead melalui jalur internal lain. Tes regresi kini mencakup null.
- Filter native Ditanggapi AI memang membaca asosiasi label WhatsApp, bukan riwayat balasan AI. Label native yang belum diterapkan tidak boleh dibuat-buat. Status sistem terpisah kini membaca source='ai' historis.

**Belum terbukti:** penerimaan tepat waktu setiap pesan historis tidak dicatat, sehingga tidak dapat merekonstruksi delay masing-masing chat atau membuktikan penyebab awal seluruh kode 500. Tidak ada bukti bahwa mengganti model diperlukan. Tidak ada klaim bahwa restart saja membuktikan akar penyebab upstream telah diperbaiki. Konfigurasi efektif saat pemeriksaan: Fallback, enabled, instruksi tersimpan dan nol jeda eksplisit pada snapshot terdahulu.

## 3. Perubahan dan deployment

- `services/cspoint-gateway/pipeline.mjs`: catat keputusan ingress dan tahap dengan correlation SHA-256, tanpa isi chat/nomor dalam log; health menghitung seluruh histori dan status pekerjaan gagal.
- `automation.mjs`: maksimal tiga percobaan pada kegagalan sementara sebelum send, backoff 1 dan 4 detik. Auth/model tidak tersedia tidak diulang. Pengiriman yang hasilnya tidak pasti tidak pernah diulang otomatis; dedupe dan pembatalan draf setelah admin/pesan baru tetap berlaku.
- `server.mjs`: event ingress, model, send, lead dan koneksi; log protokol hanya kategori yang disaring; pekerjaan processing saat restart menjadi interrupted untuk tinjauan, tidak diputar ulang. Monitoring 30 detik; ping WA 60 detik. Nomor tes internal dikecualikan dari lead/CAPI melalui env privat, bukan hardcode kontak di repo.
- `vendor/wa-numbers.mjs`: ping IQ w:p timeout 8 detik. Dua kegagalan berturut-turut pada sesi paired menutup socket lama dan reconnect setelah 2 detik tanpa logout, reset atau penghapusan kredensial. Flag connected saja tidak dianggap bukti transport sehat. Probe sukses mereset hitungan kegagalan.
- `vendor/messages.mjs`, `http.mjs`: aiReplied dari provenance historis; endpoint health tetap memerlukan token dan workspace. Label native tidak diubah.
- `worker/cspoint/index.ts`: gateway health diproksi melalui auth workspace, kode provider/retryable eksplisit, dan ctwa_clid null diterima sebagai tidak tersedia. Tidak mengubah model, harga, knowledge, prompt bisnis atau skema D1.
- `PipelineHealth.tsx`, `WhatsApp.tsx`, `Agent.tsx`: panel kesehatan di Inbox/AI Agent/Pengaturan, peringatan >3 menit, rincian backlog tersamarkan, tahap kegagalan dan filter Ditanggapi AI (status sistem). Tombol pemeriksaan tidak men-submit form pengaturan.

Worker terakhir `f37b7da9-a400-41d6-9e72-0871cbbf3215`. Migration D1 tetap 0033; tabel diagnostik gateway baru dibuat secara aditif. Service lain dan cloudflared tidak diubah. Restart terakhir watchdog dilakukan setelah pemeriksaan tidak ada draft AI processing. Hash keenam modul gateway sama dengan sumber lokal, service active, API connected dan buffering false.

## 4. Pengujian

- **46 tes lulus**, build TypeScript/Vite berhasil. Peringatan ukuran bundle lama tetap ada.
- Reproduksi: pesan terlambat masuk history_review; pesan fresh eligible; duplicate/nomor sendiri/clock invalid dibedakan. Tidak ada replay histori.
- Provider 429/transien retry maksimal tiga kali lalu failed; retry tidak menggandakan send. Send timeout/hasil tidak pasti dicatat send_uncertain dan tidak diulang. Draf basi dan jeda eksplisit tetap diuji.
- Health membedakan chat dibaca/belum dibaca, mendeteksi >3 menit, dan tidak membocorkan message ID mentah pada log correlation. Ping gagal tidak menghapus sesi; dua kegagalan paired menjadwalkan reconnect, diuji dengan socket sandbox.
- Probe langsung VPS → Worker → 9Router Fallback: HTTP 200, reply ada, 3.454 ms. Probe transport server WA produksi: sukses, salah satu sampel 261 ms, bukan hanya flag connected.
- Browser produksi: panel kesehatan terlihat; filter sistem menampilkan 184 dari 200 percakapan terbaru dengan riwayat AI; tombol Periksa ulang bekerja. Nama/asosiasi label WhatsApp asli dipertahankan.
- Operasional pesan normal setelah deploy: tujuh claim sent pada snapshot pemeriksaan, satu skipped karena superseded. Sampel fresh masuk→AI terkirim 2,69–7,60 detik, receipt diterima/dibaca teramati. Dua sampel awal tiba terlambat sekitar 97–103 detik tetapi masih dalam batas ingress; latency penerimaan dibedakan dari latency model. Ini observasi produksi normal, bukan tes yang dikirim ke pelanggan.
- Nomor internal yang disetujui pemilik mendapat satu pesan tes; snapshot saat diagnosis hanya menunjukkan submitted/status 1, belum balasan masuk. Tidak mengulang kiriman. **Tes dua arah khusus internal belum terverifikasi.** Tidak membuat chat masuk palsu di database produksi atau konversi Meta palsu.
- Setelah perbaikan nullable click ID, dua pesan baru menunjukkan lead_sync_complete, model_response dan sent. Pesan backlog lama tidak dimainkan ulang untuk pengujian.

## 5. Backlog

Daftar inisial/empat digit, waktu masuk WIB, lama menunggu, read/unread dan status tersedia melalui panel health yang terautentikasi. Snapshot lokal privat disimpan di `.wrangler/AI_BACKLOG_2026-12-14.md` (diabaikan Git). Jangan memindahkan data pelanggan ke Git/Notion. Angka snapshot di bagian 1 bukan hitungan permanen.

Snapshot akhir 19.22.46 WIB: 14 percakapan perlu tinjauan, 5 belum dibaca dan 9 sudah dibaca; 10 hari ini, 4 histori lama. AI terakhir terkirim 19.18.58. Perubahan jumlah tidak boleh diasumsikan seluruhnya hasil AI; admin dan pelanggan juga aktif. Tidak memutar ulang backlog.

Rekomendasi: admin meninjau chat hari ini terlebih dahulu dan membalas manual sesuai stok/ongkir/promo saat ini. AI satu per satu hanya setelah tinjauan dan instruksi pemilik. Chat lama yang tidak relevan tidak dibalas massal. Pembatalan/tanya status pengiriman tidak boleh diperlakukan otomatis sebagai order baru.

## 6. Monitoring dan pencegahan

Panel polling setiap 30 detik; service memeriksa backlog/WA tiap 30 detik dan mencatat ai_health saat keadaan berubah. Dengan service sehat, pesan mencapai usia tiga menit muncul pada pemeriksaan berikutnya (maksimal sekitar 3 menit 30 detik, bukan jaminan persis 180 detik). Restart systemd yang sudah ada menangani proses mati; bila gateway tidak dapat dijangkau, panel menampilkan error, bukan sehat palsu. Saat browser tertutup, alert tetap tercatat di journal; **belum ada pengiriman email/SMS/push eksternal**.

Log: `journalctl -u arenka-qr-gateway` berisi ai_pipeline (correlation, stage, code, duration) dan ai_health. Endpoint `/api/cspoint/gateway/health` memisahkan service, koneksi, probe, lastAiSentAt, jobs, backlog dan events. Pending/gagal/interrupted terlihat; bukan queue broker/dead-letter baru. Tidak menjamin model sehat hanya karena ping WA sukses; lihat model_response/failed atau uji model di AI Agent.

## 7. Risiko, rollback dan tindak lanjut

Backup privat sebelum perubahan: `/var/backups/arenka-qr-gateway/pipeline-20261214-120146`, berisi sumber sebelum update, backup SQLite online konsisten dan salinan env privat. Backup sesi penuh sebelumnya tetap tersedia. Jangan menyalin backup/env ke repo.

Rollback gateway: hentikan hanya arenka-qr-gateway; pulihkan server.mjs, automation.mjs, http.mjs, vendor/messages.mjs dan vendor/wa-numbers.mjs dari backup, pertahankan owner arenka-qr; pulihkan env privat hanya jika pengecualian nomor tes memang harus dibatalkan; restart. Jangan pulihkan database snapshot setelah ada pesan baru karena akan kehilangan pesan. Tabel diagnostik aditif boleh tetap ada. Jangan menghapus data/sesi. Rollback Worker ke versi sebelum tugas `2d3b5227-2226-4b7f-9baa-b5d16b580203` melalui deployment rollback, lalu verifikasi Inbox, label dan AI. Tidak perlu rollback migration D1.

Risiko: outage membuat pesan >120 detik tetap memerlukan tinjauan manusia; ini disengaja untuk menghormati larangan replay backlog. Watchdog hanya reconnect setelah dua probe gagal dan tidak mengulang send yang tidak pasti. Model retry dapat menambah latensi saat provider gagal, tetapi tidak menghasilkan kiriman ganda. SQLite/journal tumbuh dengan volume; tidak ada penghapusan log/data pelanggan pada tugas ini.

Tindak lanjut wajib: verifikasi balasan TES ARENKA dari nomor internal yang disetujui, pantau outage berikutnya dengan log baru untuk mengetahui penyebab upstream 500, dan sambungkan kanal notifikasi eksternal jika pemilik membutuhkannya. Jangan mengaku kriteria uji internal/akar upstream selesai tanpa bukti. Notion fetch kembali object_not_found pada tugas ini; sinkronisasi tertunda, gunakan checkpoint Git ini tanpa membuat proyek duplikat.

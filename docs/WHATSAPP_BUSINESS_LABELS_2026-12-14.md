# Label asli WhatsApp Bisnis dan closing manusia — 14 Desember 2026

Status: deployed dan diverifikasi 14 Desember 2026. Worker 2d3b5227-2226-4b7f-9baa-b5d16b580203; migration 0032 dan 0033 diterapkan. Gateway active/connected setelah deploy. 41 tes lulus dan build berhasil (peringatan ukuran bundle lama tetap ada).

Permintaan pemilik: tampilkan label WhatsApp Bisnis asli, gunakan label penting dari admin sebagai konfirmasi closing tanpa ketergantungan pada inferensi AI. Jangan mengarang nama label atau nominal.

Kode membaca labels.edit/labels.association dari Baileys, menyimpan per nomor, dan menyinkronkan snapshot regular satu kali. Label lokal lama tidak lagi ditampilkan/diedit pada gateway produksi. Dashboard menyediakan Sinkronkan label WhatsApp; ubah nama/penetapan label di aplikasi WhatsApp Bisnis. Tombol jeda AI tetap eksplisit dan balasan manual tidak membuat jeda otomatis.

Label penting (case-insensitive, nama tampilan dipertahankan) menandai Closing. Total diambil dari baris Total/COD pada pesan bisnis, atau pesanan terkonfirmasi/nilai Closing yang sudah tercatat. Jika belum ada nominal, menunggu tanpa Purchase nol/tebakan; lengkapi nilai di Leads. Label pesan individual dan label grup tidak dihitung sebagai closing kontak. Mapping nomor LID harus tersedia; jika tidak, status menunggu mapping, tidak menebak nomor.

Deduplikasi terhadap Purchase yang sudah ada (AI/manual), event_id stabil per lead, reservasi wa_business_closings melindungi alur AI dari duplikasi label. Menghapus/menambahkan label yang sama tidak menghasilkan pembelian baru. Pembelian ulang perlu dicatat sebagai pesanan baru pada alur pesanan; label kontak saja tidak menyatakan transaksi kedua. Menghapus label tidak mengirim refund atau membatalkan Purchase lama. Meta menerima sinyal, bukan jaminan atribusi/hasil optimasi.

Tidak mengirim chat WhatsApp sebagai tes. Uji otomatis memakai mock Meta. Pengiriman produksi hanya untuk label asli yang ditetapkan admin dan data transaksi terverifikasi sesuai permintaan pemilik. CAPI consent/token/auto_purchase harus sudah tersedia. Status queued berbeda dari sent; periksa Event logs.

AI: Fallback masih tersimpan dan uji internal HTTP 200; agent enabled, 0 paused. Log 14 Desember menunjukkan WhatsApp beberapa kali putus kode 500/Stream Errored ack dan reconnect. Antrean terakhir sent sekitar empat jam sebelum pemeriksaan, bukan model berubah. Pesan histori yang terlambat lebih dari dua menit tidak diputar ulang otomatis. Keberhasilan uji internal belum membuktikan balasan pelanggan end-to-end.

Build dan 41 tes lulus. Tes mencakup label native kosong tanpa seed, isolasi nomor, event socket lama diabaikan, mapping PN/LID terverifikasi, ekstraksi nominal, auth workspace, nilai hilang, deduplikasi label berulang dan label setelah Purchase AI. Salinan sesi/database hanya di direktori backup privat VPS; jangan masukkan data pelanggan atau credential ke Git/Notion.

## Bukti produksi dan batas hasil

- Snapshot native: 26 definisi label dan 418 asosiasi aktif Penting. Browser dashboard menampilkan nama asli, filter Penting, tombol sinkronisasi dan pemberitahuan closing manusia; editor label lokal dihapus. Daftar percakapan saat ini dibatasi 200 terbaru, bukan semua histori.
- D1 setelah deploy terakhir: 30 event dengan event_id arenka-wa-label-* berstatus sent, minimum HTTP 200 dan events_received 1. Purchase lama dikenali dan tidak digandakan. Ini bukti penerimaan API, bukan bukti atribusi iklan atau jaminan optimasi.
- Snapshot antrean sebelum pemeriksaan akhir: 357 menunggu mapping nomor, 19 menunggu nominal, 30 queued yang kemudian terverifikasi sent di D1, 12 memakai Purchase terdahulu. Jumlah dapat berubah saat sinkronisasi. Jangan menebak nomor dari LID atau mengarang nominal untuk menghabiskan antrean.
- Migration 0033 mengikat konfirmasi pesan dan order_id agar Purchase label tidak menggandakan transaksi AI yang sama, sambil tetap mengizinkan pesanan manual berbeda. Sinkronisasi eksplisit memeriksa ulang status melalui bridge secara idempoten; bukan replay pesan pelanggan.
- Pemeriksaan akhir: model Fallback, agent enabled, gateway connected/retryPending false, 0 paused dari 200 percakapan terakhir. Uji internal AI HTTP 200, balasan nonkosong. Balasan pelanggan langsung belum diuji; penyebab semua chat terlewat belum terbukti. Gangguan koneksi kode 500/ack tercatat, guard histori dua menit tetap berlaku.
- Notion halaman proyek mengembalikan object_not_found; sinkronisasi tertunda. Dokumen ini dan PROGRESS/HANDOVER menjadi checkpoint Git pengganti. Tidak membuat proyek duplikat.

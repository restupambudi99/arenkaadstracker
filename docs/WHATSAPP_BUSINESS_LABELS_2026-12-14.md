# Label asli WhatsApp Bisnis dan closing manusia — 14 Desember 2026

Status: implementasi dan 40 tes selesai; Worker 0f8892d6-5e28-4edb-8a27-17c372ed9c23 dan migration 0032 diterapkan. Deploy gateway sedang berlangsung; jangan klaim label produksi atau Meta diterima sebelum bukti lanjutan.

Permintaan pemilik: tampilkan label WhatsApp Bisnis asli, gunakan label penting dari admin sebagai konfirmasi closing tanpa ketergantungan pada inferensi AI. Jangan mengarang nama label atau nominal.

Kode membaca labels.edit/labels.association dari Baileys, menyimpan per nomor, dan menyinkronkan snapshot regular satu kali. Label lokal lama tidak lagi ditampilkan/diedit pada gateway produksi. Dashboard menyediakan Sinkronkan label WhatsApp; ubah nama/penetapan label di aplikasi WhatsApp Bisnis. Tombol jeda AI tetap eksplisit dan balasan manual tidak membuat jeda otomatis.

Label penting (case-insensitive, nama tampilan dipertahankan) menandai Closing. Total diambil dari baris Total/COD pada pesan bisnis, atau pesanan terkonfirmasi/nilai Closing yang sudah tercatat. Jika belum ada nominal, menunggu tanpa Purchase nol/tebakan; lengkapi nilai di Leads. Label pesan individual dan label grup tidak dihitung sebagai closing kontak. Mapping nomor LID harus tersedia; jika tidak, status menunggu mapping, tidak menebak nomor.

Deduplikasi terhadap Purchase yang sudah ada (AI/manual), event_id stabil per lead, reservasi wa_business_closings melindungi alur AI dari duplikasi label. Menghapus/menambahkan label yang sama tidak menghasilkan pembelian baru. Pembelian ulang perlu dicatat sebagai pesanan baru pada alur pesanan; label kontak saja tidak menyatakan transaksi kedua. Menghapus label tidak mengirim refund atau membatalkan Purchase lama. Meta menerima sinyal, bukan jaminan atribusi/hasil optimasi.

Tidak mengirim chat WhatsApp sebagai tes. Uji Meta hanya mock dalam 40 tes. Pengiriman produksi hanya untuk label asli yang ditetapkan admin dan data transaksi terverifikasi sesuai permintaan pemilik. CAPI consent/token/auto_purchase harus sudah tersedia. Status queued berbeda dari sent; periksa Event logs.

AI: Fallback masih tersimpan dan uji internal HTTP 200; agent enabled, 0 paused. Log 14 Desember menunjukkan WhatsApp beberapa kali putus kode 500/Stream Errored ack dan reconnect. Antrean terakhir sent sekitar empat jam sebelum pemeriksaan, bukan model berubah. Pesan histori yang terlambat lebih dari dua menit tidak diputar ulang otomatis. Keberhasilan uji internal belum membuktikan balasan pelanggan end-to-end.

Build dan 40 tes lulus. Tes mencakup label native kosong tanpa seed, isolasi nomor, event socket lama diabaikan, ekstraksi nominal, auth workspace, nilai hilang, deduplikasi label berulang dan label setelah Purchase AI. Warning bundle besar lama tetap ada. Salinan sesi/database hanya di direktori backup privat VPS; jangan masukkan data pelanggan atau credential ke Git/Notion.

# CTWA: kode greeting, rekap AI, dan Purchase

Pembaruan 6 Desember 2026 mengikuti keputusan pemilik: Purchase untuk chat CTWA berarti pesanan sudah disetujui pelanggan. Kebijakan sebelumnya menunggu barang diterima digantikan untuk pesanan baru yang dikonfirmasi; pesanan lama tanpa confirmed_at tetap mengikuti jalur lama saat diterima.

## Kode creative

Pola otomatis: Ads + kode produk (huruf/angka) + V/C/G + nomor positif (1–999). Contoh AdsKyV1, AdsAbC2, AdsKoyoG12. Format V=Video, C=Carousel, G=Gambar. Pencocokan tidak peka huruf besar, kode disimpan kapital untuk konsistensi. Kode harus benar-benar ada dalam pesan pelanggan. Lebih dari satu kode berbeda dalam satu greeting dianggap ambigu oleh parser otomatis. Kode lama yang didaftarkan tetap dapat dikenali dengan batas kata.

`shared/cspoint/ctwa-codes.mjs` membaca kode; worker membuat entri kode saat ditemukan, dengan nama dari kode produk dan format. Label audiens default Belum diisi, dapat diedit. Kode creative bukan data demografi atau ctwa_clid Meta.

Gateway `services/cspoint-gateway/server.mjs` kini meneruskan teks greeting dan ID pesan ke bridge lead. Nomor dari JID LID hanya dipakai jika ada pemetaan nomor telepon terverifikasi pada remoteJidAlt; nilai LID tidak ditebak sebagai telepon. Pemetaan disimpan per instance dan percakapan. Kode baru yang benar-benar diterima dapat memperbarui sumber lead berikutnya, sementara kode pada pesanan yang sudah dibuat tetap snapshot.

## Pemicu Purchase AI

Aturan prompt meminta rekap dengan baris Nama, Alamat, Patokan, Produk, Jumlah, dan Total, lalu konfirmasi YA PESAN. Data pelanggan hanya diambil dari percakapan pelanggan, harga dari instruksi/katalog/knowledge yang sudah tersedia.

`shared/cspoint/confirmed-order.mjs` memeriksa rekap outgoing AI/CS yang benar-benar tersimpan sebelum konfirmasi terbaru. Alamat, nama, patokan, jumlah, produk, nominal dan konfirmasi harus memiliki sumber. Koreksi, negasi, data ambigu, jumlah tidak sesuai, serta nominal yang tidak bersumber tidak membentuk pesanan otomatis. Data pelanggan dalam kalimat biasa juga dapat dikenali jika rekap menyalin data tersebut. Jika belum lengkap, tim dapat melengkapi melalui Leads.

Bridge reply hanya menulis pesanan pada panggilan gateway yang terotorisasi dan membawa nomor pelanggan. Uji Balasan AI tidak membuat lead/order. Instruksi AI Agent harus tersimpan dan aktif untuk nomor terkait. Balasan manual yang menjeda AI tetap dikelola melalui Inbox; pesanan dapat dicatat oleh tim di Leads.

Migration `0028_ctwa_confirmed_orders.sql` menambahkan confirmed_at, origin, dan confirmation_key. Unik workspace + lead + ID rekap mencegah pencatatan pesanan/nilai ganda saat request diulang. Kunci event Purchase tetap sama sepanjang siklus order, termasuk saat dikirim dan diterima. Pesanan dikonfirmasi mengubah lead menjadi Closing dan menambahkan nilai order satu kali.

Form pesanan manual di Leads meminta konfirmasi bahwa pelanggan menyetujui rekap, lalu menyimpan order terkonfirmasi dan memasukkan Purchase ke antrean bila konfigurasi memenuhi syarat. Dialog menunjukkan asal order dan status CAPI; pencatatan resi dan penerimaan tetap tersedia. Angka nilai pesanan dan jumlah dikonfirmasi tersedia pada panel kode iklan.

## Pengiriman Meta

- QR + kode creative: Lead dan Purchase dikirim sebagai action_source chat, memakai nomor/nama yang di-hash SHA256, order_id, nilai, mata uang dan ad_code. Alamat jalan lengkap tidak dimasukkan ke payload Meta.
- Referral ctwa_clid asli + WABA: jalur Conversions API for Business Messaging memakai action_source business_messaging dan whatsapp. Kode creative diteruskan sebagai custom_data.ad_code bila tersedia.
- Pixel/Dataset, token, persetujuan, serta auto_lead/auto_purchase tetap diperiksa sebelum pengiriman. Kode greeting tidak diubah menjadi ctwa_clid atau fbclid.
- Riwayat pending/sent/failed dan events_received adalah bukti pengiriman. Meta menentukan pencocokan pengguna dan atribusi iklan; ad_code sendiri tidak menjamin konversi diatribusikan ke ad tertentu.
- Purchase di sini adalah pesanan yang disetujui, bukan bukti pembayaran COD/serah terima. Pembatalan tidak otomatis mencabut event yang sudah diterima Meta. Jangan mengirim ulang histori sebagai konversi baru tanpa audit.

## Validasi dan produksi

27 tes CSPoint/CAPI lulus. Tes baru memeriksa pola kode, chat biasa, data rekap yang tidak bersumber, alamat tanpa konfirmasi, jumlah salah, negasi, isolasi workspace, duplikasi Lead/order/Purchase, hash telepon, serta tidak ada Purchase/nilai kedua saat pengiriman dan penerimaan.

Build TypeScript/Vite berhasil. Migration 0028 diterapkan ke D1 remote. Worker dan gateway Arenka diperbarui; gateway kembali melaporkan WhatsApp connection open (default). Modul gateway lama dibackup di server.mjs.before-ctwa-20261206. Data sesi tidak dihapus. Tidak ada pesan pelanggan atau konversi produksi sintetis yang dikirim dalam pengujian ini.

## Perbaikan 404 AI Agent

Setelan workspace memakai model hermes, sedangkan database combo 9Router berisi Fallback, Qoder, dan Hermesollama. Model di workspace diganti dari hermes ke Fallback sesuai instruksi pemilik sebelumnya; token dan instruksi tidak diganti. Uji sintetis lewat bridge menggunakan runtime Node gateway memperoleh HTTP 200, model Fallback, dan balasan AI. Pengujian tanpa phone tidak membuat lead/order dan tidak mengirim pesan WhatsApp.

Jika model kembali 404, antarmuka kini meminta memilih model/combo yang tersedia dari Pengaturan CSPoint. Jangan menyamakan nama singkatan dengan ID model/combo. Instruksi dan aktifnya agent yang baru disimpan pemilik sudah diverifikasi tanpa mencetak isinya.
Versi Worker produksi terakhir: `7f9e0d1f-9f52-4bf5-b383-0aac7a7cdf0e`. SHA256 modul gateway lokal dan produksi cocok: `bbe7bfdb25d2c89012a37db914c8a0c149832b75c39253121e9f5091c3c33882`.

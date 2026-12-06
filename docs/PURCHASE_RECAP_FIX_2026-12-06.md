# Pemulihan Purchase rekap — 6 Desember 2026

Pembaca order menolak rekap terkonfirmasi ketika alamat yang direkap mempunyai normalisasi ejaan/susunan dan label produk menggabungkan nama produk serta paket dengan tanda pisah. Sekarang nama dan patokan dicocokkan dengan sumber pelanggan secara normal, alamat tetap diperiksa oleh pemeriksaan sumber kata yang sudah ada, dan setiap bagian label produk/paket diperiksa terhadap instruksi/katalog/pesan pelanggan. Jumlah, nominal, ongkir, konfirmasi pelanggan dan ID rekap tetap diperiksa; guard tidak dihapus.

Reproduksi pada data percakapan uji yang disimpan hanya di .wrangler: rekap 40 pcs, harga paket 149000, ongkir PDF 110000, total 259000 menjadi recordable. Tes regresi memakai identitas/alamat buatan; 31 tes lulus, build berhasil. Worker dideploy versi 7c4f2415-4f11-4dea-99f9-707a40200f8c.

Atas permintaan pemilik, satu konfirmasi YA PESAN yang terlewat diproses ulang melalui bridge terotorisasi. Tidak mengirim pesan WhatsApp baru. Pesanan origin ai terbentuk dengan nilai 259000, quantity 40, kode ADSKYG1. CAPI Purchase diverifikasi status sent, HTTP 200, events_received 1, error null. ViewContent sebelumnya tetap satu event. ID rekap asli menjadi confirmation_key, sehingga percobaan ulang tidak membuat order atau Purchase baru.

Tidak ada token, nomor telepon, nama pelanggan, alamat lengkap, instruksi privat, atau transkrip percakapan yang dimasukkan ke commit ini.

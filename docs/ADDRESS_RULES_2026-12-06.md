# Alamat dan anti pengulangan — 6 Desember 2026

Prompt inti dan pemeriksaan balasan kini mencatat alamat asli dari riwayat pelanggan, bidang yang sudah diberikan, dan topik wilayah yang sudah pernah ditanyakan. Pertanyaan kecamatan yang sudah diberikan/konfirmasi, desa/kota yang sudah pernah ditanyakan, serta nama yang sudah diberikan ditolak oleh pemeriksaan balasan. Model mendapat satu kesempatan memperbaiki draf; bila masih mengulang atau fallback mengulang, balasan mempertahankan alamat asli dan menyampaikan pengecekan admin.

Alamat lengkap langsung direkap tanpa permintaan validasi alamat terpisah. Kekurangan/keraguan ditanyakan spesifik satu kali. Aturan ini tidak menebak kelurahan atau mengganti kecamatan pelanggan. Memori memakai riwayat gateway yang tersedia (maksimal 30 pesan), sehingga tidak menjanjikan ingatan percakapan tanpa batas.

Worker menambahkan lookup wilayah Emsifa v2 sebelum menyusun draf AI. Hanya path ID wilayah publik yang dipanggil; nama pelanggan, alamat jalan, isi chat, dan token tidak dikirim ke API wilayah. Lookup dibatasi lima detik dan cache satu jam. Kode pos menjadi referensi hanya jika tepat satu kombinasi provinsi/kabupaten-kota/kecamatan/desa cocok. Nama kecamatan saja tidak digunakan untuk menebak kode pos. Hasil ambiguous/unverified/unavailable tidak menghasilkan kode pos rekaan. Alamat asli tidak ditambah kode pos otomatis; usulan disajikan terpisah jika perlu klarifikasi.

30 tes lulus dan build berhasil, termasuk contoh percakapan kecamatan yang sudah dibenarkan dan pencocokan kode pos dengan API tiruan. Deploy Worker dilakukan untuk jalur uji AI dan gateway sekaligus. Tarif ongkir tetap hanya dari PDF/instruksi resmi workspace, bukan diturunkan dari kode pos. Tidak ada pesan uji dikirim ke pelanggan.

Sumber API: https://www.emsifa.com/api-wilayah-indonesia/

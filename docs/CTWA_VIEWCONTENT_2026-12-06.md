# ViewContent untuk greeting QR — 6 Desember 2026

Atas permintaan pemilik, sinyal awal QR yang sebelumnya Lead kini ViewContent. Kode greeting terdaftar maupun pola otomatis tetap dikenali tanpa membedakan kapital. Event dikirim melalui CAPI action_source chat menggunakan identitas kontak yang di-hash, ad_code, dan event ID tetap per lead/kode. Pengiriman awal tidak memerlukan alamat, nominal, rekap, atau AI aktif. Flag auto_lead yang tersimpan mengendalikan sinyal awal ini; label UI diperbarui.

Purchase tetap membutuhkan rekap lengkap yang disetujui pelanggan atau konfirmasi tim melalui Leads. Status pengiriman dan penerimaan tidak membuat Purchase kedua. Histori lama tidak diubah menjadi ViewContent atau dikirim ulang. Jalur resmi WABA/referral tetap menggunakan LeadSubmitted Business Messaging.

Migration 0029 menambahkan ViewContent ke constraint riwayat CAPI dan mempertahankan data sebelumnya. 28 tes lulus, termasuk greeting duplikat hanya satu ViewContent dan order terkonfirmasi hanya satu Purchase. Build berhasil. Perubahan dideploy ke Cloudflare. Penerimaan event pelanggan sungguhan harus dipantau di riwayat CAPI/Events Manager; tes lokal menggunakan stub Meta dan tidak membuktikan atribusi iklan atau peningkatan kualitas leads.

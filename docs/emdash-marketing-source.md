# Integrasi LP Form dengan template Marketing EmDash

Pilihan template di editor adalah adaptasi HTML statis dari komponen template resmi, bukan pemasangan runtime Astro/EmDash CMS. Tracker tetap memakai React + Hono + Cloudflare D1. Situs EmDash Arenka Logistics yang terhubung melalui MCP tidak diubah.

Sumber diperiksa pada 29 November 2026:

- Repository: https://github.com/emdash-cms/emdash
- Commit: `4daeb9c4ce126f3092f07d4bfb84cd317a55c4aa`
- `templates/marketing/src/components/blocks/{Hero,Pricing,FAQ,Contact}.astro`
- `templates/marketing/src/layouts/Base.astro`
- `templates/marketing/src/styles/tokens.css`
- Dokumentasi: https://github.com/emdash-cms/emdash/blob/4daeb9c4ce126f3092f07d4bfb84cd317a55c4aa/TEMPLATES.md

Contact resmi berisi opsi tautan kontak, bukan form pemesanan dengan backend. Adaptasi Arenka menambahkan form nama, WhatsApp, alamat, dan persetujuan dihubungi. Blok Hero, Pricing, FAQ, dan komposisi Contact diadaptasi ke HTML tanpa dependensi Astro; warna tombol disesuaikan dengan Arenka. Tidak menyertakan foto, angka demo, atau testimoni bawaan. Placeholder produk harus diisi pemilik sebelum digunakan untuk kampanye.

## Jalur data

Editor menyimpan halaman pada `tracking_landing_pages`. Halaman publik menggunakan `/lp/:slug`, dokumen HTML terisolasi pada `/lp/:slug/document`. Form mengirim melalui jembatan iframe ke endpoint publik `/lp/:slug/events`, lalu transaksi D1 membuat lead berstatus Prospek, alamat, catatan alamat, event Isi Form, dan penanda idempotensi.

Pengaturan Meta dibaca dari `meta_capi_settings` yang sama dengan menu Tracking di luar editor. Pixel menerima PageView, Contact, dan Lead. CAPI menerima Lead form saja, setelah persetujuan pengunjung. Keduanya memakai `event_id` sama; alamat tidak dikirim ke Meta. Lead ini belum merupakan pembayaran atau Purchase.

AI menggunakan `cs_settings`, endpoint `/api/cspoint/ai/landing-edit`, dan kredensial terenkripsi yang sama dengan CSPoint. Hasil tidak diterbitkan otomatis; pengguna meninjau dan menerapkannya ke editor.

Pembaruan template upstream tidak otomatis mengganti HTML halaman yang sudah disimpan. Adaptasi ulang harus ditinjau dan diuji seperti perubahan kode lainnya.

## Lisensi sumber

The MIT License

Copyright 2026 Cloudflare Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

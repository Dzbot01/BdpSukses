# Modul Artikel BDP 2023-2026

Menambahkan menu **Artikel** pada sidebar navigasi, halaman daftar artikel (`/artikel`),
dan halaman detail artikel (`/artikel/:slug`) ke aplikasi BDP 2023-2026.

## Daftar Artikel

| Slug | Topik | Thumbnail |
| --- | --- | --- |
| `mengenal-pt-toserba-yogya-tempat-pkl-pemasaran` | Profil PT Akur Pratama / Toserba Yogya, sejarah 1948–kini, Yogya Cimanggu & Yogya Grand Dramaga, kompetensi BDP, serta etika menjalin hubungan baik saat & setelah PKL | Foto asli **Yogya Cimanggu Avenue** (`assets/artikel/yogya-cimanggu-avenue.jpg`) |
| `apa-itu-pkl-dan-alur-pelaksanaannya` | Pengertian PKL pada kurikulum SMK, tujuan/manfaat bagi BDP, 7 tahap alur pelaksanaan (pembekalan → sidang → penarikan), dan dokumen penting | Dokumentasi existing komunitas BDP |
| `pelayanan-prima-kunci-sukses-ritel-dan-pkl` | Konsep *service excellence*, 5 tahap melayani pelanggan ritel, dan penanganan komplain sesuai SOP | Dokumentasi existing Ujikom 2026 |
| `mengenal-ujikom-smk-bisnis-daring-pemasaran` | Peran UKK/Ujikom & penguji eksternal, bentuk tugas Ujikom BDP, dan strategi persiapan | Dokumentasi existing Ujikom 2026 |

## Struktur File

- `src/artikel/articles.js` — seluruh konten artikel sebagai blok terstruktur (aman tanpa `dangerouslySetInnerHTML`; mendukung `**tebal**`, heading/daftar isi otomatis, langkah alur, timeline, tabel, callout, figure berkredit, dan sumber referensi).
- `src/artikel/ArtikelApp.jsx` — komponen `ArtikelListPage` (pencarian + filter kategori + kartu utama/grid), `ArtikelDetailPage` (daftar isi dengan highlight aktif, salin tautan, artikel terkait, state slug tidak ditemukan), `ArticleImage` (fallback bermerek bila CDN gagal), dan `ArtikelNavIcon`.
- `src/artikel/entry.jsx` — titik masuk bundel modul (mengekspor halaman Artikel + `NotFoundPage`).
- `src/baseUrl.js` — helper `assetUrl()` agar gambar lokal `/assets/...` mengikuti base path deploy (`/` atau `/BdpSukses/`).
- `src/NotFoundPage.jsx` — halaman 404 internal React Router (`<Route path="*">`).
- `assets/artikel.css` — stylesheet ter-namespace `.bdp-artikel` & `.bdp-notfound` (dimuat dari `index.html`), termasuk penanda menu aktif `.bdp-nav-link-active`, dukungan `prefers-reduced-motion`, dan tata letak cetak.
- `scripts/build.mjs` — titik masuk build utama (menjalankan `build-artikel.mjs`).
- `scripts/build-artikel.mjs` — kompilasi esbuild + integrasi idempoten ke `assets/index-B_CSv1h9.js` (menu Artikel, rute Artikel, `<Route path="*">`, `BrowserRouter` `basename`, penanda menu aktif, serta pemanggilan `sync-spa.mjs`).
- `scripts/sync-spa.mjs`, `scripts/spa-bootstrap.js`, `scripts/spa-404.js` — sinkronisasi bootstrap SPA, `404.html` redirect pemulih URL universal (Cloudflare Workers/Pages, GitHub Pages, Netlify, Vercel), dan `200.html` (Surge) — lihat [`README.md`](../../README.md).
- `scripts/test-artikel.mjs` — 18 uji regresi DOM end-to-end fitur Artikel menggunakan jsdom terhadap bundle produksi.
- `scripts/test-routing.mjs` — 12 grup uji E2E refresh/deep-link di hosting rewrite & hosting statis 404 (root + subfolder `/BdpSukses/`), wildcard 404, anti-loop, dan idempotensi build.
- `scripts/serve.mjs` — server preview statis lokal dengan SPA fallback (mendukung `BASE_PATH`).

## Cara Mengedit / Menambah Artikel

1. Edit atau tambahkan objek artikel di `src/artikel/articles.js`. Setiap `{ type: 'heading', id: 'unik', text: '...' }` otomatis masuk ke **Daftar Isi**.
2. Untuk styling/komponen, edit `src/artikel/ArtikelApp.jsx` dan/atau `assets/artikel.css`.
3. Bangun ulang bundle & konfigurasi SPA hosting:
   ```bash
   node scripts/build.mjs
   ```
4. Jalankan pengujian (memerlukan `jsdom`):
   ```bash
   npm install --no-save jsdom@25
   node scripts/test-artikel.mjs
   node scripts/test-routing.mjs
   ```
5. Preview lokal:
   ```bash
   node scripts/serve.mjs
   # buka http://localhost:4173/artikel
   ```

> Catatan: karena source asli Vite belum ada di repositori ini, modul dikompilasi dan
> disambungkan ke `assets/index-B_CSv1h9.js` melalui adapter runtime yang terisolasi
> (`__BDP_ARTIKEL__`). Jika source asli Vite dipulihkan, komponen pada `src/artikel/`
> dapat langsung diimpor ke router dan sidebar seperti halaman lainnya.

## Kredit Foto & Sumber Eksternal

- `assets/artikel/yogya-cimanggu-avenue.jpg` — Dok. Yogya Cimanggu Avenue Bogor, via [Kompas.id Advertorial (24 April 2026)](https://adv.kompas.id/baca/belanja-sekaligus-rekreasi-yogya-cimanggu-avenue-bogor-bidik-gen-z/).
- `assets/artikel/toserba-yogya-sunda-bandung.jpg` — Foto Toserba YOGYA kawasan Jl. Sunda Bandung, via [PRFM News / Pikiran Rakyat](https://prfmnews.pikiran-rakyat.com/bandung-raya/pr-136973278/cek-36-lokasi-yogya-toserba-dan-griya-di-bandung-cocok-untuk-belanja-bulanan).
- Foto dokumentasi kegiatan/PKL/Ujikom memakai URL gambar yang sudah digunakan pada situs (`cdn.phototourl.com`).
- Referensi profil perusahaan: [yogyagroup.com](https://www.yogyagroup.com/), Wikipedia Yogya Group, dan repositori UNIKOM (tautan lengkap tercantum di akhir artikel).

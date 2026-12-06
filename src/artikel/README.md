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

- `src/artikel/articles.js` — 4 artikel bawaan (fallback offline) sebagai blok terstruktur (aman tanpa `dangerouslySetInnerHTML`; mendukung `**tebal**`, heading/daftar isi otomatis, langkah alur, timeline, tabel, callout, figure berkredit, dan sumber referensi).
- `src/artikel/useArticles.js` — menggabungkan artikel bawaan dengan artikel terpublikasi dari `/api/articles` (Supabase); artikel bawaan yang diarsipkan admin otomatis disembunyikan.
- `src/artikel/ArtikelApp.jsx` — komponen bergaya **editorial profesional tanpa card & tanpa label pada thumbnail**:
  - `ArtikelListPage`: artikel utama + daftar editorial, filter kategori, dan **Daftar Isi / Navigasi Artikel** di kolom samping (pengganti modal pencarian lama).
  - `ArtikelDetailPage`: thumbnail penuh bersih tanpa badge, daftar isi dengan highlight aktif, salin tautan, artikel terkait, dan state slug tidak ditemukan.
  - `ArticleImage`: fallback bermerek bila CDN gagal, terhubung ke `useAssetUrl()` agar bisa diganti admin.
- `src/artikel/entry.jsx` — titik masuk bundel modul (mengekspor halaman Artikel, Admin Panel, Auth, `TanyaAiPage`, `PortalProvider`, & `NotFoundPage`).
- `src/admin/*`, `src/auth/*`, `src/store.jsx`, `src/api.js`, `src/mediaInterceptor.js` — modul CMS, Google OAuth, dan override media global (lihat [`README.md`](../../README.md)).
- `src/baseUrl.js` — helper `assetUrl()` agar gambar lokal `/assets/...` mengikuti base path deploy (`/` atau `/BdpSukses/`).
- `src/NotFoundPage.jsx` — halaman 404 internal React Router (`<Route path="*">`).
- `assets/artikel.css` — stylesheet editorial `.bdp-ed-*` & `.bdp-notfound` (dimuat dari `index.html`), dukungan `prefers-reduced-motion`, dan tata letak cetak; `assets/portal.css` — gaya modal login, Admin Panel, WYSIWYG, & Tanya AI.
- `scripts/build.mjs` — titik masuk build utama (menjalankan `build-artikel.mjs`).
- `scripts/build-artikel.mjs` — kompilasi esbuild + integrasi idempoten ke `assets/index-B_CSv1h9.js` (injeksi `PortalProvider` + `mediaInterceptor`, header `HeaderAuth`, menu Artikel & `AdminNavItems`, rute Artikel & `/admin/*`, `TanyaAiPage`, penggantian interval reset lagu dengan event `bdp:music-changed`, `<Route path="*">`, `BrowserRouter` `basename`, serta pemanggilan `sync-spa.mjs`).
- `scripts/sync-spa.mjs`, `scripts/spa-bootstrap.js`, `scripts/spa-404.js` — sinkronisasi bootstrap SPA, `404.html` redirect pemulih URL universal, dan `200.html` (Surge).
- `scripts/test-artikel.mjs` — 23 skenario regresi DOM end-to-end (Artikel editorial, modal Masuk Google, Admin Panel 99 slot, WYSIWYG, Data User, live override media/musik/AI) terhadap bundle produksi.
- `scripts/test-worker.mjs` & `scripts/smoke-worker.mjs` — pengujian API Worker (mock Supabase) dan smoke test runtime `workerd` asli.
- `scripts/test-routing.mjs` — 12 grup uji E2E refresh/deep-link di hosting rewrite & hosting statis 404 (root + subfolder `/BdpSukses/`), wildcard 404, anti-loop, dan idempotensi build.
- `scripts/serve.mjs` — server preview statis lokal dengan SPA fallback (mendukung `BASE_PATH`).

## Cara Mengedit / Menambah Artikel

**Lewat Admin Panel (tanpa coding):** masuk dengan akun admin → **Buat Artikel** (`/admin/artikel`),
tulis dengan editor WYSIWYG ala Word, unggah thumbnail, lalu terbitkan. Heading H2/H3 otomatis
masuk ke **Daftar Isi**.

**Lewat kode (artikel bawaan):**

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

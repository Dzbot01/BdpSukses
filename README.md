# BdpSukses

Website komunitas **SMK Bisnis Daring & Pemasaran (BDP) 2023–2026** — "Building Dreams Together".

Repositori ini berisi hasil build produksi SPA (React 19 + React Router `BrowserRouter`)
beserta skrip pemeliharaan untuk modul **Artikel**, halaman **404 internal**, dan mekanisme
fallback universal agar **refresh / deep-link tidak pernah 404** di berbagai hosting statis
(termasuk Cloudflare Workers Builds yang dipakai di produksi).

## Menjalankan Preview Lokal

```bash
node scripts/serve.mjs
# Buka http://localhost:4173/
```

Simulasi deploy di subfolder (mis. GitHub Pages project site):

```bash
BASE_PATH=/BdpSukses PORT=4174 node scripts/serve.mjs
# Buka http://localhost:4174/BdpSukses/
```

## Build & Pengujian

```bash
# Kompilasi src/ (Artikel + NotFoundPage), patch BrowserRouter (basename + route "*"),
# dan sinkronkan index.html, 200.html, dan 404.html.
node scripts/build.mjs

# Pengujian DOM end-to-end (memerlukan jsdom@25)
npm install --no-save jsdom@25
node scripts/test-artikel.mjs
node scripts/test-routing.mjs
```

## Mengapa Dulu 404 Saat Refresh & Bagaimana Diperbaiki?

React Router memakai `BrowserRouter` (URL bersih seperti `/artikel/slug` dan `/members`).
Saat user berpindah halaman lewat klik di dalam aplikasi, URL diubah lewat History API tanpa
meminta file ke server. Namun saat user menekan **Refresh (F5)** atau membuka tautan langsung,
browser meminta `/artikel/slug` ke server — dan server statis mencari file fisik
`artikel/slug/index.html` yang tidak ada.

Sebelumnya hanya ada `.htaccess` (khusus Apache) dan `404.html` berupa halaman statis biasa.
Hosting statis seperti Cloudflare Workers, GitHub Pages, Netlify, dan Vercel **mengabaikan `.htaccess`**,
sehingga refresh menampilkan 404.

Solusi yang kini tersedia bekerja di semua hosting tanpa konfigurasi yang saling bertabrakan:

| Hosting | Mekanisme | Berkas |
| --- | --- | --- |
| **Cloudflare Workers / Pages** (produksi) | Permintaan rute non-file dilayani `404.html` → menangkap URL asli & mengalihkan ke `/?/<path>&<query>#<hash>` → bootstrap `index.html` memulihkan URL persis via `history.replaceState` sebelum React dimuat | `404.html` + `index.html` |
| **GitHub Pages** (root & `/BdpSukses/`) | Sama seperti di atas (termasuk deteksi otomatis subfolder repo) | `404.html` + `index.html` |
| **Netlify / Vercel / Render** | Sama seperti di atas, tanpa perlu file konfigurasi khusus platform | `404.html` + `index.html` |
| **Surge.sh** | Fallback SPA native status `200` via salinan `index.html` | `200.html` |
| **Apache / cPanel** | `mod_rewrite` mengarahkan rute non-file ke `index.html` (status `200`), dengan `404.html` sebagai cadangan | `.htaccess` + `404.html` |

Selain itu:
- **Subfolder aman**: bootstrap menyetel `<base href>` dinamis (`/` atau `/BdpSukses/`) dan
  meneruskan `window.__BDP_BASENAME__` ke `<BrowserRouter basename="...">`. Semua aset di
  `index.html` memakai path relatif `./assets/...` dan gambar lokal artikel memakai `assetUrl()`.
- **Query & hash utuh**: parameter seperti `?q=pkl&tab=alur#alur-pelaksanaan-pkl` dipulihkan apa
  adanya, dan halaman detail artikel otomatis menggulir ke heading `#hash` setelah render.
- **Anti-loop**: `404.html` memiliki pengaman `sessionStorage` agar tidak reload terus-menerus jika
  `index.html` tidak sengaja tidak terunggah.
- **URL benar-benar tidak dikenal**: `<Route path="*">` menampilkan halaman 404 bergaya kartun BDP
  (`src/NotFoundPage.jsx`) lengkap dengan tombol *Kembali ke Beranda* dan *Baca Artikel BDP*,
  bukan lagi `<main>` kosong.

### Catatan Deploy

1. **Cloudflare Workers Builds** (hosting produksi saat ini, terhubung ke branch `main`):
   - Cukup merge ke `main`. **Jangan menambahkan `_redirects` berisi `/* /index.html 200`**:
     berbeda dengan Cloudflare Pages, Workers Static Assets mengevaluasi `_redirects`
     *sebelum* pencocokan aset sehingga aturan tersebut ikut mencocokkan `/index.html`
     dan ditolak saat upload dengan error `100324` (*Infinite loop detected*).
   - (Opsional) Jika ingin deep-link langsung dilayani `200 index.html` tanpa lompatan
     redirect `404.html`, aktifkan `assets.not_found_handling = "single-page-application"`
     pada konfigurasi Worker di dashboard Cloudflare. Mekanisme `404.html` di repo ini
     sudah berfungsi baik pada mode SPA maupun mode `404-page` bawaan.
2. **GitHub Pages**: aktifkan di *Settings → Pages → Deploy from a branch* (`main` / `(root)`).
   Nama repo terdeteksi otomatis dari `git remote get-url origin` dan ditulis ke
   `<meta name="bdp-repo">` oleh `scripts/sync-spa.mjs`.
3. **Subfolder kustom di luar `*.github.io`**: tambahkan
   `<meta name="bdp-base" content="/nama-subfolder/">` tepat di atas komentar
   `<!-- spa-bootstrap:start -->` pada `index.html` dan di `<head>` `404.html` (atau set di
   `scripts/sync-spa.mjs` lalu jalankan `node scripts/build.mjs`).
4. **Apache/cPanel**: pastikan `mod_rewrite` aktif dan direktori situs mengizinkan override
   (`AllowOverride All` atau minimal `FileInfo`). Jika dipasang di subfolder Apache tanpa rewrite,
   `ErrorDocument`/`404.html` tetap memulihkan rute lewat mekanisme redirect di atas.

Dokumentasi modul Artikel: [`src/artikel/README.md`](src/artikel/README.md).

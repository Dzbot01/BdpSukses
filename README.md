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

# Smoke test terhadap runtime Cloudflare Workers asli (workerd via wrangler dev)
node scripts/smoke-worker.mjs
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

> **Akar masalah khusus Cloudflare Workers (produksi):**
> Berbeda dengan Cloudflare Pages / GitHub Pages, **Workers Static Assets memakai
> `not_found_handling: "none"` secara default**. Artinya, saat path tidak cocok dengan file
> fisik, Workers langsung membalas `404 Not Found` kosong dari edge — **`404.html` pun tidak
> pernah disajikan** kecuali mode fallback diaktifkan secara eksplisit di `wrangler.jsonc`.
> Oleh karena itu repositori ini menyertakan `wrangler.jsonc` dengan
> `assets.not_found_handling = "single-page-application"` agar semua rute non-file langsung
> dilayani `index.html` dengan status **200 OK**, serta `.assetsignore` agar `.git/`, `src/`,
> dan `scripts/` tidak ikut terunggah sebagai aset publik.

Solusi yang kini tersedia bekerja di semua hosting tanpa konfigurasi yang saling bertabrakan:

| Hosting | Mekanisme | Berkas |
| --- | --- | --- |
| **Cloudflare Workers** (produksi) | `not_found_handling: "single-page-application"` menyajikan `index.html` langsung dengan status **200 OK** untuk semua rute non-file (tanpa perlu redirect), sementara file aset asli tetap dilayani apa adanya | `wrangler.jsonc` + `.assetsignore` |
| **Cloudflare Pages / Netlify / Vercel** | Bila tanpa rewrite native, permintaan rute non-file dilayani `404.html` → menangkap URL asli & mengalihkan ke `/?/<path>&<query>#<hash>` → bootstrap `index.html` memulihkan URL persis via `history.replaceState` sebelum React dimuat | `404.html` + `index.html` |
| **GitHub Pages** (root & `/BdpSukses/`) | Pemulihan via `404.html` + bootstrap `index.html` (termasuk deteksi otomatis subfolder repo) | `404.html` + `index.html` |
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
   - Cukup merge ke `main` — `wrangler.jsonc` di root repo otomatis dibaca oleh
     `npx wrangler deploy` (kompatibel juga bila perintah dashboard masih menyertakan `--assets ./`).
   - Field `routes` sengaja tidak ditulis di `wrangler.jsonc` agar custom domain / route yang
     dipasang lewat dashboard tetap dipertahankan oleh Wrangler.
   - **Jangan menambahkan `_redirects` berisi `/* /index.html 200`**: Workers Static Assets
     mengevaluasi `_redirects` *sebelum* pencocokan aset sehingga aturan tersebut ikut
     mencocokkan `/index.html` dan ditolak saat upload dengan error `100324` (*Infinite loop*).
     SPA fallback sudah ditangani secara native oleh `not_found_handling`.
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

# BdpSukses

Website komunitas **SMK Bisnis Daring & Pemasaran (BDP) 2023–2026** — "Building Dreams Together".

Repositori ini berisi hasil build produksi SPA (React 19 + React Router `BrowserRouter`)
beserta skrip pemeliharaan untuk modul **Artikel**, halaman **404 internal**, dan konfigurasi
fallback agar **refresh / deep-link tidak pernah 404** di berbagai hosting statis.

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
# dan sinkronkan index.html, 200.html, 404.html, _redirects.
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
Hosting statis seperti GitHub Pages, Netlify, Cloudflare Pages, dan Vercel **mengabaikan `.htaccess`**,
sehingga refresh menampilkan 404.

Solusi berlapis yang kini tersedia:

| Hosting | Mekanisme | Berkas |
| --- | --- | --- |
| **Cloudflare Workers / Pages, Netlify, Render** | Rewrite native semua rute ke `index.html` dengan status `200` | `_redirects` |
| **Vercel** | Deep-link dilayani `404.html` lalu URL dipulihkan otomatis oleh bootstrap `index.html` (`vercel.json` sengaja tidak disertakan agar tidak konflik dengan `_redirects` saat build Cloudflare) | `404.html` + `index.html` |
| **Surge.sh** | Fallback SPA otomatis via salinan `index.html` | `200.html` |
| **GitHub Pages** (root & `/BdpSukses/`) | `404.html` menangkap URL asli → mengalihkan ke `<base>/?/<path>&<query>#<hash>` → bootstrap di `index.html` memulihkan URL persis dengan `history.replaceState` sebelum React dimuat | `404.html` + inline bootstrap di `index.html` |
| **Apache / cPanel** | `mod_rewrite` mengarahkan rute non-file ke `index.html` | `.htaccess` |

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
   cukup push/merge ke `main` — `_redirects` (`/* /index.html 200`) menangani SPA fallback
   dan `404.html` menjadi cadangan otomatis. **Jangan menambahkan `vercel.json`** ke repo ini
   karena build Cloudflare akan gagal jika `vercel.json` (rewrites) dan `_redirects` ada bersamaan.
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

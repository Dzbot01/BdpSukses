# BdpSukses

Website komunitas **SMK Bisnis Daring & Pemasaran (BDP) 2023–2026** — "Building Dreams Together".

Repositori ini berisi hasil build produksi SPA (React 19 + React Router `BrowserRouter`),
**Cloudflare Worker API** (`worker/index.js`) yang terhubung ke **Supabase** (database CMS,
penyimpanan media, dan **Google OAuth** dengan role `user` / `admin`), **Admin Panel**,
halaman **Artikel** bergaya editorial tanpa kartu, **Tanya AI** yang dapat dikustomisasi,
serta mekanisme fallback universal agar **refresh / deep-link tidak pernah 404**.

## Arsitektur Singkat

```text
Browser (React SPA)
 ├── /assets/*, /* (non-API) ──────────► Cloudflare Static Assets (SPA fallback -> index.html)
 │                                       key Supabase TIDAK PERNAH masuk bundle / HTML klien
 └── /api/* ──(run_worker_first)──────► Cloudflare Worker (worker/index.js)
                                        ├── env.SUPABASE_URL + env.SUPABASE_PUBLISHABLE_KEY (Secrets)
                                        ├── env.SUPABASE_SECRET_KEY (opsional, admin ops)
                                        ├── Cookie httpOnly bdp_at / bdp_rt (refresh otomatis)
                                        └── Supabase Auth (Google PKCE), PostgREST (RLS), Storage
```

- **Role**: `user` (dapat masuk via Google & membaca artikel) dan `admin` (akses `/admin/*`).
  Admin utama **`servindo342@gmail.com`** selalu terkunci sebagai admin aktif (tidak bisa diturunkan
  atau disuspend, termasuk lewat API langsung).
- **Admin Panel** (muncul otomatis di sidebar bila admin masuk):
  1. **Pengaturan** (`/admin/pengaturan`): ubah semua gambar/media di setiap halaman (tercatat judul &
     letaknya dalam **99 slot** katalog di `shared/asset-catalog.json`), ganti lagu latar, dan
     kustomisasi modal/halaman Tanya AI. Perubahan berlaku langsung di seluruh halaman.
  2. **Buat Artikel** (`/admin/artikel`): editor WYSIWYG ala Word (heading, font, warna, daftar,
     tabel, kutipan, gambar/unggah, tautan, kode, pratinjau, Daftar Isi otomatis) + thumbnail & status
     publikasi/revisi.
  3. **Data User** (`/admin/users`): statistik pengguna, pencarian, ubah role `user`/`admin`, dan
     suspend/aktifkan akun (kecuali admin utama).
- **Artikel** (`/artikel`): tampilan editorial profesional **tanpa card** dan **tanpa label/badge di
  atas thumbnail**. Kolom samping berisi **Daftar Isi / Navigasi Artikel** profesional. 4 artikel bawaan
  tetap tampil sebagai fallback offline dan digabung dengan artikel dari Supabase.

---

## Menjalankan Preview Lokal

**Statis saja** (tanpa backend API):

```bash
node scripts/serve.mjs
# Buka http://localhost:4173/
```

Simulasi deploy di subfolder (mis. GitHub Pages project site):

```bash
BASE_PATH=/BdpSukses PORT=4174 node scripts/serve.mjs
# Buka http://localhost:4174/BdpSukses/
```

**Dengan Worker + Supabase lokal** (`workerd` asli via Wrangler):

```bash
cp .dev.vars.example .dev.vars
# Isi SUPABASE_PUBLISHABLE_KEY di .dev.vars (file ini sudah di-gitignore, JANGAN di-commit)
npx -y wrangler@4.171.0 dev --port 8787
# Buka http://127.0.0.1:8787/
```

---

## Setup Produksi: Supabase + Google OAuth + Cloudflare Secrets

### 1. Siapkan Database & Storage di Supabase

Project: **`https://bsfiluespnzvrsdzkipj.supabase.co`**

> **Status project `bsfiluespnzvrsdzkipj` (7 Des 2026):** kedua migrasi di bawah, `supabase/seed.sql`
> (99 slot katalog + 4 artikel + pengaturan musik/AI), serta Auth `uri_allow_list`
> (`https://bdpsukses.*.workers.dev/api/auth/callback` & `http://127.0.0.1:8787/api/auth/callback`)
> **sudah diterapkan dan lolos uji RLS langsung di Postgres**. Langkah 1 hanya perlu diulang bila
> membuat ulang project baru. Custom domain **`https://bdpsukses.my.id`** (dan `www.bdpsukses.my.id`)
> juga sudah terdaftar sebagai Site URL & Redirect URLs di Supabase Auth.

Di **Supabase Dashboard → SQL Editor**, jalankan berurutan:

1. `supabase/migrations/20261206000000_init_bdp_portal.sql` — membuat tabel `profiles`,
   `site_settings`, `asset_catalog`, `asset_overrides`, `articles`, `article_revisions`, fungsi/trigger
   RLS, dan bucket Storage `article-media` (idempoten, aman dijalankan ulang).
2. `supabase/migrations/20261206010000_grants_and_profile_rls_hardening.sql` — memberikan `GRANT`
   DML eksplisit untuk `anon`/`authenticated`/`service_role` (project baru tidak selalu mewariskan
   *default privileges* `SELECT`/`INSERT`/`UPDATE`/`DELETE`), mencabut `TRUNCATE` dari role API,
   serta mengunci RLS profil (anti-eskalasi role, anti *self-unsuspend*, dan pelindung admin utama
   di level database).
3. `supabase/seed.sql` — mengisi 99 slot katalog aset awal + pengaturan default (musik & Tanya AI)
   + 4 artikel bawaan.

Ambil **Publishable key** (`sb_publishable_...`) di **Project Settings → API Keys**. Jangan pernah
menaruh *secret key* di kode klien atau di Git.

### 2. Aktifkan Login Google di Supabase

> **PENTING — Jangan tertukar antara Google Cloud Console & Supabase!**
> Alurnya: Browser → `/api/auth/google` → Supabase → Google → **callback Supabase** → **callback Worker**.
> Google Cloud Console **melarang wildcard (`*`)** dan hanya menerima URL callback Supabase.

| Tempat pengisian | Nama kolom | Nilai yang benar |
| --- | --- | --- |
| **Google Cloud Console** → Credentials → OAuth Client ID | **Authorized JavaScript origins** | `https://bdpsukses.my.id` |
| **Google Cloud Console** → Credentials → OAuth Client ID | **Authorized redirect URIs** *(tanpa `*`)* | `https://bsfiluespnzvrsdzkipj.supabase.co/auth/v1/callback` |
| **Supabase** → Authentication → URL Configuration | **Site URL** *(sudah diset)* | `https://bdpsukses.my.id` |
| **Supabase** → Authentication → URL Configuration | **Redirect URLs** *(sudah diset; wildcard diizinkan di sini)* | `https://bdpsukses.my.id/api/auth/callback`, `https://www.bdpsukses.my.id/api/auth/callback`, `https://bdpsukses.*.workers.dev/api/auth/callback`, `http://127.0.0.1:8787/api/auth/callback` |

Langkah manual yang tersisa:
1. Isi tabel **Google Cloud Console** di atas lalu klik **Save** (perubahan Google dapat memakan 5 menit – beberapa jam).
2. Di **Supabase Dashboard → Authentication → Sign In / Providers → Google**: aktifkan Google,
   masukkan **Client ID** & **Client Secret** dari Google Cloud Console, lalu simpan.
   *(Sign up tetap diizinkan/`disable_signup = false` agar profil user baru otomatis dibuat dengan role `user`.)*

### 3. Set Cloudflare Secrets (di luar Git)

Dari root repositori (login Wrangler sekali dengan `npx wrangler login`):

```bash
npx wrangler secret put SUPABASE_URL
# tempel: https://bsfiluespnzvrsdzkipj.supabase.co

npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
# tempel publishable key (sb_publishable_...)

# Opsional — hanya bila dibutuhkan untuk operasi server tingkat lanjut:
npx wrangler secret put SUPABASE_SECRET_KEY
```

`ADMIN_EMAIL=servindo342@gmail.com` sudah didefinisikan sebagai variabel non-rahasia di `wrangler.jsonc`.
Setelah secret diset, jalankan `npx wrangler deploy` (atau push ke `main` untuk Workers Builds),
lalu masuk lewat tombol **Masuk** di header menggunakan `servindo342@gmail.com`.

---

## Build & Pengujian

```bash
# Sinkronkan katalog aset & seed SQL bila ada perubahan data artikel/katalog
node scripts/extract-asset-catalog.mjs
node scripts/generate-seed-sql.mjs

# Kompilasi src/ (Artikel, Admin Panel, Auth, Tanya AI, NotFoundPage), injeksi PortalProvider
# & mediaInterceptor ke bundle utama, patch BrowserRouter, dan sinkronkan index/200/404.html.
# Build bersifat idempoten (dijalankan berulang menghasilkan byte yang sama).
node scripts/build.mjs

# Pengujian DOM end-to-end (memerlukan jsdom@25)
npm install --no-save jsdom@25
node scripts/test-artikel.mjs     # 23 skenario DOM (artikel, auth modal, admin, live override)
node scripts/test-routing.mjs     # 12 grup routing/SPA root & subfolder + idempotensi build

# Unit/integration test Worker API dengan mock Supabase REST/Auth (tanpa dependensi eksternal)
node scripts/test-worker.mjs      # 10 skenario (PKCE, CSRF, pre-check Google provider, RLS/role, sanitizer, CRUD, upload)

# Smoke test terhadap runtime Cloudflare Workers asli (workerd via wrangler dev + dry-run)
node scripts/smoke-worker.mjs
```

---

## Mengapa Dulu 404 Saat Refresh & Bagaimana Diperbaiki?

React Router memakai `BrowserRouter` (URL bersih seperti `/artikel/slug`, `/admin/pengaturan`, dan
`/members`). Saat user berpindah halaman lewat klik di dalam aplikasi, URL diubah lewat History API
tanpa meminta file ke server. Namun saat user menekan **Refresh (F5)** atau membuka tautan langsung,
browser meminta path tersebut ke server — dan server statis mencari file fisik yang tidak ada.

> **Catatan khusus Cloudflare Workers (produksi):**
> **Workers Static Assets memakai `not_found_handling: "none"` secara default**, sehingga path tanpa
> file fisik langsung dibalas `404 Not Found` dari edge — `404.html` pun tidak pernah disajikan.
> `wrangler.jsonc` kini menyetel `assets.not_found_handling = "single-page-application"` agar semua
> rute non-file dilayani `index.html` dengan status **200 OK**, sedangkan `run_worker_first: ["/api/*"]`
> memastikan hanya endpoint `/api/*` yang masuk ke `worker/index.js` (path lain langsung dilayani
> dari Static Assets untuk performa maksimal). `.assetsignore` memastikan `.git/`, `src/`, `scripts/`,
> `worker/`, `supabase/`, dan `.dev.vars*` tidak pernah terekspos publik.

| Hosting | Mekanisme | Berkas |
| --- | --- | --- |
| **Cloudflare Workers** (produksi) | `not_found_handling: "single-page-application"` + Worker untuk `/api/*`; file aset asli tetap dilayani apa adanya | `wrangler.jsonc` + `worker/index.js` + `.assetsignore` |
| **Cloudflare Pages / Netlify / Vercel** | Bila tanpa rewrite native, `404.html` menangkap URL asli → `/?/<path>&<query>#<hash>` → bootstrap `index.html` memulihkan URL via `history.replaceState` sebelum React dimuat *(catatan: `/api/*` hanya tersedia di Cloudflare Workers)* | `404.html` + `index.html` |
| **GitHub Pages** (root & `/BdpSukses/`) | Pemulihan via `404.html` + bootstrap `index.html` (deteksi otomatis subfolder repo) | `404.html` + `index.html` |
| **Surge.sh** | Fallback SPA native status `200` via salinan `index.html` | `200.html` |
| **Apache / cPanel** | `mod_rewrite` mengarahkan rute non-file ke `index.html` (status `200`) | `.htaccess` + `404.html` |

Selain itu:
- **Subfolder aman**: bootstrap menyetel `<base href>` dinamis dan meneruskan `window.__BDP_BASENAME__`
  ke `<BrowserRouter basename="...">`. Semua aset memakai path relatif `./assets/...` dan gambar lokal
  memakai `assetUrl()`.
- **Query & hash utuh**: `?q=pkl&tab=alur#alur-pelaksanaan-pkl` dipulihkan apa adanya; halaman detail
  artikel otomatis menggulir ke heading `#hash` setelah render.
- **Anti-loop**: `404.html` memiliki pengaman `sessionStorage` agar tidak reload berulang.
- **URL tak dikenal**: `<Route path="*">` menampilkan halaman 404 BDP (`src/NotFoundPage.jsx`) dengan
  tombol *Kembali ke Beranda* dan *Baca Artikel BDP*.

### Catatan Deploy

1. **Cloudflare Workers Builds** (terhubung ke branch `main`):
   - Merge ke `main` — `wrangler.jsonc` otomatis dibaca oleh `npx wrangler deploy` (tetap kompatibel
     bila perintah dashboard menyertakan `--assets ./`).
   - Field `routes` sengaja tidak ditulis agar custom domain dashboard tetap dipertahankan.
   - **Jangan menambahkan `_redirects` berisi `/* /index.html 200`**: Workers Static Assets
     mengevaluasi `_redirects` *sebelum* pencocokan aset sehingga ikut mencocokkan `/index.html` dan
     ditolak saat upload dengan error `100324` (*Infinite loop*).
2. **GitHub Pages**: aktifkan di *Settings → Pages → Deploy from a branch* (`main` / `(root)`).
3. **Subfolder kustom di luar `*.github.io`**: set `<meta name="bdp-base" content="/nama-subfolder/">`
   di `scripts/sync-spa.mjs` lalu jalankan `node scripts/build.mjs`.
4. **Apache/cPanel**: pastikan `mod_rewrite` aktif dan `AllowOverride All` (minimal `FileInfo`).

Dokumentasi modul Artikel: [`src/artikel/README.md`](src/artikel/README.md).

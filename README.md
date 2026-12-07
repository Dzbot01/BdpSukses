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
 └── /api/* & /sorotan/:id ──(run_worker_first)► Cloudflare Worker (worker/index.js)
                                        (/sorotan/:id menyuntikkan OG share WhatsApp ke index.html)
                                        ├── env.SUPABASE_URL + env.SUPABASE_PUBLISHABLE_KEY (Secrets)
                                        ├── env.SUPABASE_SECRET_KEY (opsional, admin ops)
                                        ├── Cookie httpOnly bdp_at / bdp_rt (refresh otomatis)
                                        └── Supabase Auth (Google PKCE), PostgREST (RLS), Storage
```

- **Role & Izin Kontributor**: `user` (masuk via Google, membaca artikel/sorotan, mengatur profil,
  serta membuat/bergabung ke Room Chat) dan `admin` (akses penuh `/admin/*`). Admin utama
  **`servindo342@gmail.com`** selalu terkunci sebagai admin aktif. Admin dapat memberi 3 izin per user
  di Data User: **izin menulis** (`can_write`), **izin mengedit** (`can_edit`), dan **izin Upload**
  (`can_upload`). User dengan ≥1 izin (`hasAnyPermission`) mendapat akses menu **Kontribusi** & sidebar
  **Kontributor**; `can_write` membuat artikel/Sorotan sendiri, `can_edit` mengedit milik sendiri, dan
  `can_upload` mengunggah media konten ke bucket `user-media` (tanpa izin ini tetap bisa menempel URL https://).
- **Admin Panel** (muncul otomatis di sidebar bila admin masuk):
  1. **Pengaturan** (`/admin/pengaturan`): ubah semua gambar/media di setiap halaman (tercatat judul &
     letaknya dalam **102 slot** katalog di `shared/asset-catalog.json`, termasuk logo SMK Globin,
     favicon, roadmap Challenge Success, serta banner & QRIS Kontribusi), ganti lagu latar, dan
     kustomisasi modal/halaman Tanya AI. Perubahan berlaku langsung di seluruh halaman.
  2. **Buat Artikel** (`/admin/buat-artikel`): editor WYSIWYG ala Word (heading, font, warna, daftar,
     tabel, kutipan, gambar/unggah, tautan, kode, pratinjau, Daftar Isi otomatis) + thumbnail & status
     publikasi/revisi. Kontributor berizin hanya melihat & mengelola artikel miliknya (tanpa toggle Featured).
  3. **Data User** (`/admin/users`): statistik pengguna & kontributor berizin, pencarian, ubah role
     `user`/`admin`, suspend/aktifkan akun (kecuali admin utama), serta toggle 3 izin kontributor.
- **Fitur Komunitas**:
  - **Profil** (`/profil`, `/profil/:id`): banner & foto profil (unggah maks 4 MB), nama, status/headline,
    pekerjaan, bio data, dan hingga 12 tautan tambahan (hanya http/https).
  - **Kontribusi** (`/kontribusi`, khusus admin & user berizin): banner foto modal + catatan developer
    (dapat diubah admin), 2 opsi opini domain — `Ganti Domain pake .com biar profesional` (nominal
    otomatis terkunci **Rp. 3.111**) atau `Mungkin my.id masih Worth it` (nominal bebas) — modal QRIS
    Boosteryuk, status awal `proses` lalu diverifikasi admin menjadi `sukses`, statistik opini & papan donatur.
  - **Room Chat** (`/room-chat`, `/room-chat/:id`): grid kartu room aktif (jumlah anggota/kapasitas &
    indikator gembok privat), buat room publik atau privat dengan **PIN 6 digit** (hash `pgcrypto`),
    histori chat tersimpan selama room aktif dan **dihapus permanen (CASCADE) saat room ditutup**.
  - **Sorotan** (`/sorotan`): feed publik tanpa tombol filter berisi maksimal **1 sorotan per user** —
    admin & user berizin dapat memposting **video (MP4/WebM/YouTube) atau gambar beserta caption**,
    maupun utasan multi-bagian. Setiap kartu memiliki tombol **Bagikan** yang menghasilkan URL
    `/sorotan/:id` (Salin URL, kirim langsung ke WhatsApp, atau *native share* perangkat).
- **Preview URL WhatsApp / Open Graph**:
  - Seluruh halaman memuat meta `og:*` & `twitter:card` default (disinkronkan `scripts/sync-spa.mjs`)
    dengan deskripsi **platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)** serta
    gambar `assets/portal/og-preview.jpg` (1200×630, <100 KB; dibangun ulang via `scripts/generate-og-preview.py`).
  - Untuk `/sorotan/:id`, `run_worker_first` meneruskan request GET ke Worker yang membaca sorotan
    publik dari Supabase lalu menyuntikkan `og:title`, `og:description` (caption), `og:image` (gambar
    sorotan / thumbnail YouTube / fallback `og-preview.jpg`), `og:video`, dan `article:*` ke HTML awal
    (semua nilai di-escape anti-XSS), karena crawler WhatsApp tidak menjalankan JavaScript React.
    Di browser, `/sorotan/:id` menampilkan fokus 1 sorotan dengan tombol **← Lihat Semua Sorotan**.
- **Artikel** (`/artikel`): tampilan editorial profesional **tanpa card** dan **tanpa label/badge di
  atas thumbnail**. Kolom samping berisi **Daftar Isi / Navigasi Artikel** profesional. 4 artikel bawaan
  tetap tampil sebagai fallback offline dan digabung dengan artikel dari Supabase.
- **Penyesuaian UI**: logo header & favicon memakai logo SMK Globin Bogor; judul teks **BDP 2023-2026**
  berada di header sidemenu (menggantikan "Navigator"), sedangkan header atas menampilkan logo saja;
  header atas datar tanpa kartu di `scrollY = 0` (ikon otomatis terang di atas `/kata-kita` yang tanpa
  animasi background) lalu berubah menjadi kartu putih transparan (*backdrop blur*) saat di-scroll;
  **sidemenu berada di luar `<header>`** dengan `top:0; bottom:0; height:auto` sehingga panel **selalu
  tersambung penuh sampai tepi bawah layar** — jarak ekstra hanya diberikan di bawah menu terakhir
  (`padding-bottom` pada `<ul>`); di **desktop (≥1024px) sidemenu selalu terbuka berwarna putih** dengan
  header/konten/footer bergeser 18rem di kanannya; urutan menu bawah: Artikel, Sorotan, Room Chat, More,
  About, About Dev; logout selalu kembali ke Dashboard (`/`); dua tombol lama di Hero Home diganti satu
  tombol profesional **Jelajahi** menuju `/sorotan`; `/challenge-success` memakai gambar roadmap jalan
  berliku transparan tanpa kartu.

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

> **Status project `bsfiluespnzvrsdzkipj` (7 Des 2026):** seluruh migrasi awal, migrasi komunitas
> (`20261207020000`–`20261207020200`), seed (katalog kini **102 slot** + 4 artikel + pengaturan musik/AI),
> serta Auth `uri_allow_list` **sudah diterapkan di database live** dan seluruh assertion komunitas di
> `supabase/tests/verify_community_rls.sql` **lulus 100% di Postgres live**. Langkah 1 hanya perlu
> diulang bila membuat ulang project baru. Custom domain **`https://bdpsukses.my.id`** (dan
> `www.bdpsukses.my.id`) sudah terdaftar sebagai Site URL & Redirect URLs di Supabase Auth.

Di **Supabase Dashboard → SQL Editor**, jalankan berurutan:

1. `supabase/migrations/20261206000000_init_bdp_portal.sql` — membuat tabel `profiles`,
   `site_settings`, `asset_catalog`, `asset_overrides`, `articles`, `article_revisions`, fungsi/trigger
   RLS, dan bucket Storage `article-media` (idempoten, aman dijalankan ulang).
2. `supabase/migrations/20261206010000_grants_and_profile_rls_hardening.sql` — memberikan `GRANT`
   DML eksplisit untuk `anon`/`authenticated`/`service_role` (project baru tidak selalu mewariskan
   *default privileges* `SELECT`/`INSERT`/`UPDATE`/`DELETE`), mencabut `TRUNCATE` dari role API,
   serta mengunci RLS profil (anti-eskalasi role, anti *self-unsuspend*, dan pelindung admin utama
   di level database).
3. `supabase/migrations/20261207020000_community_profiles_permissions.sql` — kolom profil komunitas &
   3 izin kontributor, view `public_profiles`, tabel + RLS `contributions`, `chat_rooms`,
   `chat_room_secrets`, `room_members`, `chat_messages`, `highlights`, RPC chat (`create/join/leave/close`
   dengan hash PIN `pgcrypto`), penegakan kepemilikan artikel kontributor, serta bucket `user-media`.
4. `supabase/migrations/20261207020100_fix_chat_room_pgcrypto_search_path.sql` — memastikan RPC chat
   `SECURITY DEFINER` memakai `search_path = public, extensions` untuk fungsi `crypt`/`gen_salt`.
5. `supabase/migrations/20261207020200_contribution_stats.sql` — view `contribution_stats` publik
   (jumlah `proses`/`sukses`, suara `.com` vs `myid`, total dana terverifikasi) & penyederhanaan trigger.
6. `supabase/seed.sql` — mengisi 102 slot katalog aset awal + pengaturan default (musik & Tanya AI)
   + 4 artikel bawaan.
7. *(Opsional, verifikasi keamanan)* `supabase/tests/verify_community_rls.sql` — uji RLS & RPC komunitas
   langsung di SQL Editor (anti-eskalasi izin, paksa Rp 3.111, PIN salah, room penuh, 1 sorotan/user,
   anti self-confirm kontribusi, dan CASCADE hapus histori chat; membersihkan data uji di akhir).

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
node scripts/test-artikel.mjs     # 36 skenario DOM (artikel, auth, admin, komunitas, CTA Jelajahi, share Sorotan)
node scripts/test-routing.mjs     # 12 grup (23 rute) SPA root & subfolder + OG + idempotensi build

# Unit/integration test Worker API dengan mock Supabase REST/Auth (tanpa dependensi eksternal)
node scripts/test-worker.mjs      # 17 skenario (PKCE, CSRF, izin/role, komunitas, upload, OG /sorotan/:id anti-XSS)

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
> rute non-file dilayani `index.html` dengan status **200 OK**, sedangkan
> `run_worker_first: ["/api/*", "/sorotan/*"]` memastikan endpoint `/api/*` dan URL bagikan
> `/sorotan/:id` masuk ke `worker/index.js` (`/sorotan/:id` disuntik meta OG lalu tetap mengembalikan
> `index.html` SPA), sementara path lain langsung dilayani dari Static Assets untuk performa maksimal.
> `.assetsignore` memastikan `.git/`, `src/`, `scripts/`, `shared/`, `worker/`, `supabase/`, dan
> `.dev.vars*` tidak pernah terekspos publik.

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

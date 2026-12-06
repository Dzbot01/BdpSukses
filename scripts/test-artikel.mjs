#!/usr/bin/env node
/**
 * Uji regresi DOM end-to-end untuk fitur Artikel editorial, Auth (role User/Admin),
 * Admin Panel (Pengaturan, Buat Artikel, Data User), kustomisasi Tanya AI, serta
 * override aset & musik live — dijalankan terhadap bundle produksi asli.
 *
 * Prasyarat: jalankan `node scripts/build.mjs` terlebih dahulu, dan sediakan jsdom (`npm install --no-save jsdom@25`).
 * Jalankan: node scripts/test-artikel.mjs
 */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

async function loadJsdom() {
  try {
    return await import('jsdom');
  } catch {
    const fallback = process.env.BDP_JSDOM_PATH || '/tmp/bdp-artikel-test/node_modules/jsdom';
    try {
      createRequire(import.meta.url)(fallback);
      return await import(pathToFileURL(join(fallback, 'lib', 'api.js')).href);
    } catch {
      console.error('[test-artikel] Paket "jsdom" belum terpasang. Jalankan: npm install --no-save jsdom@25');
      process.exit(2);
    }
  }
}

const { JSDOM, VirtualConsole } = await loadJsdom();
const html = readFileSync(`${ROOT}/index.html`, 'utf8');
const bundle = readFileSync(`${ROOT}/assets/index-B_CSv1h9.js`, 'utf8');
const catalog = JSON.parse(readFileSync(`${ROOT}/shared/asset-catalog.json`, 'utf8'));
const errors = [];
function recordError(msg) {
  if (errors.length < 10) errors.push(String(msg).slice(0, 800));
}
const results = [];
const pass = (name) => {
  const line = `✓ ${name}`;
  results.push(line);
  if (process.env.BDP_TEST_VERBOSE === '1') console.log(line);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ADMIN_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'servindo342@gmail.com',
  name: 'Servindo Admin',
  avatar: '',
  role: 'admin',
  status: 'active',
  isPrimaryAdmin: true,
};
const NORMAL_USER = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'siswa@gmail.com',
  name: 'Siswa BDP',
  avatar: '',
  role: 'user',
  status: 'active',
};

async function waitFor(fn, label = 'kondisi DOM', timeout = 3000) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeout) {
    if (errors.length) throw new Error(`Runtime error saat menunggu ${label}:\n${errors.join('\n---\n')}`);
    try { return fn(); } catch (e) { lastErr = e; }
    await sleep(25);
  }
  if (errors.length) throw new Error(`Runtime error (${label}):\n${errors.join('\n---\n')}`);
  throw new Error(`Timeout menunggu ${label}: ${lastErr?.message || ''}`);
}

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}

function createApp(pathname, { user = null, configOverrides = {}, mockApi } = {}) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => {
    // jsdom tidak mengimplementasikan scrollIntoView / navigation pada <a target=_blank>
    if (/Not implemented: (navigation|window\.scrollTo|HTMLElement\.prototype\.scrollIntoView)/.test(err.message)) return;
    recordError(`[jsdomError @ ${pathname}] ${err.stack || err.message}`);
  });
  virtualConsole.on('error', (...args) => {
    const msg = args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' ');
    if (!/Auto-play prevented/.test(msg)) recordError(`[console.error @ ${pathname}] ${msg}`);
  });

  const dom = new JSDOM(html, {
    url: `http://localhost:${process.env.PORT || 4173}${pathname}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.matchMedia = (media) => ({
        matches: false, media, onchange: null,
        addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
        dispatchEvent() { return false; },
      });
      window.scrollTo = () => {};
      window.HTMLElement.prototype.scrollIntoView = () => {};
      window.HTMLCanvasElement.prototype.getContext = () => null;
      window.HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.HTMLMediaElement.prototype.pause = () => {};
      window.HTMLMediaElement.prototype.load = () => {};
      window.confirm = () => true;
      window.prompt = () => null;

      const baseConfig = { configured: Boolean(user || Object.keys(configOverrides).length), ...configOverrides };
      window.fetch = async (input) => {
        const url = String(typeof input === 'string' ? input : input.url);
        const u = new URL(url, 'http://localhost:4173');
        if (mockApi) {
          const custom = await mockApi(u);
          if (custom) return custom;
        }
        if (u.pathname === '/api/config') return jsonResponse(baseConfig);
        if (u.pathname === '/api/auth/me') return jsonResponse({ user });
        if (u.pathname === '/api/articles') {
          if (u.searchParams.get('all') === '1' && user?.role !== 'admin') return jsonResponse({ error: 'Akses khusus admin.' }, 403);
          return jsonResponse({ configured: baseConfig.configured, items: [] });
        }
        if (u.pathname.startsWith('/api/articles/')) return jsonResponse({ configured: true, item: null });
        if (u.pathname === '/api/admin/catalog') {
          if (user?.role !== 'admin') return jsonResponse({ error: 'Akses khusus admin.' }, 403);
          return jsonResponse({
            items: catalog.items.map((i) => ({ ...i, url: configOverrides.assets?.[i.slotKey]?.url || i.defaultUrl, overridden: Boolean(configOverrides.assets?.[i.slotKey]) })),
            total: catalog.items.length,
          });
        }
        if (u.pathname === '/api/admin/users') {
          return jsonResponse({
            items: [
              { ...ADMIN_USER, full_name: 'Servindo Admin', avatar_url: '', last_sign_in_at: '2026-12-06T08:00:00Z', articleCount: 2 },
              { id: NORMAL_USER.id, email: NORMAL_USER.email, full_name: 'Siswa BDP', avatar_url: '', role: 'user', status: 'active', last_sign_in_at: '2026-12-05T08:00:00Z', articleCount: 0, isPrimaryAdmin: false },
            ],
            total: 2, page: 1, perPage: 15,
            stats: { totalUsers: 2, totalAdmins: 1, activeLast7Days: 2 },
          });
        }
        return jsonResponse({ error: `Unmocked ${u.pathname}` }, 404);
      };
      window.addEventListener('error', (e) => recordError(`[window.onerror @ ${pathname}] ${e.message}`));
      window.addEventListener('unhandledrejection', (e) => recordError(`[unhandledrejection @ ${pathname}] ${e.reason?.stack || e.reason}`));
    },
  });
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    dom.window.eval(match[1]);
  }
  dom.window.eval(bundle);
  return dom;
}

function click(window, el) {
  assert.ok(el, 'Elemen yang diklik harus ada');
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
}

function setInput(window, el, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
}

try {
  // =========================================================================
  // A. Header Masuk + Modal Login Google + Artikel Editorial (guest)
  // =========================================================================
  {
    const dom = createApp('/');
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Building Dreams Together')), 'Home render');

    await waitFor(() => assert.ok(doc.querySelector('.bdp-header-login-btn')), 'tombol Masuk tampil');
    const loginBtn = doc.querySelector('.bdp-header-login-btn');
    assert.equal(loginBtn?.textContent.trim(), 'Masuk');
    click(window, loginBtn);
    await waitFor(() => assert.ok(doc.querySelector('.bdp-auth-modal')), 'modal login muncul');
    assert.ok(doc.querySelector('.bdp-auth-google-btn')?.textContent.includes('Lanjutkan dengan Google'));
    assert.ok(doc.querySelector('.bdp-auth-roles')?.textContent.includes('Admin'));
    doc.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await waitFor(() => assert.ok(!doc.querySelector('.bdp-auth-modal')), 'modal tertutup via Escape');
    pass('Teks "Masuk" di header membuka modal login Google (penjelasan role User/Admin) & Escape menutupnya');

    // Mode edit & menu Admin Panel tidak tampil untuk tamu
    assert.ok(!(doc.querySelector('.bdp-sidebar-section-label')));

    const artikelNav = [...doc.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/artikel');
    click(window, artikelNav);
    await waitFor(() => assert.equal(doc.querySelector('main h1')?.textContent, 'Artikel BDP'), 'judul Artikel BDP');
    await waitFor(() => assert.equal(doc.title, 'Artikel | Artikel BDP 2023-2026'), 'document.title Artikel');

    const editorial = doc.querySelector('.bdp-ed-list-page');
    assert.ok(editorial, 'Namespace editorial .bdp-ed aktif');
    assert.equal(editorial.querySelectorAll('.cartoon-card').length, 0, 'Tidak boleh ada cartoon-card di halaman artikel');
    assert.equal(editorial.querySelectorAll('.bdp-artikel-card').length, 0, 'Komponen card lama sudah dihapus');
    assert.equal(editorial.querySelectorAll('.bdp-ed-thumb .bdp-artikel-badge, .bdp-ed-thumb .bdp-ed-badge, .bdp-ed-thumb .bdp-artikel-card-badges').length, 0, 'Tidak ada label/badge di dalam thumbnail');
    assert.equal(doc.querySelectorAll('article[data-article-slug]').length, 4);
    assert.equal(doc.querySelectorAll('.bdp-ed-featured[data-article-slug]').length, 1);
    assert.ok(doc.querySelector('.bdp-ed-index h2')?.textContent.includes('Daftar Isi'));
    assert.equal(doc.querySelectorAll('.bdp-ed-index-articles > li').length, 4);
    pass('Daftar artikel editorial: 0 card kartun, 0 label di thumbnail, 1 sorotan + 3 baris & sidebar Daftar Isi 4 artikel');

    // Filter kategori
    const filterBtn = [...doc.querySelectorAll('.bdp-ed-topic-btn')].find((b) => b.textContent.includes('PKL & Kurikulum SMK'));
    click(window, filterBtn);
    await waitFor(() => assert.equal(doc.querySelectorAll('article[data-article-slug]').length, 2), 'filter kategori');
    assert.equal(filterBtn.getAttribute('aria-pressed'), 'true');
    pass('Filter topik "PKL & Kurikulum SMK" menampilkan 2 artikel');

    // Pencarian
    click(window, [...doc.querySelectorAll('.bdp-ed-topic-btn')].find((b) => b.textContent.startsWith('Semua')));
    await waitFor(() => assert.equal(doc.querySelectorAll('article[data-article-slug]').length, 4), 'reset topik');
    const searchInput = doc.getElementById('artikel-search-input');
    setInput(window, searchInput, 'Toserba');
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-ed-index-articles > li').length, 1), 'pencarian Toserba');
    pass('Pencarian "Toserba" memfilter daftar & Daftar Isi ke 1 artikel PT Toserba Yogya');

    // Empty state & reset
    setInput(window, searchInput, 'xyz-tidak-ada');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-ed-empty')), 'empty state');
    click(window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('Tampilkan Semua Artikel')));
    await waitFor(() => assert.equal(doc.querySelectorAll('article[data-article-slug]').length, 4), 'reset pencarian');
    pass('Empty state pencarian & reset berfungsi');

    // Detail artikel Yogya
    click(window, doc.querySelector('a[href="/artikel/mengenal-pt-toserba-yogya-tempat-pkl-pemasaran"]'));
    await waitFor(() => assert.ok(doc.querySelector('h1.bdp-ed-detail-title')?.textContent.includes('Toserba Yogya')), 'detail Yogya');
    assert.ok(!(doc.querySelector('.bdp-ed-detail-page .cartoon-card')), 'Detail artikel tanpa cartoon-card');
    assert.equal(doc.querySelector('.bdp-ed-hero-figure img')?.getAttribute('src'), '/assets/artikel/yogya-cimanggu-avenue.jpg');
    assert.ok(doc.querySelector('.bdp-ed-hero-figure a[href*="adv.kompas.id"]'));
    assert.equal(doc.querySelectorAll('.bdp-ed-toc-col .bdp-ed-toc li').length, 6, '5 heading + Sumber & Referensi di Daftar Isi');
    assert.equal(doc.querySelectorAll('.bdp-ed-timeline-item').length, 4);
    assert.equal(doc.querySelectorAll('.bdp-ed-table-wrap tbody tr').length, 5);
    assert.equal(doc.querySelectorAll('.bdp-ed-sources a').length, 4);
    assert.equal(doc.querySelectorAll('.bdp-ed-related-item').length, 3);
    assert.ok(!(doc.querySelector('a[href^="/admin/buat-artikel/"]')), 'Tombol Edit disembunyikan dari non-admin');
    pass('Detail Toserba Yogya: tanpa kartu, Daftar Isi 6 bagian, timeline, tabel divisi, 4 sumber & 3 artikel terkait');

    // Fallback gambar rusak
    const inlineImg = doc.querySelector('.bdp-ed-figure img');
    const thumbEl = inlineImg.closest('.bdp-ed-thumb');
    inlineImg.dispatchEvent(new window.Event('error'));
    await waitFor(() => assert.equal(thumbEl.dataset.status, 'error'), 'fallback gambar');
    pass('Fallback gambar bekerja saat sumber gambar gagal dimuat');

    // Salin tautan
    doc.execCommand = () => true;
    const shareBtn = [...doc.querySelectorAll('.bdp-ed-action-btn')].find((b) => b.textContent.includes('Salin Tautan'));
    click(window, shareBtn);
    await waitFor(() => assert.ok(shareBtn.textContent.includes('Tautan Disalin')), 'salin tautan');
    pass('Tombol "Salin Tautan" memberi umpan balik berhasil');

    // Kembali ke Home
    click(window, doc.querySelector('header a[href="/"]'));
    await waitFor(() => assert.equal(doc.title, 'BDP 2023-2026 Community || The End Version'), 'title kembali asli');
    pass('Kembali ke Home memulihkan document.title asli');
    dom.window.close();
  }

  // =========================================================================
  // B. Deep-link artikel bawaan lainnya
  // =========================================================================
  {
    const dom = createApp('/artikel/apa-itu-pkl-dan-alur-pelaksanaannya');
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes('Apa Itu PKL?')), 'artikel PKL');
    assert.equal(doc.querySelectorAll('.bdp-ed-step').length, 7);
    pass('Deep-link artikel PKL menampilkan pengertian, tujuan & 7 tahap alur pelaksanaan');
    dom.window.close();
  }

  for (const [slug, expected] of [
    ['pelayanan-prima-kunci-sukses-ritel-dan-pkl', 'Pelayanan Prima'],
    ['mengenal-ujikom-smk-bisnis-daring-pemasaran', 'Uji Kompetensi Keahlian'],
  ]) {
    const dom = createApp(`/artikel/${slug}`);
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes(expected)), slug);
    assert.ok(doc.querySelectorAll('.bdp-ed-figure img').length >= 1);
    pass(`Deep-link /artikel/${slug} tampil lengkap dengan gambar dokumentasi`);
    dom.window.close();
  }

  {
    const dom = createApp('/artikel/artikel-yang-tidak-ada');
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Artikel tidak ditemukan')), '404 artikel');
    assert.ok(doc.querySelector('.bdp-ed-empty a[href="/artikel"]'));
    pass('Slug tidak dikenal menampilkan state "Artikel tidak ditemukan" tanpa crash');
    dom.window.close();
  }

  // =========================================================================
  // C. Gerbang Admin: Tamu vs User biasa vs Admin
  // =========================================================================
  {
    const dom = createApp('/admin/pengaturan', { user: null });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Masuk sebagai Admin')), 'gerbang tamu');
    assert.ok(!(doc.querySelector('.bdp-asset-list')));
    pass('Tamu yang membuka /admin/pengaturan diarahkan ke layar "Masuk sebagai Admin"');
    dom.window.close();
  }

  {
    const dom = createApp('/admin/users', { user: NORMAL_USER });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Akses Khusus Admin')), 'gerbang user biasa');
    assert.ok(doc.querySelector('.bdp-header-user-trigger')?.textContent.includes('User'));
    assert.ok(!(doc.querySelector('.bdp-sidebar-section-label')), 'Menu Admin Panel tidak muncul untuk role user');
    pass('User biasa melihat badge "User", tanpa menu Admin Panel, dan ditolak (403) dari /admin/users');
    dom.window.close();
  }

  {
    const dom = createApp('/admin/pengaturan', { user: ADMIN_USER });
    const doc = dom.window.document;
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-asset-row').length, catalog.items.length), 'katalog aset admin');
    assert.ok(doc.querySelector('.bdp-sidebar-section-label')?.textContent.includes('Admin Panel'));
    for (const p of ['/admin/pengaturan', '/admin/buat-artikel', '/admin/users']) {
      assert.ok(doc.querySelector(`nav a[href="${p}"]`), `Menu sidebar ${p} ada`);
    }
    assert.ok(doc.querySelector('.bdp-header-user-trigger')?.textContent.includes('Admin'));
    pass(`Admin melihat menu Admin Panel (Pengaturan/Buat Artikel/Data User) & katalog lengkap ${catalog.items.length} gambar/media`);

    // Filter halaman Members di katalog aset
    const membersChip = [...doc.querySelectorAll('.bdp-page-chips button')].find((b) => b.textContent.includes('Members'));
    click(dom.window, membersChip);
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-asset-row').length, 41), 'filter aset members');
    assert.ok(doc.querySelector('.bdp-asset-location')?.textContent.includes('Members (/members)'));
    assert.ok(doc.querySelector('.bdp-asset-location')?.textContent.includes('Daftar anggota kelas'));
    pass('Filter halaman Members di Pengaturan menampilkan 41 foto anggota beserta judul & letaknya');
    dom.window.close();
  }

  {
    const dom = createApp('/admin/buat-artikel', { user: ADMIN_USER });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.querySelector('.bdp-word-page[contenteditable]')), 'editor word ter-render');
    assert.ok(doc.querySelectorAll('.bdp-word-ribbon .bdp-wys-btn').length >= 22, '22 tombol aksi pemformatan');
    assert.equal(doc.querySelectorAll('.bdp-word-ribbon select').length, 4, '4 dropdown gaya/font/ukuran/sorotan');
    assert.ok(doc.querySelector('.bdp-word-ribbon input[type="color"]'), 'pemilih warna teks tersedia');
    assert.ok(doc.querySelector('.bdp-word-modes button:last-child')?.textContent.includes('Sumber HTML'));
    const titleInput = doc.querySelector('.bdp-title-input');
    setInput(dom.window, titleInput, 'Strategi Merchandising Ritel Modern');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-slug-input input').value.includes('strategi-merchandising')), 'slug otomatis');
    const page = doc.querySelector('.bdp-word-page');
    page.innerHTML = '<h2>Pengertian Merchandising</h2><p>Merchandising adalah seni menata produk.</p><h3>Tahapan Visual</h3><p>Detail visual display.</p>';
    page.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-editor-toc-list li').length, 2), 'TOC otomatis di editor');
    click(dom.window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('Pratinjau Editorial')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-editor-preview-shell h1')?.textContent.includes('Strategi Merchandising')), 'pratinjau editorial');
    assert.equal(doc.querySelectorAll('.bdp-editor-preview-shell h2').length, 1);
    pass('Buat Artikel: ribbon Word, slug otomatis, Daftar Isi otomatis dari H2/H3 & Pratinjau Editorial berfungsi');
    dom.window.close();
  }

  {
    const dom = createApp('/admin/users', { user: ADMIN_USER });
    const doc = dom.window.document;
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-users-table tbody tr').length, 2), 'tabel user');
    assert.equal(doc.querySelectorAll('.bdp-stat-box').length, 4);
    assert.ok(doc.querySelector('.bdp-users-table')?.textContent.includes('Admin Utama'));
    assert.ok(doc.querySelector('.bdp-users-table')?.textContent.includes('servindo342@gmail.com'));
    const jadikanAdminBtn = [...doc.querySelectorAll('.bdp-row-actions button')].find((b) => b.textContent === 'Jadikan Admin');
    assert.ok(jadikanAdminBtn, 'Tombol ubah role tersedia untuk user biasa');
    pass('Data User menampilkan 4 statistik, tabel user, kunci Admin Utama & aksi ubah role');
    dom.window.close();
  }

  // =========================================================================
  // D. Kustomisasi live: Tanya AI, Override Gambar & Musik
  // =========================================================================
  {
    const dom = createApp('/tanya-ai', {
      user: NORMAL_USER,
      configOverrides: {
        ai_modal: {
          title: 'Asisten Kreatif BDP',
          assistantName: 'Kak BDP AI',
          greeting: 'Halo Sobat BDP! Mau tanya apa hari ini?',
          placeholder: 'Ketik pertanyaanmu di sini…',
          accentColor: '#7c3aed',
          quickPrompts: ['Tips PKL di Yogya'],
        },
      },
    });
    const doc = dom.window.document;
    await waitFor(() => assert.equal(doc.querySelector('.bdp-ai-page-head h1')?.textContent, 'Asisten Kreatif BDP'), 'judul AI kustom');
    assert.equal(doc.querySelector('.bdp-ai-identity h2')?.textContent, 'Kak BDP AI');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-ai-bubble.is-ai')?.textContent.includes('Halo Sobat BDP!')), 'sapaan AI kustom');
    assert.equal(doc.querySelector('.bdp-ai-composer input')?.getAttribute('placeholder'), 'Ketik pertanyaanmu di sini…');
    assert.equal(doc.querySelector('.bdp-ai-quick button')?.textContent, 'Tips PKL di Yogya');
    assert.equal(doc.querySelector('.bdp-ai-page').style.getPropertyValue('--ai-accent'), '#7c3aed');
    pass('Kustomisasi modal AI dari Pengaturan diterapkan live di /tanya-ai (judul, nama, sapaan, warna, placeholder, saran)');
    dom.window.close();
  }

  {
    const dom = createApp('/members', {
      configOverrides: {
        assets: {
          'global.header-logo': { url: 'https://cdn.example.com/logo-baru.png' },
          'members.dimas': { url: 'https://cdn.example.com/dimas-baru.jpg' },
        },
        music: { title: 'Lagu Baru', url: 'https://cdn.example.com/lagu-baru.mp3' },
      },
    });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Our Family')), 'members render');
    await waitFor(() => {
      const headerLogo = doc.querySelector('header img[alt="BDP Logo"]');
      assert.equal(headerLogo?.getAttribute('src'), 'https://cdn.example.com/logo-baru.png');
    }, 'logo header diganti live');
    const dimasImg = [...doc.querySelectorAll('img')].find((img) => (img.getAttribute('data-bdp-orig-src') || '').includes('d4e3e186-c0a6-426b-af71-dcc4775ce197'));
    assert.equal(dimasImg?.getAttribute('src'), 'https://cdn.example.com/dimas-baru.jpg', 'Foto Dimas diganti live');
    await waitFor(() => assert.ok(doc.querySelector('audio')?.getAttribute('src')?.includes('lagu-baru.mp3')), 'Audio memakai lagu dari pengaturan');
    await sleep(1150);
    assert.ok(doc.querySelector('audio')?.getAttribute('src')?.includes('lagu-baru.mp3'), 'Lagu tidak direset setelah >1 detik');
    pass('Interceptor aset mengganti logo header & foto anggota live; lagu dari Pengaturan aktif tanpa reset interval');
    dom.window.close();
  }

  // =========================================================================
  // E. Regresi halaman lama
  // =========================================================================
  for (const [route, expected] of [['/about', 'Bisnis Daring & Pemasaran'], ['/ujikom-2026', 'Ujikom 2026']]) {
    const dom = createApp(route);
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes(expected)), `regresi ${route}`);
    pass(`Regresi: halaman ${route} tetap berfungsi normal`);
    dom.window.close();
  }

  console.log(results.join('\n'));
  console.log(`\nSemua ${results.length} pengujian lulus tanpa error runtime.`);
  process.exit(0);
} catch (err) {
  console.error(results.join('\n'));
  console.error('\nGAGAL:', err.stack || err);
  if (errors.length) console.error('\nCaptured errors:\n' + errors.join('\n---\n'));
  process.exit(1);
}

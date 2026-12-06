#!/usr/bin/env node
/**
 * Uji regresi DOM end-to-end untuk fitur Artikel (menjalankan bundle produksi asli).
 *
 * Prasyarat: jalankan `node scripts/build.mjs` terlebih dahulu, dan
 * sediakan jsdom (`npm install --no-save jsdom@25`).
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
      console.error(
        '[test-artikel] Paket "jsdom" belum terpasang. Jalankan: npm install --no-save jsdom@25',
      );
      process.exit(2);
    }
  }
}

const { JSDOM, VirtualConsole } = await loadJsdom();
const html = readFileSync(`${ROOT}/index.html`, 'utf8');
const bundle = readFileSync(`${ROOT}/assets/index-B_CSv1h9.js`, 'utf8');
const errors = [];
const results = [];
const pass = (name) => results.push(`✓ ${name}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, label = 'kondisi DOM', timeout = 2500) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeout) {
    if (errors.length) {
      throw new Error(`Runtime error saat menunggu ${label}:\n${errors.join('\n---\n')}`);
    }
    try { return fn(); } catch (e) { lastErr = e; }
    await sleep(25);
  }
  if (errors.length) {
    throw new Error(`Runtime error (${label}):\n${errors.join('\n---\n')}`);
  }
  throw new Error(`Timeout menunggu ${label}: ${lastErr?.message || ''}`);
}

function createApp(pathname) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => {
    errors.push(`[jsdomError @ ${pathname}] ${err.stack || err.message}`);
  });
  virtualConsole.on('error', (...args) => {
    const msg = args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' ');
    if (!/Auto-play prevented/.test(msg)) errors.push(`[console.error @ ${pathname}] ${msg}`);
  });

  const dom = new JSDOM(html, {
    url: `http://localhost:${process.env.PORT || 4173}${pathname}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.IntersectionObserver = class {
        observe() {} unobserve() {} disconnect() {} takeRecords() { return []; }
      };
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.matchMedia = (media) => ({
        matches: false, media, onchange: null,
        addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
        dispatchEvent() { return false; },
      });
      window.scrollTo = () => {};
      window.HTMLCanvasElement.prototype.getContext = () => null;
      window.HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.HTMLMediaElement.prototype.pause = () => {};
      window.HTMLMediaElement.prototype.load = () => {};
      window.addEventListener('error', (e) => errors.push(`[window.onerror @ ${pathname}] ${e.message}`));
      window.addEventListener('unhandledrejection', (e) =>
        errors.push(`[unhandledrejection @ ${pathname}] ${e.reason?.stack || e.reason}`));
    },
  });
  // Jalankan skrip inline di <head> (bootstrap SPA) sebelum mengeksekusi bundle,
  // meniru urutan eksekusi browser sungguhan (jsdom tidak menjalankan type="module").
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
  // Gunakan native setter agar React controlled input membaca perubahan value.
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
}

try {
  // 1. Home -> sidebar -> klik Artikel
  {
    const dom = createApp('/');
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Building Dreams Together')), 'Home render');

    const artikelNav = [...doc.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/artikel');
    assert.ok(artikelNav, 'Menu Artikel ada di sidebar');
    assert.equal(artikelNav.textContent.trim(), 'Artikel');
    assert.equal(artikelNav.querySelectorAll('svg path').length, 4, 'Ikon SVG Artikel ter-render lengkap');
    pass('Menu "Artikel" + ikon SVG tampil di sidebar dan Home tetap normal');

    click(window, artikelNav);
    await waitFor(() => assert.equal(doc.querySelector('main h1')?.textContent, 'Artikel BDP'), 'judul Artikel BDP');
    assert.equal(window.location.pathname, '/artikel');
    await waitFor(() => assert.equal(doc.title, 'Artikel | Artikel BDP 2023-2026'), 'document.title Artikel');

    const activeLinks = [...doc.querySelectorAll('nav a[aria-current="page"]')];
    assert.equal(activeLinks.length, 1);
    assert.equal(activeLinks[0].getAttribute('href'), '/artikel');
    assert.ok(activeLinks[0].className.includes('bdp-nav-link-active'));
    pass('Klik menu Artikel membuka /artikel, memperbarui title & menandai menu aktif');

    assert.equal(doc.querySelectorAll('.bdp-artikel-card').length, 4);
    assert.equal(doc.querySelectorAll('.bdp-artikel-card.is-featured').length, 1);
    assert.ok(doc.body.textContent.includes('Menampilkan 4 dari 4 artikel'));
    pass('Daftar artikel: 1 kartu utama (Yogya) + 3 kartu grid (total 4)');

    // Filter kategori
    const filterBtn = [...doc.querySelectorAll('.bdp-artikel-filter-btn')].find((b) => b.textContent === 'PKL & Kurikulum SMK');
    click(window, filterBtn);
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-artikel-card').length, 2), 'filter kategori');
    assert.equal(filterBtn.getAttribute('aria-pressed'), 'true');
    pass('Filter kategori "PKL & Kurikulum SMK" menampilkan 2 artikel');

    // Pencarian
    click(window, [...doc.querySelectorAll('.bdp-artikel-filter-btn')].find((b) => b.textContent === 'Semua'));
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-artikel-card').length, 4), 'reset kategori');
    const searchInput = doc.getElementById('artikel-search-input');
    setInput(window, searchInput, 'Toserba');
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-artikel-card').length, 1), 'pencarian Toserba');
    pass('Pencarian "Toserba" memfilter ke 1 artikel PT Toserba Yogya');

    // Empty state & reset
    setInput(window, searchInput, 'xyz-tidak-ada');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-artikel-empty')), 'empty state');
    click(window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('Tampilkan Semua Artikel')));
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-artikel-card').length, 4), 'reset pencarian');
    pass('Empty state pencarian & tombol "Tampilkan Semua Artikel" berfungsi');

    // Buka artikel Yogya
    click(window, doc.querySelector('a[href="/artikel/mengenal-pt-toserba-yogya-tempat-pkl-pemasaran"]'));
    await waitFor(() => assert.ok(doc.querySelector('h1.bdp-artikel-detail-title')?.textContent.includes('Toserba Yogya')), 'detail Yogya');
    assert.equal(window.location.pathname, '/artikel/mengenal-pt-toserba-yogya-tempat-pkl-pemasaran');
    assert.equal(doc.querySelector('.bdp-artikel-hero-figure img')?.getAttribute('src'), '/assets/artikel/yogya-cimanggu-avenue.jpg');
    assert.ok(doc.querySelector('.bdp-artikel-hero-figure a[href*="adv.kompas.id"]'));
    assert.equal(doc.querySelectorAll('.bdp-artikel-toc a').length, 5);
    assert.equal(doc.querySelectorAll('.bdp-artikel-timeline-item').length, 4);
    assert.equal(doc.querySelectorAll('.bdp-artikel-table tbody tr').length, 5);
    assert.equal(doc.querySelectorAll('.bdp-artikel-sources a').length, 4);
    assert.equal(doc.querySelectorAll('.bdp-artikel-related .bdp-artikel-card').length, 2);
    assert.equal(doc.querySelector('nav a[href="/artikel"]').getAttribute('aria-current'), 'page');
    pass('Detail Toserba Yogya: foto lokal asli, kredit Kompas, daftar isi, timeline 1948–kini, tabel divisi, 4 sumber & 2 artikel terkait');

    // Fallback gambar rusak (CDN existing mati)
    const inlineImg = doc.querySelector('.bdp-artikel-figure img');
    const thumbEl = inlineImg.closest('.bdp-artikel-thumb');
    inlineImg.dispatchEvent(new window.Event('error'));
    await waitFor(() => assert.equal(thumbEl.dataset.status, 'error'), 'fallback gambar');
    pass('Fallback gambar bermerek bekerja saat sumber gambar gagal dimuat');

    // Salin tautan
    doc.execCommand = () => true;
    const shareBtn = doc.querySelector('.bdp-artikel-share-btn');
    click(window, shareBtn);
    await waitFor(() => assert.ok(shareBtn.textContent.includes('Tautan Disalin')), 'salin tautan');
    pass('Tombol "Salin Tautan" memberi umpan balik berhasil');

    // Klik artikel terkait
    const relatedLink = doc.querySelector('.bdp-artikel-related a[href^="/artikel/"]');
    const relatedHref = relatedLink.getAttribute('href');
    click(window, relatedLink);
    await waitFor(() => assert.equal(window.location.pathname, relatedHref), 'navigasi artikel terkait');
    await waitFor(() => assert.ok(doc.querySelector('h1.bdp-artikel-detail-title')), 'judul artikel terkait');
    pass('Navigasi ke artikel terkait berjalan mulus');

    // Kembali ke Home
    click(window, doc.querySelector('header a[href="/"]'));
    await waitFor(() => assert.equal(doc.title, 'BDP 2023-2026 Community || The End Version'), 'title kembali asli');
    pass('Kembali ke Home memulihkan document.title asli');
    dom.window.close();
  }

  // 2. Deep-link ke artikel PKL
  {
    const dom = createApp('/artikel/apa-itu-pkl-dan-alur-pelaksanaannya');
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes('Apa Itu PKL?')), 'artikel PKL');
    assert.equal(doc.querySelectorAll('.bdp-artikel-step').length, 7);
    assert.ok(doc.body.textContent.includes('Tahap 7'));
    pass('Deep-link artikel PKL menampilkan pengertian, tujuan & 7 tahap alur pelaksanaan');
    dom.window.close();
  }

  // 3. Deep-link artikel Pelayanan Prima & Ujikom
  for (const [slug, expected] of [
    ['pelayanan-prima-kunci-sukses-ritel-dan-pkl', 'Pelayanan Prima'],
    ['mengenal-ujikom-smk-bisnis-daring-pemasaran', 'Uji Kompetensi Keahlian'],
  ]) {
    const dom = createApp(`/artikel/${slug}`);
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes(expected)), slug);
    assert.ok(doc.querySelectorAll('.bdp-artikel-figure img').length >= 1);
    pass(`Deep-link /artikel/${slug} tampil lengkap dengan gambar existing`);
    dom.window.close();
  }

  // 4. Slug tidak ditemukan
  {
    const dom = createApp('/artikel/artikel-yang-tidak-ada');
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Artikel tidak ditemukan')), '404 artikel');
    assert.ok(doc.querySelector('.bdp-artikel-empty a[href="/artikel"]'));
    pass('Slug tidak dikenal menampilkan state "Artikel tidak ditemukan" tanpa crash');
    dom.window.close();
  }

  // 5. Regresi halaman lama
  for (const [route, expected] of [['/members', 'Our Family'], ['/tanya-ai', 'Tanya AI'], ['/about', 'Bisnis Daring & Pemasaran']]) {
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

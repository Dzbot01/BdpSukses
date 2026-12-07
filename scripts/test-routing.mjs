#!/usr/bin/env node
/**
 * Uji E2E perbaikan 404 saat refresh / deep-link React Router.
 *
 * Mensimulasikan tiga skenario hosting nyata:
 *   1. Hosting dengan SPA rewrite native (Netlify / Vercel / Apache / Cloudflare Pages).
 *   2. Hosting statis yang mengembalikan 404.html pada deep-link (GitHub Pages, root domain).
 *   3. GitHub Pages project site di subfolder (https://dzbot01.github.io/BdpSukses/...).
 *
 * Prasyarat: `node scripts/build.mjs` dan jsdom@25.
 * Jalankan: node scripts/test-routing.mjs
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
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
      console.error('[test-routing] Paket "jsdom" belum terpasang. Jalankan: npm install --no-save jsdom@25');
      process.exit(2);
    }
  }
}

const { JSDOM, VirtualConsole } = await loadJsdom();
const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');
const notFoundHtml = readFileSync(join(ROOT, '404.html'), 'utf8');
const bundle = readFileSync(join(ROOT, 'assets', 'index-B_CSv1h9.js'), 'utf8');

const results = [];
const pass = (name) => results.push(`✓ ${name}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function hashFile(rel) {
  return createHash('sha256').update(readFileSync(join(ROOT, rel))).digest('hex');
}

function extractInlineScripts(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
}

/**
 * Stub konteks WebGL2 no-op untuk jsdom (yang tidak memiliki GPU).
 * Konstanta diberi ID unik agar Three.js & OGL dapat menginisialisasi renderer,
 * sementara jumlah uniform/atribut aktif = 0 agar tidak mencari variabel shader fiktif.
 */
function createWebGLStub(canvas) {
  const constMap = Object.create(null);
  const reverseMap = Object.create(null);
  let nextConst = 1000;
  const getConst = (name) => {
    if (!(name in constMap)) {
      constMap[name] = nextConst;
      reverseMap[nextConst] = name;
      nextConst += 1;
    }
    return constMap[name];
  };
  const target = {
    canvas,
    drawingBufferWidth: 800,
    drawingBufferHeight: 600,
    getContextAttributes: () => ({
      alpha: true, depth: true, stencil: false, antialias: false,
      premultipliedAlpha: true, preserveDrawingBuffer: false,
    }),
    isContextLost: () => false,
    getExtension: () => null,
    getSupportedExtensions: () => [],
    getParameter: (p) => {
      const name = reverseMap[p] || '';
      if (name === 'VERSION') return 'WebGL 2.0 (jsdom)';
      if (name === 'SHADING_LANGUAGE_VERSION') return 'WebGL GLSL ES 3.00';
      if (name === 'RENDERER' || name === 'UNMASKED_RENDERER_WEBGL') return 'jsdom';
      if (name === 'VENDOR' || name === 'UNMASKED_VENDOR_WEBGL') return 'jsdom';
      if (name.includes('RANGE')) return new Float32Array([1, 1024]);
      if (name.includes('BITS')) return 8;
      if (name.includes('MAX_')) return 16;
      return 0;
    },
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    getShaderParameter: (_s, p) => reverseMap[p] === 'COMPILE_STATUS',
    getProgramParameter: (_s, p) => reverseMap[p] === 'LINK_STATUS',
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getError: () => 0,
    checkFramebufferStatus: () => getConst('FRAMEBUFFER_COMPLETE'),
    getUniformLocation: () => ({}),
    getAttribLocation: () => 0,
    createBuffer: () => ({}), createTexture: () => ({}), createProgram: () => ({}),
    createShader: () => ({}), createFramebuffer: () => ({}), createRenderbuffer: () => ({}),
    createVertexArray: () => ({}), createQuery: () => ({}), createSampler: () => ({}),
    createTransformFeedback: () => ({}),
    getInternalformatParameter: () => new Int32Array([4]),
    getBufferParameter: () => 0,
    isEnabled: () => false,
  };
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (typeof prop === 'string' && /^[A-Z][A-Z0-9_]*$/.test(prop)) return getConst(prop);
      return () => {};
    },
    set(t, prop, v) { t[prop] = v; return true; },
  });
}

function setupBrowserStubs(window, errors, label) {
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
  window.__scrolledIntoView = [];
  window.HTMLElement.prototype.scrollIntoView = function () {
    window.__scrolledIntoView.push(this.id || this.tagName);
  };
  window.HTMLCanvasElement.prototype.getContext = function (type) {
    if (String(type).startsWith('webgl') || type === 'experimental-webgl') return createWebGLStub(this);
    return null;
  };
  window.WebGL2RenderingContext = window.WebGL2RenderingContext || function () {};
  window.WebGLRenderingContext = window.WebGLRenderingContext || function () {};
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.HTMLMediaElement.prototype.pause = () => {};
  window.HTMLMediaElement.prototype.load = () => {};
  window.addEventListener('error', (e) => errors.push(`[window.onerror @ ${label}] ${e.message}`));
  window.addEventListener('unhandledrejection', (e) =>
    errors.push(`[unhandledrejection @ ${label}] ${e.reason?.stack || e.reason}`));
}

async function waitFor(fn, errors, label = 'kondisi DOM', timeout = 3000) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeout) {
    if (errors.length) throw new Error(`Runtime error (${label}):\n${errors.join('\n---\n')}`);
    try { return fn(); } catch (e) { lastErr = e; }
    await sleep(25);
  }
  if (errors.length) throw new Error(`Runtime error (${label}):\n${errors.join('\n---\n')}`);
  throw new Error(`Timeout menunggu ${label}: ${lastErr?.message || ''}`);
}

/**
 * Server statis tiruan dalam proses:
 *  - spaRewrite=true  -> rute tanpa file fisik di-rewrite 200 ke index.html (Netlify/Vercel/Apache).
 *  - spaRewrite=false -> rute tanpa file fisik mengembalikan status 404 + isi 404.html (GitHub Pages).
 */
function createStaticHost({ basePath = '', spaRewrite = true } = {}) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (basePath) {
      if (pathname === basePath) {
        res.writeHead(301, { Location: `${basePath}/${url.search}` });
        res.end();
        return;
      }
      if (!pathname.startsWith(`${basePath}/`)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Outside project base');
        return;
      }
      pathname = pathname.slice(basePath.length) || '/';
    }

    const rel = pathname.replace(/^\/+/, '');
    let filePath = resolve(ROOT, rel);
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }

    if (pathname === '/' || pathname.endsWith('/')) {
      filePath = join(filePath, 'index.html');
    }

    if (!existsSync(filePath)) {
      const ext = extname(pathname);
      if (ext && ext !== '.html') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Asset Not Found');
        return;
      }
      if (spaRewrite) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(indexHtml);
      } else {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(notFoundHtml);
      }
      return;
    }

    const type = extname(filePath) === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(readFileSync(filePath));
  });

  return new Promise((resolveServer) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolveServer({
        origin: `http://127.0.0.1:${port}`,
        async fetchStatus(url) {
          const r = await fetch(url, { redirect: 'manual' });
          return { status: r.status, text: await r.text(), location: r.headers.get('location') };
        },
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

/**
 * Eksekusi 404.html persis seperti browser, tetapi merekam window.location.replace(target)
 * karena jsdom sengaja tidak mengimplementasikan navigasi penuh.
 */
function runNotFoundRedirect(fullUrl, sessionSeed = null) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => errors.push(err.stack || err.message));
  virtualConsole.on('error', (...args) => errors.push(args.join(' ')));

  const dom = new JSDOM(notFoundHtml, {
    url: fullUrl,
    runScripts: 'outside-only',
    virtualConsole,
    beforeParse(window) {
      setupBrowserStubs(window, errors, fullUrl);
      if (sessionSeed) {
        window.sessionStorage.setItem('__bdp_404_guard__', JSON.stringify(sessionSeed));
      }
    },
  });

  const { window } = dom;
  const redirects = [];
  const realLoc = window.location;
  const fakeLocation = {
    get href() { return realLoc.href; },
    get origin() { return realLoc.origin; },
    get protocol() { return realLoc.protocol; },
    get host() { return realLoc.host; },
    get hostname() { return realLoc.hostname; },
    get pathname() { return realLoc.pathname; },
    get search() { return realLoc.search; },
    get hash() { return realLoc.hash; },
    replace(target) { redirects.push(new URL(target, realLoc.origin).href); },
  };
  const windowProxy = new Proxy(window, {
    get(target, prop, receiver) {
      if (prop === 'location') return fakeLocation;
      // Gunakan target sebagai receiver agar getter Web IDL jsdom (sessionStorage, dll.) valid.
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  window.__testWindowProxy = windowProxy;

  for (const code of extractInlineScripts(notFoundHtml)) {
    window.eval(`(function(window, location){${code}\n})(window.__testWindowProxy, window.__testWindowProxy.location);`);
  }

  const guardRaw = window.sessionStorage.getItem('__bdp_404_guard__');
  const guard = guardRaw ? JSON.parse(guardRaw) : null;
  if (errors.length) throw new Error(`Error di 404.html (${fullUrl}): ${errors.join('\n')}`);
  dom.window.close();
  return { redirects, guard };
}

/**
 * Muat index.html pada URL tertentu, jalankan bootstrap inline + bundle produksi,
 * dan verifikasi semua URL aset hasil resolusi <base> benar-benar ada (HTTP 200).
 */
async function bootSpa(fullUrl, host, html = indexHtml) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => errors.push(`[jsdomError @ ${fullUrl}] ${err.stack || err.message}`));
  virtualConsole.on('error', (...args) => {
    const msg = args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' ');
    if (!/Auto-play prevented/.test(msg)) errors.push(`[console.error @ ${fullUrl}] ${msg}`);
  });

  const dom = new JSDOM(html, {
    url: fullUrl,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      setupBrowserStubs(window, errors, fullUrl);
    },
  });

  const { window } = dom;
  for (const code of extractInlineScripts(html)) {
    window.eval(code);
  }

  const doc = window.document;
  const assetUrls = [
    ...[...doc.querySelectorAll('script[src]')].map((el) => el.src),
    ...[...doc.querySelectorAll('link[rel="stylesheet"]')].map((el) => el.href),
    ...[...doc.querySelectorAll('link[rel="icon"]')].map((el) => el.href),
  ].filter((href) => href.startsWith(new URL(fullUrl).origin));

  for (const assetUrl of assetUrls) {
    const assetPath = new URL(assetUrl).pathname;
    const checkUrl = host ? `${host.origin}${assetPath}` : assetUrl;
    const res = host
      ? await host.fetchStatus(checkUrl)
      : { status: existsSync(join(ROOT, assetPath.replace(/^\/BdpSukses/, ''))) ? 200 : 404 };
    assert.equal(res.status, 200, `Aset harus ditemukan (200): ${assetUrl}`);
  }

  window.eval(bundle);
  return { dom, window, doc, errors, assetUrls };
}

/**
 * Simulasi user me-refresh / membuka deep-link langsung di browser:
 * bila server membalas 404.html -> ikuti redirect -> muat index.html -> render React.
 */
async function openLikeBrowser(origin, path, host, { isProjectHost = false } = {}) {
  const fullUrl = `${origin}${path}`;
  const checkUrl = `${host.origin}${path}`;
  const first = await host.fetchStatus(checkUrl);

  if (first.status === 200) {
    const app = await bootSpa(fullUrl, isProjectHost ? null : host, indexHtml);
    return { ...app, via404: false, initialStatus: 200 };
  }

  assert.equal(first.status, 404, `Status awal tak terduga untuk ${path}`);
  assert.ok(first.text.includes('spa-404') || first.text.includes('Mengarahkan kembali'), 'Harus menyajikan 404.html');
  const { redirects } = runNotFoundRedirect(fullUrl);
  assert.equal(redirects.length, 1, `404.html harus mengalihkan 1x untuk ${path}`);

  const redirectUrl = new URL(redirects[0]);
  const second = await host.fetchStatus(`${host.origin}${redirectUrl.pathname}${redirectUrl.search}`);
  assert.equal(second.status, 200, `URL hasil redirect harus menyajikan index.html (200): ${redirects[0]}`);

  const app = await bootSpa(redirects[0], isProjectHost ? null : host, indexHtml);
  return { ...app, via404: true, initialStatus: 404, redirectUrl: redirects[0] };
}

function click(window, el) {
  assert.ok(el, 'Elemen yang diklik harus ada');
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
}

const ALL_ROUTES = [
  ['/', 'Building Dreams Together'],
  ['/members', 'Our Family'],
  ['/guru-produktif', 'Guru'],
  ['/about', 'Bisnis Daring & Pemasaran'],
  ['/history-walas', ''],
  ['/kata-kita', 'Kata'],
  ['/about-dev', ''],
  ['/memo', ''],
  ['/challenge-success', ''],
  ['/tanya-ai', 'Tanya AI'],
  ['/more', ''],
  ['/globin-resto', ''],
  ['/ujikom-2026', ''],
  ['/artikel', 'Artikel BDP'],
  ['/artikel/mengenal-pt-toserba-yogya-tempat-pkl-pemasaran', 'Toserba Yogya'],
  ['/artikel/apa-itu-pkl-dan-alur-pelaksanaannya', 'Apa Itu PKL?'],
  ['/artikel/pelayanan-prima-kunci-sukses-ritel-dan-pkl', 'Pelayanan Prima'],
  ['/artikel/mengenal-ujikom-smk-bisnis-daring-pemasaran', 'Uji Kompetensi Keahlian'],
  ['/profil', 'Masuk untuk Melanjutkan'],
  ['/kontribusi', 'Masuk untuk Melanjutkan'],
  ['/room-chat', 'Room Chat'],
  ['/sorotan', 'Sorotan'],
  ['/sorotan/33333333-3333-4333-8333-333333333333', 'Sorotan'],
];

const hosts = [];

try {
  // =====================================================================
  // SKENARIO 1: Hosting dengan rewrite native di root domain (Netlify/Vercel/Apache)
  // =====================================================================
  const rewriteHost = await createStaticHost({ spaRewrite: true });
  hosts.push(rewriteHost);

  for (const [route, expectedText] of ALL_ROUTES) {
    const { dom, doc, errors } = await openLikeBrowser(rewriteHost.origin, route, rewriteHost);
    await waitFor(() => {
      assert.ok(doc.querySelector('main')?.textContent.trim().length > 20, `main tidak boleh kosong di ${route}`);
      if (expectedText) assert.ok(doc.body.textContent.includes(expectedText), `menunggu teks "${expectedText}" di ${route}`);
    }, errors, `refresh ${route}`);
    assert.equal(doc.querySelector('base')?.getAttribute('href'), '/');
    assert.equal(dom.window.__BDP_BASENAME__, '/');
    assert.equal(doc.querySelector('.bdp-notfound'), null, `${route} tidak boleh tampil 404`);
    if (route === '/kata-kita') {
      assert.equal(doc.querySelectorAll('main canvas').length, 0, 'Kata Kita tidak boleh lagi merender kanvas animasi background');
      assert.ok(doc.querySelector('header')?.className.includes('is-on-dark'), 'Header di atas /kata-kita memakai mode teks terang');
    }
    if (route === '/challenge-success') {
      const roadmap = doc.querySelector('main img.bdp-roadmap-image');
      assert.ok(roadmap, 'Challenge Success menampilkan gambar roadmap');
      assert.equal(roadmap.getAttribute('src'), '/assets/portal/challenge-roadmap.webp');
      assert.ok(existsSync(join(ROOT, 'assets/portal/challenge-roadmap.webp')), 'File roadmap lokal harus ada');
      assert.equal(doc.querySelectorAll('main .min-w-\\[800px\\]').length, 0, 'Container min-w-[800px] lama harus hilang');
    }
    dom.window.close();
  }
  pass(`Refresh langsung ke-${ALL_ROUTES.length} rute (home, 13 halaman lama, /artikel, 4 artikel, /profil, /kontribusi, /room-chat, /sorotan & /sorotan/:id) di hosting rewrite: semuanya tampil & aset 200`);

  // Rute tak dikenal -> halaman 404 internal React Router + tombol kembali berfungsi.
  {
    const { dom, window, doc, errors } = await openLikeBrowser(
      rewriteHost.origin,
      '/rute-yang-benar-benar-tidak-ada/sub?dari=tes',
      rewriteHost,
    );
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes('Oops! Halaman tidak ditemukan')), errors, 'NotFoundPage root');
    await waitFor(() => assert.ok(doc.title.startsWith('404')), errors, 'title 404');
    assert.ok(doc.querySelector('header.bdp-site-header') && doc.querySelector('.bdp-sidemenu nav'), 'Header & sidemenu tetap tampil di halaman 404');
    assert.ok(!doc.querySelector('header .bdp-sidemenu'), 'Sidemenu berada di luar <header> (tidak terpotong backdrop-filter kartu header)');
    assert.ok(doc.querySelector('footer') || doc.body.textContent.includes('BDP'), 'Layout utama tetap utuh di halaman 404');

    const homeBtn = [...doc.querySelectorAll('main a')].find((a) => a.textContent.includes('Kembali ke Beranda'));
    click(window, homeBtn);
    await waitFor(() => assert.ok(doc.body.textContent.includes('Building Dreams Together')), errors, 'klik kembali ke beranda dari 404');
    assert.equal(window.location.pathname, '/');
    assert.equal(window.location.search, '');
    dom.window.close();
    pass('URL tidak dikenal di-rewrite menampilkan <Route path="*"> (bukan <main> kosong) & tombol "Kembali ke Beranda" berfungsi');
  }

  // Guard: /BdpSukses/... pada domain root NON-github.io tidak boleh dianggap subfolder base.
  {
    const { dom, doc, errors } = await openLikeBrowser(rewriteHost.origin, '/BdpSukses/artikel', rewriteHost);
    await waitFor(() => assert.ok(doc.querySelector('.bdp-notfound')), errors, 'false-positive guard');
    assert.equal(doc.querySelector('base')?.getAttribute('href'), '/');
    dom.window.close();
    pass('Anti false-positive: /BdpSukses/... di domain root biasa tetap memakai base "/"');
  }

  // =====================================================================
  // SKENARIO 2: Hosting statis tanpa rewrite (mengembalikan 404.html) di root domain
  // =====================================================================
  const staticRootHost = await createStaticHost({ spaRewrite: false });
  hosts.push(staticRootHost);

  {
    const deepPath = '/artikel/apa-itu-pkl-dan-alur-pelaksanaannya?q=pkl&tab=alur&tag=a%26b#alur-pelaksanaan-pkl';
    const { dom, window, doc, errors, via404 } = await openLikeBrowser(staticRootHost.origin, deepPath, staticRootHost);
    assert.equal(via404, true);
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes('Apa Itu PKL?')), errors, 'artikel PKL via 404');
    assert.equal(doc.querySelectorAll('.bdp-ed-step').length, 7);
    assert.equal(window.location.pathname + window.location.search + window.location.hash, deepPath, 'pathname + query (&) + hash harus pulih persis');
    await waitFor(() => assert.ok(window.__scrolledIntoView.includes('alur-pelaksanaan-pkl')), errors, 'scroll ke #anchor setelah refresh');
    dom.window.close();
    pass('Refresh deep-link artikel via 404.html memulihkan path, multi-query (&), %26, dan #anchor lalu merender artikel');
  }

  for (const [route, expectedText] of [
    ['/members', 'Our Family'],
    ['/artikel/', 'Artikel BDP'],
    ['/halaman-yang-hilang', 'Oops! Halaman tidak ditemukan'],
  ]) {
    const { dom, window, doc, errors, via404 } = await openLikeBrowser(staticRootHost.origin, route, staticRootHost);
    assert.equal(via404, true);
    await waitFor(() => assert.ok(doc.body.textContent.includes(expectedText)), errors, `via404 ${route}`);
    assert.equal(window.location.pathname, route, `trailing slash / path harus utuh: ${route}`);
    dom.window.close();
  }
  pass('Refresh /members, /artikel/ (trailing slash), dan rute 404 tak dikenal via 404.html di root domain berhasil');

  // =====================================================================
  // SKENARIO 3: GitHub Pages project site di subfolder /BdpSukses/
  // =====================================================================
  const ghOrigin = 'https://dzbot01.github.io';
  const ghHost = await createStaticHost({ basePath: '/BdpSukses', spaRewrite: false });
  hosts.push(ghHost);

  // 3a. Root project site (/BdpSukses/) disajikan 200 oleh GitHub Pages.
  {
    const { dom, window, doc, errors } = await openLikeBrowser(ghOrigin, '/BdpSukses/', ghHost, { isProjectHost: true });
    await waitFor(() => assert.ok(doc.body.textContent.includes('Building Dreams Together')), errors, 'Home /BdpSukses/');
    assert.equal(doc.querySelector('base')?.getAttribute('href'), '/BdpSukses/');
    assert.equal(window.__BDP_BASENAME__, '/BdpSukses');
    const artikelLink = [...doc.querySelectorAll('nav a')].find((a) => a.textContent.trim() === 'Artikel');
    assert.equal(artikelLink?.getAttribute('href'), '/BdpSukses/artikel', '<Link> harus otomatis menyertakan basename');
    assert.equal(doc.querySelector('nav a[href="/BdpSukses/sorotan"]')?.textContent.trim(), 'Sorotan', 'Link Sorotan ber-prefix subfolder');
    assert.equal(doc.querySelector('nav a[href="/BdpSukses/room-chat"]')?.textContent.trim(), 'Room Chat', 'Link Room Chat ber-prefix subfolder');
    const ctaSub = doc.querySelector('main a.bdp-home-explore-cta');
    assert.equal(ctaSub?.getAttribute('href'), '/BdpSukses/sorotan', 'CTA Jelajahi di subfolder mengarah ke /BdpSukses/sorotan');
    dom.window.close();
    pass('Subfolder /BdpSukses/: <base> & BrowserRouter basename aktif, <Link> sidebar otomatis ber-prefix /BdpSukses');
  }

  // 3b. Refresh deep-link artikel Yogya di subfolder via 404.html.
  {
    const deepPath = '/BdpSukses/artikel/mengenal-pt-toserba-yogya-tempat-pkl-pemasaran?utm=refresh&x=1&y=2#profil-singkat';
    const { dom, window, doc, errors, via404 } = await openLikeBrowser(ghOrigin, deepPath, ghHost, { isProjectHost: true });
    assert.equal(via404, true);
    await waitFor(() => assert.ok(doc.querySelector('h1.bdp-ed-detail-title')?.textContent.includes('Toserba Yogya')), errors, 'Yogya di subfolder');
    assert.equal(window.location.pathname + window.location.search + window.location.hash, deepPath);
    const heroImg = doc.querySelector('.bdp-ed-hero-figure img');
    assert.equal(heroImg.getAttribute('src'), '/BdpSukses/assets/artikel/yogya-cimanggu-avenue.jpg');
    assert.equal(heroImg.src, 'https://dzbot01.github.io/BdpSukses/assets/artikel/yogya-cimanggu-avenue.jpg');
    assert.ok(existsSync(join(ROOT, 'assets/artikel/yogya-cimanggu-avenue.jpg')));

    // Navigasi internal setelah refresh tetap di dalam subfolder.
    const artikelLink = [...doc.querySelectorAll('nav a')].find((a) => a.textContent.trim() === 'Artikel');
    click(window, artikelLink);
    await waitFor(() => assert.equal(doc.querySelector('main h1')?.textContent, 'Artikel BDP'), errors, 'sidebar Artikel di subfolder');
    assert.equal(window.location.pathname, '/BdpSukses/artikel');
    dom.window.close();
    pass('Refresh /BdpSukses/artikel/:slug?query#hash via 404: URL pulih, foto lokal & aset mengarah ke /BdpSukses/, navigasi sidebar tetap di subfolder');
  }

  // 3c. Halaman lama & rute 404 tak dikenal di subfolder.
  {
    const members = await openLikeBrowser(ghOrigin, '/BdpSukses/members', ghHost, { isProjectHost: true });
    await waitFor(() => assert.ok(members.doc.body.textContent.includes('Our Family')), members.errors, 'members subfolder');
    members.dom.window.close();

    const roomChat = await openLikeBrowser(ghOrigin, '/BdpSukses/room-chat', ghHost, { isProjectHost: true });
    await waitFor(() => assert.ok(roomChat.doc.querySelector('main h1')?.textContent.includes('Room Chat')), roomChat.errors, 'room-chat subfolder');
    assert.equal(roomChat.window.location.pathname, '/BdpSukses/room-chat');
    assert.equal(roomChat.window.__BDP_BASENAME__, '/BdpSukses');
    roomChat.dom.window.close();

    const missing = await openLikeBrowser(ghOrigin, '/BdpSukses/rute-ngawur', ghHost, { isProjectHost: true });
    await waitFor(() => assert.ok(missing.doc.querySelector('.bdp-notfound')), missing.errors, '404 subfolder');
    assert.equal(missing.window.location.pathname, '/BdpSukses/rute-ngawur');
    const homeBtn = [...missing.doc.querySelectorAll('main a')].find((a) => a.textContent.includes('Kembali ke Beranda'));
    assert.ok(['/BdpSukses', '/BdpSukses/'].includes(homeBtn.getAttribute('href')));
    click(missing.window, homeBtn);
    await waitFor(() => assert.ok(missing.doc.body.textContent.includes('Building Dreams Together')), missing.errors, 'Home dari 404 subfolder');
    // React Router menormalkan <Link to="/"> di bawah basename menjadi "/BdpSukses".
    assert.ok(['/BdpSukses', '/BdpSukses/'].includes(missing.window.location.pathname));
    missing.dom.window.close();

    // Akses langsung /BdpSukses (tanpa trailing slash) juga harus cocok ke Home.
    const noSlash = await bootSpa(`${ghOrigin}/BdpSukses`, null, indexHtml);
    await waitFor(() => assert.ok(noSlash.doc.body.textContent.includes('Building Dreams Together')), noSlash.errors, 'Home /BdpSukses tanpa slash');
    assert.equal(noSlash.doc.querySelector('.bdp-notfound'), null);
    noSlash.dom.window.close();
    pass('Refresh /BdpSukses/members & URL tak dikenal di subfolder: pulih benar, tombol Beranda kembali ke /BdpSukses/ (bukan / domain luar)');
  }

  // 3d. Hosting subfolder dengan rewrite native (200 langsung tanpa 404.html) di github.io.
  const ghRewriteHost = await createStaticHost({ basePath: '/BdpSukses', spaRewrite: true });
  hosts.push(ghRewriteHost);
  {
    const { dom, doc, errors, via404 } = await openLikeBrowser(
      ghOrigin,
      '/BdpSukses/artikel/pelayanan-prima-kunci-sukses-ritel-dan-pkl',
      ghRewriteHost,
      { isProjectHost: true },
    );
    assert.equal(via404, false);
    await waitFor(() => assert.ok(doc.querySelector('main h1')?.textContent.includes('Pelayanan Prima')), errors, 'rewrite subfolder github.io');
    assert.equal(doc.querySelector('base')?.getAttribute('href'), '/BdpSukses/');
    dom.window.close();
    pass('Subfolder dengan rewrite native (200 langsung) juga terdeteksi benar tanpa perlu redirect 404');
  }

  // =====================================================================
  // SKENARIO 4: Keamanan redirect 404 (akses langsung /404.html & anti-loop)
  // =====================================================================
  {
    const direct = runNotFoundRedirect(`${staticRootHost.origin}/404.html`);
    assert.equal(direct.redirects[0], `${staticRootHost.origin}/?/`);
    const app = await bootSpa(direct.redirects[0], staticRootHost, indexHtml);
    await waitFor(() => assert.ok(app.doc.body.textContent.includes('Building Dreams Together')), app.errors, 'akses langsung /404.html -> Home');
    assert.equal(app.window.location.pathname, '/');
    app.dom.window.close();

    const target = `${staticRootHost.origin}/?/artikel`;
    const seed = { target: '/?/artikel', count: 2, time: Date.now() };
    const guarded = runNotFoundRedirect(`${staticRootHost.origin}/artikel`, seed);
    assert.equal(guarded.redirects.length, 0, 'Redirect ke-3 dalam 5 detik harus dihentikan (anti-loop)');
    assert.equal(guarded.guard.count, 2, 'Counter tidak ditambah saat guard aktif');
    pass('Akses langsung /404.html diarahkan aman ke Home & pengaman anti-loop menghentikan reload berulang');
  }

  // =====================================================================
  // SKENARIO 5: Berkas konfigurasi hosting & idempotensi build
  // =====================================================================
  {
    assert.equal(readFileSync(join(ROOT, '200.html'), 'utf8'), indexHtml, '200.html harus identik dengan index.html');
    assert.equal(
      existsSync(join(ROOT, '_redirects')),
      false,
      '_redirects catch-all dilarang: Cloudflare Workers menolak /* /index.html 200 (error 100324 infinite loop)',
    );

    // Tanpa not_found_handling="single-page-application", Workers Static Assets memakai
    // default "none" (404 edge kosong) sehingga 404.html pun tidak pernah disajikan.
    const wranglerRaw = readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8');
    const wrangler = JSON.parse(wranglerRaw.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''));
    assert.equal(wrangler.name, 'bdpsukses');
    assert.equal(wrangler.main, 'worker/index.js');
    assert.equal(wrangler.vars?.ADMIN_EMAIL, 'servindo342@gmail.com');
    assert.equal(wrangler.assets?.directory, './');
    assert.equal(wrangler.assets?.not_found_handling, 'single-page-application');
    assert.equal(wrangler.assets?.binding, 'ASSETS');
    assert.ok(wrangler.assets?.run_worker_first?.includes('/api/*'), '/api/* harus diproses Worker');
    assert.ok(wrangler.assets?.run_worker_first?.includes('/sorotan/*'), '/sorotan/* harus diproses Worker untuk OG share WhatsApp');
    assert.equal(wrangler.routes, undefined, 'routes tidak diset agar custom domain dashboard tetap dipertahankan');
    assert.equal(JSON.stringify(wrangler).includes('sb_publishable_'), false, 'Key Supabase tidak boleh ditulis di wrangler.jsonc');

    const assetsIgnore = readFileSync(join(ROOT, '.assetsignore'), 'utf8');
    for (const blocked of ['/.git/**', '/scripts/**', '/src/**', '/worker/**', '/supabase/**', '/.dev.vars', '/.htaccess']) {
      assert.ok(assetsIgnore.includes(blocked), `.assetsignore harus memuat ${blocked}`);
    }
    const gitignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
    assert.ok(gitignore.includes('.dev.vars'), '.gitignore harus mengecualikan .dev.vars');
    assert.ok(indexHtml.includes('./assets/portal.css'), 'index.html memuat portal.css');

    const bundleCode = readFileSync(join(ROOT, 'assets', 'index-B_CSv1h9.js'), 'utf8');
    assert.equal(bundleCode.includes('sb_publishable_'), false, 'Key Supabase tidak boleh masuk bundle browser');
    assert.equal(bundleCode.includes('new Date("May 5, 2026 13:00:00")'), false, 'Interval reset lagu hardcoded harus sudah dihapus');
    assert.ok(bundleCode.includes('window.addEventListener("bdp:music-changed",m)'), 'AudioProvider mendengarkan lagu dinamis');
    assert.ok(bundleCode.includes('mk=()=>A.jsx(__BDP_ARTIKEL__.TanyaAiPage,{})'), 'Tanya AI memakai komponen terkustomisasi');

    const portalCss = readFileSync(join(ROOT, 'assets', 'portal.css'), 'utf8');
    const desktopBlock = portalCss.slice(portalCss.lastIndexOf('@media (min-width: 1024px)'));
    assert.match(desktopBlock, /\.bdp-sidemenu,\s*\.bdp-sidemenu\.is-dark\s*\{[^}]*transform:\s*translateX\(0\) !important;[^}]*background:\s*#ffffff !important;/, 'Sidemenu desktop selalu terbuka & putih');
    assert.match(desktopBlock, /\.bdp-app-shell > main,\s*\.bdp-app-shell > footer\s*\{[^}]*margin-left:\s*18rem;/, 'Konten & footer desktop bergeser 18rem di samping sidemenu');
    assert.match(desktopBlock, /\.bdp-site-header\.bdp-header-top\s*\{[^}]*width:\s*calc\(100% - 18rem\);[^}]*margin-left:\s*18rem;/, 'Header datar desktop sejajar di kanan sidemenu');
    assert.match(desktopBlock, /\.bdp-site-header\.bdp-header-scrolled\s*\{[^}]*width:\s*calc\(100% - 20\.5rem\);[^}]*margin-left:\s*max\(calc\(18rem \+ 1\.25rem\)/, 'Header kartu desktop sejajar di kanan sidemenu');
    const sidemenuBase = portalCss.match(/\.bdp-sidemenu\s*\{[^}]*\}/)?.[0] || '';
    assert.match(sidemenuBase, /top:\s*0 !important;/, 'Panel sidemenu rapat ke tepi atas');
    assert.match(sidemenuBase, /bottom:\s*0 !important;/, 'Panel sidemenu tersambung ke tepi bawah layar');
    assert.match(sidemenuBase, /height:\s*auto !important;/, 'Tinggi sidemenu mengikuti top-bottom (tanpa celah dvh)');
    assert.doesNotMatch(sidemenuBase, /100dvh|100vh|margin-bottom/, 'Panel sidemenu tidak dipisahkan dari bawah layar');
    assert.match(portalCss, /\.bdp-sidemenu-nav > ul\s*\{\s*padding-bottom:\s*clamp\(/, 'Jarak ekstra diberikan di bawah menu terakhir (<ul>), bukan memisahkan panel');

    const html200 = readFileSync(join(ROOT, '200.html'), 'utf8');
    for (const [label, docHtml] of [['index.html', indexHtml], ['200.html', html200]]) {
      assert.equal((docHtml.match(/<!-- bdp-og:start -->/g) || []).length, 1, `${label} punya 1 blok OG`);
      assert.ok(docHtml.includes('Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)'), `${label} deskripsi OG alumni BDP`);
      assert.ok(docHtml.includes('property="og:image" content="https://bdpsukses.my.id/assets/portal/og-preview.jpg"'), `${label} og:image absolut`);
      assert.ok(docHtml.includes('name="twitter:card" content="summary_large_image"'), `${label} twitter card`);
    }
    const ogStat = statSync(join(ROOT, 'assets', 'portal', 'og-preview.jpg'));
    assert.ok(ogStat.size > 10_000 && ogStat.size < 300_000, 'og-preview.jpg berukuran ramah crawler WhatsApp (<300 KB)');

    const htaccess = readFileSync(join(ROOT, '.htaccess'), 'utf8');
    assert.match(htaccess, /RewriteCond %\{REQUEST_FILENAME\} !-f/);
    assert.match(htaccess, /RewriteRule \. index\.html \[L\]/);
    assert.doesNotMatch(indexHtml, /(?:src|href)="\/assets\//, 'index.html tidak boleh memakai path /assets/ absolut');
    pass('Berkas hosting & Worker valid: wrangler.jsonc (SPA + /api/*), tanpa key di klien, .assetsignore, portal.css & lagu dinamis');

    const watched = ['assets/index-B_CSv1h9.js', 'index.html', '200.html', '404.html'];
    const before = Object.fromEntries(watched.map((f) => [f, hashFile(f)]));
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'build.mjs')], { cwd: ROOT, stdio: 'pipe' });
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'build.mjs')], { cwd: ROOT, stdio: 'pipe' });
    for (const f of watched) {
      assert.equal(hashFile(f), before[f], `Build harus idempoten untuk ${f}`);
    }
    pass('Build (node scripts/build.mjs) dijalankan 2x tambahan: bundle & HTML 100% identik (idempoten)');
  }

  console.log(results.join('\n'));
  console.log(`\nSemua ${results.length} grup pengujian routing lulus tanpa error runtime.`);
  await Promise.all(hosts.map((h) => h.close()));
  process.exit(0);
} catch (err) {
  console.error(results.join('\n'));
  console.error('\nGAGAL:', err.stack || err);
  await Promise.allSettled(hosts.map((h) => h.close()));
  process.exit(1);
}

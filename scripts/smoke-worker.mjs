#!/usr/bin/env node
/**
 * Smoke test terhadap runtime Cloudflare Workers asli (workerd via `wrangler dev`).
 *
 * Memverifikasi wrangler.jsonc benar-benar:
 *  1. Melayani index.html dengan HTTP 200 pada refresh deep-link React Router.
 *  2. Melayani aset statis (JS/CSS/gambar/video) dengan status & MIME yang benar.
 *  3. Tidak membocorkan file non-publik yang dikecualikan di .assetsignore
 *     (.git, scripts/, src/, .htaccess, wrangler.jsonc).
 *
 * Jalankan: node scripts/smoke-worker.mjs
 * (Memerlukan akses ke registry.npmjs.org untuk `npx -y wrangler@4.171.0`.)
 */
import { spawn, execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WRANGLER_VERSION = process.env.BDP_WRANGLER_VERSION || '4.171.0';
const PORT = 18700 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stopChild(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch { /* sudah berhenti */ }
  }
}

let child;
try {
  // Validasi konfigurasi & packaging lewat dry-run terlebih dahulu.
  execFileSync(
    'npx',
    ['-y', `wrangler@${WRANGLER_VERSION}`, 'deploy', '--dry-run', '--outdir', '/tmp/bdp-wrangler-smoke'],
    { cwd: ROOT, stdio: 'pipe', timeout: 120_000 },
  );
  console.log('✓ wrangler deploy --dry-run lolos validasi konfigurasi & manifest aset');

  child = spawn(
    'npx',
    ['-y', `wrangler@${WRANGLER_VERSION}`, 'dev', '--ip', '127.0.0.1', '--port', String(PORT)],
    { cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let logs = '';
  child.stdout.on('data', (d) => { logs += d.toString(); });
  child.stderr.on('data', (d) => { logs += d.toString(); });

  const started = Date.now();
  let ready = false;
  while (Date.now() - started < 90_000) {
    if (child.exitCode !== null) break;
    if (/Ready on http:\/\/127\.0\.0\.1/.test(logs)) {
      try {
        const res = await fetch(`${BASE}/`);
        if (res.status === 200) { ready = true; break; }
      } catch { /* server belum siap */ }
    }
    await sleep(400);
  }
  if (!ready) throw new Error(`workerd tidak siap dalam batas waktu.\nLog:\n${logs}`);

  const deepLinks = [
    '/artikel',
    '/artikel/mengenal-pt-toserba-yogya-tempat-pkl-pemasaran?utm=smoke#profil-singkat',
    '/members',
    '/ujikom-2026',
    '/admin/pengaturan',
    '/admin/buat-artikel',
    '/admin/users',
    '/profil',
    '/kontribusi',
    '/room-chat',
    '/sorotan',
    '/rute-tidak-dikenal',
  ];
  for (const path of deepLinks) {
    const res = await fetch(`${BASE}${path}`, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
    const body = await res.text();
    assert.equal(res.status, 200, `Deep-link harus 200 (bukan 404): ${path}`);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.ok(body.includes('spa-bootstrap:start'), `Body harus index.html SPA: ${path}`);
    assert.ok(body.includes('./assets/index-B_CSv1h9.js'));
  }
  console.log(`✓ ${deepLinks.length} deep-link refresh merespons HTTP 200 index.html di runtime workerd asli`);

  // Open Graph / WhatsApp preview: default di / & per-sorotan /sorotan/:id diproses Worker (run_worker_first).
  {
    const homeHtml = await (await fetch(`${BASE}/`, { headers: { 'Sec-Fetch-Mode': 'navigate' } })).text();
    assert.ok(homeHtml.includes('Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)'), 'OG default komunitas alumni di /');
    assert.ok(homeHtml.includes('https://bdpsukses.my.id/assets/portal/og-preview.jpg'), 'og:image default absolut di /');

    const shareRes = await fetch(`${BASE}/sorotan/99999999-0000-4000-8000-000000000009`, {
      headers: { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': 'WhatsApp/2.24' },
    });
    const shareHtml = await shareRes.text();
    assert.equal(shareRes.status, 200, 'URL bagikan /sorotan/:id harus 200');
    assert.match(shareRes.headers.get('cache-control') || '', /s-maxage=300/, '/sorotan/:id diproses Worker (run_worker_first)');
    assert.equal((shareHtml.match(/<!-- bdp-og:start -->/g) || []).length, 1, 'blok OG tunggal pada /sorotan/:id');
    assert.ok(shareHtml.includes('Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)'), 'fallback OG sorotan memakai deskripsi komunitas');
    assert.ok(shareHtml.includes(`${BASE}/assets/portal/og-preview.jpg`), 'fallback og:image sesuai origin');
    assert.ok(shareHtml.includes('spa-bootstrap:start'), 'HTML SPA tetap utuh pada /sorotan/:id');
  }
  console.log('✓ Preview WhatsApp/OG: / memuat meta komunitas alumni & /sorotan/:id disuntik OG oleh Worker di workerd');

  const assets = [
    ['/assets/index-B_CSv1h9.js', /javascript/],
    ['/assets/artikel.css', /text\/css/],
    ['/assets/portal.css', /text\/css/],
    ['/assets/artikel/yogya-cimanggu-avenue.jpg', /image\/jpeg/],
    ['/assets/portal/logo-smk-globin.png', /image\/png/],
    ['/assets/portal/challenge-roadmap.webp', /image\/webp/],
    ['/assets/portal/qris-kontribusi.png', /image\/png/],
    ['/assets/portal/og-preview.jpg', /image\/jpeg/],
    ['/favicon.png', /image\/png/],
  ];
  for (const [path, mime] of assets) {
    const res = await fetch(`${BASE}${path}`);
    assert.equal(res.status, 200, `Aset harus 200: ${path}`);
    assert.match(res.headers.get('content-type') || '', mime, `MIME sesuai untuk ${path}`);
    await res.arrayBuffer();
  }
  console.log('✓ Aset JS/CSS (artikel & portal)/JPG/PNG/WebP tersaji 200 dengan MIME benar');

  for (const path of ['/.git/config', '/scripts/build.mjs', '/src/artikel/articles.js', '/worker/index.js', '/shared/asset-catalog.json', '/supabase/seed.sql', '/.dev.vars', '/.dev.vars.example', '/.htaccess', '/wrangler.jsonc']) {
    const res = await fetch(`${BASE}${path}`, { headers: { 'Sec-Fetch-Mode': 'no-cors' } });
    const body = await res.text();
    assert.ok(
      body.includes('spa-bootstrap:start'),
      `File non-publik tidak boleh bocor sebagai file mentah: ${path}`,
    );
  }
  console.log('✓ .assetsignore efektif: .git, scripts/, src/, worker/, shared/, supabase/, .dev.vars & konfigurasi tidak bocor');

  // API Worker aktif & aman
  const health = await (await fetch(`${BASE}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.worker, 'bdpsukses');

  const cfgRes = await fetch(`${BASE}/api/config`);
  const cfgText = await cfgRes.text();
  assert.equal(cfgRes.status, 200);
  assert.ok(!cfgText.includes('sb_publishable_') && !cfgText.includes('sb_secret_'), 'Tidak ada key Supabase di respons /api/config');

  const me = await (await fetch(`${BASE}/api/auth/me`)).json();
  assert.equal(me.user, null);

  const forbiddenWrite = await fetch(`${BASE}/api/articles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Uji', contentHtml: '<p>Uji</p>' }),
  });
  assert.equal(forbiddenWrite.status, 401, 'Menulis artikel tanpa sesi harus ditolak 401');
  console.log('✓ API Worker (/api/health, /api/config tanpa key, /api/auth/me) aktif & tulis artikel tanpa login ditolak 401');
  console.log('\nSmoke test Cloudflare Workers (workerd) LULUS.');
  stopChild(child);
  await sleep(300);
  process.exit(0);
} catch (err) {
  console.error('\nSMOKE TEST GAGAL:', err.stack || err);
  stopChild(child);
  await sleep(300);
  process.exit(1);
}

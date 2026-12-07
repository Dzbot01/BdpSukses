#!/usr/bin/env node
/**
 * Unit & integration test untuk Cloudflare Worker backend (`worker/index.js`)
 * menggunakan mock Supabase REST/Auth di memori — tanpa memerlukan kredensial nyata.
 *
 * Jalankan: node scripts/test-worker.mjs
 */
import assert from 'node:assert/strict';
import worker, { sanitizeArticleHtml, parseCookies } from '../worker/index.js';

const results = [];
const pass = (name) => results.push(`✓ ${name}`);

const SUPABASE_URL = 'https://bsfiluespnzvrsdzkipj.supabase.co';
const BASE_ENV = {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
  SUPABASE_SECRET_KEY: 'sb_secret_test_key',
  ADMIN_EMAIL: 'servindo342@gmail.com',
  ASSETS: {
    fetch: async (req) => new Response(`ASSET:${new URL(req.url).pathname}`, { status: 200 }),
  },
};

const ADMIN_AUTH = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  email: 'servindo342@gmail.com',
  user_metadata: { full_name: 'Servindo', avatar_url: '' },
};
const USER_AUTH = {
  id: 'bbbbbbbb-0000-4000-8000-000000000002',
  email: 'siswa@gmail.com',
  user_metadata: { full_name: 'Siswa', avatar_url: '' },
};

const db = {
  profiles: [
    { id: ADMIN_AUTH.id, email: ADMIN_AUTH.email, full_name: 'Servindo', role: 'admin', status: 'active' },
    { id: USER_AUTH.id, email: USER_AUTH.email, full_name: 'Siswa', role: 'user', status: 'active' },
  ],
  articles: [],
  site_settings: [],
  asset_overrides: [],
};

let pkceRequestBody = null;
let createdArticleBody = null;

function mockFetchInstaller() {
  return async (input, init = {}) => {
    const url = new URL(String(input));
    const method = (init.method || 'GET').toUpperCase();
    const body = init.body ? (typeof init.body === 'string' ? JSON.parse(init.body) : init.body) : null;
    const authHeader = String(init.headers?.Authorization || '');

    // --- Supabase Auth ---
    if (url.pathname === '/auth/v1/settings') {
      if (url.host === 'google-off.supabase.co') return Response.json({ external: { google: false } });
      return Response.json({ external: { google: true } });
    }
    if (url.pathname === '/auth/v1/user') {
      if (authHeader === 'Bearer admin-jwt') return Response.json(ADMIN_AUTH);
      if (authHeader === 'Bearer user-jwt') return Response.json(USER_AUTH);
      return Response.json({ message: 'invalid jwt' }, { status: 401 });
    }
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      pkceRequestBody = body;
      return Response.json({
        access_token: 'admin-jwt',
        refresh_token: 'refresh-xyz',
        expires_in: 3600,
        user: ADMIN_AUTH,
      });
    }
    if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 });

    // --- Supabase Storage ---
    if (url.pathname.startsWith('/storage/v1/object/')) {
      return Response.json({ Key: 'article-media/test.png' }, { status: 200 });
    }

    // --- PostgREST ---
    if (!url.pathname.startsWith('/rest/v1/')) return Response.json({ message: 'not found' }, { status: 404 });
    const table = url.pathname.replace('/rest/v1/', '');

    if (table === 'profiles') {
      if (method === 'GET') {
        const idEq = url.searchParams.get('id');
        if (idEq?.startsWith('eq.')) {
          const id = idEq.slice(3);
          return Response.json(db.profiles.filter((p) => p.id === id).map((p) => ({ ...p })));
        }
        return new Response(JSON.stringify(db.profiles), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Content-Range': `0-${db.profiles.length - 1}/${db.profiles.length}` },
        });
      }
      if (method === 'POST') {
        const rows = Array.isArray(body) ? body : [body];
        for (const r of rows) {
          const idx = db.profiles.findIndex((p) => p.id === r.id);
          if (idx >= 0) db.profiles[idx] = { ...db.profiles[idx], ...r };
          else db.profiles.push(r);
        }
        return new Response(null, { status: 201 });
      }
      if (method === 'PATCH') {
        const id = url.searchParams.get('id').slice(3);
        const idx = db.profiles.findIndex((p) => p.id === id);
        if (idx === -1) return Response.json([]);
        db.profiles[idx] = { ...db.profiles[idx], ...body };
        return Response.json([db.profiles[idx]]);
      }
    }

    if (table === 'site_settings') {
      if (method === 'GET') return Response.json(db.site_settings);
      if (method === 'POST') {
        for (const r of body) {
          const idx = db.site_settings.findIndex((s) => s.key === r.key);
          if (idx >= 0) db.site_settings[idx] = r;
          else db.site_settings.push(r);
        }
        return new Response(null, { status: 201 });
      }
    }

    if (table === 'asset_overrides') {
      if (method === 'GET') return Response.json(db.asset_overrides);
      if (method === 'POST') { db.asset_overrides.push(...body); return new Response(null, { status: 201 }); }
      if (method === 'DELETE') { db.asset_overrides.length = 0; return new Response(null, { status: 204 }); }
    }

    if (table === 'articles') {
      if (method === 'GET') {
        const slugEq = url.searchParams.get('slug');
        if (slugEq) return Response.json(db.articles.filter((a) => a.slug === slugEq.slice(3)));
        if (url.searchParams.get('select') === 'author_id') return Response.json(db.articles.map((a) => ({ author_id: a.author_id })));
        return Response.json(db.articles);
      }
      if (method === 'POST') {
        if (url.searchParams.has('is_featured')) return Response.json([]);
        createdArticleBody = body;
        const row = { id: 'cccccccc-0000-4000-8000-000000000009', created_at: new Date().toISOString(), ...body };
        db.articles.push(row);
        return Response.json([row], { status: 201 });
      }
      if (method === 'PATCH') return Response.json([]);
    }

    if (table === 'article_revisions') return Response.json([]);

    return Response.json({ message: `unhandled table ${table}` }, { status: 500 });
  };
}

function call(path, { method = 'GET', env = BASE_ENV, cookie = '', body } = {}) {
  const headers = new Headers();
  if (cookie) headers.set('Cookie', cookie);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const req = new Request(`https://bdpsukses.example.com${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return worker.fetch(req, env);
}

function getCookies(res) {
  if (typeof res.headers.getSetCookie === 'function') return res.headers.getSetCookie();
  const raw = res.headers.get('set-cookie') || '';
  return raw ? raw.split(/, (?=[^;,]+=)/) : [];
}

const origFetch = globalThis.fetch;
globalThis.fetch = mockFetchInstaller();

try {
  // 1. Sanitasi HTML sisi server
  {
    const dirty = `<h2 style="color: red; behavior: url(x)">Judul</h2>` +
      `<script>alert(1)</script><p onclick="evil()">Teks <strong>aman</strong> <a href="javascript:alert(1)">bad</a> ` +
      `<a href="https://example.com" target="_blank">good</a></p>` +
      `<img src="https://example.com/a.jpg" onerror="evil()"><iframe src="https://evil.com"></iframe>`;
    const clean = sanitizeArticleHtml(dirty);
    assert.ok(!clean.includes('<script'));
    assert.ok(!clean.includes('alert(1)'));
    assert.ok(!clean.includes('onclick'));
    assert.ok(!clean.includes('onerror'));
    assert.ok(!clean.includes('javascript:'));
    assert.ok(!clean.includes('behavior'));
    assert.ok(!clean.includes('<iframe'));
    assert.ok(clean.includes('style="color: red"'));
    assert.ok(clean.includes('<strong>aman</strong>'));
    assert.ok(clean.includes('rel="noopener noreferrer"'));
    pass('sanitizeArticleHtml memblokir script/iframe/event handler/javascript:/CSS berbahaya & menjaga format aman');
  }

  // 2. parseCookies
  {
    const c = parseCookies('a=1; bdp_at=hello%20world; invalid; bdp_rt=x%3Dy');
    assert.equal(c.a, '1');
    assert.equal(c.bdp_at, 'hello world');
    assert.equal(c.bdp_rt, 'x=y');
    pass('parseCookies mem-parse & decode cookie dengan benar');
  }

  // 3. Fallback aset & mode tanpa secret
  {
    const r = await call('/artikel', { env: { ASSETS: BASE_ENV.ASSETS } });
    assert.equal(await r.text(), 'ASSET:/artikel');

    const noSecretEnv = { ASSETS: BASE_ENV.ASSETS };
    const health = await (await call('/api/health', { env: noSecretEnv })).json();
    assert.equal(health.supabaseConfigured, false);
    const cfg = await (await call('/api/config', { env: noSecretEnv })).json();
    assert.equal(cfg.configured, false);
    assert.ok(cfg.ai_modal.title);
    assert.ok(!JSON.stringify(cfg).includes('sb_publishable'), 'Tidak ada key Supabase bocor ke /api/config');
    const g = await call('/api/auth/google', { env: noSecretEnv });
    assert.equal(g.status, 503);
    const writeNoSecret = await call('/api/articles', {
      method: 'POST', env: noSecretEnv, body: { title: 'X', contentHtml: '<p>x</p>' },
    });
    assert.equal(writeNoSecret.status, 401, 'POST tanpa sesi harus tetap 401 walau secret belum diset');
    pass('Tanpa secret: aset diteruskan, /api/config memakai default tanpa membocorkan key, login 503 & POST tanpa sesi 401');
  }

  // 4. Google OAuth PKCE end-to-end (authorize -> state cookie -> callback -> session cookies)
  {
    const redirect = await call('/api/auth/google?next=/admin/pengaturan');
    assert.equal(redirect.status, 302);
    const loc = new URL(redirect.headers.get('location'));
    assert.equal(loc.origin, SUPABASE_URL);
    assert.equal(loc.pathname, '/auth/v1/authorize');
    assert.equal(loc.searchParams.get('provider'), 'google');
    assert.equal(loc.searchParams.get('redirect_to'), 'https://bdpsukses.example.com/api/auth/callback');
    assert.equal(loc.searchParams.get('code_challenge_method'), 's256');
    assert.ok(loc.searchParams.get('code_challenge').length >= 40);

    const oauthCookies = getCookies(redirect);
    assert.ok(oauthCookies[0].includes('HttpOnly'));
    assert.ok(oauthCookies[0].includes('Secure'));
    const stateCookie = oauthCookies[0].split(';')[0];

    const cb = await call('/api/auth/callback?code=auth-code-123', { cookie: stateCookie });
    assert.equal(cb.status, 302);
    assert.equal(cb.headers.get('location'), '/admin/pengaturan');
    assert.equal(pkceRequestBody.auth_code, 'auth-code-123');
    assert.ok(pkceRequestBody.code_verifier.length >= 40);
    const sessionCookies = getCookies(cb);
    assert.ok(sessionCookies.some((c) => c.startsWith('bdp_at=admin-jwt') && c.includes('HttpOnly')));
    assert.ok(sessionCookies.some((c) => c.startsWith('bdp_rt=refresh-xyz') && c.includes('HttpOnly')));
    pass('Alur Google OAuth PKCE: redirect authorize + state HttpOnly + penukaran code + cookie sesi aman berfungsi');

    // Tolak callback tanpa state (CSRF)
    const badCb = await call('/api/auth/callback?code=auth-code-123');
    assert.equal(badCb.status, 302);
    assert.ok(badCb.headers.get('location').includes('auth_error='));
    pass('Callback OAuth tanpa cookie state ditolak (proteksi CSRF)');
  }

  // 5. Sesi & otorisasi role
  {
    const meGuest = await (await call('/api/auth/me')).json();
    assert.equal(meGuest.user, null);
    const meUser = (await (await call('/api/auth/me', { cookie: 'bdp_at=user-jwt' })).json()).user;
    assert.equal(meUser.role, 'user');
    const meAdmin = (await (await call('/api/auth/me', { cookie: 'bdp_at=admin-jwt' })).json()).user;
    assert.equal(meAdmin.role, 'admin');
    assert.equal(meAdmin.isPrimaryAdmin, true);

    assert.equal((await call('/api/admin/users')).status, 401);
    assert.equal((await call('/api/admin/users', { cookie: 'bdp_at=user-jwt' })).status, 403);
    const usersRes = await (await call('/api/admin/users', { cookie: 'bdp_at=admin-jwt' })).json();
    assert.equal(usersRes.items.length, 2);
    assert.equal(usersRes.items.find((u) => u.email === 'servindo342@gmail.com').isPrimaryAdmin, true);

    // Admin utama tidak boleh diubah role-nya
    const lockRes = await call(`/api/admin/users/${ADMIN_AUTH.id}`, {
      method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { role: 'user' },
    });
    assert.equal(lockRes.status, 400);

    // Promosikan user biasa menjadi admin
    const promote = await call(`/api/admin/users/${USER_AUTH.id}`, {
      method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { role: 'admin' },
    });
    assert.equal(promote.status, 200);
    assert.equal((await promote.json()).item.role, 'admin');
    await call(`/api/admin/users/${USER_AUTH.id}`, { method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { role: 'user' } });
    pass('Role User/Admin terverifikasi dari Supabase JWT; endpoint admin 401/403; admin utama terkunci; ubah role berjalan');
  }

  // 6. CRUD Artikel: user biasa ditolak, admin berhasil & HTML tersanitasi
  {
    const payload = {
      title: 'Belajar Display Produk Ritel',
      contentHtml: '<h2>Dasar Display</h2><p>Paragraf isi.</p><script>alert("xss")</script>',
      image: 'https://example.com/thumb.jpg',
      status: 'published',
    };
    assert.equal((await call('/api/articles', { method: 'POST', body: payload })).status, 401);
    assert.equal((await call('/api/articles', { method: 'POST', cookie: 'bdp_at=user-jwt', body: payload })).status, 403);

    const created = await call('/api/articles', { method: 'POST', cookie: 'bdp_at=admin-jwt', body: payload });
    assert.equal(created.status, 201);
    const item = (await created.json()).item;
    assert.equal(item.slug, 'belajar-display-produk-ritel');
    assert.equal(item.source, 'supabase');
    assert.ok(!createdArticleBody.content_html.includes('<script'));
    assert.ok(item.excerpt.includes('Dasar Display'));

    const list = await (await call('/api/articles')).json();
    assert.equal(list.items.length, 1);

    const badImg = await call('/api/articles', {
      method: 'POST', cookie: 'bdp_at=admin-jwt',
      body: { title: 'X', contentHtml: '<p>ok</p>', image: 'javascript:alert(1)' },
    });
    assert.equal(badImg.status, 400);
    pass('CRUD Artikel: tamu 401, user 403, admin 201 dengan slug otomatis, HTML tersanitasi & validasi URL thumbnail');
  }

  // 7. Pengaturan aset & modal AI
  {
    const saveAssets = await call('/api/admin/assets', {
      method: 'PUT', cookie: 'bdp_at=admin-jwt',
      body: { items: [{ slotKey: 'home.community-photo', url: 'https://cdn.example.com/baru.jpg' }] },
    });
    assert.equal(saveAssets.status, 200);

    const badSlot = await call('/api/admin/assets', {
      method: 'PUT', cookie: 'bdp_at=admin-jwt',
      body: { items: [{ slotKey: 'tidak-ada.slot', url: 'https://cdn.example.com/x.jpg' }] },
    });
    assert.equal(badSlot.status, 400);

    const saveSettings = await call('/api/admin/settings', {
      method: 'PUT', cookie: 'bdp_at=admin-jwt',
      body: {
        music: { title: 'Lagu Uji', url: 'https://cdn.example.com/lagu.mp3' },
        ai_modal: { assistantName: 'Kak BDP', accentColor: '#7c3aed', systemPrompt: 'Gunakan bahasa santai.' },
      },
    });
    assert.equal(saveSettings.status, 200);

    const pub = await (await call('/api/config')).json();
    assert.equal(pub.music.url, 'https://cdn.example.com/lagu.mp3');
    assert.equal(pub.ai_modal.assistantName, 'Kak BDP');
    assert.equal(pub.assets['home.community-photo'].url, 'https://cdn.example.com/baru.jpg');
    pass('Pengaturan aset (validasi slot katalog), musik & kustomisasi AI tersimpan dan tampil di /api/config publik');
  }

  // 8. Unggah media ke Supabase Storage
  {
    const pngBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
    const up = await call('/api/admin/upload', {
      method: 'POST', cookie: 'bdp_at=admin-jwt', body: { dataUrl: `data:image/png;base64,${pngBase64}` },
    });
    assert.equal(up.status, 201);
    assert.ok((await up.json()).url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/article-media/`));
    const bad = await call('/api/admin/upload', {
      method: 'POST', cookie: 'bdp_at=admin-jwt', body: { dataUrl: 'data:text/html;base64,PGI+' },
    });
    assert.equal(bad.status, 400);
    pass('Unggah media admin menerima gambar valid ke bucket article-media & menolak tipe berbahaya');
  }

  // 9. Pre-check provider Google: tidak pernah melempar user ke halaman JSON mentah Supabase
  {
    const offEnv = { ...BASE_ENV, SUPABASE_URL: 'https://google-off.supabase.co' };
    const cfgOff = await (await call('/api/config', { env: offEnv })).json();
    assert.equal(cfgOff.googleEnabled, false);

    const gOff = await call('/api/auth/google?next=/artikel', { env: offEnv });
    assert.equal(gOff.status, 302);
    const locOff = gOff.headers.get('Location');
    assert.ok(locOff.startsWith('/artikel?auth_error='), `harus kembali ke situs dengan auth_error, dapat: ${locOff}`);
    assert.ok(decodeURIComponent(locOff).includes('Login Google belum aktif'));

    const onEnv = { ...BASE_ENV, SUPABASE_URL: 'https://google-on.supabase.co' };
    const cfgOn = await (await call('/api/config', { env: onEnv })).json();
    assert.equal(cfgOn.googleEnabled, true);
    const gOn = await call('/api/auth/google?next=/artikel', { env: onEnv });
    assert.equal(gOn.status, 302);
    assert.ok(gOn.headers.get('Location').startsWith('https://google-on.supabase.co/auth/v1/authorize?'));

    const cfgDefault = await (await call('/api/config')).json();
    assert.equal(cfgDefault.googleEnabled, true);
    pass('Pre-check provider Google: saat OFF dialihkan kembali ke modal situs dengan auth_error ramah; saat ON diteruskan ke OAuth');
  }

  console.log(results.join('\n'));
  console.log(`\nSemua ${results.length} pengujian Worker lulus.`);
  process.exit(0);
} catch (err) {
  console.error(results.join('\n'));
  console.error('\nGAGAL:', err.stack || err);
  process.exit(1);
} finally {
  globalThis.fetch = origFetch;
}

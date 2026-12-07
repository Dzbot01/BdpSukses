#!/usr/bin/env node
/**
 * Unit & integration test untuk Cloudflare Worker backend (`worker/index.js`)
 * menggunakan mock Supabase REST/Auth di memori — tanpa memerlukan kredensial nyata.
 *
 * Jalankan: node scripts/test-worker.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { sanitizeArticleHtml, parseCookies, buildHighlightOgMeta } from '../worker/index.js';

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
const USER2_AUTH = {
  id: 'dddddddd-0000-4000-8000-000000000003',
  email: 'teman@gmail.com',
  user_metadata: { full_name: 'Teman', avatar_url: '' },
};

const db = {
  profiles: [
    { id: ADMIN_AUTH.id, email: ADMIN_AUTH.email, full_name: 'Servindo', role: 'admin', status: 'active', can_write: false, can_edit: false, can_upload: false },
    { id: USER_AUTH.id, email: USER_AUTH.email, full_name: 'Siswa', role: 'user', status: 'active', can_write: false, can_edit: false, can_upload: false },
    { id: USER2_AUTH.id, email: USER2_AUTH.email, full_name: 'Teman', role: 'user', status: 'active', can_write: false, can_edit: false, can_upload: false },
  ],
  articles: [],
  site_settings: [],
  asset_overrides: [],
  contributions: [],
  chat_rooms: [],
  room_secrets: [],
  room_members: [],
  chat_messages: [],
  highlights: [],
};

let uuidCounter = 100;
function nextUuid() {
  uuidCounter += 1;
  return `eeeeeeee-0000-4000-8000-${String(uuidCounter).padStart(12, '0')}`;
}

function filterRows(rows, url, allowedCols) {
  let out = rows;
  for (const col of allowedCols) {
    const raw = url.searchParams.get(col);
    if (!raw) continue;
    if (raw.startsWith('eq.')) out = out.filter((r) => String(r[col]) === raw.slice(3));
    else if (raw.startsWith('neq.')) out = out.filter((r) => String(r[col]) !== raw.slice(4));
    else if (raw.startsWith('in.(')) {
      const ids = raw.slice(4, -1).split(',');
      out = out.filter((r) => ids.includes(String(r[col])));
    }
  }
  return out;
}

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
      if (authHeader === 'Bearer user2-jwt') return Response.json(USER2_AUTH);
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
    const callerUid = authHeader === 'Bearer admin-jwt' ? ADMIN_AUTH.id : authHeader === 'Bearer user-jwt' ? USER_AUTH.id : authHeader === 'Bearer user2-jwt' ? USER2_AUTH.id : '';

    // --- RPC Chat Room (SECURITY DEFINER di Supabase) ---
    if (table.startsWith('rpc/') && method === 'POST') {
      const fn = table.slice(4);
      if (fn === 'create_chat_room') {
        if (body.p_is_private && !/^\d{6}$/.test(body.p_pin || '')) {
          return Response.json({ code: '22023', message: 'PIN room privat wajib 6 digit angka.' }, { status: 400 });
        }
        const id = nextUuid();
        db.chat_rooms.push({
          id, name: body.p_name, creator_id: callerUid, max_members: body.p_max_members,
          is_private: Boolean(body.p_is_private), created_at: new Date().toISOString(),
        });
        if (body.p_is_private) db.room_secrets.push({ room_id: id, pin_hash: `hash:${body.p_pin}` });
        db.room_members.push({ room_id: id, user_id: callerUid, joined_at: new Date().toISOString() });
        return Response.json(id);
      }
      if (fn === 'join_chat_room') {
        const room = db.chat_rooms.find((r) => r.id === body.p_room_id);
        if (!room) return Response.json({ code: 'P0001', message: 'Room tidak ditemukan atau sudah ditutup.' }, { status: 400 });
        const members = db.room_members.filter((m) => m.room_id === room.id);
        if (members.some((m) => m.user_id === callerUid)) return Response.json({ joined: false, alreadyMember: true });
        if (room.is_private) {
          const secret = db.room_secrets.find((s) => s.room_id === room.id);
          if (secret?.pin_hash !== `hash:${body.p_pin}`) {
            return Response.json({ code: '28P01', message: 'PIN salah. Periksa kembali 6 digit PIN room.' }, { status: 400 });
          }
        }
        if (members.length >= room.max_members) {
          return Response.json({ code: 'P0001', message: `Room sudah penuh (${room.max_members} / ${room.max_members} anggota).` }, { status: 400 });
        }
        db.room_members.push({ room_id: room.id, user_id: callerUid, joined_at: new Date().toISOString() });
        return Response.json({ joined: true });
      }
      if (fn === 'leave_chat_room') {
        const room = db.chat_rooms.find((r) => r.id === body.p_room_id);
        if (room?.creator_id === callerUid) {
          return Response.json({ code: 'P0001', message: 'Pembuat room tidak bisa keluar; gunakan Tutup Room.' }, { status: 400 });
        }
        db.room_members = db.room_members.filter((m) => !(m.room_id === body.p_room_id && m.user_id === callerUid));
        return Response.json({ left: true });
      }
      if (fn === 'close_chat_room') {
        const room = db.chat_rooms.find((r) => r.id === body.p_room_id);
        if (!room) return Response.json({ code: 'P0001', message: 'Room sudah ditutup.' }, { status: 400 });
        const caller = db.profiles.find((p) => p.id === callerUid);
        if (room.creator_id !== callerUid && caller?.role !== 'admin') {
          return Response.json({ code: '42501', message: 'Hanya pembuat room atau admin yang dapat menutup room.' }, { status: 403 });
        }
        // ON DELETE CASCADE di skema nyata
        db.chat_rooms = db.chat_rooms.filter((r) => r.id !== room.id);
        db.room_secrets = db.room_secrets.filter((s) => s.room_id !== room.id);
        db.room_members = db.room_members.filter((m) => m.room_id !== room.id);
        db.chat_messages = db.chat_messages.filter((m) => m.room_id !== room.id);
        return Response.json({ closed: true, roomId: room.id });
      }
      return Response.json({ message: `unknown rpc ${fn}` }, { status: 404 });
    }

    if (table === 'public_profiles') {
      const rows = filterRows(db.profiles.filter((p) => p.status !== 'suspended'), url, ['id']);
      return Response.json(rows);
    }
    if (table === 'contribution_wall') {
      return Response.json(db.contributions.filter((c) => c.status === 'sukses').map((c) => ({ donor_name: c.donor_name, domain_choice: c.domain_choice, confirmed_at: c.confirmed_at })));
    }
    if (table === 'contribution_stats') {
      const sukses = db.contributions.filter((c) => c.status === 'sukses');
      return Response.json([{
        total: db.contributions.length,
        sukses: sukses.length,
        proses: db.contributions.length - sukses.length,
        com_votes: db.contributions.filter((c) => c.domain_choice === 'com').length,
        myid_votes: db.contributions.filter((c) => c.domain_choice === 'myid').length,
        sukses_amount: sukses.reduce((s, c) => s + c.amount, 0),
      }]);
    }
    if (table === 'contributions') {
      if (method === 'GET') return Response.json(filterRows(db.contributions, url, ['id', 'user_id']));
      if (method === 'POST') {
        const row = { id: nextUuid(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), confirmed_at: null, confirmed_by: null, ...body };
        if (row.domain_choice === 'com') row.amount = 3111;
        db.contributions.push(row);
        return Response.json([row], { status: 201 });
      }
      if (method === 'PATCH') {
        const rows = filterRows(db.contributions, url, ['id']);
        for (const r of rows) {
          Object.assign(r, body, { updated_at: new Date().toISOString() });
          r.confirmed_at = body.status === 'sukses' ? new Date().toISOString() : null;
          r.confirmed_by = body.status === 'sukses' ? callerUid : null;
        }
        return Response.json(rows);
      }
      if (method === 'DELETE') {
        const ids = new Set(filterRows(db.contributions, url, ['id']).map((r) => r.id));
        db.contributions = db.contributions.filter((r) => !ids.has(r.id));
        return new Response(null, { status: 204 });
      }
    }
    if (table === 'chat_rooms') {
      if (method === 'GET') return Response.json(filterRows(db.chat_rooms, url, ['id']));
    }
    if (table === 'room_members') {
      if (method === 'GET') return Response.json(filterRows(db.room_members, url, ['room_id', 'user_id']));
    }
    if (table === 'chat_messages') {
      if (method === 'GET') return Response.json(filterRows(db.chat_messages, url, ['id', 'room_id', 'user_id']));
      if (method === 'POST') {
        if (!db.room_members.some((m) => m.room_id === body.room_id && m.user_id === callerUid)) {
          return Response.json({ code: '42501', message: 'new row violates row-level security policy' }, { status: 403 });
        }
        const row = { id: nextUuid(), created_at: new Date().toISOString(), ...body };
        db.chat_messages.push(row);
        return Response.json([row], { status: 201 });
      }
      if (method === 'DELETE') {
        const ids = new Set(filterRows(db.chat_messages, url, ['id']).map((r) => r.id));
        db.chat_messages = db.chat_messages.filter((r) => !ids.has(r.id));
        return new Response(null, { status: 204 });
      }
    }
    if (table === 'highlights') {
      if (method === 'GET') return Response.json(filterRows(db.highlights, url, ['user_id']));
      if (method === 'POST') {
        const idx = db.highlights.findIndex((h) => h.user_id === body.user_id);
        const row = { created_at: new Date().toISOString(), ...body };
        if (idx >= 0) db.highlights[idx] = { ...db.highlights[idx], ...row };
        else db.highlights.push(row);
        return Response.json([idx >= 0 ? db.highlights[idx] : row], { status: 201 });
      }
      if (method === 'PATCH') {
        const rows = filterRows(db.highlights, url, ['user_id']);
        for (const r of rows) Object.assign(r, body);
        return Response.json(rows);
      }
      if (method === 'DELETE') {
        const uids = new Set(filterRows(db.highlights, url, ['user_id']).map((r) => r.user_id));
        db.highlights = db.highlights.filter((r) => !uids.has(r.user_id));
        return new Response(null, { status: 204 });
      }
    }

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
      if (method === 'POST') {
        for (const r of Array.isArray(body) ? body : [body]) {
          const idx = db.asset_overrides.findIndex((o) => o.slot_key === r.slot_key);
          if (idx >= 0) db.asset_overrides[idx] = { ...db.asset_overrides[idx], ...r };
          else db.asset_overrides.push(r);
        }
        return new Response(null, { status: 201 });
      }
      if (method === 'DELETE') {
        const slotEq = url.searchParams.get('slot_key');
        if (slotEq?.startsWith('eq.')) {
          const key = slotEq.slice(3);
          db.asset_overrides = db.asset_overrides.filter((o) => o.slot_key !== key);
        } else {
          db.asset_overrides.length = 0;
        }
        return new Response(null, { status: 204 });
      }
    }

    if (table === 'articles') {
      if (method === 'GET') {
        const slugEq = url.searchParams.get('slug');
        if (slugEq) return Response.json(db.articles.filter((a) => a.slug === slugEq.slice(3)));
        if (url.searchParams.get('select') === 'author_id') return Response.json(db.articles.map((a) => ({ author_id: a.author_id })));
        return Response.json(filterRows(db.articles, url, ['id', 'author_id']));
      }
      if (method === 'POST') {
        if (url.searchParams.has('is_featured')) return Response.json([]);
        createdArticleBody = body;
        const row = { id: nextUuid(), created_at: new Date().toISOString(), ...body };
        db.articles.push(row);
        return Response.json([row], { status: 201 });
      }
      if (method === 'PATCH') {
        if (!url.searchParams.has('id')) return Response.json([]);
        const rows = filterRows(db.articles, url, ['id']);
        for (const r of rows) Object.assign(r, body);
        return Response.json(rows);
      }
      if (method === 'DELETE') {
        const ids = new Set(filterRows(db.articles, url, ['id']).map((r) => r.id));
        db.articles = db.articles.filter((r) => !ids.has(r.id));
        return new Response(null, { status: 204 });
      }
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
    assert.equal(usersRes.items.length, 3);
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

  // 10. Izin per user & Profil (tanpa eskalasi diri)
  {
    const me0 = (await (await call('/api/auth/me', { cookie: 'bdp_at=user-jwt' })).json()).user;
    assert.deepEqual(me0.permissions, { canWrite: false, canEdit: false, canUpload: false, hasAny: false });

    // Admin mengaktifkan izin Upload & menulis untuk USER_AUTH
    const grant = await call(`/api/admin/users/${USER_AUTH.id}`, {
      method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { canUpload: true, canWrite: true },
    });
    assert.equal(grant.status, 200);
    const me1 = (await (await call('/api/auth/me', { cookie: 'bdp_at=user-jwt' })).json()).user;
    assert.deepEqual(me1.permissions, { canWrite: true, canEdit: false, canUpload: true, hasAny: true });
    const usersStats = await (await call('/api/admin/users', { cookie: 'bdp_at=admin-jwt' })).json();
    assert.equal(usersStats.stats.permittedUsers, 2, 'admin + 1 user berizin');

    // Nilai non-boolean ditolak
    assert.equal((await call(`/api/admin/users/${USER_AUTH.id}`, {
      method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { canWrite: 'ya' },
    })).status, 400);

    // Update profil sendiri oleh user tanpa izin khusus (USER2) — mencoba menyelipkan role/can_write harus diabaikan
    const saveProf = await call('/api/profile', {
      method: 'PUT', cookie: 'bdp_at=user2-jwt',
      body: {
        name: 'Teman BDP', headline: 'Alumni 2026', occupation: 'Kasir Ritel', bio: 'Halo!',
        bannerUrl: 'https://cdn.example.com/banner.jpg',
        links: [{ label: 'IG', url: 'https://instagram.com/teman' }, { label: 'Jahat', url: 'javascript:alert(1)' }],
        role: 'admin', canWrite: true, can_upload: true, status: 'active',
      },
    });
    assert.equal(saveProf.status, 400, 'tautan javascript: harus ditolak');
    const saveProfOk = await call('/api/profile', {
      method: 'PUT', cookie: 'bdp_at=user2-jwt',
      body: {
        name: 'Teman BDP', headline: 'Alumni 2026', occupation: 'Kasir Ritel', bio: 'Halo!',
        bannerUrl: 'https://cdn.example.com/banner.jpg',
        links: [{ label: 'IG', url: 'https://instagram.com/teman' }],
        role: 'admin', canWrite: true, can_upload: true,
      },
    });
    assert.equal(saveProfOk.status, 200);
    const me2 = (await (await call('/api/auth/me', { cookie: 'bdp_at=user2-jwt' })).json()).user;
    assert.equal(me2.name, 'Teman BDP');
    assert.equal(me2.role, 'user', 'role tidak dapat diekskalasi lewat /api/profile');
    assert.equal(me2.permissions.hasAny, false, 'izin tidak dapat diberi sendiri lewat /api/profile');
    assert.equal(me2.profile.occupation, 'Kasir Ritel');

    // Profil publik dapat dibaca tamu tanpa membocorkan email
    const pubProf = await (await call(`/api/profile?id=${USER2_AUTH.id}`)).json();
    assert.equal(pubProf.profile.name, 'Teman BDP');
    assert.equal(pubProf.profile.email, undefined);
    pass('Izin per user di /api/auth/me & PATCH admin; edit profil sendiri tanpa eskalasi role/izin; tautan javascript: ditolak');
  }

  // 11. Unggah media pengguna (profil vs konten berizin)
  {
    const png = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64')}`;
    // USER2 tanpa izin: boleh upload foto profil, ditolak untuk konten
    const upProfile = await call('/api/upload', {
      method: 'POST', cookie: 'bdp_at=user2-jwt', body: { context: 'profile', dataUrl: png },
    });
    assert.equal(upProfile.status, 201);
    assert.ok((await upProfile.json()).url.includes(`/user-media/${USER2_AUTH.id}/profile/`));
    const deniedContent = await call('/api/upload', {
      method: 'POST', cookie: 'bdp_at=user2-jwt', body: { context: 'content', dataUrl: png },
    });
    assert.equal(deniedContent.status, 403);

    // USER_AUTH punya canUpload: boleh upload video konten
    const mp4 = `data:video/mp4;base64,${Buffer.from([0x00, 0x00, 0x00, 0x18]).toString('base64')}`;
    const upVideo = await call('/api/upload', {
      method: 'POST', cookie: 'bdp_at=user-jwt', body: { context: 'content', dataUrl: mp4 },
    });
    assert.equal(upVideo.status, 201);
    assert.ok((await upVideo.json()).url.endsWith('.mp4'));
    pass('Unggah /api/upload: semua user boleh foto profil (<uid>/profile), konten video/gambar wajib izin Upload');
  }

  // 12. Kontribusi: hasAny gate, .com dipaksa Rp 3.111, proses -> sukses hanya admin
  {
    const noPermPost = await call('/api/contributions', {
      method: 'POST', cookie: 'bdp_at=user2-jwt',
      body: { donorName: 'Teman', domainChoice: 'com', amount: 50000 },
    });
    assert.equal(noPermPost.status, 403, 'user tanpa izin tidak dapat mengirim kontribusi');

    const comPost = await call('/api/contributions', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { donorName: 'Siswa', domainChoice: 'com', amount: 999999, note: 'Semangat!' },
    });
    assert.equal(comPost.status, 201);
    const comItem = (await comPost.json()).item;
    assert.equal(comItem.amount, 3111, 'nominal .com selalu dipaksa Rp 3.111 di sisi server');
    assert.equal(comItem.status, 'proses');

    const myidPost = await call('/api/contributions', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { donorName: 'Siswa', domainChoice: 'myid', amount: 25000 },
    });
    assert.equal(myidPost.status, 201);
    assert.equal((await myidPost.json()).item.amount, 25000);

    // User tidak bisa mengubah status sendiri menjadi sukses
    assert.equal((await call(`/api/contributions/${comItem.id}`, {
      method: 'PATCH', cookie: 'bdp_at=user-jwt', body: { status: 'sukses' },
    })).status, 403);

    // Sebelum sukses, belum muncul di papan apresiasi publik
    const before = await (await call('/api/contributions')).json();
    assert.equal(before.wall.length, 0);
    assert.equal(before.stats.proses, 2);

    const confirm = await call(`/api/contributions/${comItem.id}`, {
      method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { status: 'sukses' },
    });
    assert.equal(confirm.status, 200);
    const after = await (await call('/api/contributions')).json();
    assert.equal(after.wall.length, 1);
    assert.equal(after.stats.suksesAmount, 3111);
    assert.equal(after.stats.comVotes, 1);
    assert.equal(after.stats.myidVotes, 1);
    pass('Kontribusi: butuh ≥1 izin, .com dipaksa Rp 3.111, status awal proses, konfirmasi sukses khusus admin & memperbarui statistik');
  }

  // 13. Room Chat: buat publik/privat PIN 6 digit, batas kapasitas, privasi pesan & hapus histori saat tutup
  {
    const badPin = await call('/api/rooms', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { name: 'Salah PIN', maxMembers: 5, isPrivate: true, pin: '12ab' },
    });
    assert.equal(badPin.status, 400);

    const created = await call('/api/rooms', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { name: 'Ruang Privat Uji', maxMembers: 2, isPrivate: true, pin: '112233' },
    });
    assert.equal(created.status, 201);
    const roomId = (await created.json()).id;

    // Tamu & non-anggota melihat kartu room tetapi tidak bisa membaca pesan
    const guestView = await (await call(`/api/rooms/${roomId}`)).json();
    assert.equal(guestView.room.memberCount, 1, 'pembuat otomatis bergabung');
    assert.equal(guestView.room.canRead, false);

    // Anggota mengirim pesan
    const msg = await call(`/api/rooms/${roomId}/messages`, {
      method: 'POST', cookie: 'bdp_at=user-jwt', body: { body: 'Pesan rahasia pertama' },
    });
    assert.equal(msg.status, 201);

    // Admin mencoba gabung dengan PIN salah -> 403 / 28P01
    const wrongPin = await call(`/api/rooms/${roomId}/join`, {
      method: 'POST', cookie: 'bdp_at=admin-jwt', body: { pin: '999999' },
    });
    assert.equal(wrongPin.status, 403);
    assert.equal((await wrongPin.json()).code, '28P01');

    // PIN benar (USER2) berhasil masuk dan membaca histori
    const okJoin = await call(`/api/rooms/${roomId}/join`, {
      method: 'POST', cookie: 'bdp_at=user2-jwt', body: { pin: '112233' },
    });
    assert.equal(okJoin.status, 200);
    const memberView = await (await call(`/api/rooms/${roomId}`, { cookie: 'bdp_at=user2-jwt' })).json();
    assert.equal(memberView.room.canRead, true);
    assert.equal(memberView.messages.length, 1);

    // Room penuh (2/2) -> admin (belum bergabung) ditolak
    const fullJoin = await call(`/api/rooms/${roomId}/join`, {
      method: 'POST', cookie: 'bdp_at=admin-jwt', body: { pin: '112233' },
    });
    assert.equal(fullJoin.status, 400);
    assert.ok((await fullJoin.json()).error.includes('penuh'));

    // Non-kreator (USER2) tidak bisa menutup room
    assert.equal((await call(`/api/rooms/${roomId}/close`, { method: 'POST', cookie: 'bdp_at=user2-jwt' })).status, 403);

    // Kreator menutup room -> seluruh pesan, anggota & PIN terhapus
    const close = await call(`/api/rooms/${roomId}/close`, { method: 'POST', cookie: 'bdp_at=user-jwt' });
    assert.equal(close.status, 200);
    assert.equal(db.chat_messages.filter((m) => m.room_id === roomId).length, 0);
    assert.equal(db.room_members.filter((m) => m.room_id === roomId).length, 0);
    assert.equal(db.room_secrets.filter((s) => s.room_id === roomId).length, 0);
    const afterClose = await call(`/api/rooms/${roomId}`, { cookie: 'bdp_at=user-jwt' });
    assert.equal(afterClose.status, 404);
    assert.equal((await afterClose.json()).code, 'ROOM_CLOSED');
    pass('Room Chat: PIN 6 digit wajib untuk privat, PIN salah 28P01, batas kapasitas, pesan hanya untuk anggota, tutup room menghapus histori (CASCADE)');
  }

  // 14. Sorotan: 1 per user, butuh izin menulis/mengedit, kepemilikan ditegakkan
  {
    const noWrite = await call('/api/highlights', {
      method: 'POST', cookie: 'bdp_at=user2-jwt',
      body: { kind: 'image', title: 'X', mediaUrl: 'https://cdn.example.com/a.jpg' },
    });
    assert.equal(noWrite.status, 403, 'user tanpa izin menulis tidak dapat membuat sorotan');

    const first = await call('/api/highlights', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { kind: 'video', title: 'Vlog PKL', mediaUrl: 'https://youtu.be/dQw4w9WgXcQ', body: 'Seru!' },
    });
    assert.equal(first.status, 201);
    const second = await call('/api/highlights', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { kind: 'thread', title: 'Utasan PKL', threadItems: [{ text: 'Bagian 1' }, { text: 'Bagian 2' }] },
    });
    assert.equal(second.status, 201);
    const list = await (await call('/api/highlights', { cookie: 'bdp_at=user-jwt' })).json();
    assert.equal(list.items.filter((h) => h.userId === USER_AUTH.id).length, 1, 'upsert menjaga maksimal 1 sorotan per user');
    assert.equal(list.mine.kind, 'thread');
    assert.equal(list.mine.threadItems.length, 2);

    // User lain (admin di sini boleh, user2 tanpa izin 403). Beri user2 canEdit lalu coba edit sorotan user1 -> 403.
    await call(`/api/admin/users/${USER2_AUTH.id}`, { method: 'PATCH', cookie: 'bdp_at=admin-jwt', body: { canEdit: true } });
    const foreignEdit = await call(`/api/highlights/${USER_AUTH.id}`, {
      method: 'PUT', cookie: 'bdp_at=user2-jwt',
      body: { kind: 'image', title: 'Bajak', mediaUrl: 'https://cdn.example.com/x.jpg' },
    });
    assert.equal(foreignEdit.status, 403);

    // Hapus milik sendiri berhasil
    assert.equal((await call(`/api/highlights/${USER_AUTH.id}`, { method: 'DELETE', cookie: 'bdp_at=user-jwt' })).status, 200);
    pass('Sorotan: wajib izin menulis, maksimal 1 per user (upsert), user berizin edit tetap tidak bisa mengubah sorotan orang lain');
  }

  // 15. Artikel kontributor & Pengaturan Kontribusi (catatan developer + banner)
  {
    // USER_AUTH punya canWrite, USER2 hanya canEdit
    const ownCreate = await call('/api/articles', {
      method: 'POST', cookie: 'bdp_at=user-jwt',
      body: { title: 'Artikel Kontributor', contentHtml: '<p>Isi kontributor</p>', featured: true },
    });
    assert.equal(ownCreate.status, 201);
    const ownItem = (await ownCreate.json()).item;
    assert.equal(ownItem.featured, false, 'kontributor non-admin tidak dapat menjadikan artikelnya featured');

    const editOnlyCreate = await call('/api/articles', {
      method: 'POST', cookie: 'bdp_at=user2-jwt',
      body: { title: 'Tidak Boleh', contentHtml: '<p>x</p>' },
    });
    assert.equal(editOnlyCreate.status, 403, 'izin mengedit saja tidak dapat membuat artikel baru');

    // Edit artikel orang lain (milik admin dari tes 6) oleh USER2 -> 403
    const adminArticle = db.articles.find((a) => a.author_id === ADMIN_AUTH.id);
    const foreignArticle = await call(`/api/articles/${adminArticle.id}`, {
      method: 'PUT', cookie: 'bdp_at=user2-jwt',
      body: { title: 'Bajak', contentHtml: '<p>bajak</p>' },
    });
    assert.equal(foreignArticle.status, 403);

    // Daftar ?all=1 untuk kontributor hanya memuat artikel miliknya
    const mineAll = await (await call('/api/articles?all=1', { cookie: 'bdp_at=user-jwt' })).json();
    assert.equal(mineAll.items.length, 1);
    assert.equal(mineAll.items[0].id, ownItem.id);

    // Pengaturan Kontribusi oleh admin tampil di /api/config publik
    const saveKontribusi = await call('/api/admin/settings', {
      method: 'PUT', cookie: 'bdp_at=admin-jwt',
      body: { kontribusi: { developerNote: 'Catatan dev uji Worker.', bannerUrl: 'https://cdn.example.com/banner-kontribusi.jpg' } },
    });
    assert.equal(saveKontribusi.status, 200);
    const pubCfg = await (await call('/api/config')).json();
    assert.equal(pubCfg.kontribusi.developerNote, 'Catatan dev uji Worker.');
    assert.equal(pubCfg.assets['kontribusi.banner']?.url, 'https://cdn.example.com/banner-kontribusi.jpg');
    pass('Artikel kontributor: canWrite membuat (tanpa featured), canEdit tidak bisa membuat/membajak artikel orang lain; pengaturan Kontribusi live di /api/config');
  }

  // 16. Preview WhatsApp / Open Graph: default komunitas alumni & per-sorotan GET /sorotan/:id
  {
    const spaHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.ok(spaHtml.includes('<!-- bdp-og:start -->') && spaHtml.includes('<!-- bdp-og:end -->'), 'index.html memiliki blok OG default');
    assert.ok(spaHtml.includes('Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)'), 'deskripsi OG komunitas alumni BDP');
    assert.ok(spaHtml.includes('https://bdpsukses.my.id/assets/portal/og-preview.jpg'), 'og:image default absolut');

    const ogEnv = {
      ...BASE_ENV,
      ASSETS: {
        fetch: async (req) => {
          const p = new URL(req.url).pathname;
          if (p === '/index.html' || p === '/') {
            return new Response(spaHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          }
          return new Response(`ASSET:${p}`, { status: 200 });
        },
      },
    };

    // Posting gambar + caption oleh user berizin; judul mengandung karakter HTML & kutip untuk uji anti-XSS.
    const created = await call('/api/highlights', {
      method: 'POST', cookie: 'bdp_at=user-jwt', env: ogEnv,
      body: {
        kind: 'image',
        title: 'Karya <script>alert(1)</script> & "Etalase"',
        mediaUrl: 'https://cdn.example.com/karya-etalase.jpg',
        body: 'Praktik menyusun display produk & melayani pelanggan saat PKL.',
      },
    });
    assert.equal(created.status, 201);
    const createdItem = (await created.json()).item;
    assert.equal(createdItem.id, USER_AUTH.id, 'mapHighlight menyertakan id untuk URL share');

    const shareRes = await call(`/sorotan/${USER_AUTH.id}`, { env: ogEnv });
    assert.equal(shareRes.status, 200);
    assert.match(shareRes.headers.get('content-type') || '', /text\/html/);
    assert.match(shareRes.headers.get('cache-control') || '', /s-maxage=300/);
    const shareHtml = await shareRes.text();
    assert.equal((shareHtml.match(/<!-- bdp-og:start -->/g) || []).length, 1, 'blok OG tidak ganda');
    assert.ok(!shareHtml.includes('<script>alert(1)</script>'), 'judul sorotan tidak menyuntikkan HTML mentah');
    assert.ok(shareHtml.includes('Karya &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Etalase&quot;'), 'judul OG di-escape');
    assert.ok(shareHtml.includes('content="article"'), 'og:type article');
    assert.ok(shareHtml.includes('Praktik menyusun display produk &amp; melayani pelanggan saat PKL.'), 'caption masuk og:description');
    assert.ok(shareHtml.includes(`property="og:url" content="https://bdpsukses.example.com/sorotan/${USER_AUTH.id}"`), 'og:url kanonik per sorotan');
    assert.ok(shareHtml.includes('property="og:image" content="https://cdn.example.com/karya-etalase.jpg"'), 'og:image memakai gambar sorotan');
    assert.ok(shareHtml.includes('property="og:image:type" content="image/jpeg"'), 'MIME gambar sorotan');
    assert.ok(shareHtml.includes('name="twitter:card" content="summary_large_image"'), 'twitter card large image');
    assert.ok(shareHtml.includes('spa-bootstrap:start'), 'HTML SPA tetap utuh untuk browser');

    // Edit menjadi video YouTube + caption -> thumbnail YouTube & og:video otomatis.
    const toVideo = await call(`/api/highlights/${USER_AUTH.id}`, {
      method: 'PUT', cookie: 'bdp_at=user-jwt', env: ogEnv,
      body: { kind: 'video', title: '', mediaUrl: 'https://youtu.be/dQw4w9WgXcQ', body: 'Dokumentasi video kunjungan industri BDP.' },
    });
    assert.equal(toVideo.status, 200);
    const videoHtml = await (await call(`/sorotan/${USER_AUTH.id}`, { env: ogEnv })).text();
    assert.ok(videoHtml.includes('property="og:image" content="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"'), 'thumbnail YouTube untuk preview');
    assert.ok(videoHtml.includes('property="og:video" content="https://www.youtube.com/watch?v=dQw4w9WgXcQ"'), 'og:video YouTube');
    assert.ok(videoHtml.includes('Dokumentasi video kunjungan industri BDP.'), 'caption video masuk OG');

    // HEAD untuk crawler & ID tidak dikenal / tanpa secret -> tetap 200 dengan OG default komunitas.
    const headRes = await call(`/sorotan/${USER_AUTH.id}`, { method: 'HEAD', env: ogEnv });
    assert.equal(headRes.status, 200);
    const unknownHtml = await (await call('/sorotan/99999999-0000-4000-8000-000000000009', { env: ogEnv })).text();
    assert.ok(unknownHtml.includes('Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)'), 'ID tak dikenal memakai deskripsi komunitas');
    assert.ok(unknownHtml.includes('property="og:image" content="https://bdpsukses.example.com/assets/portal/og-preview.jpg"'), 'fallback og-preview.jpg');
    const noSecretHtml = await (await call(`/sorotan/${USER_AUTH.id}`, { env: { ASSETS: ogEnv.ASSETS } })).text();
    assert.ok(noSecretHtml.includes('Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran)'), 'tanpa secret tetap mengembalikan OG default');

    // Helper murni: URL relatif unggahan dibuat absolut; javascript: ditolak; MP4 memiliki og:video.
    const relMeta = buildHighlightOgMeta({ userId: USER_AUTH.id, kind: 'image', mediaUrl: '/media/foto.png', title: '', body: '' }, 'https://bdpsukses.my.id');
    assert.equal(relMeta.image, 'https://bdpsukses.my.id/media/foto.png');
    const badMeta = buildHighlightOgMeta({ userId: USER_AUTH.id, kind: 'image', mediaUrl: 'javascript:alert(1)', title: '', body: '' }, 'https://bdpsukses.my.id');
    assert.equal(badMeta.image, 'https://bdpsukses.my.id/assets/portal/og-preview.jpg');
    const mp4Meta = buildHighlightOgMeta({ userId: USER_AUTH.id, kind: 'video', mediaUrl: 'https://cdn.example.com/video.mp4', title: '', body: '' }, 'https://bdpsukses.my.id');
    assert.equal(mp4Meta.videoUrl, 'https://cdn.example.com/video.mp4');
    assert.equal(mp4Meta.videoType, 'video/mp4');

    await call(`/api/highlights/${USER_AUTH.id}`, { method: 'DELETE', cookie: 'bdp_at=user-jwt', env: ogEnv });
    pass('Preview WhatsApp/OG: default komunitas alumni BDP & /sorotan/:id (gambar/video+caption, thumbnail YouTube, anti-XSS, fallback aman)');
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

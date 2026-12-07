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
  permissions: { canWrite: false, canEdit: false, canUpload: false, hasAny: false },
  profile: { headline: '', bio: '', occupation: '', bannerUrl: '', links: [], customized: false },
};
const PERMITTED_USER = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'kontributor@gmail.com',
  name: 'Kontributor BDP',
  avatar: '',
  role: 'user',
  status: 'active',
  permissions: { canWrite: true, canEdit: true, canUpload: true, hasAny: true },
  profile: { headline: 'Alumni BDP 2026', bio: 'Suka ritel.', occupation: 'Admin E-Commerce', bannerUrl: '', links: [], customized: true },
};

async function waitFor(fn, label = 'kondisi DOM', timeout = 6000) {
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

/** Stub konteks WebGL2 no-op agar efek Three.js/OGL (mis. /ujikom-2026) aman di jsdom tanpa GPU. */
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

function createApp(pathname, { user = null, configOverrides = {}, mockApi, onNavigation, extraBeforeParse } = {}) {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (err) => {
    // jsdom tidak mengimplementasikan scrollIntoView / navigation pada <a target=_blank> / location.assign
    if (/Not implemented: (navigation|window\.scrollTo|HTMLElement\.prototype\.scrollIntoView)/.test(err.message)) {
      if (/Not implemented: navigation/.test(err.message)) onNavigation?.();
      return;
    }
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
      window.HTMLCanvasElement.prototype.getContext = function (type) {
        if (String(type).startsWith('webgl') || type === 'experimental-webgl') return createWebGLStub(this);
        return null;
      };
      window.WebGL2RenderingContext = window.WebGL2RenderingContext || function () {};
      window.WebGLRenderingContext = window.WebGLRenderingContext || function () {};
      window.HTMLMediaElement.prototype.play = () => Promise.resolve();
      window.HTMLMediaElement.prototype.pause = () => {};
      window.HTMLMediaElement.prototype.load = () => {};
      window.confirm = () => true;
      window.prompt = () => null;

      const baseConfig = { configured: Boolean(user || Object.keys(configOverrides).length), ...configOverrides };
      window.fetch = async (input, init = {}) => {
        const url = String(typeof input === 'string' ? input : input.url);
        const u = new URL(url, 'http://localhost:4173');
        if (mockApi) {
          const custom = await mockApi(u, init);
          if (custom) return custom;
        }
        if (u.pathname === '/api/config') return jsonResponse(baseConfig);
        if (u.pathname === '/api/auth/me') return jsonResponse({ user });
        if (u.pathname === '/api/auth/logout') return jsonResponse({ ok: true });
        if (u.pathname === '/api/articles') {
          if (u.searchParams.get('all') === '1' && user?.role !== 'admin' && !user?.permissions?.hasAny) {
            return jsonResponse({ error: 'Memerlukan izin menulis/mengedit.' }, 403);
          }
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
      extraBeforeParse?.(window);
    },
  });
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    dom.window.eval(match[1]);
  }
  dom.window.eval(bundle);
  return dom;
}

async function closeDom(dom) {
  await sleep(60);
  dom.window.close();
}

function click(window, el) {
  assert.ok(el, 'Elemen yang diklik harus ada');
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
}

function setInput(window, el, value) {
  const tag = el.tagName;
  const proto = tag === 'TEXTAREA'
    ? window.HTMLTextAreaElement.prototype
    : tag === 'SELECT'
      ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new window.Event(tag === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}

function createCommunityMock(initialUser) {
  const state = {
    currentUser: initialUser ? JSON.parse(JSON.stringify(initialUser)) : null,
    contributions: [],
    lastContributionBody: null,
    lastUserPatch: null,
    rooms: [
      {
        id: '44444444-4444-4444-8444-444444444441',
        name: 'Nongkrong Alumni',
        isPrivate: false, maxMembers: 20, memberCount: 2, isFull: false,
        creatorId: PERMITTED_USER.id, creatorName: 'Kontributor BDP', creatorAvatar: '',
        createdAt: '2026-12-06T08:00:00Z', isMember: false, isCreator: false,
        previewMembers: [{ id: PERMITTED_USER.id, name: 'Kontributor BDP', avatar: '' }],
        members: [
          { id: PERMITTED_USER.id, name: 'Kontributor BDP', avatar: '', isCreator: true },
          { id: NORMAL_USER.id, name: 'Siswa BDP', avatar: '', isCreator: false },
        ],
        messages: [],
      },
      {
        id: '44444444-4444-4444-8444-444444444442',
        name: 'Panitia Reuni Privat',
        isPrivate: true, pin: '654321', maxMembers: 5, memberCount: 1, isFull: false,
        creatorId: PERMITTED_USER.id, creatorName: 'Kontributor BDP', creatorAvatar: '',
        createdAt: '2026-12-06T09:00:00Z', isMember: false, isCreator: false,
        previewMembers: [{ id: PERMITTED_USER.id, name: 'Kontributor BDP', avatar: '' }],
        members: [{ id: PERMITTED_USER.id, name: 'Kontributor BDP', avatar: '', isCreator: true }],
        messages: [],
      },
    ],
    highlights: [
      {
        userId: PERMITTED_USER.id,
        kind: 'image',
        title: 'Momen Sidang 2026',
        body: 'Alhamdulillah lulus semua!',
        mediaUrl: 'https://cdn.example.com/sidang.jpg',
        threadItems: [],
        createdAt: '2026-12-06T07:00:00Z',
        updatedAt: '2026-12-06T07:00:00Z',
        author: { id: PERMITTED_USER.id, name: 'Kontributor BDP', avatar: '', headline: 'Alumni BDP 2026' },
      },
    ],
    adminUsers: [
      { id: ADMIN_USER.id, email: ADMIN_USER.email, full_name: 'Servindo Admin', avatar_url: '', role: 'admin', status: 'active', can_write: false, can_edit: false, can_upload: false, last_sign_in_at: '2026-12-06T08:00:00Z', articleCount: 2, isPrimaryAdmin: true },
      { id: NORMAL_USER.id, email: NORMAL_USER.email, full_name: 'Siswa BDP', avatar_url: '', role: 'user', status: 'active', can_write: false, can_edit: false, can_upload: false, last_sign_in_at: '2026-12-05T08:00:00Z', articleCount: 0, isPrimaryAdmin: false },
    ],
  };

  const roomSummary = (r) => {
    const { pin, messages, members, ...rest } = r;
    return {
      ...rest,
      memberCount: members.length,
      isFull: members.length >= r.maxMembers,
      isMember: Boolean(state.currentUser && members.some((m) => m.id === state.currentUser.id)),
      isCreator: state.currentUser?.id === r.creatorId,
      previewMembers: members.slice(0, 6).map((m) => ({ id: m.id, name: m.name, avatar: m.avatar || '' })),
    };
  };

  const mockApi = async (u, init = {}) => {
    const method = String(init.method || 'GET').toUpperCase();
    const body = init.body ? JSON.parse(init.body) : null;
    const me = state.currentUser;
    const p = u.pathname;

    if (p === '/api/auth/me') return jsonResponse({ user: me ? { ...me, profile: me.profile ? { ...me.profile } : undefined } : null });
    if (p === '/api/profile') {
      if (method === 'GET') return jsonResponse({ profile: me });
      if (method === 'PUT') {
        me.name = body.name;
        me.profile = { ...me.profile, ...body, customized: true };
        return jsonResponse({ ok: true, profile: { id: me.id, name: me.name, avatar: me.avatar, ...me.profile } });
      }
    }
    if (p === '/api/contributions') {
      if (method === 'GET') {
        const sukses = state.contributions.filter((c) => c.status === 'sukses');
        return jsonResponse({
          stats: {
            total: state.contributions.length,
            sukses: sukses.length,
            proses: state.contributions.length - sukses.length,
            comVotes: state.contributions.filter((c) => c.domainChoice === 'com').length,
            myidVotes: state.contributions.filter((c) => c.domainChoice === 'myid').length,
            suksesAmount: sukses.reduce((s, c) => s + c.amount, 0),
          },
          wall: sukses.map((c) => ({ donorName: c.donorName, domainChoice: c.domainChoice, confirmedAt: c.confirmedAt })),
          mine: state.contributions.filter((c) => c.userId === me?.id),
          all: me?.role === 'admin' && u.searchParams.get('all') === '1' ? state.contributions : null,
        });
      }
      if (method === 'POST') {
        state.lastContributionBody = body;
        const item = {
          id: `55555555-5555-4555-8555-${String(state.contributions.length + 1).padStart(12, '0')}`,
          userId: me.id, donorName: body.donorName, domainChoice: body.domainChoice,
          amount: body.domainChoice === 'com' ? 3111 : body.amount, note: body.note || '',
          status: 'proses', createdAt: '2026-12-06T10:00:00Z', confirmedAt: null, user: { name: me.name },
        };
        state.contributions.unshift(item);
        return jsonResponse({ ok: true, item }, 201);
      }
    }
    const contribMatch = p.match(/^\/api\/contributions\/([^/]+)$/);
    if (contribMatch && method === 'PATCH') {
      const item = state.contributions.find((c) => c.id === contribMatch[1]);
      item.status = body.status;
      item.confirmedAt = body.status === 'sukses' ? '2026-12-06T10:05:00Z' : null;
      return jsonResponse({ ok: true, item });
    }
    if (p === '/api/admin/users' && method === 'GET') {
      const permitted = state.adminUsers.filter((x) => x.role === 'admin' || x.can_write || x.can_edit || x.can_upload).length;
      return jsonResponse({
        items: state.adminUsers, total: state.adminUsers.length, page: 1, perPage: 15,
        stats: { totalUsers: state.adminUsers.length, totalAdmins: 1, activeLast7Days: 2, permittedUsers: permitted },
      });
    }
    const userMatch = p.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (userMatch && method === 'PATCH') {
      state.lastUserPatch = body;
      const row = state.adminUsers.find((x) => x.id === userMatch[1]);
      if (body.canWrite !== undefined) row.can_write = body.canWrite;
      if (body.canEdit !== undefined) row.can_edit = body.canEdit;
      if (body.canUpload !== undefined) row.can_upload = body.canUpload;
      return jsonResponse({ ok: true, item: row });
    }
    if (p === '/api/rooms' && method === 'GET') {
      return jsonResponse({ items: state.rooms.map(roomSummary), total: state.rooms.length });
    }
    if (p === '/api/rooms' && method === 'POST') {
      const id = '44444444-4444-4444-8444-444444444499';
      state.rooms.unshift({
        id, name: body.name, isPrivate: body.isPrivate, pin: body.pin, maxMembers: body.maxMembers,
        creatorId: me.id, creatorName: me.name, creatorAvatar: '', createdAt: '2026-12-06T11:00:00Z',
        members: [{ id: me.id, name: me.name, avatar: '', isCreator: true }], messages: [],
      });
      return jsonResponse({ ok: true, id }, 201);
    }
    const joinMatch = p.match(/^\/api\/rooms\/([^/]+)\/join$/);
    if (joinMatch && method === 'POST') {
      const room = state.rooms.find((r) => r.id === joinMatch[1]);
      if (!room) return jsonResponse({ error: 'Room sudah ditutup.' }, 404);
      if (room.isPrivate && room.pin !== body.pin) return jsonResponse({ error: 'PIN salah. Periksa kembali 6 digit PIN room.' }, 401);
      if (!room.members.some((m) => m.id === me.id)) room.members.push({ id: me.id, name: me.name, avatar: '', isCreator: false });
      return jsonResponse({ ok: true, joined: true });
    }
    const closeMatch = p.match(/^\/api\/rooms\/([^/]+)\/close$/);
    if (closeMatch && method === 'POST') {
      const room = state.rooms.find((r) => r.id === closeMatch[1]);
      room.messages = [];
      room.members = [];
      state.rooms = state.rooms.filter((r) => r.id !== closeMatch[1]);
      return jsonResponse({ ok: true, deletedHistory: true });
    }
    const msgMatch = p.match(/^\/api\/rooms\/([^/]+)\/messages$/);
    if (msgMatch && method === 'POST') {
      const room = state.rooms.find((r) => r.id === msgMatch[1]);
      const item = { id: `66666666-6666-4666-8666-${String(room.messages.length + 1).padStart(12, '0')}`, roomId: room.id, userId: me.id, body: body.body, createdAt: '2026-12-06T11:01:00Z', authorName: me.name, authorAvatar: '' };
      room.messages.push(item);
      return jsonResponse({ ok: true, item }, 201);
    }
    const roomMatch = p.match(/^\/api\/rooms\/([^/]+)$/);
    if (roomMatch && method === 'GET') {
      const room = state.rooms.find((r) => r.id === roomMatch[1]);
      if (!room) return jsonResponse({ error: 'Room ini sudah ditutup / dibubarkan.', code: 'ROOM_CLOSED' }, 404);
      const summary = roomSummary(room);
      const canRead = summary.isMember || me?.role === 'admin';
      return jsonResponse({ room: { ...summary, members: room.members, canRead }, messages: canRead ? room.messages : [] });
    }
    if (p === '/api/highlights') {
      if (method === 'GET') {
        return jsonResponse({ items: state.highlights, total: state.highlights.length, mine: state.highlights.find((h) => h.userId === me?.id) || null });
      }
      if (method === 'POST') {
        if (state.highlights.some((h) => h.userId === me.id)) return jsonResponse({ error: 'Setiap pengguna hanya dapat memiliki 1 Sorotan.' }, 409);
        const item = { id: me.id, userId: me.id, ...body, createdAt: '2026-12-06T12:00:00Z', updatedAt: '2026-12-06T12:00:00Z', author: { id: me.id, name: me.name, avatar: '', headline: '' } };
        state.highlights.unshift(item);
        return jsonResponse({ ok: true, item }, 201);
      }
    }
    const hlMatch = p.match(/^\/api\/highlights\/([^/]+)$/);
    if (hlMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const target = decodeURIComponent(hlMatch[1]);
      if (target !== me?.id && me?.role !== 'admin') return jsonResponse({ error: 'Bukan pemilik sorotan.' }, 403);
      const idx = state.highlights.findIndex((h) => h.userId === target);
      if (method === 'DELETE') {
        if (idx >= 0) state.highlights.splice(idx, 1);
        return jsonResponse({ ok: true });
      }
      if (idx === -1) return jsonResponse({ error: 'Sorotan tidak ditemukan.' }, 404);
      const updated = { ...state.highlights[idx], ...body, id: target, userId: target, updatedAt: '2026-12-06T13:00:00Z' };
      state.highlights[idx] = updated;
      return jsonResponse({ ok: true, item: updated });
    }
    return null;
  };

  return { state, mockApi };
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
    await closeDom(dom);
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
    await closeDom(dom);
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
    await closeDom(dom);
  }

  {
    const dom = createApp('/artikel/artikel-yang-tidak-ada');
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Artikel tidak ditemukan')), '404 artikel');
    assert.ok(doc.querySelector('.bdp-ed-empty a[href="/artikel"]'));
    pass('Slug tidak dikenal menampilkan state "Artikel tidak ditemukan" tanpa crash');
    await closeDom(dom);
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
    await closeDom(dom);
  }

  {
    const dom = createApp('/admin/users', { user: NORMAL_USER });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Akses Khusus Admin')), 'gerbang user biasa');
    assert.ok(doc.querySelector('.bdp-header-user-trigger')?.textContent.includes('User'));
    assert.ok(!(doc.querySelector('.bdp-sidebar-section-label')), 'Menu Admin Panel tidak muncul untuk role user');
    pass('User biasa melihat badge "User", tanpa menu Admin Panel, dan ditolak (403) dari /admin/users');
    await closeDom(dom);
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
    await closeDom(dom);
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
    await closeDom(dom);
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
    await closeDom(dom);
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
    await closeDom(dom);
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
    await closeDom(dom);
  }

  // =========================================================================
  // E. Regresi halaman lama
  // =========================================================================
  for (const [route, expected] of [['/about', 'Bisnis Daring & Pemasaran'], ['/ujikom-2026', 'Ujikom 2026']]) {
    const dom = createApp(route);
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes(expected)), `regresi ${route}`);
    pass(`Regresi: halaman ${route} tetap berfungsi normal`);
    await closeDom(dom);
  }

  // =========================================================================
  // F. Header adaptif scroll, logo SMK Globin, urutan menu & sidemenu
  // =========================================================================
  {
    const dom = createApp('/');
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Building Dreams Together')), 'Home render F');

    const header = doc.querySelector('header.bdp-site-header');
    assert.ok(header.className.includes('bdp-header-top'), 'Header di scrollY=0 datar tanpa kartu');
    assert.ok(!header.className.includes('bdp-header-scrolled'));
    await waitFor(() => assert.equal(doc.querySelector('header img[alt="BDP Logo"]')?.getAttribute('src'), '/assets/portal/logo-smk-globin.png'), 'logo SMK Globin default');
    assert.equal(doc.querySelector('link[rel="icon"]')?.getAttribute('href'), '/favicon.png', 'favicon default');
    assert.ok(doc.querySelector('nav.bdp-sidemenu-nav'), 'Sidemenu memiliki kelas padding bawah');
    const sidemenu = doc.querySelector('.bdp-sidemenu');
    assert.ok(sidemenu, 'Sidemenu dirender');
    assert.ok(!header.querySelector('.bdp-sidemenu'), 'Sidemenu TIDAK berada di dalam <header> (bebas dari containing-block backdrop-filter)');
    assert.ok(doc.querySelector('.bdp-app-shell > header.bdp-site-header + .bdp-sidemenu'), 'Sidemenu menjadi sibling tepat setelah <header>');
    const sidemenuClassAtTop = sidemenu.className;

    // Judul teks header dipindah ke header sidemenu menggantikan "Navigator".
    assert.ok(!header.querySelector('h1') && !header.textContent.includes('BDP 2023-2026'), 'Judul teks di header atas dihapus');
    assert.equal(header.querySelector('.bdp-header-logo-link')?.getAttribute('aria-label'), 'BDP 2023-2026 — Beranda', 'Link logo header tetap aksesibel');
    const sideHead = doc.querySelector('.bdp-sidemenu-head');
    assert.ok(!sideHead?.textContent.includes('Navigator'), 'Teks Navigator dihapus dari header sidemenu');
    assert.equal(sideHead?.querySelector('.bdp-sidemenu-brand .bdp-sidemenu-title')?.textContent, 'BDP 2023-2026', 'Judul BDP 2023-2026 tampil di header sidemenu');
    await waitFor(
      () => assert.equal(sideHead?.querySelector('.bdp-sidemenu-brand-logo')?.getAttribute('src'), '/assets/portal/logo-smk-globin.png'),
      'logo brand sidemenu mengikuti override global.header-logo',
    );

    const navLabels = [...doc.querySelectorAll('nav a')].map((a) => a.textContent.trim());
    const idxArtikel = navLabels.indexOf('Artikel');
    const idxSorotan = navLabels.indexOf('Sorotan');
    const idxRoomChat = navLabels.indexOf('Room Chat');
    const idxMore = navLabels.indexOf('More');
    const idxAbout = navLabels.indexOf('About');
    assert.ok(idxArtikel > navLabels.indexOf('Memo'), 'Artikel berada di dekat bagian bawah');
    assert.equal(idxSorotan, idxArtikel + 1, 'Sorotan di sidemenu tepat setelah Artikel');
    assert.equal(idxRoomChat, idxSorotan + 1, 'Room Chat di sidemenu tepat setelah Sorotan');
    assert.equal(idxMore, idxRoomChat + 1, 'Artikel, Sorotan & Room Chat tepat sebelum More');
    assert.equal(idxAbout, idxMore + 1, 'Menu komunitas berada sebelum About');
    assert.equal(sidemenu.querySelector('nav a[href="/sorotan"]')?.hasAttribute('aria-current'), false, 'Sorotan belum aktif di Home');
    assert.equal(sidemenu.querySelector('nav a[href="/"]')?.getAttribute('aria-current'), 'page', 'Home aktif di sidemenu');

    Object.defineProperty(window, 'scrollY', { value: 140, configurable: true, writable: true });
    window.dispatchEvent(new window.Event('scroll'));
    await waitFor(() => assert.ok(header.className.includes('bdp-header-scrolled')), 'header jadi kartu transparan saat scroll');
    assert.equal(sidemenu.className, sidemenuClassAtTop, 'Kelas sidemenu tidak berubah saat header memakai kartu');

    window.scrollY = 0;
    window.dispatchEvent(new window.Event('scroll'));
    await waitFor(() => assert.ok(header.className.includes('bdp-header-top')), 'header kembali datar di puncak');
    assert.equal(sidemenu.className, sidemenuClassAtTop, 'Kelas sidemenu tidak berubah saat header kembali datar');
    pass('Header datar↔kartu saat scroll; judul pindah ke header sidemenu (tanpa Navigator); Sorotan + Room Chat di sidemenu sebelum More/About');
    await closeDom(dom);
  }

  // Home Hero: 2 tombol lama dihapus -> 1 CTA profesional "Jelajahi" menuju /sorotan.
  {
    const dom = createApp('/', { user: null, mockApi: createCommunityMock(null).mockApi });
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Building Dreams Together')), 'Home hero tampil');
    const wrap = doc.querySelector('main .bdp-home-cta-wrap');
    assert.ok(wrap, 'wrapper CTA Home tersedia');
    assert.equal(wrap.children.length, 1, 'hanya 1 elemen CTA di hero');
    const cta = wrap.querySelector('a.bdp-home-explore-cta');
    assert.ok(cta, 'CTA memakai komponen profesional bdp-home-explore-cta');
    assert.equal(cta.textContent.trim(), 'Jelajahi', 'label tombol persis Jelajahi');
    assert.equal(cta.getAttribute('href'), '/sorotan', 'CTA mengarah ke /sorotan');
    assert.ok(!doc.querySelector('main .uiverse-button'), 'tombol Uiverse lama dihapus');
    assert.ok(!doc.querySelector('main section')?.textContent.includes('Lihat Galeri'), 'tombol Lihat Galeri lama dihapus');
    assert.equal(doc.querySelectorAll('main section .cartoon-button').length, 0, 'tidak ada tombol kartun lama di hero');
    click(window, cta);
    await waitFor(() => assert.equal(window.location.pathname, '/sorotan'), 'klik Jelajahi berpindah ke /sorotan');
    await waitFor(() => assert.ok(doc.querySelector('main .bdp-sorotan-card')), 'halaman Sorotan tampil setelah klik Jelajahi');
    pass('Home: 2 tombol lama diganti 1 tombol profesional "Jelajahi" yang mengarah ke /sorotan');
    await closeDom(dom);
  }

  // =========================================================================
  // G. Kata Kita tanpa animasi background & Challenge Success roadmap transparan
  // =========================================================================
  {
    const dom = createApp('/kata-kita');
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Pesan dan kesan dari keluarga besar BDP 2023-2026')), 'konten Kata Kita tetap ada');
    assert.equal(doc.querySelectorAll('main canvas').length, 0, 'Tidak ada kanvas shader di Kata Kita');
    assert.ok(doc.querySelector('header.bdp-site-header')?.className.includes('is-on-dark'), 'Header mode terang di atas latar gelap');
    Object.defineProperty(window, 'scrollY', { value: 100, configurable: true, writable: true });
    window.dispatchEvent(new window.Event('scroll'));
    await waitFor(() => {
      const h = doc.querySelector('header.bdp-site-header');
      assert.ok(h.className.includes('bdp-header-scrolled') && !h.className.includes('is-on-dark'));
    }, 'Header jadi kartu putih transparan di atas Kata Kita saat di-scroll');
    pass('Kata Kita: animasi background (canvas) dihapus, konten utuh, header terbaca di atas latar gelap & saat scroll');
    await closeDom(dom);
  }

  {
    const dom = createApp('/challenge-success', {
      configOverrides: { assets: { 'challenge-success.roadmap': { url: 'https://cdn.example.com/roadmap-kustom.png' } } },
    });
    const doc = dom.window.document;
    await waitFor(
      () => assert.equal(doc.querySelector('main img.bdp-roadmap-image')?.getAttribute('src'), 'https://cdn.example.com/roadmap-kustom.png'),
      'override roadmap live',
    );
    assert.equal(doc.querySelectorAll('main .cartoon-card').length, 1, 'Hanya kartu WE DID IT yang tersisa (kartu roadmap dihapus)');
    assert.ok(doc.body.textContent.includes('🏆 WE DID IT!'), 'Blok WE DID IT tetap ada');
    pass('Challenge Success: kartu & SVG min-w-[800px] diganti gambar roadmap transparan responsif (mengikuti override admin)');
    await closeDom(dom);
  }

  // =========================================================================
  // H. Izin per user: gerbang Kontribusi, Sidebar Kontributor & Buat Artikel
  // =========================================================================
  {
    const dom = createApp('/kontribusi', { user: NORMAL_USER, mockApi: createCommunityMock(NORMAL_USER).mockApi });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Khusus Kontributor Berizin')), 'Kontribusi tertutup untuk user tanpa izin');
    assert.ok(!doc.querySelector('.bdp-sidebar-section-label'), 'User tanpa izin tidak melihat label Admin/Kontributor');
    click(dom.window, doc.querySelector('.bdp-header-user-trigger'));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-header-dropdown')), 'dropdown user terbuka');
    const dd = doc.querySelector('.bdp-header-dropdown').textContent;
    assert.ok(dd.includes('Profil Saya') && !dd.includes('Room Chat') && !dd.includes('Sorotan'), 'Sorotan & Room Chat sudah dipindah dari dropdown header');
    assert.ok(doc.querySelector('.bdp-sidemenu nav a[href="/room-chat"]') && doc.querySelector('.bdp-sidemenu nav a[href="/sorotan"]'), 'Sorotan & Room Chat tersedia di sidemenu');
    assert.ok(!dd.includes('Kontribusi') && !dd.includes('Buat Artikel') && !dd.includes('Data User'), 'Menu berizin disembunyikan dari dropdown user tanpa izin');
    await closeDom(dom);
  }

  // Logout dari halaman mana pun (/profil) -> panggil API logout + redirect ke Dashboard (withBase('/')).
  {
    let logoutCalled = false;
    let navAttempted = 0;
    const baseMock = createCommunityMock(NORMAL_USER).mockApi;
    const dom = createApp('/profil', {
      user: NORMAL_USER,
      onNavigation: () => { navAttempted += 1; },
      mockApi: async (u, init) => {
        if (u.pathname === '/api/auth/logout' && init.method === 'POST') {
          logoutCalled = true;
          return jsonResponse({ ok: true });
        }
        return baseMock(u, init);
      },
    });
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.querySelector('.bdp-header-user-trigger')), 'user login tampil di /profil');
    click(window, doc.querySelector('.bdp-header-user-trigger'));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-header-dropdown')), 'dropdown user terbuka untuk logout');
    const logoutBtn = [...doc.querySelectorAll('.bdp-header-dropdown button')].find((b) => b.textContent.trim() === 'Keluar');
    assert.ok(logoutBtn, 'tombol Keluar tersedia');
    click(window, logoutBtn);
    await waitFor(() => {
      assert.ok(logoutCalled, 'POST /api/auth/logout dipanggil');
      assert.ok(navAttempted >= 1, 'window.location.assign ke Dashboard dipanggil setelah logout');
      assert.ok(doc.querySelector('.bdp-header-login-btn'), 'state user dibersihkan (kembali ke tombol Masuk)');
    }, 'logout memicu API logout + navigasi ke Dashboard');
    await closeDom(dom);

    const mediaSrc = readFileSync(join(ROOT, 'src', 'mediaInterceptor.js'), 'utf8').replace(
      "import catalog from '../shared/asset-catalog.json';",
      `const catalog = ${readFileSync(join(ROOT, 'shared', 'asset-catalog.json'), 'utf8')};`,
    );
    const { withBase } = await import(`data:text/javascript;base64,${Buffer.from(mediaSrc).toString('base64')}`);
    globalThis.window = { __BDP_BASENAME__: '/' };
    assert.equal(withBase('/'), '/', 'target logout di root domain = /');
    globalThis.window.__BDP_BASENAME__ = '/BdpSukses';
    assert.equal(withBase('/'), '/BdpSukses/', 'target logout di subfolder = /BdpSukses/');
    delete globalThis.window;
    pass('Logout dari /profil memanggil /api/auth/logout & otomatis redirect ke Dashboard (/ atau /BdpSukses/); Sorotan & Room Chat pindah ke sidemenu');
  }

  {
    const dom = createApp('/admin/buat-artikel', { user: NORMAL_USER });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.body.textContent.includes('Memerlukan Izin Menulis / Mengedit')), 'editor artikel tertutup untuk user tanpa izin');
    await closeDom(dom);

    const dom2 = createApp('/admin/buat-artikel', { user: PERMITTED_USER, mockApi: createCommunityMock(PERMITTED_USER).mockApi });
    const doc2 = dom2.window.document;
    await waitFor(() => assert.ok(doc2.querySelector('.bdp-word-page[contenteditable]')), 'kontributor berizin dapat membuka editor artikel');
    assert.ok(doc2.querySelector('.bdp-sidebar-section-label')?.textContent.includes('Kontributor'), 'label Kontributor tampil');
    assert.ok(doc2.querySelector('nav a[href="/kontribusi"]'), 'menu Kontribusi di sidebar kontributor');
    assert.ok(doc2.querySelector('nav a[href="/profil"]'), 'menu Profil Saya di sidebar kontributor');
    assert.ok(!doc2.querySelector('nav a[href="/admin/users"]'), 'Data User tetap khusus admin');
    assert.ok(![...doc2.querySelectorAll('.bdp-checkbox-card strong')].some((s) => s.textContent.includes('Jadikan Sorotan Utama')), 'Kontributor tidak bisa set artikel Featured');
    pass('User berizin: melihat menu Kontributor & bisa menulis artikel sendiri, tanpa akses Data User / Featured');
    await closeDom(dom2);
  }

  // =========================================================================
  // I. Profil pengguna: edit banner/nama/status/bio/pekerjaan/daftar URL
  // =========================================================================
  {
    const community = createCommunityMock(NORMAL_USER);
    const dom = createApp('/profil', { user: NORMAL_USER, mockApi: community.mockApi });
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.querySelector('.bdp-profile-card')), 'kartu profil saya tampil');
    click(window, [...doc.querySelectorAll('.bdp-com-page-actions button')].find((b) => b.textContent.includes('Edit Profil')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-profile-form')), 'form edit profil tampil');
    setInput(window, doc.getElementById('profil-nama'), 'Siswa BDP Hebat');
    setInput(window, doc.getElementById('profil-status'), 'Alumni BDP 2026 · Siap Kerja');
    setInput(window, doc.getElementById('profil-pekerjaan'), 'Digital Marketing di PT Toserba Yogya');
    setInput(window, doc.getElementById('profil-bio'), 'Lulusan BDP SMK Globin Bogor angkatan 2026.');
    click(window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('+ Tambah URL')));
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-profile-link-row').length, 1), 'baris URL ditambahkan');
    setInput(window, doc.querySelector('.bdp-profile-link-row input[type="text"]'), 'Instagram');
    setInput(window, doc.querySelector('.bdp-profile-link-row input[type="url"]'), 'https://instagram.com/siswabdp');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Simpan Perubahan Profil')));
    await waitFor(() => assert.ok(doc.body.textContent.includes('Profil berhasil disimpan!')), 'notifikasi sukses profil');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-profile-link-chip[href="https://instagram.com/siswabdp"]')), 'tautan tambahan tampil di profil');
    assert.ok(doc.querySelector('.bdp-profile-occupation')?.textContent.includes('Digital Marketing di PT Toserba Yogya'));
    await waitFor(() => assert.ok(
      doc.querySelector('.bdp-header-user-name')?.textContent.includes('Siswa BDP Hebat'),
      `header="${doc.querySelector('.bdp-header-user-name')?.textContent}" state="${community.state.currentUser.name}"`,
    ), 'nama di header ikut diperbarui');
    pass('Profil: user biasa dapat mengedit nama, status, pekerjaan, bio & menambah daftar URL; header ikut diperbarui');
    await closeDom(dom);
  }

  // =========================================================================
  // J. Kontribusi: 2 opsi domain, Rp 3.111 terkunci (.com), QRIS → proses → sukses
  // =========================================================================
  {
    const community = createCommunityMock(PERMITTED_USER);
    const dom = createApp('/kontribusi', {
      user: PERMITTED_USER,
      configOverrides: { kontribusi: { developerNote: 'Catatan developer kustom untuk kelas.' } },
      mockApi: community.mockApi,
    });
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok(doc.getElementById('kontribusi-domain')), 'form kontribusi tampil');
    assert.ok(doc.body.textContent.includes('Catatan developer kustom untuk kelas.'), 'catatan developer tampil');

    click(window, doc.querySelector('.bdp-contrib-banner-btn'));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-contrib-banner-full')), 'klik banner membuka modal foto penuh');
    click(window, doc.querySelector('.bdp-com-modal-head .bdp-com-icon-btn'));
    await waitFor(() => assert.ok(!doc.querySelector('.bdp-contrib-banner-full')), 'modal banner tertutup');

    const select = doc.getElementById('kontribusi-domain');
    assert.deepEqual([...select.options].map((o) => o.textContent), [
      'Ganti Domain pake .com biar profesional',
      'Mungkin my.id masih Worth it',
    ]);
    assert.ok(doc.querySelector('.bdp-locked-amount')?.textContent.includes('3.111'), '.com terkunci Rp. 3.111');

    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Bayar')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-qris-frame img')), 'modal QRIS terbuka');
    assert.equal(doc.querySelector('.bdp-qris-frame img').getAttribute('src'), '/assets/portal/qris-kontribusi.png');
    assert.ok(doc.querySelector('.bdp-qris-summary .is-total')?.textContent.includes('Rp. 3.111'));
    click(window, [...doc.querySelectorAll('.bdp-com-modal-foot button')].find((b) => b.textContent.includes('Saya Sudah Bayar')));
    await waitFor(() => assert.ok(doc.body.textContent.includes('status "proses"')), 'kontribusi tercatat proses');
    assert.equal(community.state.lastContributionBody.domainChoice, 'com');
    assert.equal(community.state.lastContributionBody.amount, 3111);
    await waitFor(() => assert.ok(doc.querySelector('.bdp-contrib-history .bdp-contrib-status.is-proses')), 'riwayat saya berstatus proses');

    setInput(window, select, 'myid');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-amount-input-wrap input')), 'myid membuka input nominal bebas');
    setInput(window, doc.querySelector('.bdp-amount-input-wrap input'), '25000');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Bayar')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-qris-summary .is-total')?.textContent.includes('25.000')), 'nominal bebas my.id dipakai');
    click(window, doc.querySelector('.bdp-com-modal-head .bdp-com-icon-btn'));
    pass('Kontribusi: banner modal + catatan developer, 2 opsi domain persis, .com terkunci Rp. 3.111, QRIS Boosteryuk → status proses, my.id bebas');
    await closeDom(dom);
  }

  {
    const community = createCommunityMock(ADMIN_USER);
    community.state.contributions.push({
      id: '55555555-5555-4555-8555-000000000001', userId: PERMITTED_USER.id, donorName: 'Kontributor BDP',
      domainChoice: 'com', amount: 3111, note: '', status: 'proses', createdAt: '2026-12-06T10:00:00Z', user: { name: 'Kontributor BDP' },
    });
    const dom = createApp('/kontribusi', { user: ADMIN_USER, mockApi: community.mockApi });
    const doc = dom.window.document;
    await waitFor(
      () => assert.ok([...doc.querySelectorAll('button')].some((b) => b.textContent.includes('Tandai Sukses'))),
      'panel verifikasi admin & baris kontribusi tampil',
    );
    click(dom.window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('Tandai Sukses')));
    await waitFor(() => assert.equal(community.state.contributions[0].status, 'sukses'), 'status berubah sukses');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-contrib-wall')?.textContent.includes('Kontributor BDP')), 'donatur tampil di papan apresiasi');
    pass('Admin dapat mengubah status kontribusi proses → sukses & donatur tampil di papan apresiasi');
    await closeDom(dom);
  }

  {
    const community = createCommunityMock(ADMIN_USER);
    const dom = createApp('/admin/users', { user: ADMIN_USER, mockApi: community.mockApi });
    const doc = dom.window.document;
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-perm-toggles').length, 1), 'toggle izin untuk user biasa tampil');
    const writeCb = doc.querySelector('input[aria-label="izin menulis untuk Siswa BDP"]');
    assert.ok(writeCb, 'checkbox izin menulis ada');
    assert.equal(writeCb.checked, false);
    click(dom.window, writeCb);
    await waitFor(() => assert.deepEqual(community.state.lastUserPatch, { canWrite: true }), 'PATCH canWrite terkirim');
    await waitFor(() => assert.equal(doc.querySelector('input[aria-label="izin menulis untuk Siswa BDP"]').checked, true), 'checkbox izin menulis aktif');
    await waitFor(() => {
      const permStat = [...doc.querySelectorAll('.bdp-stat-box')].find((b) => b.textContent.includes('Kontributor Berizin'));
      assert.equal(
        permStat?.querySelector('strong')?.textContent,
        '2',
        `stats="${permStat?.textContent}" row="${JSON.stringify(community.state.adminUsers[1])}" notice="${doc.querySelector('.bdp-admin-banner')?.textContent}"`,
      );
    }, 'statistik kontributor berizin bertambah');
    pass('Data User: admin mencentang izin menulis/mengedit/Upload per user & statistik Kontributor Berizin ikut terbarui');
    await closeDom(dom);
  }

  // =========================================================================
  // K. Room Chat: grid kartu, PIN 6 digit, kirim pesan & hapus histori saat tutup
  // =========================================================================
  {
    const community = createCommunityMock(NORMAL_USER);
    const dom = createApp('/room-chat', { user: NORMAL_USER, mockApi: community.mockApi });
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-room-card').length, 2), '2 kartu room tampil');
    assert.ok(doc.body.textContent.includes('Nongkrong Alumni') && doc.body.textContent.includes('Panitia Reuni Privat'));
    assert.ok(doc.querySelector('.bdp-room-card.is-private')?.textContent.includes('Privat · PIN'));

    // Buat room privat dengan PIN 6 digit
    click(window, [...doc.querySelectorAll('.bdp-com-page-actions button')].find((b) => b.textContent.includes('+ Buat Room')));
    await waitFor(() => assert.ok(doc.getElementById('room-name')), 'modal buat room terbuka');
    setInput(window, doc.getElementById('room-name'), 'Ruang Curhat Malam');
    click(window, [...doc.querySelectorAll('.bdp-privacy-card input')][1]);
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Buat & Masuk Room')));
    await waitFor(() => assert.ok(doc.body.textContent.includes('PIN room privat wajib tepat 6 digit angka')), 'validasi PIN 6 digit');
    setInput(window, doc.getElementById('room-pin'), '123456');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Buat & Masuk Room')));
    await waitFor(() => assert.equal(window.location.pathname, '/room-chat/44444444-4444-4444-8444-444444444499'), 'navigasi SPA ke room baru tanpa reload');
    await waitFor(() => assert.ok(doc.querySelector('.bdp-chat-composer textarea')), 'composer room tampil');
    setInput(window, doc.querySelector('.bdp-chat-composer textarea'), 'Halo semua, selamat datang!');
    click(window, doc.querySelector('.bdp-chat-send'));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-chat-bubble.is-mine, .bdp-chat-msg.is-mine .bdp-chat-bubble')?.textContent.includes('Halo semua, selamat datang!')), 'pesan terkirim & tampil');
    assert.equal(community.state.rooms[0].messages.length, 1);

    // Tutup & bubarkan room -> histori terhapus & kembali ke grid
    click(window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('Tutup & Hapus Room')));
    await waitFor(() => assert.equal(window.location.pathname, '/room-chat'), 'kembali ke grid setelah tutup room');
    await waitFor(() => assert.equal(doc.querySelectorAll('.bdp-room-card').length, 2), 'room yang ditutup hilang dari grid');
    assert.ok(!community.state.rooms.some((r) => r.id === '44444444-4444-4444-8444-444444444499'), 'room & histori chat terhapus');

    // PIN salah ditolak saat gabung room privat
    const privCard = [...doc.querySelectorAll('.bdp-room-card')].find((c) => c.textContent.includes('Panitia Reuni Privat'));
    click(window, [...privCard.querySelectorAll('button')].find((b) => b.textContent.includes('Masukkan PIN')));
    await waitFor(() => assert.ok(doc.getElementById('join-pin')), 'modal buka PIN tampil');
    setInput(window, doc.getElementById('join-pin'), '000000');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Buka & Gabung Room')));
    await waitFor(() => assert.ok(doc.body.textContent.includes('PIN salah')), 'PIN salah ditolak');
    setInput(window, doc.getElementById('join-pin'), '654321');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Buka & Gabung Room')));
    await waitFor(() => assert.equal(window.location.pathname, '/room-chat/44444444-4444-4444-8444-444444444442'), 'PIN benar masuk ke room privat');
    pass('Room Chat: grid kartu (anggota/gembok), buat room privat wajib PIN 6 digit, kirim chat, tutup room menghapus histori, PIN salah ditolak');
    await closeDom(dom);
  }

  // =========================================================================
  // L. Sorotan: publik melihat, user berizin membuat 1 sorotan (video/gambar/utasan)
  // =========================================================================
  {
    const community = createCommunityMock(null);
    const dom = createApp('/sorotan', { user: null, mockApi: community.mockApi });
    const doc = dom.window.document;
    await waitFor(() => assert.ok(doc.querySelector('.bdp-sorotan-card')), 'tamu dapat melihat sorotan publik');
    assert.ok(![...doc.querySelectorAll('.bdp-com-page-actions button')].some((b) => b.textContent.includes('Buat Sorotan Saya')));
    assert.ok(!doc.body.textContent.toLowerCase().includes('anda dapat menikmati'), 'Teks "Anda dapat menikmati..." tidak tampil untuk tamu');
    assert.ok(!doc.querySelector('main [aria-label="Filter jenis sorotan"]') && !doc.querySelector('main .bdp-com-chip-group'), 'Tombol filter Semua/Gambar/Video/Utasan dihapus');
    await closeDom(dom);

    const noPerm = createCommunityMock(NORMAL_USER);
    const dom2 = createApp('/sorotan', { user: NORMAL_USER, mockApi: noPerm.mockApi });
    await waitFor(() => assert.ok(dom2.window.document.querySelector('.bdp-sorotan-card')), 'user tanpa izin tetap dapat melihat sorotan');
    assert.ok(!dom2.window.document.body.textContent.toLowerCase().includes('anda dapat menikmati'), 'Teks "Anda dapat menikmati..." dihapus untuk user tanpa izin');
    assert.ok(!dom2.window.document.querySelector('main .bdp-admin-banner'), 'Banner peringatan izin di Sorotan dihapus untuk user tanpa izin');
    await closeDom(dom2);

    const mineUser = { ...PERMITTED_USER, id: NORMAL_USER.id, email: NORMAL_USER.email, name: 'Siswa BDP' };
    const perm = createCommunityMock(mineUser);
    const dom3 = createApp('/sorotan', { user: mineUser, mockApi: perm.mockApi });
    const { window: w3 } = dom3;
    const doc3 = w3.document;
    await waitFor(() => assert.ok([...doc3.querySelectorAll('button')].some((b) => b.textContent.includes('Buat Sorotan Saya'))), 'tombol buat sorotan tampil');
    click(w3, [...doc3.querySelectorAll('button')].find((b) => b.textContent.includes('Buat Sorotan Saya')));
    await waitFor(() => assert.ok(doc3.getElementById('sorotan-title')), 'editor sorotan terbuka');
    click(w3, doc3.querySelector('input[name="sorotan-kind"][value="thread"]'));
    await waitFor(() => assert.ok(doc3.querySelector('.bdp-thread-editor textarea')), 'editor utasan tampil');
    setInput(w3, doc3.getElementById('sorotan-title'), 'Pengalaman PKL Pertamaku');
    setInput(w3, doc3.querySelector('.bdp-thread-editor textarea'), 'Hari pertama PKL di toko sangat berkesan.');
    click(w3, [...doc3.querySelectorAll('button')].find((b) => b.textContent.includes('+ Tambah Bagian')));
    await waitFor(() => assert.equal(doc3.querySelectorAll('.bdp-thread-editor textarea').length, 2), 'bagian utasan ke-2 ditambahkan');
    setInput(w3, doc3.querySelectorAll('.bdp-thread-editor textarea')[1], 'Minggu kedua sudah mahir melayani pelanggan.');
    click(w3, [...doc3.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Terbitkan Sorotan')));
    await waitFor(() => assert.ok(doc3.body.textContent.includes('Sorotan berhasil disimpan')), 'sorotan utasan diterbitkan');
    await waitFor(() => assert.ok(doc3.querySelector('.bdp-sorotan-card.is-thread')?.textContent.includes('Pengalaman PKL Pertamaku')), 'kartu utasan tampil di feed');
    await waitFor(() => assert.ok([...doc3.querySelectorAll('.bdp-com-page-actions button')].some((b) => b.textContent.includes('Edit Sorotan Saya'))), 'slot 1 sorotan berubah menjadi Edit');
    assert.ok(!doc3.querySelector('main [aria-label="Filter jenis sorotan"]'), 'User berizin juga tidak melihat chip filter Sorotan');
    pass('Sorotan: tanpa tombol filter & tanpa teks "Anda dapat menikmati..."; user berizin membuat 1 Sorotan utasan lalu tombol menjadi Edit');
    await closeDom(dom3);
  }

  // M. Sorotan video/gambar + caption, Bagikan (URL share + WhatsApp + Salin), & deep-link /sorotan/:id
  {
    const mediaUser = {
      ...PERMITTED_USER,
      id: '55555555-5555-4555-8555-555555555555',
      email: 'kreatif@gmail.com',
      name: 'Alumni Kreatif',
    };
    const copiedUrls = [];
    const mediaMock = createCommunityMock(mediaUser);
    const dom = createApp('/sorotan', {
      user: mediaUser,
      mockApi: mediaMock.mockApi,
      extraBeforeParse: (w) => {
        Object.defineProperty(w.navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (text) => { copiedUrls.push(text); } },
        });
      },
    });
    const { window } = dom;
    const doc = window.document;
    await waitFor(() => assert.ok([...doc.querySelectorAll('button')].some((b) => b.textContent.includes('Buat Sorotan Saya'))), 'tombol buat sorotan media tampil');
    click(window, [...doc.querySelectorAll('button')].find((b) => b.textContent.includes('Buat Sorotan Saya')));
    await waitFor(() => assert.ok(doc.getElementById('sorotan-title')), 'modal buat sorotan gambar terbuka');
    assert.equal(doc.querySelector('input[name="sorotan-kind"]:checked')?.value, 'image', 'default jenis sorotan adalah gambar');
    setInput(window, doc.getElementById('sorotan-title'), 'Produk Display PKL');
    setInput(window, doc.querySelector('input[aria-label="Gambar Sorotan *"]'), 'https://cdn.example.com/display-pkl.jpg');
    setInput(window, doc.getElementById('sorotan-caption'), 'Caption: menyusun etalase minuman agar menarik pelanggan.');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Terbitkan Sorotan')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-sorotan-card.is-image')?.textContent.includes('Produk Display PKL')), 'sorotan gambar terbit');
    assert.ok(doc.querySelector('.bdp-sorotan-card.is-image .bdp-sorotan-caption')?.textContent.includes('menyusun etalase minuman'), 'caption gambar tampil');
    assert.equal(doc.querySelector('.bdp-sorotan-card.is-image .bdp-sorotan-image-btn img')?.getAttribute('src'), 'https://cdn.example.com/display-pkl.jpg');

    // Edit menjadi video YouTube + caption pada slot yang sama.
    click(window, [...doc.querySelectorAll('.bdp-com-page-actions button')].find((b) => b.textContent.includes('Edit Sorotan Saya')));
    await waitFor(() => assert.ok(doc.getElementById('sorotan-title')), 'modal edit sorotan terbuka');
    click(window, doc.querySelector('input[name="sorotan-kind"][value="video"]'));
    await waitFor(() => assert.ok(doc.querySelector('input[aria-label="Video Sorotan *"]')), 'input video tampil');
    setInput(window, doc.querySelector('input[aria-label="Video Sorotan *"]'), 'https://youtu.be/dQw4w9WgXcQ');
    setInput(window, doc.getElementById('sorotan-caption'), 'Caption video: rangkuman kegiatan kunjungan industri.');
    click(window, [...doc.querySelectorAll('button[type="submit"]')].find((b) => b.textContent.includes('Simpan Perubahan')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-sorotan-card.is-video')?.textContent.includes('Caption video: rangkuman kegiatan kunjungan industri.')), 'sorotan video + caption tampil');
    assert.equal(mediaMock.state.highlights.filter((h) => h.userId === mediaUser.id).length, 1, 'tetap 1 slot per user');

    // Tombol Bagikan -> modal URL share + tautan WhatsApp + salin URL.
    const ownVideoCard = doc.querySelector(`#sorotan-${mediaUser.id}`);
    click(window, ownVideoCard.querySelector('.bdp-sorotan-share-btn'));
    await waitFor(() => assert.ok(doc.getElementById('sorotan-share-url')), 'modal Bagikan terbuka');
    const expectedUrl = `http://localhost:4173/sorotan/${mediaUser.id}`;
    assert.equal(doc.getElementById('sorotan-share-url').value, expectedUrl, 'URL share mengarah ke /sorotan/:id');
    const waLink = doc.querySelector('a.bdp-sorotan-wa-btn');
    assert.ok(waLink?.getAttribute('href').startsWith('https://wa.me/?text='), 'tautan wa.me tersedia');
    assert.ok(decodeURIComponent(waLink.getAttribute('href')).includes(expectedUrl), 'pesan WhatsApp memuat URL share');
    click(window, [...doc.querySelectorAll('.bdp-com-modal button')].find((b) => b.textContent.includes('Salin URL')));
    await waitFor(() => assert.ok(doc.querySelector('.bdp-sorotan-share-feedback')), 'umpan balik tersalin tampil');
    assert.deepEqual(copiedUrls, [expectedUrl], 'clipboard menerima URL share persis');
    click(window, [...doc.querySelectorAll('.bdp-com-modal button')].find((b) => b.textContent.trim() === 'Tutup'));
    await closeDom(dom);

    // Deep-link dari WhatsApp (/sorotan/:id) memfokuskan 1 kartu + tombol kembali ke semua Sorotan.
    const guestMock = createCommunityMock(null);
    const focusDom = createApp(`/sorotan/${PERMITTED_USER.id}`, { user: null, mockApi: guestMock.mockApi });
    const fw = focusDom.window;
    const fdoc = fw.document;
    await waitFor(() => assert.ok(fdoc.querySelector('.bdp-sorotan-grid.is-single-focus .bdp-sorotan-card')), 'tampilan fokus 1 sorotan tampil');
    assert.equal(fdoc.querySelectorAll('main .bdp-sorotan-card').length, 1, 'hanya sorotan yang dibagikan ditampilkan');
    assert.ok(fdoc.querySelector(`#sorotan-${PERMITTED_USER.id}`)?.textContent.includes('Momen Sidang 2026'));
    const backAll = [...fdoc.querySelectorAll('main a')].find((a) => a.textContent.includes('Lihat Semua Sorotan'));
    click(fw, backAll);
    await waitFor(() => assert.equal(fw.location.pathname, '/sorotan'), 'kembali ke /sorotan');
    await waitFor(() => assert.ok(!fdoc.querySelector('.bdp-sorotan-grid.is-single-focus')), 'tampilan kembali ke feed penuh');
    await closeDom(focusDom);

    const missingDom = createApp('/sorotan/99999999-9999-4999-8999-999999999999', { user: null, mockApi: createCommunityMock(null).mockApi });
    await waitFor(() => assert.ok(missingDom.window.document.querySelector('main')?.textContent.includes('Sorotan tidak ditemukan')), 'ID tak dikenal menampilkan state ramah');
    await closeDom(missingDom);
    pass('Sorotan: user berizin memposting gambar/video + caption; Bagikan menghasilkan URL /sorotan/:id (Salin & WhatsApp) & deep-link fokus berfungsi');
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

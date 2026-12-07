/**
 * BDP 2023-2026 — Cloudflare Worker Backend (Supabase CMS + Google OAuth PKCE + Admin API).
 *
 * Seluruh kredensial Supabase dibaca dari Cloudflare Secrets (env):
 *   - SUPABASE_URL               (default: https://bsfiluespnzvrsdzkipj.supabase.co)
 *   - SUPABASE_PUBLISHABLE_KEY   (wajib untuk koneksi Supabase)
 *   - SUPABASE_SECRET_KEY        (opsional namun direkomendasikan untuk operasi admin & Data User)
 *   - ADMIN_EMAIL                (default: servindo342@gmail.com)
 *
 * Kunci TIDAK PERNAH dikirim ke browser. Browser hanya berbicara ke `/api/*` pada origin yang sama.
 */
import catalog from '../shared/asset-catalog.json' with { type: 'json' };

const DEFAULT_SUPABASE_URL = 'https://bsfiluespnzvrsdzkipj.supabase.co';
const DEFAULT_ADMIN_EMAIL = 'servindo342@gmail.com';
const STORAGE_BUCKET = 'article-media';

// ============================================================================
// Utilitas umum
// ============================================================================
function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders },
  });
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  }
  return out;
}

function serializeCookie(name, value, { maxAge, path = '/', secure = true, httpOnly = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value ?? '')}`, `Path=${path}`, 'SameSite=Lax'];
  if (typeof maxAge === 'number') parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function appendCookies(headers, cookies) {
  for (const c of cookies) headers.append('Set-Cookie', c);
}

function base64UrlEncode(bytes) {
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

function safeNextPath(raw, fallback = '/') {
  if (!raw || typeof raw !== 'string') return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback;
  return raw;
}

function getConfig(env) {
  const url = String(env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const publishableKey = String(env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const secretKey = String(env.SUPABASE_SECRET_KEY || '').trim();
  const adminEmail = String(env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  return {
    url,
    publishableKey,
    secretKey,
    adminEmail,
    configured: Boolean(publishableKey),
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function textExcerptFromHtml(html, max = 220) {
  const plain = String(html || '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > max ? `${plain.slice(0, max).replace(/\s+\S*$/, '')}…` : plain;
}

// ============================================================================
// Sanitasi HTML artikel (allowlist ketat — sisi server)
// ============================================================================
const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'mark', 'sub', 'sup',
  'span', 'div', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
]);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'textarea', 'noscript']);
const VOID_TAGS = new Set(['br', 'hr', 'img']);
const ALLOWED_CSS_PROPS = new Set([
  'text-align', 'color', 'background-color', 'font-size', 'font-family', 'font-weight',
  'font-style', 'text-decoration', 'text-decoration-line', 'line-height',
  'width', 'max-width', 'height', 'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom',
  'padding', 'text-indent', 'border', 'border-collapse',
]);

function sanitizeStyle(styleValue) {
  return String(styleValue || '')
    .split(';')
    .map((decl) => decl.trim())
    .filter(Boolean)
    .map((decl) => {
      const idx = decl.indexOf(':');
      if (idx === -1) return '';
      const prop = decl.slice(0, idx).trim().toLowerCase();
      const val = decl.slice(idx + 1).trim();
      if (!ALLOWED_CSS_PROPS.has(prop)) return '';
      if (/url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|[<>{}]/i.test(val)) return '';
      return `${prop}: ${val}`;
    })
    .filter(Boolean)
    .join('; ');
}

function isSafeUrl(value, { allowDataImage = false, allowHash = true } = {}) {
  const v = String(value || '').trim();
  if (!v) return false;
  if (allowHash && v.startsWith('#')) return true;
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  if (/^https?:\/\/[^\s]+$/i.test(v)) return true;
  if (!allowDataImage && /^mailto:[^\s]+$/i.test(v)) return true;
  if (allowDataImage && /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(v)) return v.length < 5_500_000;
  return false;
}

function escapeAttr(v) {
  return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sanitizeAttributes(tag, rawAttrs) {
  const out = [];
  let linkTargetBlank = false;
  let hasRel = false;
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = attrRe.exec(rawAttrs || ''))) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    if (name.startsWith('on') || name === 'srcset' || name === 'formaction') continue;

    if (name === 'style') {
      const clean = sanitizeStyle(value);
      if (clean) out.push(`style="${escapeAttr(clean)}"`);
      continue;
    }
    if (name === 'class' && /^[a-zA-Z0-9_\-\s]{1,120}$/.test(value)) {
      out.push(`class="${escapeAttr(value.trim())}"`);
      continue;
    }
    if ((tag === 'th' || tag === 'td') && (name === 'colspan' || name === 'rowspan')) {
      const n = Math.min(50, Math.max(1, parseInt(value, 10) || 1));
      out.push(`${name}="${n}"`);
      continue;
    }
    if (tag === 'a') {
      if (name === 'href' && isSafeUrl(value, { allowHash: true })) out.push(`href="${escapeAttr(value)}"`);
      else if (name === 'title' && value.length <= 300) out.push(`title="${escapeAttr(value)}"`);
      else if (name === 'target' && value === '_blank') { linkTargetBlank = true; out.push('target="_blank"'); }
      else if (name === 'rel') hasRel = true;
      continue;
    }
    if (tag === 'img') {
      if (name === 'src' && isSafeUrl(value, { allowDataImage: true, allowHash: false })) out.push(`src="${escapeAttr(value)}"`);
      else if ((name === 'alt' || name === 'title') && value.length <= 400) out.push(`${name}="${escapeAttr(value)}"`);
      else if ((name === 'width' || name === 'height') && /^\d{1,4}$/.test(value)) out.push(`${name}="${value}"`);
      continue;
    }
    if (name === 'id' && (tag.startsWith('h') || tag === 'figure') && /^[a-zA-Z0-9_-]{1,100}$/.test(value)) {
      out.push(`id="${escapeAttr(value)}"`);
    }
  }
  if (tag === 'a' && linkTargetBlank && !hasRel) out.push('rel="noopener noreferrer"');
  return out.length ? ` ${out.join(' ')}` : '';
}

export function sanitizeArticleHtml(html) {
  const source = String(html || '').slice(0, 1_500_000);
  let out = '';
  let last = 0;
  let skipUntilTag = null;
  const tokenRe = /<!--[\s\S]*?-->|<![^>]*>|<\?[\s\S]*?\?>|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  let m;
  while ((m = tokenRe.exec(source))) {
    if (skipUntilTag) {
      const full = m[0].toLowerCase();
      if (m[1] && m[1].toLowerCase() === skipUntilTag) {
        skipUntilTag = null;
        last = tokenRe.lastIndex;
      }
      continue;
    }
    // Teks di antara tag dipertahankan apa adanya (sudah lolos tokenisasi tag).
    out += source.slice(last, m.index);
    last = tokenRe.lastIndex;

    if (!m[1] && !m[2]) continue; // komentar / doctype / processing instruction dibuang

    if (m[1]) {
      const closeTag = m[1].toLowerCase();
      if (ALLOWED_TAGS.has(closeTag) && !VOID_TAGS.has(closeTag)) out += `</${closeTag}>`;
      continue;
    }

    const tag = m[2].toLowerCase();
    if (DROP_WITH_CONTENT.has(tag)) {
      const selfClosing = /\/\s*$/.test(m[3] || '');
      if (!selfClosing && tag !== 'img' && tag !== 'input') skipUntilTag = tag;
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue; // tag tak dikenal dilepas, teks di dalamnya tetap dijaga

    const attrs = sanitizeAttributes(tag, m[3]);
    out += VOID_TAGS.has(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}>`;
  }
  if (!skipUntilTag) out += source.slice(last);
  return out.trim();
}

// ============================================================================
// Supabase REST & Auth helpers
// ============================================================================
async function sbFetch(cfg, path, { method = 'GET', body, token, useService = false, prefer, raw = false } = {}) {
  const key = useService && cfg.secretKey ? cfg.secretKey : cfg.publishableKey;
  const headers = { apikey: key, Accept: 'application/json' };
  if (useService && cfg.secretKey) headers.Authorization = `Bearer ${cfg.secretKey}`;
  else if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${cfg.url}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (raw) return res;
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) {
    const msg = data?.message || data?.error_description || data?.msg || data?.hint || data?.error || `Supabase HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.details = data;
    throw err;
  }
  return data;
}

function isMissingTableError(err) {
  const code = err?.details?.code || '';
  return ['42P01', 'PGRST205', 'PGRST204'].includes(code) || /schema cache|does not exist/i.test(err?.message || '');
}

/**
 * Memverifikasi sesi user via Supabase Auth, dengan rotasi refresh token otomatis bila access token kedaluwarsa.
 * Mengembalikan { user, setCookies } atau null bila belum login.
 */
export async function getSessionUser(request, env) {
  const cfg = getConfig(env);
  if (!cfg.configured) return null;
  const secure = new URL(request.url).protocol === 'https:';
  const cookies = parseCookies(request.headers.get('Cookie') || '');
  let accessToken = cookies.bdp_at;
  const refreshToken = cookies.bdp_rt;
  const setCookies = [];

  async function fetchAuthUser(at) {
    if (!at) return null;
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${at}` },
    });
    if (!res.ok) return null;
    return res.json();
  }

  let authUser = await fetchAuthUser(accessToken);
  if (!authUser && refreshToken) {
    try {
      const rotated = await sbFetch(cfg, '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: refreshToken },
      });
      accessToken = rotated.access_token;
      setCookies.push(
        serializeCookie('bdp_at', rotated.access_token, { maxAge: rotated.expires_in || 3600, secure }),
        serializeCookie('bdp_rt', rotated.refresh_token || refreshToken, { maxAge: 60 * 60 * 24 * 30, secure }),
      );
      authUser = rotated.user || (await fetchAuthUser(accessToken));
    } catch {
      setCookies.push(
        serializeCookie('bdp_at', '', { maxAge: 0, secure }),
        serializeCookie('bdp_rt', '', { maxAge: 0, secure }),
      );
    }
  }
  if (!authUser) return setCookies.length ? { user: null, setCookies } : null;

  const email = normalizeEmail(authUser.email);
  const isPrimaryAdmin = email === cfg.adminEmail;
  let dbRole = 'user';
  let status = 'active';
  try {
    const rows = await sbFetch(cfg, `/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=role,status&limit=1`, {
      token: accessToken,
      useService: Boolean(cfg.secretKey),
    });
    if (Array.isArray(rows) && rows[0]) {
      if (rows[0].role === 'admin') dbRole = 'admin';
      if (rows[0].status) status = rows[0].status;
    }
  } catch {
    // Tabel belum dimigrasi: tetap izinkan admin utama berdasarkan email terverifikasi Supabase.
  }

  const role = isPrimaryAdmin || dbRole === 'admin' ? 'admin' : 'user';
  const meta = authUser.user_metadata || {};
  return {
    user: {
      id: authUser.id,
      email: authUser.email || '',
      name: meta.full_name || meta.name || (authUser.email || '').split('@')[0],
      avatar: meta.avatar_url || meta.picture || '',
      role,
      isPrimaryAdmin,
      status,
    },
    accessToken,
    setCookies,
  };
}

async function requireAdmin(request, env) {
  const session = await getSessionUser(request, env);
  if (!session?.user) {
    return { error: json({ error: 'Silakan masuk terlebih dahulu.', code: 'UNAUTHENTICATED' }, 401) };
  }
  if (session.user.status === 'suspended') {
    return { error: json({ error: 'Akun Anda dinonaktifkan oleh admin.', code: 'SUSPENDED' }, 403) };
  }
  if (session.user.role !== 'admin') {
    return { error: json({ error: 'Akses khusus admin.', code: 'FORBIDDEN' }, 403) };
  }
  return { session };
}

// ============================================================================
// Pengaturan default & normalisasi artikel
// ============================================================================
const DEFAULT_SETTINGS = {
  music: {
    title: 'Lagu Latar BDP 2023-2026',
    url: 'https://www.image2url.com/r2/default/audio/1777913496649-4bad056a-ef8f-4d51-bfa5-c4d3492fb78b.mp3',
  },
  ai_modal: {
    title: 'Tanya AI',
    assistantName: 'BDP Assistant',
    greeting: 'Halo! Aku adalah AI Asisten BDP 2023-2026. Ada yang bisa aku bantu? Kamu bisa menanyakan sesuatu seperti berapa total member disini? Hingga hal kecil Seperti Siapa nama Ibu kantin disana',
    placeholder: 'Tulis pesan...',
    accentColor: '#2563eb',
    avatarUrl: 'https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg',
    systemPrompt: '',
    endpoint: 'https://api.siputzx.my.id/api/ai/glm47flash',
    temperature: 0.7,
    quickPrompts: [
      'Berapa total member BDP 2023-2026?',
      'Siapa saja guru produktif BDP?',
      'Apa saja tempat PKL jurusan BDP?',
    ],
  },
};

const authSettingsCache = new Map();

/**
 * Mengecek status provider Google lewat endpoint publik GoTrue `/auth/v1/settings`.
 * Mengembalikan true/false, atau null bila endpoint tidak dapat dijangkau (jangan memblokir).
 * Saat nonaktif hanya di-cache 15 detik agar aktivasi di dashboard Supabase cepat terbaca.
 */
export async function isGoogleProviderEnabled(cfg) {
  if (!cfg.configured) return false;
  const cacheKey = `${cfg.url}|${cfg.publishableKey.slice(-8)}`;
  const hit = authSettingsCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.enabled;
  try {
    const data = await sbFetch(cfg, '/auth/v1/settings');
    const enabled = Boolean(data?.external?.google);
    authSettingsCache.set(cacheKey, { enabled, expiresAt: Date.now() + (enabled ? 300_000 : 15_000) });
    return enabled;
  } catch {
    return null;
  }
}

async function loadPublicConfig(cfg) {
  const settings = structuredClone(DEFAULT_SETTINGS);
  const overrides = {};
  if (!cfg.configured) return { configured: false, googleEnabled: false, ...settings, assets: overrides };

  try {
    const rows = await sbFetch(cfg, '/rest/v1/site_settings?key=in.(music,ai_modal,branding)&select=key,value');
    for (const row of rows || []) {
      if (row.key === 'music' && row.value) settings.music = { ...settings.music, ...row.value };
      if (row.key === 'ai_modal' && row.value) settings.ai_modal = { ...settings.ai_modal, ...row.value };
      if (row.key === 'branding' && row.value) settings.branding = row.value;
    }
  } catch (err) {
    if (!isMissingTableError(err)) console.warn('[config] site_settings:', err.message);
  }

  try {
    const rows = await sbFetch(cfg, '/rest/v1/asset_overrides?select=slot_key,url,alt');
    for (const row of rows || []) {
      if (row.slot_key && row.url) overrides[row.slot_key] = { url: row.url, alt: row.alt || '' };
    }
  } catch (err) {
    if (!isMissingTableError(err)) console.warn('[config] asset_overrides:', err.message);
  }

  const googleEnabled = await isGoogleProviderEnabled(cfg);
  return { configured: true, googleEnabled, ...settings, assets: overrides };
}

function mapDbArticle(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    shortTitle: row.short_title || row.title,
    excerpt: row.excerpt || '',
    category: row.category || 'Umum',
    tags: Array.isArray(row.tags) ? row.tags : [],
    date: (row.published_at || row.created_at || '').slice(0, 10),
    publishedAt: row.published_at || row.created_at,
    updatedAt: row.updated_at,
    readMinutes: row.read_minutes || 3,
    author: row.author_name || 'Admin BDP',
    authorId: row.author_id || null,
    featured: Boolean(row.is_featured),
    image: row.thumbnail_url || '',
    imageAlt: row.thumbnail_alt || row.title,
    imageCredit: row.thumbnail_credit || '',
    contentFormat: row.content_format || 'html',
    contentHtml: row.content_html || '',
    blocks: Array.isArray(row.content_blocks) ? row.content_blocks : [],
    status: row.status || 'published',
    source: 'supabase',
  };
}

function slugifyId(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90) || `artikel-${Date.now()}`;
}

async function readJsonBody(request, limitBytes = 6_000_000) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > limitBytes) {
    const err = new Error('Ukuran data terlalu besar.');
    err.status = 413;
    throw err;
  }
  const text = await request.text();
  if (text.length > limitBytes) {
    const err = new Error('Ukuran data terlalu besar.');
    err.status = 413;
    throw err;
  }
  try { return text ? JSON.parse(text) : {}; } catch {
    const err = new Error('Format JSON tidak valid.');
    err.status = 400;
    throw err;
  }
}

function isValidMediaUrl(url) {
  if (!url) return true;
  return isSafeUrl(url, { allowDataImage: false, allowHash: false });
}

// ============================================================================
// Handler API
// ============================================================================
async function handleAuthGoogle(request, env) {
  const cfg = getConfig(env);
  const reqUrl = new URL(request.url);
  const secure = reqUrl.protocol === 'https:';
  if (!cfg.configured) {
    return json({ error: 'Supabase belum dikonfigurasi di Cloudflare Secrets (SUPABASE_PUBLISHABLE_KEY).', code: 'NOT_CONFIGURED' }, 503);
  }

  const next = safeNextPath(reqUrl.searchParams.get('next') || '/', '/');

  // Cegah pengguna dilempar ke halaman JSON mentah Supabase ("Unsupported provider: provider is not enabled").
  const googleEnabled = await isGoogleProviderEnabled(cfg);
  if (googleEnabled === false) {
    const sep = next.includes('?') ? '&' : '?';
    const msg = 'Login Google belum aktif di server autentikasi. Admin perlu mengaktifkan Google di Supabase (Authentication → Sign In / Providers → Google) beserta Client ID & Client Secret, lalu coba lagi dalam ±15 detik.';
    return new Response(null, {
      status: 302,
      headers: { Location: `${next}${sep}auth_error=${encodeURIComponent(msg)}`, 'Cache-Control': 'no-store' },
    });
  }

  const verifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64UrlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const statePayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ v: verifier, n: next, t: Date.now() })));

  const redirectTo = `${reqUrl.origin}/api/auth/callback`;
  const authorizeUrl = new URL(`${cfg.url}/auth/v1/authorize`);
  authorizeUrl.searchParams.set('provider', 'google');
  authorizeUrl.searchParams.set('redirect_to', redirectTo);
  authorizeUrl.searchParams.set('code_challenge', challenge);
  authorizeUrl.searchParams.set('code_challenge_method', 's256');

  const headers = new Headers({ Location: authorizeUrl.toString(), 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', serializeCookie('bdp_oauth', statePayload, { maxAge: 600, path: '/api/auth', secure }));
  return new Response(null, { status: 302, headers });
}

async function handleAuthCallback(request, env) {
  const cfg = getConfig(env);
  const reqUrl = new URL(request.url);
  const secure = reqUrl.protocol === 'https:';
  const cookies = parseCookies(request.headers.get('Cookie') || '');

  let state = null;
  try { state = JSON.parse(new TextDecoder().decode(base64UrlDecode(cookies.bdp_oauth))); } catch { state = null; }
  const next = safeNextPath(state?.n, '/');

  const redirectError = (msg) => {
    const sep = next.includes('?') ? '&' : '?';
    const headers = new Headers({ Location: `${next}${sep}auth_error=${encodeURIComponent(msg)}`, 'Cache-Control': 'no-store' });
    headers.append('Set-Cookie', serializeCookie('bdp_oauth', '', { maxAge: 0, path: '/api/auth', secure }));
    return new Response(null, { status: 302, headers });
  };

  if (!cfg.configured) return redirectError('Supabase belum dikonfigurasi.');
  if (reqUrl.searchParams.get('error')) {
    return redirectError(reqUrl.searchParams.get('error_description') || 'Login Google dibatalkan.');
  }
  const code = reqUrl.searchParams.get('code');
  if (!code || !state?.v || Date.now() - Number(state.t || 0) > 10 * 60 * 1000) {
    return redirectError('Sesi login kedaluwarsa atau tidak valid. Silakan coba lagi.');
  }

  let tokenData;
  try {
    tokenData = await sbFetch(cfg, '/auth/v1/token?grant_type=pkce', {
      method: 'POST',
      body: { auth_code: code, code_verifier: state.v },
    });
  } catch (err) {
    return redirectError(`Gagal memverifikasi login: ${err.message}`);
  }

  const u = tokenData.user || {};
  const meta = u.user_metadata || {};
  const email = normalizeEmail(u.email);
  const profileRow = {
    id: u.id,
    email: u.email || '',
    full_name: meta.full_name || meta.name || email.split('@')[0],
    avatar_url: meta.avatar_url || meta.picture || '',
    last_sign_in_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (email === cfg.adminEmail) profileRow.role = 'admin';

  try {
    // Jika memakai publishable key + user token tanpa secret key, RLS mengizinkan user meng-upsert profilnya sendiri.
    // Bila memakai secret key, pertahankan role yang sudah ada kecuali email admin utama.
    await sbFetch(cfg, '/rest/v1/profiles?on_conflict=id', {
      method: 'POST',
      body: profileRow,
      token: tokenData.access_token,
      useService: email === cfg.adminEmail && Boolean(cfg.secretKey),
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  } catch (err) {
    console.warn('[auth/callback] upsert profile:', err.message);
  }

  const headers = new Headers({ Location: next, 'Cache-Control': 'no-store' });
  appendCookies(headers, [
    serializeCookie('bdp_at', tokenData.access_token, { maxAge: tokenData.expires_in || 3600, secure }),
    serializeCookie('bdp_rt', tokenData.refresh_token || '', { maxAge: 60 * 60 * 24 * 30, secure }),
    serializeCookie('bdp_oauth', '', { maxAge: 0, path: '/api/auth', secure }),
  ]);
  return new Response(null, { status: 302, headers });
}

async function handleArticles(request, env, pathname) {
  const cfg = getConfig(env);

  const slugMatch = pathname.match(/^\/api\/articles\/([^/]+)$/);
  if (request.method === 'GET') {
    if (!cfg.configured) return json({ configured: false, items: [], item: null });
    if (slugMatch) {
      const slug = decodeURIComponent(slugMatch[1]);
      const session = await getSessionUser(request, env);
      const isAdmin = session?.user?.role === 'admin';
      const filter = isAdmin ? `slug=eq.${encodeURIComponent(slug)}` : `slug=eq.${encodeURIComponent(slug)}&status=eq.published`;
      const rows = await sbFetch(cfg, `/rest/v1/articles?${filter}&select=*&limit=1`, {
        useService: isAdmin && Boolean(cfg.secretKey),
      });
      const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      if (session?.setCookies?.length) appendCookies(headers, session.setCookies);
      return new Response(JSON.stringify({ configured: true, item: rows?.[0] ? mapDbArticle(rows[0]) : null }), { status: 200, headers });
    }
    const reqUrl = new URL(request.url);
    const wantAll = reqUrl.searchParams.get('all') === '1';
    let isAdmin = false;
    let setCookies = [];
    if (wantAll) {
      const guard = await requireAdmin(request, env);
      if (guard.error) return guard.error;
      isAdmin = true;
      setCookies = guard.session.setCookies || [];
    }
    const statusFilter = isAdmin ? '' : '&status=eq.published';
    const rows = await sbFetch(
      cfg,
      `/rest/v1/articles?select=*${statusFilter}&order=is_featured.desc,published_at.desc.nullslast,created_at.desc&limit=500`,
      { useService: isAdmin && Boolean(cfg.secretKey) },
    );
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    if (setCookies.length) appendCookies(headers, setCookies);
    return new Response(JSON.stringify({ configured: true, items: (rows || []).map(mapDbArticle) }), {
      status: 200,
      headers,
    });
  }

  // Tulis / ubah / hapus artikel — khusus admin.
  const guard = await requireAdmin(request, env);
  if (guard.error) return guard.error;
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi di Cloudflare Secrets.', code: 'NOT_CONFIGURED' }, 503);
  const { session } = guard;
  const useService = Boolean(cfg.secretKey);
  const writerOpts = { token: session.accessToken, useService };

  if (request.method === 'POST') {
    const body = await readJsonBody(request);
    if (!body.title || !String(body.title).trim()) return json({ error: 'Judul artikel wajib diisi.' }, 400);
    const cleanHtml = body.contentFormat === 'blocks'
      ? ''
      : sanitizeArticleHtml(body.contentHtml || '');
    if (body.contentFormat !== 'blocks' && !textExcerptFromHtml(cleanHtml, 10)) {
      return json({ error: 'Isi artikel tidak boleh kosong.' }, 400);
    }
    if (!isValidMediaUrl(body.image)) return json({ error: 'URL thumbnail tidak valid (harus https:// atau /path).' }, 400);

    let slug = slugifyId(body.slug || body.title);
    const existing = await sbFetch(cfg, `/rest/v1/articles?slug=eq.${encodeURIComponent(slug)}&select=id&limit=1`, writerOpts);
    if (existing?.length) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;

    const wordCount = textExcerptFromHtml(cleanHtml, 1000000).split(/\s+/).filter(Boolean).length;
    const now = new Date().toISOString();
    const status = body.status === 'draft' ? 'draft' : 'published';
    const row = {
      slug,
      title: String(body.title).trim().slice(0, 300),
      short_title: String(body.shortTitle || body.title).trim().slice(0, 300),
      excerpt: String(body.excerpt || textExcerptFromHtml(cleanHtml)).slice(0, 500),
      category: String(body.category || 'Umum').trim().slice(0, 80),
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).slice(0, 40)).slice(0, 12) : [],
      author_name: String(body.author || session.user.name || 'Admin BDP').slice(0, 120),
      author_id: session.user.id,
      thumbnail_url: body.image || '',
      thumbnail_alt: String(body.imageAlt || body.title).slice(0, 300),
      thumbnail_credit: String(body.imageCredit || '').slice(0, 200),
      read_minutes: Math.max(1, Number(body.readMinutes) || Math.ceil(wordCount / 200)),
      content_format: body.contentFormat === 'blocks' ? 'blocks' : 'html',
      content_html: cleanHtml,
      content_blocks: body.contentFormat === 'blocks' && Array.isArray(body.blocks) ? body.blocks : [],
      status,
      is_featured: Boolean(body.featured),
      published_at: status === 'published' ? (body.publishedAt || now) : null,
    };
    if (row.is_featured) {
      await sbFetch(cfg, '/rest/v1/articles?is_featured=eq.true', { ...writerOpts, method: 'PATCH', body: { is_featured: false, updated_at: now } });
    }
    const inserted = await sbFetch(cfg, '/rest/v1/articles?select=*', { ...writerOpts, method: 'POST', body: row, prefer: 'return=representation' });
    return json({ ok: true, item: mapDbArticle(inserted[0]) }, 201);
  }

  const idMatch = pathname.match(/^\/api\/articles\/([^/]+)$/);
  if (!idMatch) return json({ error: 'Endpoint tidak ditemukan.' }, 404);
  const id = decodeURIComponent(idMatch[1]);

  if (request.method === 'PUT' || request.method === 'PATCH') {
    const body = await readJsonBody(request);
    if (!isValidMediaUrl(body.image)) return json({ error: 'URL thumbnail tidak valid.' }, 400);
    const now = new Date().toISOString();
    const cleanHtml = body.contentFormat === 'blocks' ? '' : sanitizeArticleHtml(body.contentHtml || '');
    if (body.contentFormat !== 'blocks' && !textExcerptFromHtml(cleanHtml, 10)) {
      return json({ error: 'Isi artikel tidak boleh kosong.' }, 400);
    }
    const existingRows = await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}&select=*&limit=1`, writerOpts);
    const prev = existingRows?.[0];
    if (prev) {
      try {
        await sbFetch(cfg, '/rest/v1/article_revisions', {
          ...writerOpts,
          method: 'POST',
          body: {
            article_id: prev.id,
            editor_id: session.user.id,
            title: prev.title,
            content_html: prev.content_html || '',
            content_blocks: prev.content_blocks || [],
            snapshot: prev,
          },
          prefer: 'return=minimal',
        });
      } catch { /* tabel revisi opsional */ }
    }

    const status = body.status === 'draft' ? 'draft' : 'published';
    const wordCount = textExcerptFromHtml(cleanHtml, 1000000).split(/\s+/).filter(Boolean).length;
    const patch = {
      slug: slugifyId(body.slug || body.title || id),
      title: String(body.title || '').trim().slice(0, 300),
      short_title: String(body.shortTitle || body.title || '').trim().slice(0, 300),
      excerpt: String(body.excerpt || textExcerptFromHtml(cleanHtml)).slice(0, 500),
      category: String(body.category || 'Umum').trim().slice(0, 80),
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).slice(0, 40)).slice(0, 12) : [],
      thumbnail_url: body.image || '',
      thumbnail_alt: String(body.imageAlt || body.title || '').slice(0, 300),
      thumbnail_credit: String(body.imageCredit || '').slice(0, 200),
      read_minutes: Math.max(1, Number(body.readMinutes) || Math.ceil(wordCount / 200)),
      content_format: body.contentFormat === 'blocks' ? 'blocks' : 'html',
      content_html: cleanHtml,
      content_blocks: body.contentFormat === 'blocks' && Array.isArray(body.blocks) ? body.blocks : [],
      status,
      is_featured: Boolean(body.featured),
      updated_at: now,
      ...(status === 'published' && !prev?.published_at ? { published_at: now } : {}),
    };
    if (patch.is_featured) {
      await sbFetch(cfg, `/rest/v1/articles?id=neq.${encodeURIComponent(id)}&is_featured=eq.true`, {
        ...writerOpts, method: 'PATCH', body: { is_featured: false, updated_at: now },
      });
    }
    const updated = await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}&select=*`, {
      ...writerOpts, method: 'PATCH', body: patch, prefer: 'return=representation',
    });
    if (!updated?.length) return json({ error: 'Artikel tidak ditemukan.' }, 404);
    return json({ ok: true, item: mapDbArticle(updated[0]) });
  }

  if (request.method === 'DELETE') {
    // Soft-delete untuk slug bawaan (bundled) agar bisa disembunyikan dari daftar publik,
    // hard-delete untuk artikel buatan admin.
    const reqUrl = new URL(request.url);
    if (reqUrl.searchParams.get('mode') === 'archive') {
      await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}`, {
        ...writerOpts, method: 'PATCH', body: { status: 'archived', is_featured: false, updated_at: new Date().toISOString() },
      });
    } else {
      await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}`, { ...writerOpts, method: 'DELETE', prefer: 'return=minimal' });
    }
    return json({ ok: true });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

async function handleAdminAssets(request, env, pathname) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const guard = await requireAdmin(request, env);
  if (guard.error) return guard.error;
  const opts = { token: guard.session.accessToken, useService: Boolean(cfg.secretKey) };

  if (request.method === 'GET') {
    const rows = await sbFetch(cfg, '/rest/v1/asset_overrides?select=*', opts).catch(() => []);
    const bySlot = Object.fromEntries((rows || []).map((r) => [r.slot_key, r]));
    const items = catalog.items.map((item) => {
      const ov = bySlot[item.slotKey];
      return {
        ...item,
        url: ov?.url || item.defaultUrl,
        alt: ov?.alt || item.alt,
        overridden: Boolean(ov?.url && ov.url !== item.defaultUrl),
        updatedAt: ov?.updated_at || null,
      };
    });
    return json({ items, total: items.length });
  }

  if (request.method === 'PUT') {
    const body = await readJsonBody(request);
    const changes = Array.isArray(body.items) ? body.items : [body];
    if (!changes.length) return json({ error: 'Tidak ada perubahan aset.' }, 400);
    const catalogMap = new Map(catalog.items.map((i) => [i.slotKey, i]));
    const now = new Date().toISOString();
    const rows = [];
    const deleteSlots = [];
    for (const ch of changes.slice(0, 200)) {
      const def = catalogMap.get(ch.slotKey);
      if (!def) return json({ error: `Slot aset tidak dikenal: ${ch.slotKey}` }, 400);
      const nextUrl = String(ch.url || '').trim();
      if (!nextUrl || nextUrl === def.defaultUrl) {
        deleteSlots.push(def.slotKey);
        continue;
      }
      if (!isValidMediaUrl(nextUrl)) return json({ error: `URL tidak valid untuk ${def.title}. Gunakan https:// atau /path.` }, 400);
      rows.push({
        slot_key: def.slotKey,
        page: def.page,
        section: def.section,
        title: def.title,
        default_url: def.defaultUrl,
        url: nextUrl,
        alt: String(ch.alt ?? def.alt ?? '').slice(0, 300),
        updated_by: guard.session.user.id,
        updated_at: now,
      });
    }
    if (rows.length) {
      await sbFetch(cfg, '/rest/v1/asset_overrides?on_conflict=slot_key', {
        ...opts, method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal',
      });
    }
    if (deleteSlots.length) {
      const inList = deleteSlots.map((s) => `"${s}"`).join(',');
      await sbFetch(cfg, `/rest/v1/asset_overrides?slot_key=in.(${inList})`, { ...opts, method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    }
    return json({ ok: true, saved: rows.length, reset: deleteSlots.length });
  }

  const delMatch = pathname.match(/^\/api\/admin\/assets\/([^/]+)$/);
  if (request.method === 'DELETE' && delMatch) {
    const slot = decodeURIComponent(delMatch[1]);
    await sbFetch(cfg, `/rest/v1/asset_overrides?slot_key=eq.${encodeURIComponent(slot)}`, { ...opts, method: 'DELETE', prefer: 'return=minimal' });
    return json({ ok: true });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

async function handleAdminSettings(request, env) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const guard = await requireAdmin(request, env);
  if (guard.error) return guard.error;
  const opts = { token: guard.session.accessToken, useService: Boolean(cfg.secretKey) };

  if (request.method === 'GET') {
    const pub = await loadPublicConfig(cfg);
    return json({ music: pub.music, ai_modal: pub.ai_modal });
  }

  if (request.method === 'PUT') {
    const body = await readJsonBody(request);
    const now = new Date().toISOString();
    const rows = [];
    if (body.music) {
      if (body.music.url && !isValidMediaUrl(body.music.url)) return json({ error: 'URL lagu tidak valid.' }, 400);
      const value = {
        title: String(body.music.title || DEFAULT_SETTINGS.music.title).slice(0, 160),
        url: String(body.music.url || DEFAULT_SETTINGS.music.url).trim(),
      };
      rows.push({ key: 'music', value, updated_by: guard.session.user.id, updated_at: now });
    }
    if (body.ai_modal) {
      const ai = body.ai_modal;
      if (ai.endpoint && !/^https:\/\//i.test(ai.endpoint)) return json({ error: 'Endpoint AI harus diawali https://' }, 400);
      if (ai.avatarUrl && !isValidMediaUrl(ai.avatarUrl)) return json({ error: 'URL avatar AI tidak valid.' }, 400);
      if (ai.accentColor && !/^#[0-9a-fA-F]{6}$/.test(ai.accentColor)) return json({ error: 'Warna aksen harus format hex #RRGGBB.' }, 400);
      const value = {
        title: String(ai.title ?? DEFAULT_SETTINGS.ai_modal.title).slice(0, 80),
        assistantName: String(ai.assistantName ?? DEFAULT_SETTINGS.ai_modal.assistantName).slice(0, 80),
        greeting: String(ai.greeting ?? DEFAULT_SETTINGS.ai_modal.greeting).slice(0, 1500),
        placeholder: String(ai.placeholder ?? DEFAULT_SETTINGS.ai_modal.placeholder).slice(0, 120),
        accentColor: ai.accentColor || DEFAULT_SETTINGS.ai_modal.accentColor,
        avatarUrl: ai.avatarUrl || DEFAULT_SETTINGS.ai_modal.avatarUrl,
        systemPrompt: String(ai.systemPrompt ?? '').slice(0, 12000),
        endpoint: ai.endpoint || DEFAULT_SETTINGS.ai_modal.endpoint,
        temperature: Math.min(1.5, Math.max(0, Number(ai.temperature ?? 0.7))),
        quickPrompts: Array.isArray(ai.quickPrompts) ? ai.quickPrompts.map((q) => String(q).slice(0, 160)).filter(Boolean).slice(0, 10) : [],
      };
      rows.push({ key: 'ai_modal', value, updated_by: guard.session.user.id, updated_at: now });
    }
    if (!rows.length) return json({ error: 'Tidak ada pengaturan yang dikirim.' }, 400);
    await sbFetch(cfg, '/rest/v1/site_settings?on_conflict=key', {
      ...opts, method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal',
    });
    return json({ ok: true });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

async function handleAdminUsers(request, env, pathname) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const guard = await requireAdmin(request, env);
  if (guard.error) return guard.error;
  const opts = { token: guard.session.accessToken, useService: Boolean(cfg.secretKey) };

  if (request.method === 'GET' && pathname === '/api/admin/users') {
    const reqUrl = new URL(request.url);
    const q = (reqUrl.searchParams.get('q') || '').trim().replace(/[%,()]/g, '');
    const role = reqUrl.searchParams.get('role') || '';
    const page = Math.max(1, parseInt(reqUrl.searchParams.get('page') || '1', 10) || 1);
    const perPage = Math.min(100, Math.max(5, parseInt(reqUrl.searchParams.get('perPage') || '25', 10) || 25));

    const filters = [];
    if (role === 'admin' || role === 'user') filters.push(`role=eq.${role}`);
    if (q) filters.push(`or=(full_name.ilike.*${q}*,email.ilike.*${q}*)`);
    const query = filters.length ? `&${filters.join('&')}` : '';
    const from = (page - 1) * perPage;
    const res = await sbFetch(
      cfg,
      `/rest/v1/profiles?select=id,email,full_name,avatar_url,role,status,last_sign_in_at,created_at,updated_at${query}&order=last_sign_in_at.desc.nullslast,created_at.desc&offset=${from}&limit=${perPage}`,
      { ...opts, prefer: 'count=exact', raw: true },
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return json({ error: errBody.message || 'Gagal memuat data user.' }, res.status);
    }
    const users = await res.json();
    const contentRange = res.headers.get('Content-Range') || '';
    const total = Number(contentRange.split('/')[1]) || users.length;

    // Statistik & jumlah artikel per penulis.
    const [allProfiles, articleCounts] = await Promise.all([
      sbFetch(cfg, '/rest/v1/profiles?select=role,status,last_sign_in_at&limit=5000', opts).catch(() => []),
      sbFetch(cfg, '/rest/v1/articles?select=author_id&limit=5000', opts).catch(() => []),
    ]);
    const countByAuthor = {};
    for (const a of articleCounts || []) {
      if (a.author_id) countByAuthor[a.author_id] = (countByAuthor[a.author_id] || 0) + 1;
    }
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const stats = {
      totalUsers: (allProfiles || []).length,
      totalAdmins: (allProfiles || []).filter((p) => p.role === 'admin').length,
      activeLast7Days: (allProfiles || []).filter((p) => p.last_sign_in_at && new Date(p.last_sign_in_at).getTime() >= weekAgo).length,
    };

    const items = users.map((u) => ({
      ...u,
      email: normalizeEmail(u.email) === cfg.adminEmail ? u.email : u.email,
      isPrimaryAdmin: normalizeEmail(u.email) === cfg.adminEmail,
      role: normalizeEmail(u.email) === cfg.adminEmail ? 'admin' : u.role,
      articleCount: countByAuthor[u.id] || 0,
    }));
    return json({ items, total, page, perPage, stats });
  }

  const patchMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if ((request.method === 'PATCH' || request.method === 'PUT') && patchMatch) {
    const targetId = decodeURIComponent(patchMatch[1]);
    const body = await readJsonBody(request);
    const rows = await sbFetch(cfg, `/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=id,email,role,status&limit=1`, opts);
    const target = rows?.[0];
    if (!target) return json({ error: 'User tidak ditemukan.' }, 404);
    if (normalizeEmail(target.email) === cfg.adminEmail) {
      return json({ error: 'Role & status admin utama tidak dapat diubah.' }, 400);
    }
    const patch = { updated_at: new Date().toISOString() };
    if (body.role !== undefined) {
      if (!['admin', 'user'].includes(body.role)) return json({ error: 'Role tidak valid.' }, 400);
      patch.role = body.role;
    }
    if (body.status !== undefined) {
      if (!['active', 'suspended'].includes(body.status)) return json({ error: 'Status tidak valid.' }, 400);
      patch.status = body.status;
    }
    const updated = await sbFetch(cfg, `/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=*`, {
      ...opts, method: 'PATCH', body: patch, prefer: 'return=representation',
    });
    return json({ ok: true, item: updated[0] });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

async function handleAdminUpload(request, env) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const guard = await requireAdmin(request, env);
  if (guard.error) return guard.error;
  const body = await readJsonBody(request, 6_000_000);
  const dataUrl = String(body.dataUrl || '');
  const m = dataUrl.match(/^data:(image\/(?:png|jpe?g|webp|gif)|audio\/(?:mpeg|mp3|ogg|wav));base64,([a-zA-Z0-9+/=\s]+)$/);
  if (!m) return json({ error: 'File harus berupa gambar (PNG/JPG/WebP/GIF) atau audio MP3 dalam format data URL.' }, 400);
  const bytes = Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  if (bytes.byteLength > 4 * 1024 * 1024) return json({ error: 'Ukuran file maksimal 4 MB.' }, 413);

  const extMap = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav' };
  const ext = extMap[m[1].toLowerCase()] || 'bin';
  const filePath = `${guard.session.user.id}/${Date.now()}-${base64UrlEncode(crypto.getRandomValues(new Uint8Array(6)))}.${ext}`;

  const key = cfg.secretKey || cfg.publishableKey;
  const authHeader = cfg.secretKey ? `Bearer ${cfg.secretKey}` : `Bearer ${guard.session.accessToken}`;
  const res = await fetch(`${cfg.url}/storage/v1/object/${STORAGE_BUCKET}/${filePath}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: authHeader, 'Content-Type': m[1], 'x-upsert': 'false' },
    body: bytes,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return json({ error: `Gagal mengunggah ke Supabase Storage: ${err.message || err.error || res.status}. Pastikan bucket "${STORAGE_BUCKET}" sudah dibuat (lihat migrasi SQL).` }, res.status);
  }
  return json({ ok: true, url: `${cfg.url}/storage/v1/object/public/${STORAGE_BUCKET}/${filePath}` }, 201);
}

// ============================================================================
// Router utama Worker
// ============================================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not Found', { status: 404 });
    }

    // Preflight CORS same-origin (keamanan: hanya izinkan origin yang sama).
    if (request.method === 'OPTIONS') {
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: { Allow: 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Credentials': 'true' },
      });
    }

    try {
      if (pathname === '/api/health' && request.method === 'GET') {
        const cfg = getConfig(env);
        return json({ ok: true, supabaseConfigured: cfg.configured, hasSecretKey: Boolean(cfg.secretKey), worker: 'bdpsukses' });
      }

      if (pathname === '/api/config' && request.method === 'GET') {
        return json(await loadPublicConfig(getConfig(env)));
      }

      // Auth
      if (pathname === '/api/auth/google' && request.method === 'GET') return handleAuthGoogle(request, env);
      if (pathname === '/api/auth/callback' && request.method === 'GET') return handleAuthCallback(request, env);
      if (pathname === '/api/auth/me' && request.method === 'GET') {
        const session = await getSessionUser(request, env);
        const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        if (session?.setCookies?.length) appendCookies(headers, session.setCookies);
        return new Response(JSON.stringify({ user: session?.user || null }), { status: 200, headers });
      }
      if (pathname === '/api/auth/logout' && request.method === 'POST') {
        const cfg = getConfig(env);
        const secure = url.protocol === 'https:';
        const cookies = parseCookies(request.headers.get('Cookie') || '');
        if (cfg.configured && cookies.bdp_at) {
          await fetch(`${cfg.url}/auth/v1/logout`, {
            method: 'POST',
            headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${cookies.bdp_at}` },
          }).catch(() => {});
        }
        const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        appendCookies(headers, [
          serializeCookie('bdp_at', '', { maxAge: 0, secure }),
          serializeCookie('bdp_rt', '', { maxAge: 0, secure }),
        ]);
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
      }

      // Articles (publik GET, admin tulis)
      if (pathname === '/api/articles' || pathname.startsWith('/api/articles/')) {
        return await handleArticles(request, env, pathname);
      }

      // Admin endpoints
      if (pathname === '/api/admin/catalog') {
        const cfg = getConfig(env);
        if (!cfg.configured) {
          const guard = await requireAdmin(request, env);
          if (guard.error) return guard.error;
          return json({ items: catalog.items.map((i) => ({ ...i, url: i.defaultUrl, overridden: false })), total: catalog.items.length, offline: true });
        }
        return handleAdminAssets(request, env, pathname);
      }
      if (pathname === '/api/admin/assets' || pathname.startsWith('/api/admin/assets/')) {
        return await handleAdminAssets(request, env, pathname);
      }
      if (pathname === '/api/admin/settings') return await handleAdminSettings(request, env);
      if (pathname === '/api/admin/users' || pathname.startsWith('/api/admin/users/')) {
        return await handleAdminUsers(request, env, pathname);
      }
      if (pathname === '/api/admin/upload' && request.method === 'POST') return await handleAdminUpload(request, env);

      return json({ error: 'Endpoint API tidak ditemukan.' }, 404);
    } catch (err) {
      const status = Number(err.status) || 500;
      const notMigrated = isMissingTableError(err);
      return json(
        {
          error: notMigrated
            ? 'Skema database Supabase belum dibuat. Jalankan file SQL di supabase/migrations/ pada SQL Editor proyek Anda.'
            : err.message || 'Terjadi kesalahan pada server.',
          code: notMigrated ? 'SCHEMA_MISSING' : 'SERVER_ERROR',
        },
        notMigrated ? 503 : status >= 400 && status < 600 ? status : 500,
      );
    }
  },
};

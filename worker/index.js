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
const USER_STORAGE_BUCKET = 'user-media';
const PORTAL_LOGO_URL = '/assets/portal/logo-smk-globin.png';
const COM_DOMAIN_AMOUNT = 3111;

// Catatan: di workerd, named export non-fungsi dianggap ExportedHandler dan menyebabkan gagal startup.
// Simpan konstanta sebagai internal & ekspor hanya fungsi murni bila dibutuhkan skrip build/test.
const SITE_ORIGIN = 'https://bdpsukses.my.id';
const DEFAULT_OG_DESCRIPTION =
  'Platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran) — ruang berbagi sorotan karya & momen, artikel pembelajaran, room diskusi, profil alumni, serta kontribusi bersama angkatan 2023–2026.';
const DEFAULT_OG_META = Object.freeze({
  siteName: 'BDP Sukses — SMK Globin Bogor',
  title: 'BDP Sukses — Komunitas Alumni BDP SMK Globin',
  description: DEFAULT_OG_DESCRIPTION,
  url: `${SITE_ORIGIN}/`,
  type: 'website',
  image: `${SITE_ORIGIN}/assets/portal/og-preview.jpg`,
  imageType: 'image/jpeg',
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: 'BDP Sukses — Platform Komunitas Alumni Globin Jurusan Bisnis Daring dan Pemasaran',
});

export function getDefaultOgMeta(origin = SITE_ORIGIN) {
  return {
    ...DEFAULT_OG_META,
    url: `${String(origin || SITE_ORIGIN).replace(/\/+$/, '')}/`,
    image: `${String(origin || SITE_ORIGIN).replace(/\/+$/, '')}/assets/portal/og-preview.jpg`,
  };
}

const DEFAULT_DEVELOPER_NOTE =
  'Terima kasih sudah menjadi bagian dari perjalanan BDP 2023–2026. Kontribusi teman-teman membantu biaya perpanjangan domain, server, dan pengembangan fitur portal kelas (Room Chat, Sorotan, Artikel, hingga arsip kenangan kita). Pilih opini domain di bawah — setiap dukungan sangat berarti agar rumah digital kita tetap hidup!';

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
  let prof = null;
  try {
    const rows = await sbFetch(
      cfg,
      `/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=role,status,full_name,avatar_url,headline,bio,occupation,banner_url,links,profile_customized,can_write,can_edit,can_upload&limit=1`,
      {
        token: accessToken,
        useService: Boolean(cfg.secretKey),
      },
    );
    if (Array.isArray(rows) && rows[0]) {
      prof = rows[0];
      if (prof.role === 'admin') dbRole = 'admin';
      if (prof.status) status = prof.status;
    }
  } catch {
    // Kolom/tabel belum dimigrasi: tetap izinkan admin utama berdasarkan email terverifikasi Supabase.
  }

  const role = isPrimaryAdmin || dbRole === 'admin' ? 'admin' : 'user';
  const isAdmin = role === 'admin';
  const active = status !== 'suspended';
  const canWrite = isAdmin || (active && Boolean(prof?.can_write));
  const canEdit = isAdmin || (active && Boolean(prof?.can_edit));
  const canUpload = isAdmin || (active && Boolean(prof?.can_upload));
  const meta = authUser.user_metadata || {};
  const googleName = meta.full_name || meta.name || (authUser.email || '').split('@')[0];
  const googleAvatar = meta.avatar_url || meta.picture || '';
  const useCustomIdentity = Boolean(prof?.profile_customized);

  return {
    user: {
      id: authUser.id,
      email: authUser.email || '',
      name: (useCustomIdentity && prof?.full_name) || prof?.full_name || googleName,
      avatar: (useCustomIdentity ? prof?.avatar_url : prof?.avatar_url || googleAvatar) || googleAvatar || '',
      role,
      isPrimaryAdmin,
      status,
      permissions: {
        canWrite,
        canEdit,
        canUpload,
        hasAny: isAdmin || canWrite || canEdit || canUpload,
      },
      profile: {
        headline: prof?.headline || '',
        bio: prof?.bio || '',
        occupation: prof?.occupation || '',
        bannerUrl: prof?.banner_url || '',
        links: Array.isArray(prof?.links) ? prof.links : [],
        customized: useCustomIdentity,
      },
    },
    accessToken,
    setCookies,
  };
}

async function requireUser(request, env) {
  const session = await getSessionUser(request, env);
  if (!session?.user) {
    return { error: json({ error: 'Silakan masuk terlebih dahulu.', code: 'UNAUTHENTICATED' }, 401) };
  }
  if (session.user.status === 'suspended') {
    return { error: json({ error: 'Akun Anda dinonaktifkan oleh admin.', code: 'SUSPENDED' }, 403) };
  }
  return { session };
}

const PERMISSION_LABELS = {
  canWrite: 'izin menulis',
  canEdit: 'izin mengedit',
  canUpload: 'izin Upload',
  hasAny: 'minimal satu izin (menulis / mengedit / Upload) dari admin',
};

async function requirePermission(request, env, keys) {
  const guard = await requireUser(request, env);
  if (guard.error) return guard;
  const list = Array.isArray(keys) ? keys : [keys];
  const perms = guard.session.user.permissions || {};
  if (!list.some((k) => perms[k])) {
    const label = list.map((k) => PERMISSION_LABELS[k] || k).join(' atau ');
    return { error: json({ error: `Akun Anda memerlukan ${label}. Minta admin mengaktifkannya di menu Data User.`, code: 'FORBIDDEN' }, 403) };
  }
  return guard;
}

async function requireAdmin(request, env) {
  const guard = await requireUser(request, env);
  if (guard.error) return guard;
  if (guard.session.user.role !== 'admin') {
    return { error: json({ error: 'Akses khusus admin.', code: 'FORBIDDEN' }, 403) };
  }
  return guard;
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
    avatarUrl: PORTAL_LOGO_URL,
    systemPrompt: '',
    endpoint: 'https://api.siputzx.my.id/api/ai/glm47flash',
    temperature: 0.7,
    quickPrompts: [
      'Berapa total member BDP 2023-2026?',
      'Siapa saja guru produktif BDP?',
      'Apa saja tempat PKL jurusan BDP?',
    ],
  },
  kontribusi: {
    bannerUrl: '',
    developerNote: DEFAULT_DEVELOPER_NOTE,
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
    const rows = await sbFetch(cfg, '/rest/v1/site_settings?key=in.(music,ai_modal,branding,kontribusi)&select=key,value');
    for (const row of rows || []) {
      if (row.key === 'music' && row.value) settings.music = { ...settings.music, ...row.value };
      if (row.key === 'ai_modal' && row.value) {
        settings.ai_modal = { ...settings.ai_modal, ...row.value };
        if (row.value.avatarUrl === 'https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg') {
          settings.ai_modal.avatarUrl = PORTAL_LOGO_URL;
        }
      }
      if (row.key === 'branding' && row.value) settings.branding = row.value;
      if (row.key === 'kontribusi' && row.value) settings.kontribusi = { ...settings.kontribusi, ...row.value };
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
    // Jangan menimpa nama/foto yang sudah disunting sendiri oleh user di halaman Profil.
    const existing = await sbFetch(
      cfg,
      `/rest/v1/profiles?id=eq.${encodeURIComponent(u.id)}&select=id,profile_customized&limit=1`,
      { token: tokenData.access_token, useService: Boolean(cfg.secretKey) },
    ).catch(() => []);
    if (existing?.[0]?.profile_customized) {
      await sbFetch(cfg, `/rest/v1/profiles?id=eq.${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: { last_sign_in_at: profileRow.last_sign_in_at, updated_at: profileRow.updated_at },
        token: tokenData.access_token,
        useService: Boolean(cfg.secretKey),
        prefer: 'return=minimal',
      });
    } else {
      await sbFetch(cfg, '/rest/v1/profiles?on_conflict=id', {
        method: 'POST',
        body: profileRow,
        token: tokenData.access_token,
        useService: email === cfg.adminEmail && Boolean(cfg.secretKey),
        prefer: 'resolution=merge-duplicates,return=minimal',
      });
    }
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
      const uid = session?.user?.id || '';
      const filter = isAdmin
        ? `slug=eq.${encodeURIComponent(slug)}`
        : `slug=eq.${encodeURIComponent(slug)}&or=(status.eq.published${uid ? `,author_id.eq.${encodeURIComponent(uid)}` : ''})`;
      const rows = await sbFetch(cfg, `/rest/v1/articles?${filter}&select=*&limit=1`, {
        token: session?.accessToken,
        useService: isAdmin && Boolean(cfg.secretKey),
      });
      const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      if (session?.setCookies?.length) appendCookies(headers, session.setCookies);
      return new Response(JSON.stringify({ configured: true, item: rows?.[0] ? mapDbArticle(rows[0]) : null }), { status: 200, headers });
    }
    const reqUrl = new URL(request.url);
    const wantAll = reqUrl.searchParams.get('all') === '1';
    let isAdmin = false;
    let authorFilter = '';
    let setCookies = [];
    let userToken;
    if (wantAll) {
      const guard = await requirePermission(request, env, ['canWrite', 'canEdit']);
      if (guard.error) return guard.error;
      isAdmin = guard.session.user.role === 'admin';
      if (!isAdmin) authorFilter = `&author_id=eq.${encodeURIComponent(guard.session.user.id)}`;
      userToken = guard.session.accessToken;
      setCookies = guard.session.setCookies || [];
    }
    const statusFilter = isAdmin || wantAll ? '' : '&status=eq.published';
    const rows = await sbFetch(
      cfg,
      `/rest/v1/articles?select=*${statusFilter}${authorFilter}&order=is_featured.desc,published_at.desc.nullslast,created_at.desc&limit=500`,
      { token: userToken, useService: isAdmin && Boolean(cfg.secretKey) },
    );
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    if (setCookies.length) appendCookies(headers, setCookies);
    return new Response(JSON.stringify({ configured: true, items: (rows || []).map(mapDbArticle) }), {
      status: 200,
      headers,
    });
  }

  // Tulis / ubah / hapus artikel — admin, atau user dengan izin menulis / mengedit.
  const neededPerm = request.method === 'POST' || request.method === 'DELETE' ? ['canWrite'] : ['canWrite', 'canEdit'];
  const guard = await requirePermission(request, env, neededPerm);
  if (guard.error) return guard.error;
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi di Cloudflare Secrets.', code: 'NOT_CONFIGURED' }, 503);
  const { session } = guard;
  const isAdminUser = session.user.role === 'admin';
  const useService = isAdminUser && Boolean(cfg.secretKey);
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
      author_name: String(isAdminUser ? (body.author || session.user.name || 'Admin BDP') : session.user.name).slice(0, 120),
      author_id: session.user.id,
      thumbnail_url: body.image || '',
      thumbnail_alt: String(body.imageAlt || body.title).slice(0, 300),
      thumbnail_credit: String(body.imageCredit || '').slice(0, 200),
      read_minutes: Math.max(1, Number(body.readMinutes) || Math.ceil(wordCount / 200)),
      content_format: body.contentFormat === 'blocks' ? 'blocks' : 'html',
      content_html: cleanHtml,
      content_blocks: body.contentFormat === 'blocks' && Array.isArray(body.blocks) ? body.blocks : [],
      status,
      is_featured: isAdminUser && Boolean(body.featured),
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
    const lookupOpts = isAdminUser ? writerOpts : { useService: Boolean(cfg.secretKey), token: session.accessToken };
    const existingRows = await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}&select=*&limit=1`, lookupOpts);
    const prev = existingRows?.[0];
    if (!prev) return json({ error: 'Artikel tidak ditemukan.' }, 404);
    if (!isAdminUser && prev.author_id !== session.user.id) {
      return json({ error: 'Anda hanya dapat mengedit artikel yang Anda tulis sendiri.', code: 'FORBIDDEN' }, 403);
    }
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
    if (!isAdminUser) {
      patch.is_featured = Boolean(prev.is_featured);
      patch.author_id = session.user.id;
      patch.author_name = String(session.user.name || prev.author_name || '').slice(0, 120);
    }
    if (patch.is_featured && isAdminUser) {
      await sbFetch(cfg, `/rest/v1/articles?id=neq.${encodeURIComponent(id)}&is_featured=eq.true`, {
        ...writerOpts, method: 'PATCH', body: { is_featured: false, updated_at: now },
      });
    }
    const updated = await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}&select=*`, {
      ...writerOpts, method: 'PATCH', body: patch, prefer: 'return=representation',
    });
    if (!updated?.length) return json({ error: 'Artikel tidak ditemukan atau Anda tidak memiliki izin mengubahnya.' }, 404);
    return json({ ok: true, item: mapDbArticle(updated[0]) });
  }

  if (request.method === 'DELETE') {
    if (!isAdminUser) {
      const ownRows = await sbFetch(cfg, `/rest/v1/articles?id=eq.${encodeURIComponent(id)}&select=id,author_id&limit=1`, {
        token: session.accessToken, useService: Boolean(cfg.secretKey),
      });
      if (!ownRows?.[0] || ownRows[0].author_id !== session.user.id) {
        return json({ error: 'Anda hanya dapat menghapus artikel milik Anda sendiri.', code: 'FORBIDDEN' }, 403);
      }
    }
    // Soft-delete untuk slug bawaan (bundled) agar bisa disembunyikan dari daftar publik,
    // hard-delete untuk artikel buatan admin/penulis.
    const reqUrl = new URL(request.url);
    if (isAdminUser && reqUrl.searchParams.get('mode') === 'archive') {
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
    return json({ music: pub.music, ai_modal: pub.ai_modal, kontribusi: pub.kontribusi });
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
    if (body.kontribusi) {
      const prevPub = await loadPublicConfig(cfg);
      const value = {
        bannerUrl: '',
        developerNote: String(body.kontribusi.developerNote ?? prevPub.kontribusi?.developerNote ?? DEFAULT_DEVELOPER_NOTE).slice(0, 4000),
      };
      if (body.kontribusi.bannerUrl !== undefined && body.kontribusi.bannerUrl !== '') {
        if (!isValidMediaUrl(body.kontribusi.bannerUrl)) return json({ error: 'URL banner kontribusi tidak valid.' }, 400);
        const bannerDef = catalog.items.find((i) => i.slotKey === 'kontribusi.banner');
        if (body.kontribusi.bannerUrl === bannerDef?.defaultUrl) {
          await sbFetch(cfg, '/rest/v1/asset_overrides?slot_key=eq.kontribusi.banner', { ...opts, method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
        } else {
          await sbFetch(cfg, '/rest/v1/asset_overrides?on_conflict=slot_key', {
            ...opts,
            method: 'POST',
            body: {
              slot_key: 'kontribusi.banner',
              page: 'kontribusi',
              section: bannerDef?.section || '',
              title: bannerDef?.title || 'Banner Kontribusi',
              default_url: bannerDef?.defaultUrl || '',
              url: body.kontribusi.bannerUrl,
              alt: bannerDef?.alt || 'Banner Kontribusi',
              updated_by: guard.session.user.id,
              updated_at: now,
            },
            prefer: 'resolution=merge-duplicates,return=minimal',
          });
        }
      }
      rows.push({ key: 'kontribusi', value, updated_by: guard.session.user.id, updated_at: now });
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
      `/rest/v1/profiles?select=id,email,full_name,avatar_url,role,status,headline,occupation,can_write,can_edit,can_upload,permissions_updated_at,last_sign_in_at,created_at,updated_at${query}&order=last_sign_in_at.desc.nullslast,created_at.desc&offset=${from}&limit=${perPage}`,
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
      sbFetch(cfg, '/rest/v1/profiles?select=role,status,last_sign_in_at,can_write,can_edit,can_upload&limit=5000', opts).catch(() => []),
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
      permittedUsers: (allProfiles || []).filter((p) => p.role === 'admin' || p.can_write || p.can_edit || p.can_upload).length,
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
    const isPrimaryTarget = normalizeEmail(target.email) === cfg.adminEmail;
    if (isPrimaryTarget && (body.role !== undefined || body.status !== undefined)) {
      return json({ error: 'Role & status admin utama tidak dapat diubah.' }, 400);
    }
    const patch = { updated_at: new Date().toISOString() };
    if (!isPrimaryTarget && body.role !== undefined) {
      if (!['admin', 'user'].includes(body.role)) return json({ error: 'Role tidak valid.' }, 400);
      patch.role = body.role;
    }
    if (!isPrimaryTarget && body.status !== undefined) {
      if (!['active', 'suspended'].includes(body.status)) return json({ error: 'Status tidak valid.' }, 400);
      patch.status = body.status;
    }
    for (const [clientKey, col] of [['canWrite', 'can_write'], ['canEdit', 'can_edit'], ['canUpload', 'can_upload']]) {
      if (body[clientKey] !== undefined) {
        if (typeof body[clientKey] !== 'boolean') return json({ error: `Nilai ${clientKey} harus boolean.` }, 400);
        patch[col] = body[clientKey];
      }
    }
    if (Object.keys(patch).length === 1) return json({ error: 'Tidak ada perubahan yang dikirim.' }, 400);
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
// Komunitas: Profil, Upload Pengguna, Kontribusi QRIS, Room Chat & Sorotan
// ============================================================================
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapRpcError(err) {
  const sqlState = err?.details?.code || '';
  const statusMap = { '28P01': 403, '42501': 403, P0002: 404, 23505: 409, 22023: 400, P0001: 400, 23514: 400 };
  const status = statusMap[sqlState] || (Number(err.status) >= 400 && Number(err.status) < 500 ? Number(err.status) : 400);
  return json({ error: err?.message || 'Permintaan ditolak oleh database.', code: sqlState || 'RPC_ERROR' }, status);
}

async function sbRpc(cfg, fn, args, token) {
  return sbFetch(cfg, `/rest/v1/rpc/${fn}`, { method: 'POST', body: args, token });
}

function mapPublicProfile(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.full_name || 'Anggota BDP',
    avatar: row.avatar_url || '',
    headline: row.headline || '',
    bio: row.bio || '',
    occupation: row.occupation || '',
    bannerUrl: row.banner_url || '',
    links: Array.isArray(row.links) ? row.links : [],
    updatedAt: row.updated_at || null,
  };
}

async function loadPublicProfilesMap(cfg, ids) {
  const unique = [...new Set((ids || []).filter((id) => UUID_RE.test(String(id))))];
  if (!unique.length) return new Map();
  const rows = await sbFetch(cfg, `/rest/v1/public_profiles?id=in.(${unique.join(',')})&select=*`).catch(() => []);
  return new Map((rows || []).map((r) => [r.id, mapPublicProfile(r)]));
}

function sanitizeLinksInput(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 12)) {
    const label = String(item?.label || '').trim().slice(0, 80);
    const url = String(item?.url || '').trim().slice(0, 500);
    if (!label && !url) continue;
    if (!label || !/^https?:\/\/[^\s]+$/i.test(url)) {
      const err = new Error('Setiap tautan wajib memiliki label dan URL yang diawali https:// atau http://.');
      err.status = 400;
      throw err;
    }
    out.push({ id: String(item?.id || `link-${out.length + 1}`).slice(0, 64), label, url });
  }
  return out;
}

async function handleProfile(request, env) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const reqUrl = new URL(request.url);
  const targetId = reqUrl.searchParams.get('id') || '';

  if (request.method === 'GET' && targetId) {
    if (!UUID_RE.test(targetId)) return json({ error: 'ID profil tidak valid.' }, 400);
    const rows = await sbFetch(cfg, `/rest/v1/public_profiles?id=eq.${encodeURIComponent(targetId)}&select=*&limit=1`);
    if (!rows?.length) return json({ error: 'Profil tidak ditemukan.' }, 404);
    return json({ profile: mapPublicProfile(rows[0]) });
  }

  const guard = await requireUser(request, env);
  if (guard.error) return guard.error;
  const { session } = guard;
  const uid = session.user.id;

  if (request.method === 'GET') {
    return json({
      profile: {
        id: uid,
        email: session.user.email,
        name: session.user.name,
        avatar: session.user.avatar,
        ...(session.user.profile || {}),
      },
      permissions: session.user.permissions,
      role: session.user.role,
    });
  }

  if (request.method === 'PUT' || request.method === 'PATCH') {
    const body = await readJsonBody(request);
    const name = String(body.name ?? '').trim();
    if (name.length < 1 || name.length > 120) return json({ error: 'Nama wajib diisi (1–120 karakter).' }, 400);
    const avatar = String(body.avatar ?? '').trim();
    const banner = String(body.bannerUrl ?? '').trim();
    if (!isValidMediaUrl(avatar)) return json({ error: 'URL foto profil tidak valid.' }, 400);
    if (!isValidMediaUrl(banner)) return json({ error: 'URL banner tidak valid.' }, 400);
    const links = sanitizeLinksInput(body.links);
    const patch = {
      full_name: name,
      avatar_url: avatar,
      banner_url: banner,
      headline: String(body.headline ?? '').trim().slice(0, 160),
      bio: String(body.bio ?? '').slice(0, 2000),
      occupation: String(body.occupation ?? '').trim().slice(0, 120),
      links,
      profile_customized: true,
      updated_at: new Date().toISOString(),
    };
    const updated = await sbFetch(cfg, `/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}&select=*`, {
      method: 'PATCH',
      body: patch,
      token: session.accessToken,
      prefer: 'return=representation',
    });
    if (!updated?.length) return json({ error: 'Profil tidak ditemukan. Silakan keluar lalu masuk kembali.' }, 404);
    const p = updated[0];
    return json({
      ok: true,
      profile: {
        ...mapPublicProfile(p),
        email: session.user.email,
        customized: Boolean(p.profile_customized),
      },
    });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

async function handleUserUpload(request, env) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const guard = await requireUser(request, env);
  if (guard.error) return guard.error;
  const { session } = guard;
  const body = await readJsonBody(request, 14_000_000);
  const context = body.context === 'content' ? 'content' : 'profile';

  if (context === 'content' && !session.user.permissions?.canUpload) {
    return json({ error: 'Anda memerlukan izin Upload dari admin untuk mengunggah media konten. Anda tetap dapat menempelkan tautan https:// eksternal.', code: 'FORBIDDEN' }, 403);
  }

  const dataUrl = String(body.dataUrl || '');
  const profileRe = /^data:(image\/(?:png|jpe?g|webp|gif));base64,([a-zA-Z0-9+/=\s]+)$/;
  const contentRe = /^data:((?:image\/(?:png|jpe?g|webp|gif)|video\/(?:mp4|webm)));base64,([a-zA-Z0-9+/=\s]+)$/;
  const m = dataUrl.match(context === 'profile' ? profileRe : contentRe);
  if (!m) {
    return json({ error: context === 'profile' ? 'Foto profil/banner harus berupa gambar PNG, JPG, WebP, atau GIF.' : 'File harus berupa gambar (PNG/JPG/WebP/GIF) atau video (MP4/WebM).' }, 400);
  }
  const mime = m[1].toLowerCase();
  const isVideo = mime.startsWith('video/');
  const maxBytes = isVideo ? 9 * 1024 * 1024 : 4 * 1024 * 1024;
  const bytes = Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  if (bytes.byteLength > maxBytes) {
    return json({ error: `Ukuran ${isVideo ? 'video maksimal 9 MB' : 'gambar maksimal 4 MB'}.` }, 413);
  }

  const extMap = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
  const ext = extMap[mime] || 'bin';
  const filePath = `${session.user.id}/${context}/${Date.now()}-${base64UrlEncode(crypto.getRandomValues(new Uint8Array(6)))}.${ext}`;

  // Unggah memakai JWT user agar RLS storage (folder wajib <uid>/...) ikut terverifikasi di sisi database.
  let res = await fetch(`${cfg.url}/storage/v1/object/${USER_STORAGE_BUCKET}/${filePath}`, {
    method: 'POST',
    headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${session.accessToken}`, 'Content-Type': mime, 'x-upsert': 'false' },
    body: bytes,
  });
  if (!res.ok && cfg.secretKey) {
    res = await fetch(`${cfg.url}/storage/v1/object/${USER_STORAGE_BUCKET}/${filePath}`, {
      method: 'POST',
      headers: { apikey: cfg.secretKey, Authorization: `Bearer ${cfg.secretKey}`, 'Content-Type': mime, 'x-upsert': 'false' },
      body: bytes,
    });
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return json({ error: `Gagal mengunggah media: ${err.message || err.error || res.status}. Pastikan migrasi storage user-media telah dijalankan.` }, res.status >= 400 && res.status < 500 ? res.status : 502);
  }
  return json({ ok: true, url: `${cfg.url}/storage/v1/object/public/${USER_STORAGE_BUCKET}/${filePath}` }, 201);
}

function mapContribution(row, profileMap) {
  return {
    id: row.id,
    userId: row.user_id,
    donorName: row.donor_name,
    domainChoice: row.domain_choice,
    amount: row.amount,
    note: row.note || '',
    status: row.status,
    confirmedAt: row.confirmed_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    user: profileMap?.get(row.user_id) || null,
  };
}

async function handleContributions(request, env, pathname) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const itemMatch = pathname.match(/^\/api\/contributions\/([^/]+)$/);

  if (request.method === 'GET' && !itemMatch) {
    const reqUrl = new URL(request.url);
    const session = await getSessionUser(request, env);
    const isAdmin = session?.user?.role === 'admin' && session.user.status !== 'suspended';

    const [wallRows, statsRows] = await Promise.all([
      sbFetch(cfg, '/rest/v1/contribution_wall?select=donor_name,domain_choice,confirmed_at&limit=100').catch(() => []),
      sbFetch(cfg, '/rest/v1/contribution_stats?select=*&limit=1').catch(() => []),
    ]);
    const wall = (wallRows || []).map((r) => ({
      donorName: r.donor_name,
      domainChoice: r.domain_choice,
      confirmedAt: r.confirmed_at,
    }));
    const fallbackStats = {
      total: wall.length,
      sukses: wall.length,
      proses: 0,
      comVotes: wall.filter((w) => w.domainChoice === 'com').length,
      myidVotes: wall.filter((w) => w.domainChoice === 'myid').length,
      suksesAmount: 0,
    };
    const s = statsRows?.[0];
    const stats = s
      ? {
          total: Number(s.total) || 0,
          sukses: Number(s.sukses) || 0,
          proses: Number(s.proses) || 0,
          comVotes: Number(s.com_votes) || 0,
          myidVotes: Number(s.myid_votes) || 0,
          suksesAmount: Number(s.sukses_amount) || 0,
        }
      : fallbackStats;

    let mine = [];
    let all = null;
    if (session?.user) {
      const ownRows = await sbFetch(cfg, `/rest/v1/contributions?user_id=eq.${encodeURIComponent(session.user.id)}&select=*&order=created_at.desc&limit=50`, {
        token: session.accessToken,
      }).catch(() => []);
      mine = (ownRows || []).map((r) => mapContribution(r));
      if (isAdmin && reqUrl.searchParams.get('all') === '1') {
        const allRows = await sbFetch(cfg, '/rest/v1/contributions?select=*&order=created_at.desc&limit=300', {
          token: session.accessToken,
        });
        const pMap = await loadPublicProfilesMap(cfg, (allRows || []).map((r) => r.user_id));
        all = (allRows || []).map((r) => mapContribution(r, pMap));
      }
    }
    return json({ stats, wall, mine, all });
  }

  if (request.method === 'POST' && !itemMatch) {
    const guard = await requirePermission(request, env, ['hasAny']);
    if (guard.error) return guard.error;
    const body = await readJsonBody(request);
    const donorName = String(body.donorName || '').trim();
    if (donorName.length < 1 || donorName.length > 120) return json({ error: 'Nama wajib diisi (1–120 karakter).' }, 400);
    const domainChoice = body.domainChoice === 'com' ? 'com' : body.domainChoice === 'myid' ? 'myid' : '';
    if (!domainChoice) return json({ error: 'Pilih opini domain terlebih dahulu.' }, 400);
    const rawAmount = domainChoice === 'com' ? COM_DOMAIN_AMOUNT : Math.round(Number(body.amount));
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 100_000_000) {
      return json({ error: 'Nominal kontribusi my.id minimal Rp 1 (maksimal Rp 100.000.000).' }, 400);
    }
    const row = {
      user_id: guard.session.user.id,
      donor_name: donorName,
      domain_choice: domainChoice,
      amount: domainChoice === 'com' ? COM_DOMAIN_AMOUNT : rawAmount,
      note: String(body.note || '').slice(0, 500),
      status: 'proses',
    };
    const inserted = await sbFetch(cfg, '/rest/v1/contributions?select=*', {
      method: 'POST',
      body: row,
      token: guard.session.accessToken,
      prefer: 'return=representation',
    });
    return json({ ok: true, item: mapContribution(inserted[0]) }, 201);
  }

  if (itemMatch && (request.method === 'PATCH' || request.method === 'PUT')) {
    const guard = await requireAdmin(request, env);
    if (guard.error) return guard.error;
    const id = decodeURIComponent(itemMatch[1]);
    if (!UUID_RE.test(id)) return json({ error: 'ID kontribusi tidak valid.' }, 400);
    const body = await readJsonBody(request);
    if (!['proses', 'sukses'].includes(body.status)) return json({ error: 'Status harus "proses" atau "sukses".' }, 400);
    const updated = await sbFetch(cfg, `/rest/v1/contributions?id=eq.${encodeURIComponent(id)}&select=*`, {
      method: 'PATCH',
      body: { status: body.status },
      token: guard.session.accessToken,
      prefer: 'return=representation',
    });
    if (!updated?.length) return json({ error: 'Kontribusi tidak ditemukan.' }, 404);
    return json({ ok: true, item: mapContribution(updated[0]) });
  }

  if (itemMatch && request.method === 'DELETE') {
    const guard = await requireAdmin(request, env);
    if (guard.error) return guard.error;
    const id = decodeURIComponent(itemMatch[1]);
    if (!UUID_RE.test(id)) return json({ error: 'ID kontribusi tidak valid.' }, 400);
    await sbFetch(cfg, `/rest/v1/contributions?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token: guard.session.accessToken,
      prefer: 'return=minimal',
    });
    return json({ ok: true });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

function mapRoomSummary(room, memberRows, profileMap, uid) {
  const members = memberRows.filter((m) => m.room_id === room.id);
  const creator = profileMap.get(room.creator_id);
  return {
    id: room.id,
    name: room.name,
    isPrivate: Boolean(room.is_private),
    maxMembers: room.max_members,
    memberCount: members.length,
    isFull: members.length >= room.max_members,
    creatorId: room.creator_id,
    creatorName: creator?.name || 'Anggota BDP',
    creatorAvatar: creator?.avatar || '',
    createdAt: room.created_at,
    isMember: Boolean(uid && members.some((m) => m.user_id === uid)),
    isCreator: Boolean(uid && room.creator_id === uid),
    previewMembers: members.slice(0, 6).map((m) => {
      const p = profileMap.get(m.user_id);
      return { id: m.user_id, name: p?.name || 'Anggota', avatar: p?.avatar || '' };
    }),
  };
}

function mapChatMessage(row, profileMap) {
  const p = profileMap.get(row.user_id);
  return {
    id: row.id,
    roomId: row.room_id,
    userId: row.user_id,
    body: row.body,
    createdAt: row.created_at,
    authorName: p?.name || 'Anggota',
    authorAvatar: p?.avatar || '',
  };
}

async function handleRooms(request, env, pathname) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);

  if (pathname === '/api/rooms' && request.method === 'GET') {
    const session = await getSessionUser(request, env);
    const uid = session?.user?.id || '';
    const rooms = await sbFetch(cfg, '/rest/v1/chat_rooms?select=id,name,creator_id,max_members,is_private,created_at&order=created_at.desc&limit=100');
    if (!rooms?.length) return json({ items: [], total: 0 });
    const inList = rooms.map((r) => r.id).join(',');
    const members = await sbFetch(cfg, `/rest/v1/room_members?room_id=in.(${inList})&select=room_id,user_id,joined_at&order=joined_at.asc&limit=5000`).catch(() => []);
    const pMap = await loadPublicProfilesMap(cfg, [...rooms.map((r) => r.creator_id), ...(members || []).map((m) => m.user_id)]);
    const items = rooms.map((r) => mapRoomSummary(r, members || [], pMap, uid));
    return json({ items, total: items.length });
  }

  if (pathname === '/api/rooms' && request.method === 'POST') {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    const body = await readJsonBody(request);
    const name = String(body.name || '').trim();
    const maxMembers = Math.round(Number(body.maxMembers ?? 20));
    const isPrivate = Boolean(body.isPrivate);
    const pin = String(body.pin || '').trim();
    if (!name || name.length > 80) return json({ error: 'Nama room wajib 1–80 karakter.' }, 400);
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 100) return json({ error: 'Jumlah maksimal user harus antara 2 sampai 100.' }, 400);
    if (isPrivate && !/^\d{6}$/.test(pin)) return json({ error: 'Room privat wajib menggunakan PIN tepat 6 digit angka.' }, 400);
    try {
      const id = await sbRpc(cfg, 'create_chat_room', {
        p_name: name,
        p_max_members: maxMembers,
        p_is_private: isPrivate,
        p_pin: isPrivate ? pin : '',
      }, guard.session.accessToken);
      return json({ ok: true, id }, 201);
    } catch (err) {
      return mapRpcError(err);
    }
  }

  const msgDeleteMatch = pathname.match(/^\/api\/rooms\/messages\/([^/]+)$/);
  if (msgDeleteMatch && request.method === 'DELETE') {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    const msgId = decodeURIComponent(msgDeleteMatch[1]);
    if (!UUID_RE.test(msgId)) return json({ error: 'ID pesan tidak valid.' }, 400);
    const rows = await sbFetch(cfg, `/rest/v1/chat_messages?id=eq.${encodeURIComponent(msgId)}&select=id,user_id&limit=1`, {
      token: guard.session.accessToken,
    });
    const msg = rows?.[0];
    if (!msg) return json({ error: 'Pesan tidak ditemukan atau room sudah ditutup.' }, 404);
    if (msg.user_id !== guard.session.user.id && guard.session.user.role !== 'admin') {
      return json({ error: 'Anda hanya dapat menghapus pesan Anda sendiri.' }, 403);
    }
    await sbFetch(cfg, `/rest/v1/chat_messages?id=eq.${encodeURIComponent(msgId)}`, {
      method: 'DELETE',
      token: guard.session.accessToken,
      prefer: 'return=minimal',
    });
    return json({ ok: true });
  }

  const subMatch = pathname.match(/^\/api\/rooms\/([^/]+)(?:\/(join|leave|close|messages))?$/);
  if (!subMatch) return json({ error: 'Endpoint room tidak ditemukan.' }, 404);
  const roomId = decodeURIComponent(subMatch[1]);
  const action = subMatch[2] || '';
  if (!UUID_RE.test(roomId)) return json({ error: 'ID room tidak valid.' }, 400);

  if (!action && request.method === 'GET') {
    const session = await getSessionUser(request, env);
    const uid = session?.user?.id || '';
    const isAdmin = session?.user?.role === 'admin' && session.user.status !== 'suspended';
    const rooms = await sbFetch(cfg, `/rest/v1/chat_rooms?id=eq.${encodeURIComponent(roomId)}&select=id,name,creator_id,max_members,is_private,created_at&limit=1`);
    const room = rooms?.[0];
    if (!room) return json({ error: 'Room ini sudah ditutup / dibubarkan. Seluruh histori chat-nya telah dihapus.', code: 'ROOM_CLOSED' }, 404);
    const memberRows = await sbFetch(cfg, `/rest/v1/room_members?room_id=eq.${encodeURIComponent(roomId)}&select=room_id,user_id,joined_at&order=joined_at.asc`);
    const isMember = Boolean(uid && (memberRows || []).some((m) => m.user_id === uid));
    const canRead = isMember || isAdmin;
    const pMap = await loadPublicProfilesMap(cfg, [room.creator_id, ...(memberRows || []).map((m) => m.user_id)]);
    let messages = [];
    if (canRead && session?.accessToken) {
      const msgRows = await sbFetch(cfg, `/rest/v1/chat_messages?room_id=eq.${encodeURIComponent(roomId)}&select=id,room_id,user_id,body,created_at&order=created_at.asc&limit=300`, {
        token: session.accessToken,
      }).catch(() => []);
      const missingIds = (msgRows || []).map((m) => m.user_id).filter((id) => !pMap.has(id));
      if (missingIds.length) {
        const extra = await loadPublicProfilesMap(cfg, missingIds);
        for (const [k, v] of extra) pMap.set(k, v);
      }
      messages = (msgRows || []).map((m) => mapChatMessage(m, pMap));
    }
    return json({
      room: {
        ...mapRoomSummary(room, memberRows || [], pMap, uid),
        members: (memberRows || []).map((m) => ({
          id: m.user_id,
          joinedAt: m.joined_at,
          isCreator: m.user_id === room.creator_id,
          ...(pMap.get(m.user_id) || { name: 'Anggota', avatar: '' }),
        })),
        canRead,
      },
      messages,
    });
  }

  if (action === 'join' && request.method === 'POST') {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    const body = await readJsonBody(request);
    try {
      const result = await sbRpc(cfg, 'join_chat_room', { p_room_id: roomId, p_pin: String(body.pin || '').trim() }, guard.session.accessToken);
      return json({ ok: true, ...(result || {}) });
    } catch (err) {
      return mapRpcError(err);
    }
  }

  if (action === 'leave' && request.method === 'POST') {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    try {
      await sbRpc(cfg, 'leave_chat_room', { p_room_id: roomId }, guard.session.accessToken);
      return json({ ok: true });
    } catch (err) {
      return mapRpcError(err);
    }
  }

  if ((action === 'close' && request.method === 'POST') || (!action && request.method === 'DELETE')) {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    try {
      await sbRpc(cfg, 'close_chat_room', { p_room_id: roomId }, guard.session.accessToken);
      return json({ ok: true, deletedHistory: true });
    } catch (err) {
      return mapRpcError(err);
    }
  }

  if (action === 'messages' && request.method === 'POST') {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    const body = await readJsonBody(request);
    const text = String(body.body || '').trim();
    if (!text || text.length > 2000) return json({ error: 'Pesan wajib 1–2000 karakter.' }, 400);
    let inserted;
    try {
      inserted = await sbFetch(cfg, '/rest/v1/chat_messages?select=*', {
        method: 'POST',
        body: { room_id: roomId, user_id: guard.session.user.id, body: text },
        token: guard.session.accessToken,
        prefer: 'return=representation',
      });
    } catch (err) {
      if (err.status === 403 || err?.details?.code === '42501') {
        return json({ error: 'Anda harus bergabung ke room ini terlebih dahulu sebelum mengirim pesan (atau room sudah ditutup).', code: 'NOT_A_MEMBER' }, 403);
      }
      throw err;
    }
    const pMap = await loadPublicProfilesMap(cfg, [guard.session.user.id]);
    return json({ ok: true, item: mapChatMessage(inserted[0], pMap) }, 201);
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

function sanitizeThreadItems(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((item) => ({ text: String(item?.text ?? item ?? '').trim().slice(0, 2000) }))
    .filter((item) => item.text);
}

function mapHighlight(row, profileMap) {
  const author = profileMap.get(row.user_id);
  return {
    id: row.user_id,
    userId: row.user_id,
    kind: row.kind,
    title: row.title || '',
    body: row.body || '',
    mediaUrl: row.media_url || '',
    threadItems: Array.isArray(row.thread_items) ? row.thread_items : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: author || { id: row.user_id, name: 'Anggota BDP', avatar: '', headline: '' },
  };
}

function validateHighlightPayload(body) {
  const kind = ['video', 'image', 'thread'].includes(body.kind) ? body.kind : '';
  if (!kind) {
    const err = new Error('Jenis sorotan harus video, image, atau thread.');
    err.status = 400;
    throw err;
  }
  const mediaUrl = String(body.mediaUrl || '').trim().slice(0, 1000);
  const text = String(body.body || '').slice(0, 8000);
  const threadItems = kind === 'thread' ? sanitizeThreadItems(body.threadItems) : [];
  if (kind !== 'thread' && !isSafeUrl(mediaUrl, { allowHash: false })) {
    const err = new Error('Sorotan gambar/video wajib memiliki URL media yang valid (https:// atau unggah file).');
    err.status = 400;
    throw err;
  }
  if (mediaUrl && !isSafeUrl(mediaUrl, { allowHash: false })) {
    const err = new Error('URL media tidak valid.');
    err.status = 400;
    throw err;
  }
  if (kind === 'thread' && !text.trim() && !threadItems.length) {
    const err = new Error('Utasan tidak boleh kosong. Tulis minimal satu paragraf utasan.');
    err.status = 400;
    throw err;
  }
  return {
    kind,
    title: String(body.title || '').trim().slice(0, 160),
    body: text,
    media_url: kind === 'thread' ? (mediaUrl || '') : mediaUrl,
    thread_items: threadItems,
    updated_at: new Date().toISOString(),
  };
}

async function handleHighlights(request, env, pathname) {
  const cfg = getConfig(env);
  if (!cfg.configured) return json({ error: 'Supabase belum dikonfigurasi.', code: 'NOT_CONFIGURED' }, 503);
  const userMatch = pathname.match(/^\/api\/highlights\/([^/]+)$/);

  if (request.method === 'GET' && !userMatch) {
    const session = await getSessionUser(request, env);
    const uid = session?.user?.id || '';
    const rows = await sbFetch(cfg, '/rest/v1/highlights?select=*&order=updated_at.desc&limit=100');
    const pMap = await loadPublicProfilesMap(cfg, (rows || []).map((r) => r.user_id));
    const items = (rows || []).map((r) => mapHighlight(r, pMap));
    return json({ items, total: items.length, mine: items.find((i) => i.userId === uid) || null });
  }

  if (request.method === 'POST' && !userMatch) {
    const guard = await requirePermission(request, env, ['canWrite']);
    if (guard.error) return guard.error;
    const body = await readJsonBody(request);
    const payload = validateHighlightPayload(body);
    const row = { ...payload, user_id: guard.session.user.id };
    const saved = await sbFetch(cfg, '/rest/v1/highlights?on_conflict=user_id&select=*', {
      method: 'POST',
      body: row,
      token: guard.session.accessToken,
      prefer: 'resolution=merge-duplicates,return=representation',
    });
    const pMap = await loadPublicProfilesMap(cfg, [guard.session.user.id]);
    return json({ ok: true, item: mapHighlight(saved[0], pMap) }, 201);
  }

  if (userMatch && (request.method === 'PUT' || request.method === 'PATCH')) {
    const guard = await requirePermission(request, env, ['canWrite', 'canEdit']);
    if (guard.error) return guard.error;
    const targetUid = decodeURIComponent(userMatch[1]);
    if (!UUID_RE.test(targetUid)) return json({ error: 'ID pengguna tidak valid.' }, 400);
    if (guard.session.user.role !== 'admin' && targetUid !== guard.session.user.id) {
      return json({ error: 'Anda hanya dapat mengedit Sorotan milik Anda sendiri.' }, 403);
    }
    const body = await readJsonBody(request);
    const payload = validateHighlightPayload(body);
    const updated = await sbFetch(cfg, `/rest/v1/highlights?user_id=eq.${encodeURIComponent(targetUid)}&select=*`, {
      method: 'PATCH',
      body: payload,
      token: guard.session.accessToken,
      prefer: 'return=representation',
    });
    if (!updated?.length) return json({ error: 'Sorotan tidak ditemukan.' }, 404);
    const pMap = await loadPublicProfilesMap(cfg, [targetUid]);
    return json({ ok: true, item: mapHighlight(updated[0], pMap) });
  }

  if (userMatch && request.method === 'DELETE') {
    const guard = await requireUser(request, env);
    if (guard.error) return guard.error;
    const targetUid = decodeURIComponent(userMatch[1]);
    if (!UUID_RE.test(targetUid)) return json({ error: 'ID pengguna tidak valid.' }, 400);
    if (guard.session.user.role !== 'admin' && targetUid !== guard.session.user.id) {
      return json({ error: 'Anda hanya dapat menghapus Sorotan milik Anda sendiri.' }, 403);
    }
    await sbFetch(cfg, `/rest/v1/highlights?user_id=eq.${encodeURIComponent(targetUid)}`, {
      method: 'DELETE',
      token: guard.session.accessToken,
      prefer: 'return=minimal',
    });
    return json({ ok: true });
  }

  return json({ error: 'Metode tidak diizinkan.' }, 405);
}

// ============================================================================
// Open Graph / WhatsApp URL Preview (situs umum & tautan bagikan /sorotan/:id)
// ============================================================================
const OG_START = '<!-- bdp-og:start -->';
const OG_END = '<!-- bdp-og:end -->';

function escapeOgAttr(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function collapseText(value, maxLen) {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function toAbsolutePublicMedia(rawUrl, origin) {
  const v = String(rawUrl || '').trim();
  if (!v || /[\s"'<>\\]/.test(v)) return '';
  if (/^https:\/\/[^\s]+$/i.test(v)) return v;
  if (v.startsWith('/') && !v.startsWith('//')) return `${origin}${v}`;
  return '';
}

function extractYouTubeId(rawUrl) {
  const m = String(rawUrl || '').match(
    /(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i,
  );
  return m ? m[1] : '';
}

function guessImageMime(url) {
  const path = String(url || '').split(/[?#]/)[0].toLowerCase();
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.gif')) return 'image/gif';
  if (/\.(jpe?g)$/.test(path)) return 'image/jpeg';
  return '';
}

/** Render blok meta Open Graph + Twitter Card (semua nilai di-escape untuk atribut HTML). */
export function renderOgMetaBlock(meta = DEFAULT_OG_META) {
  const m = { ...DEFAULT_OG_META, ...meta };
  const lines = [
    OG_START,
    `    <meta name="description" content="${escapeOgAttr(m.description)}" />`,
    '    <meta name="theme-color" content="#4c1d95" />',
    `    <link rel="canonical" href="${escapeOgAttr(m.url)}" />`,
    '    <meta property="og:locale" content="id_ID" />',
    `    <meta property="og:type" content="${escapeOgAttr(m.type || 'website')}" />`,
    `    <meta property="og:site_name" content="${escapeOgAttr(m.siteName)}" />`,
    `    <meta property="og:title" content="${escapeOgAttr(m.title)}" />`,
    `    <meta property="og:description" content="${escapeOgAttr(m.description)}" />`,
    `    <meta property="og:url" content="${escapeOgAttr(m.url)}" />`,
    `    <meta property="og:image" content="${escapeOgAttr(m.image)}" />`,
    `    <meta property="og:image:secure_url" content="${escapeOgAttr(m.image)}" />`,
  ];
  const mime = m.imageType || guessImageMime(m.image);
  if (mime) lines.push(`    <meta property="og:image:type" content="${escapeOgAttr(mime)}" />`);
  if (m.imageWidth && m.imageHeight) {
    lines.push(`    <meta property="og:image:width" content="${Number(m.imageWidth) || 1200}" />`);
    lines.push(`    <meta property="og:image:height" content="${Number(m.imageHeight) || 630}" />`);
  }
  lines.push(`    <meta property="og:image:alt" content="${escapeOgAttr(m.imageAlt || m.title)}" />`);
  if (m.videoUrl) {
    lines.push(`    <meta property="og:video" content="${escapeOgAttr(m.videoUrl)}" />`);
    lines.push(`    <meta property="og:video:secure_url" content="${escapeOgAttr(m.videoUrl)}" />`);
    if (m.videoType) lines.push(`    <meta property="og:video:type" content="${escapeOgAttr(m.videoType)}" />`);
  }
  if (m.author) lines.push(`    <meta property="article:author" content="${escapeOgAttr(m.author)}" />`);
  if (m.publishedTime && !Number.isNaN(Date.parse(m.publishedTime))) {
    lines.push(`    <meta property="article:published_time" content="${escapeOgAttr(new Date(m.publishedTime).toISOString())}" />`);
  }
  if (m.modifiedTime && !Number.isNaN(Date.parse(m.modifiedTime))) {
    lines.push(`    <meta property="article:modified_time" content="${escapeOgAttr(new Date(m.modifiedTime).toISOString())}" />`);
  }
  lines.push(
    '    <meta name="twitter:card" content="summary_large_image" />',
    `    <meta name="twitter:title" content="${escapeOgAttr(m.title)}" />`,
    `    <meta name="twitter:description" content="${escapeOgAttr(m.description)}" />`,
    `    <meta name="twitter:image" content="${escapeOgAttr(m.image)}" />`,
    `    ${OG_END}`,
  );
  return lines.join('\n');
}

/** Ganti blok <!-- bdp-og:start/end --> pada index.html (atau sisipkan sebelum </head>). */
export function injectOgMetaIntoHtml(html, meta = DEFAULT_OG_META) {
  const block = renderOgMetaBlock(meta);
  let out = String(html || '');
  const re = /[ \t]*<!-- bdp-og:start -->[\s\S]*?<!-- bdp-og:end -->/;
  if (re.test(out)) out = out.replace(re, () => `    ${block}`);
  else if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, `    ${block}\n  </head>`);
  if (meta.documentTitle) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeOgAttr(meta.documentTitle)}</title>`);
  }
  return out;
}

function buildDefaultShareFallbackMeta(origin) {
  return getDefaultOgMeta(origin);
}

/** Bangun meta preview khusus 1 Sorotan untuk crawler WhatsApp/Telegram/dsb. */
export function buildHighlightOgMeta(item, origin, requestedId = '') {
  const fallback = buildDefaultShareFallbackMeta(origin);
  if (!item) return fallback;
  const shareId = item.userId || item.id || requestedId;
  const kindLabel = item.kind === 'video' ? 'Video' : item.kind === 'image' ? 'Gambar' : 'Utasan';
  const authorName = collapseText(item.author?.name || 'Anggota BDP', 60);
  const rawTitle = collapseText(item.title || '', 80);
  const title = rawTitle
    ? collapseText(`${rawTitle} — Sorotan ${authorName}`, 105)
    : collapseText(`Sorotan ${kindLabel} oleh ${authorName} | BDP Sukses`, 105);

  const threadText = Array.isArray(item.threadItems)
    ? item.threadItems.map((t) => t?.text || '').filter(Boolean).join(' • ')
    : '';
  const caption = collapseText(threadText || item.body || '', 220);
  const description = caption || `${kindLabel} sorotan dari ${authorName} di platform komunitas alumni Globin jurusan BDP (Bisnis Daring dan Pemasaran). Lihat selengkapnya di BDP Sukses.`;

  let image = '';
  let videoUrl = '';
  let videoType = '';
  const mediaUrl = toAbsolutePublicMedia(item.mediaUrl, origin);
  if (item.kind === 'image' && mediaUrl) {
    image = mediaUrl;
  } else if (item.kind === 'video' && item.mediaUrl) {
    const ytId = extractYouTubeId(item.mediaUrl);
    if (ytId) {
      image = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
      videoUrl = `https://www.youtube.com/watch?v=${ytId}`;
      videoType = 'text/html';
    } else if (mediaUrl && /\.(mp4|webm)(?:[?#].*)?$/i.test(mediaUrl)) {
      videoUrl = mediaUrl;
      videoType = /\.webm(?:[?#].*)?$/i.test(mediaUrl) ? 'video/webm' : 'video/mp4';
    }
  } else if (item.kind === 'thread' && mediaUrl) {
    image = mediaUrl;
  }

  const isDefaultImage = !image;
  return {
    ...fallback,
    type: 'article',
    title,
    documentTitle: `${title} | BDP Sukses`,
    description,
    url: `${origin}/sorotan/${encodeURIComponent(shareId)}`,
    image: image || fallback.image,
    imageType: isDefaultImage ? 'image/jpeg' : guessImageMime(image),
    imageWidth: isDefaultImage ? 1200 : 0,
    imageHeight: isDefaultImage ? 630 : 0,
    imageAlt: rawTitle || `Sorotan ${kindLabel} oleh ${authorName}`,
    videoUrl,
    videoType,
    author: authorName,
    publishedTime: item.createdAt || '',
    modifiedTime: item.updatedAt || '',
  };
}

/**
 * Layani GET /sorotan/:id melalui Worker: suntikkan OG spesifik sorotan ke index.html SPA.
 * Bot WhatsApp tidak menjalankan JavaScript sehingga tag OG harus sudah ada di respons HTML awal.
 */
async function handleHighlightSharePage(request, env, shareId) {
  if (!env.ASSETS) return new Response('Not Found', { status: 404 });
  const url = new URL(request.url);
  const fallbackMeta = buildDefaultShareFallbackMeta(url.origin);
  let baseHtml = '';
  try {
    const indexReq = new Request(new URL('/index.html', url.origin).toString(), {
      method: 'GET',
      headers: { Accept: 'text/html' },
    });
    const res = await env.ASSETS.fetch(indexReq);
    if (res.ok) baseHtml = await res.text();
  } catch {
    baseHtml = '';
  }
  if (!baseHtml || !/<\/head>/i.test(baseHtml)) return env.ASSETS.fetch(request);

  let meta = fallbackMeta;
  const cfg = getConfig(env);
  if (cfg.configured && UUID_RE.test(shareId)) {
    try {
      const rows = await sbFetch(cfg, `/rest/v1/highlights?user_id=eq.${shareId}&select=*&limit=1`);
      if (rows?.[0]) {
        const pMap = await loadPublicProfilesMap(cfg, [rows[0].user_id]);
        meta = buildHighlightOgMeta(mapHighlight(rows[0], pMap), url.origin, shareId);
      }
    } catch {
      meta = fallbackMeta;
    }
  }

  const html = injectOgMetaIntoHtml(baseHtml, meta);
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=60, s-maxage=300',
    'X-Content-Type-Options': 'nosniff',
  });
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers });
}

// ============================================================================
// Router utama Worker
// ============================================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      const shareMatch = pathname.match(/^\/sorotan\/([0-9a-fA-F-]{36})\/?$/);
      if (shareMatch && (request.method === 'GET' || request.method === 'HEAD')) {
        return await handleHighlightSharePage(request, env, shareMatch[1]);
      }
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

      // Articles (publik GET; admin & user berizin menulis/mengedit)
      if (pathname === '/api/articles' || pathname.startsWith('/api/articles/')) {
        return await handleArticles(request, env, pathname);
      }

      // Komunitas: Profil, Upload Pengguna, Kontribusi, Room Chat & Sorotan
      if (pathname === '/api/profile') return await handleProfile(request, env);
      if (pathname === '/api/upload' && request.method === 'POST') return await handleUserUpload(request, env);
      if (pathname === '/api/contributions' || pathname.startsWith('/api/contributions/')) {
        return await handleContributions(request, env, pathname);
      }
      if (pathname === '/api/rooms' || pathname.startsWith('/api/rooms/')) {
        return await handleRooms(request, env, pathname);
      }
      if (pathname === '/api/highlights' || pathname.startsWith('/api/highlights/')) {
        return await handleHighlights(request, env, pathname);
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

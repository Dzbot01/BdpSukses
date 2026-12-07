/**
 * Mesin override aset global (gambar <img>, <source> video, <video poster>,
 * background-image inline, serta favicon).
 *
 * Bundle lama menyimpan URL asli secara hardcoded di dalam data & JSX. Interceptor ini
 * memetakan URL asli (termasuk `aliases` legacy) -> URL default katalog terbaru / URL
 * pengganti dari Pengaturan Admin secara live tanpa rebuild, dan menyimpan URL asli
 * pada atribut data-* agar Reset ke Default dapat memulihkannya.
 */
import catalog from '../shared/asset-catalog.json';

// Map: urlKandidat -> canonicalDefaultUrl
const urlToCanonical = new Map();
// Map: canonicalDefaultUrl -> daftar slotKey yang berbagi URL default tersebut
const canonicalToSlots = new Map();
const slotByKey = new Map(catalog.items.map((i) => [i.slotKey, i]));

for (const item of catalog.items) {
  const canonical = item.defaultUrl;
  if (!canonicalToSlots.has(canonical)) canonicalToSlots.set(canonical, []);
  canonicalToSlots.get(canonical).push(item.slotKey);
  if (!urlToCanonical.has(canonical)) urlToCanonical.set(canonical, canonical);
  for (const alias of item.aliases || []) {
    if (!urlToCanonical.has(alias)) urlToCanonical.set(alias, canonical);
  }
}

let slotOverrides = {};

function getBasePrefix() {
  if (typeof window === 'undefined') return '';
  const base = window.__BDP_BASENAME__;
  return base && base !== '/' ? base.replace(/\/+$/, '') : '';
}

/** Tambahkan prefix basename (/BdpSukses) untuk path root-relative bila di-host di subfolder. */
export function withBase(url) {
  const value = String(url || '');
  const base = getBasePrefix();
  if (base && value.startsWith('/') && !value.startsWith('//') && !value.startsWith(`${base}/`)) {
    return `${base}${value}`;
  }
  return value;
}

function candidates(raw) {
  const value = String(raw || '').trim();
  if (!value || value.startsWith('data:') || value.startsWith('blob:')) return [];
  const list = [value];
  if (typeof window !== 'undefined') {
    try {
      const u = new URL(value, window.location.href);
      if (!list.includes(u.pathname)) list.push(u.pathname);
      const base = getBasePrefix();
      if (base && u.pathname.startsWith(`${base}/`)) {
        const stripped = u.pathname.slice(base.length);
        if (!list.includes(stripped)) list.push(stripped);
      }
      if (u.origin === window.location.origin && !list.includes(u.pathname)) list.push(u.pathname);
    } catch { /* abaikan URL parsial */ }
  }
  return list;
}

function findCanonicalDefault(raw) {
  for (const c of candidates(raw)) {
    if (urlToCanonical.has(c)) return urlToCanonical.get(c);
  }
  return null;
}

function resolveCanonical(canonical) {
  const keys = canonicalToSlots.get(canonical) || [];
  for (const key of keys) {
    const ov = slotOverrides[key]?.url;
    const slot = slotByKey.get(key);
    if (ov && ov !== slot?.defaultUrl) return ov;
  }
  return canonical;
}

export function resolveMediaUrl(raw) {
  const value = String(raw ?? '');
  const canonical = findCanonicalDefault(value);
  if (!canonical) return value;
  const target = resolveCanonical(canonical);
  if (target === canonical && value === canonical) return value;
  if (target === canonical && getBasePrefix() && value === withBase(canonical)) return value;
  return withBase(target);
}

function rewriteCssUrls(cssText) {
  if (!cssText || cssText.indexOf('url(') === -1) return cssText;
  return cssText.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi, (full, dq, sq, bare) => {
    const url = dq ?? sq ?? bare ?? '';
    const mapped = findCanonicalDefault(url) ? resolveMediaUrl(url) : url;
    return mapped !== url ? `url("${mapped}")` : full;
  });
}

function applyFavicon() {
  if (typeof document === 'undefined') return;
  const favSlot = slotByKey.get('global.favicon');
  const next = slotOverrides['global.favicon']?.url || favSlot?.defaultUrl || '/favicon.png';
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'icon');
    document.head.appendChild(link);
  }
  const resolved = withBase(next);
  if (link.getAttribute('href') !== resolved) link.setAttribute('href', resolved);
}

export function refreshDomAssets(root = typeof document !== 'undefined' ? document : null) {
  if (!root) return;
  root.querySelectorAll('[data-bdp-orig-src]').forEach((el) => {
    const orig = el.getAttribute('data-bdp-orig-src');
    const next = resolveMediaUrl(orig);
    if (el.getAttribute('src') !== next) el.setAttribute('src', next);
  });
  root.querySelectorAll('video[data-bdp-orig-poster]').forEach((el) => {
    const orig = el.getAttribute('data-bdp-orig-poster');
    const next = resolveMediaUrl(orig);
    if (el.getAttribute('poster') !== next) el.setAttribute('poster', next);
  });
  root.querySelectorAll('[data-bdp-orig-bg]').forEach((el) => {
    const orig = el.getAttribute('data-bdp-orig-bg');
    if (el.style) el.style.backgroundImage = rewriteCssUrls(orig);
  });
  applyFavicon();
}

export function setAssetOverrides(overrides = {}) {
  slotOverrides = overrides || {};
  refreshDomAssets();
}

export function getAssetUrl(slotKey) {
  const slot = slotByKey.get(slotKey);
  if (!slot) return '';
  const ov = slotOverrides[slotKey]?.url;
  return withBase(ov || slot.defaultUrl);
}

export function installMediaInterceptor() {
  if (typeof window === 'undefined' || window.__BDP_MEDIA_INTERCEPTOR_INSTALLED__) return;
  window.__BDP_MEDIA_INTERCEPTOR_INSTALLED__ = true;

  const wrapSrcProp = (proto, prop, attrName) => {
    if (!proto) return;
    const desc = Object.getOwnPropertyDescriptor(proto, prop);
    if (!desc || !desc.set || !desc.configurable) return;
    Object.defineProperty(proto, prop, {
      ...desc,
      set(value) {
        const raw = String(value ?? '');
        if (findCanonicalDefault(raw)) this.setAttribute(attrName, raw);
        return desc.set.call(this, resolveMediaUrl(raw));
      },
    });
  };

  wrapSrcProp(window.HTMLImageElement?.prototype, 'src', 'data-bdp-orig-src');
  wrapSrcProp(window.HTMLSourceElement?.prototype, 'src', 'data-bdp-orig-src');
  wrapSrcProp(window.HTMLVideoElement?.prototype, 'poster', 'data-bdp-orig-poster');

  const origSetAttribute = window.Element?.prototype?.setAttribute;
  if (origSetAttribute) {
    window.Element.prototype.setAttribute = function (name, value) {
      const lower = String(name).toLowerCase();
      const tag = this.tagName;
      if ((lower === 'src' && (tag === 'IMG' || tag === 'SOURCE')) || (lower === 'poster' && tag === 'VIDEO')) {
        const raw = String(value ?? '');
        const marker = lower === 'poster' ? 'data-bdp-orig-poster' : 'data-bdp-orig-src';
        if (findCanonicalDefault(raw)) origSetAttribute.call(this, marker, raw);
        return origSetAttribute.call(this, name, resolveMediaUrl(raw));
      }
      if (lower === 'style' && typeof value === 'string' && value.includes('url(')) {
        origSetAttribute.call(this, 'data-bdp-orig-bg', value);
        return origSetAttribute.call(this, name, rewriteCssUrls(value));
      }
      return origSetAttribute.call(this, name, value);
    };
  }

  const cssProto = window.CSSStyleDeclaration?.prototype;
  if (cssProto) {
    const origSetProperty = cssProto.setProperty;
    if (origSetProperty) {
      cssProto.setProperty = function (prop, value, priority) {
        if (String(prop).toLowerCase() === 'background-image' && value && String(value).includes('url(')) {
          this.setAttribute?.('data-bdp-orig-bg', value);
          return origSetProperty.call(this, prop, rewriteCssUrls(String(value)), priority);
        }
        return origSetProperty.call(this, prop, value, priority);
      };
    }
    for (const prop of ['backgroundImage', 'cssText']) {
      const desc = Object.getOwnPropertyDescriptor(cssProto, prop);
      if (!desc || !desc.set || !desc.configurable) continue;
      Object.defineProperty(cssProto, prop, {
        ...desc,
        set(value) {
          const str = String(value ?? '');
          return desc.set.call(this, str.includes('url(') ? rewriteCssUrls(str) : value);
        },
      });
    }
  }

  refreshDomAssets();
}

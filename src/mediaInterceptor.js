/**
 * Mesin override aset global (gambar <img>, <source> video, <video poster>,
 * background-image inline, serta favicon).
 *
 * Bundle lama menyimpan URL asli secara hardcoded di dalam data & JSX. Interceptor ini
 * memetakan URL asli -> URL pengganti dari Pengaturan Admin secara live tanpa rebuild,
 * dan menyimpan URL asli pada atribut data-* agar Reset ke Default dapat memulihkannya.
 */
import catalog from '../shared/asset-catalog.json';

const defaultUrlToSlot = new Map();
for (const item of catalog.items) {
  if (!defaultUrlToSlot.has(item.defaultUrl)) defaultUrlToSlot.set(item.defaultUrl, []);
  defaultUrlToSlot.get(item.defaultUrl).push(item.slotKey);
}

let slotOverrides = {};
let urlOverrides = new Map();

function candidates(raw) {
  const value = String(raw || '').trim();
  if (!value || value.startsWith('data:') || value.startsWith('blob:')) return [];
  const list = [value];
  if (typeof window !== 'undefined') {
    try {
      const u = new URL(value, window.location.href);
      if (!list.includes(u.pathname)) list.push(u.pathname);
      const base = window.__BDP_BASENAME__ && window.__BDP_BASENAME__ !== '/' ? window.__BDP_BASENAME__ : '';
      if (base && u.pathname.startsWith(`${base}/`)) {
        const stripped = u.pathname.slice(base.length);
        if (!list.includes(stripped)) list.push(stripped);
      }
    } catch { /* abaikan URL parsial */ }
  }
  return list;
}

function findOriginalDefault(raw) {
  for (const c of candidates(raw)) {
    if (defaultUrlToSlot.has(c)) return c;
  }
  return null;
}

export function resolveMediaUrl(raw) {
  const value = String(raw ?? '');
  const orig = findOriginalDefault(value);
  if (!orig) return value;
  const mapped = urlOverrides.get(orig);
  return mapped && mapped !== orig ? mapped : value;
}

function rewriteCssUrls(cssText) {
  if (!cssText || cssText.indexOf('url(') === -1) return cssText;
  return cssText.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi, (full, dq, sq, bare) => {
    const url = dq ?? sq ?? bare ?? '';
    const orig = findOriginalDefault(url);
    const mapped = orig ? resolveMediaUrl(orig) : url;
    return mapped !== url ? `url("${mapped}")` : full;
  });
}

function applyFavicon() {
  if (typeof document === 'undefined') return;
  const favSlot = catalog.items.find((i) => i.slotKey === 'global.favicon');
  const next = slotOverrides['global.favicon']?.url || favSlot?.defaultUrl || './favicon.png';
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'icon');
    document.head.appendChild(link);
  }
  const resolved = next.startsWith('/') && window.__BDP_BASENAME__ && window.__BDP_BASENAME__ !== '/' && !next.startsWith(`${window.__BDP_BASENAME__}/`)
    ? `${window.__BDP_BASENAME__}${next}`
    : next;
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
  urlOverrides = new Map();
  for (const [slotKey, ov] of Object.entries(slotOverrides)) {
    const slot = catalog.items.find((i) => i.slotKey === slotKey);
    if (slot && ov?.url && ov.url !== slot.defaultUrl) {
      urlOverrides.set(slot.defaultUrl, ov.url);
    }
  }
  refreshDomAssets();
}

export function getAssetUrl(slotKey) {
  const slot = catalog.items.find((i) => i.slotKey === slotKey);
  if (!slot) return '';
  return slotOverrides[slotKey]?.url || slot.defaultUrl;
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
        const orig = findOriginalDefault(raw);
        if (orig) this.setAttribute(attrName, orig);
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
        const orig = findOriginalDefault(raw);
        const marker = lower === 'poster' ? 'data-bdp-orig-poster' : 'data-bdp-orig-src';
        if (orig) origSetAttribute.call(this, marker, orig);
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

/**
 * Sanitasi HTML sisi klien berbasis DOM <template> (allowlist ketat) sekaligus
 * mengekstrak Daftar Isi (heading h2/h3/h4) dengan ID unik yang stabil.
 * Dipakai untuk merender artikel HTML dari editor WYSIWYG secara aman tanpa XSS.
 */

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'DEL', 'MARK', 'SUB', 'SUP',
  'SPAN', 'DIV', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE',
  'A', 'IMG', 'FIGURE', 'FIGCAPTION',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
]);

const ALLOWED_CSS_PROPS = new Set([
  'text-align', 'color', 'background-color', 'font-size', 'font-family', 'font-weight',
  'font-style', 'text-decoration', 'text-decoration-line', 'line-height',
  'width', 'max-width', 'height', 'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom',
  'padding', 'text-indent', 'border', 'border-collapse',
]);

export function slugifyHeading(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'bagian';
}

function isSafeUrl(value, { allowDataImage = false } = {}) {
  const v = String(value || '').trim();
  if (!v) return false;
  if (v.startsWith('#')) return true;
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  if (/^https?:\/\/[^\s]+$/i.test(v)) return true;
  if (!allowDataImage && /^mailto:[^\s]+$/i.test(v)) return true;
  if (allowDataImage && /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(v)) return true;
  return false;
}

function cleanStyle(el) {
  const style = el.getAttribute('style');
  if (!style) return;
  const kept = String(style)
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .filter((d) => {
      const idx = d.indexOf(':');
      if (idx === -1) return false;
      const prop = d.slice(0, idx).trim().toLowerCase();
      const val = d.slice(idx + 1);
      return ALLOWED_CSS_PROPS.has(prop) && !/url\s*\(|expression|javascript:|@import|[<>{}]/i.test(val);
    })
    .join('; ');
  if (kept) el.setAttribute('style', kept);
  else el.removeAttribute('style');
}

/**
 * @param {string} html
 * @param {{ withToc?: boolean }} opts
 * @returns {{ html: string, headings: Array<{ id: string, text: string, level: number }>, text: string }}
 */
export function sanitizeAndExtract(html, { withToc = true } = {}) {
  if (typeof document === 'undefined') {
    return { html: String(html || ''), headings: [], text: String(html || '').replace(/<[^>]+>/g, ' ') };
  }
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');

  const headings = [];
  const usedIds = new Set();

  const walk = (parent) => {
    for (const node of [...parent.childNodes]) {
      if (node.nodeType === 8) { node.remove(); continue; }
      if (node.nodeType !== 1) continue;

      const el = node;
      if (!ALLOWED_TAGS.has(el.tagName)) {
        // Lepas elemen berbahaya sepenuhnya; untuk elemen pembungkus tak dikenal, buka isinya.
        if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'LINK', 'META'].includes(el.tagName)) {
          el.remove();
        } else {
          while (el.firstChild) parent.insertBefore(el.firstChild, el);
          el.remove();
        }
        continue;
      }

      const isLink = el.tagName === 'A';
      const isImg = el.tagName === 'IMG';
      const isCell = el.tagName === 'TH' || el.tagName === 'TD';
      const keepId = /^H[1-6]$/.test(el.tagName) || el.tagName === 'FIGURE';

      for (const attr of [...el.attributes]) {
        const name = attr.name.toLowerCase();
        const val = attr.value;
        if (name === 'style') { cleanStyle(el); continue; }
        if (name === 'class' && /^[a-zA-Z0-9_\-\s]{1,120}$/.test(val)) continue;
        if (name === 'id' && keepId && /^[a-zA-Z0-9_-]{1,100}$/.test(val)) continue;
        if (isCell && (name === 'colspan' || name === 'rowspan') && /^\d{1,2}$/.test(val)) continue;
        if (isLink && ['href', 'title', 'target'].includes(name)) continue;
        if (isImg && ['src', 'alt', 'title', 'width', 'height', 'loading'].includes(name)) continue;
        el.removeAttribute(attr.name);
      }

      if (isLink) {
        const href = el.getAttribute('href') || '';
        if (href && !isSafeUrl(href)) el.removeAttribute('href');
        if (el.getAttribute('target') === '_blank') el.setAttribute('rel', 'noopener noreferrer');
        else el.removeAttribute('target');
      }
      if (isImg) {
        const src = el.getAttribute('src') || '';
        if (!isSafeUrl(src, { allowDataImage: true })) { el.remove(); continue; }
        el.setAttribute('loading', 'lazy');
      }

      if (/^H[1-4]$/.test(el.tagName)) {
        const text = (el.textContent || '').trim();
        if (text) {
          let base = el.id && /^[a-zA-Z0-9_-]+$/.test(el.id) ? el.id : slugifyHeading(text);
          let id = base;
          let n = 2;
          while (usedIds.has(id)) id = `${base}-${n++}`;
          usedIds.add(id);
          el.id = id;
          if (withToc) headings.push({ id, text, level: Number(el.tagName[1]) });
        }
      }

      walk(el);
    }
  };

  walk(tpl.content);
  const text = (tpl.content.textContent || '').replace(/\s+/g, ' ').trim();
  return { html: tpl.innerHTML, headings: withToc ? headings : [], text };
}

export function htmlToExcerpt(html, max = 220) {
  const { text } = sanitizeAndExtract(html, { withToc: false });
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

/* Bootstrap SPA (dijalankan sinkron di <head> sebelum aset dimuat).
 * 1. Memulihkan URL asli dari redirect 404.html (pola spa-github-pages).
 * 2. Menentukan base path deployment (root "/" atau subfolder "/<repo>/").
 * 3. Menyuntikkan <base href> agar URL relatif ./assets/... selalu mengarah ke root aplikasi.
 * 4. Menyediakan window.__BDP_BASENAME__ untuk <BrowserRouter>.
 */
(function () {
  'use strict';
  var KNOWN_ROOT_SEGMENTS = [
    'artikel',
    'admin',
    'profil',
    'kontribusi',
    'room-chat',
    'sorotan',
    'members',
    'guru-produktif',
    'history-walas',
    'kata-kita',
    'about',
    'about-dev',
    'memo',
    'challenge-success',
    'tanya-ai',
    'more',
    'globin-resto',
    'ujikom-2026',
  ];

  function normalizeBase(raw) {
    var cleaned = String(raw || '')
      .trim()
      .replace(/(?:index|404|200)\.html\/?$/i, '')
      .replace(/^\/+|\/+$/g, '');
    return cleaned ? '/' + cleaned + '/' : '/';
  }

  function detectBase(loc, doc) {
    var metaBase = doc.querySelector('meta[name="bdp-base"]');
    if (metaBase && metaBase.getAttribute('content')) {
      return normalizeBase(metaBase.getAttribute('content'));
    }

    var repoMeta = doc.querySelector('meta[name="bdp-repo"]');
    var repoName = repoMeta ? (repoMeta.getAttribute('content') || '').trim() : '';
    var segments = loc.pathname.split('/').filter(Boolean);

    // 1) Datang dari redirect 404.html: pathname saat ini adalah root aplikasi.
    if (loc.search.indexOf('?/') === 0) {
      return normalizeBase(loc.pathname);
    }

    var isGithubPages = /(^|\.)github\.io$/i.test(loc.hostname);

    // 2) GitHub Pages project site (https://<user>.github.io/<repo>/...).
    //    Hanya aktif di github.io agar URL /NamaRepo/... di domain root (Netlify/Vercel)
    //    tidak salah dideteksi sebagai subfolder.
    if (
      isGithubPages &&
      segments.length > 0 &&
      KNOWN_ROOT_SEGMENTS.indexOf(segments[0]) === -1
    ) {
      if (!repoName || segments[0] === repoName) return '/' + segments[0] + '/';
    }

    // 3) Jika index.html dibuka langsung sebagai /<repo>/index.html.
    if (
      segments.length > 1 &&
      /^(index|200)\.html$/i.test(segments[segments.length - 1]) &&
      KNOWN_ROOT_SEGMENTS.indexOf(segments[0]) === -1 &&
      repoName &&
      segments[0] === repoName &&
      isGithubPages
    ) {
      return normalizeBase(loc.pathname);
    }

    return '/';
  }

  var loc = window.location;
  var base = detectBase(loc, document);

  // Pulihkan URL bersih dari format /?/<path>&<query>#<hash> sebelum React Router membaca lokasi.
  if (loc.search.indexOf('?/') === 0) {
    var raw = loc.search.slice(2);
    var parts = raw.split('&');
    var restoredPath = '/' + parts.shift().replace(/~and~/g, '&');
    var restoredSearch = parts.length ? '?' + parts.join('&').replace(/~and~/g, '&') : '';
    var baseNoSlash = base === '/' ? '' : base.replace(/\/$/, '');
    var restoredUrl =
      (restoredPath === '/' ? base : baseNoSlash + restoredPath) + restoredSearch + loc.hash;
    window.history.replaceState(null, '', restoredUrl);
  }

  window.__BDP_BASE_URL__ = base;
  window.__BDP_BASENAME__ = base === '/' ? '/' : base.replace(/\/$/, '');

  // Pastikan semua aset relatif (./assets/...) menunjuk ke root deployment,
  // termasuk saat server me-rewrite /artikel/slug langsung ke index.html.
  if (!document.querySelector('base')) {
    var baseEl = document.createElement('base');
    baseEl.setAttribute('href', base);
    document.head.appendChild(baseEl);
  }
})();

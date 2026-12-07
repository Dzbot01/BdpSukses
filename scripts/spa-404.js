/* Redirect 404 -> SPA (untuk hosting statis yang menyajikan 404.html, mis. GitHub Pages).
 * Menangkap path, query, dan hash asli lalu mengalihkannya ke <base>/?/<path>&<query>#<hash>
 * agar index.html dapat memulihkannya via history.replaceState tanpa halaman hilang.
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

  var loc = window.location;
  // Hindari loop bila pengguna memang membuka /404.html secara langsung.
  var rawSegments = loc.pathname.split('/');
  var segments = rawSegments.filter(Boolean);
  if (segments.length && /^404\.html$/i.test(segments[segments.length - 1])) {
    segments.pop();
  }

  var repoMeta = document.querySelector('meta[name="bdp-repo"]');
  var repoName = repoMeta ? (repoMeta.getAttribute('content') || '').trim() : '';
  var baseMeta = document.querySelector('meta[name="bdp-base"]');
  var explicitBase = baseMeta ? (baseMeta.getAttribute('content') || '').trim() : '';

  var baseSegCount = 0;
  if (explicitBase) {
    baseSegCount = explicitBase.split('/').filter(Boolean).length;
  } else {
    for (var i = 0; i < segments.length; i++) {
      if (KNOWN_ROOT_SEGMENTS.indexOf(segments[i]) !== -1) {
        baseSegCount = i;
        break;
      }
    }
    // Tidak ada segmen route yang dikenal (mis. URL 404 sungguhan):
    // pada project site GitHub Pages, segmen pertama adalah nama repo.
    if (baseSegCount === 0 && segments.length > 0) {
      var isRepoSegment = repoName
        ? segments[0] === repoName
        : /(^|\.)github\.io$/i.test(loc.hostname);
      if (isRepoSegment && KNOWN_ROOT_SEGMENTS.indexOf(segments[0]) === -1) {
        baseSegCount = 1;
      }
    }
  }

  var base = '/' + segments.slice(0, baseSegCount).join('/');
  if (base.slice(-1) !== '/') base += '/';
  var appSegments = segments.slice(baseSegCount);
  // Pertahankan trailing slash pada URL asli (mis. /artikel/).
  var hasTrailingSlash = /\/$/.test(loc.pathname) && appSegments.length > 0;
  var appPath = '/' + appSegments.join('/') + (hasTrailingSlash ? '/' : '');

  var encodedPath = appPath.replace(/^\//, '').replace(/&/g, '~and~');
  var encodedQuery = loc.search
    ? '&' + loc.search.slice(1).replace(/&/g, '~and~')
    : '';

  // Pengaman anti-loop: bila index.html tidak ada di server (semua URL mengembalikan 404),
  // hentikan pengalihan setelah 2 percobaan pada URL yang sama dalam 5 detik.
  var target = base + '?/' + encodedPath + encodedQuery + loc.hash;
  var guardKey = '__bdp_404_guard__';
  try {
    var previous = JSON.parse(window.sessionStorage.getItem(guardKey) || 'null');
    var now = Date.now();
    if (previous && previous.target === target && now - previous.time < 5000 && previous.count >= 2) {
      return;
    }
    var count = previous && previous.target === target && now - previous.time < 5000 ? previous.count + 1 : 1;
    window.sessionStorage.setItem(guardKey, JSON.stringify({ target: target, count: count, time: now }));
  } catch (err) {
    // sessionStorage dapat dinonaktifkan pada mode privat tertentu; lanjutkan tanpa guard.
  }

  window.location.replace(target);
})();

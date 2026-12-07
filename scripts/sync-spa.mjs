#!/usr/bin/env node
/**
 * Sinkronisasi konfigurasi routing SPA universal untuk semua jenis hosting statis:
 *  - index.html : inline bootstrap (pemulihan URL dari 404 + <base> dinamis) & aset relatif
 *  - 200.html   : salinan index.html (Surge.sh / static host berbasis 200.html)
 *  - 404.html   : redirect pintar ke SPA (Cloudflare Workers/Pages, GitHub Pages, Netlify, Vercel)
 *
 * PENTING — jangan membuat _redirects berisi `/* /index.html 200` di repo ini:
 * Cloudflare Workers Static Assets mengevaluasi _redirects SEBELUM pencocokan aset,
 * sehingga aturan tersebut ikut mencocokkan /index.html dan DITOLAK saat upload dengan
 * error `Invalid _redirects configuration: Infinite loop detected` (code: 100324).
 * Mekanisme 404.html + bootstrap index.html di bawah sudah memulihkan semua deep-link
 * secara universal tanpa file konfigurasi khusus platform.
 *
 * Idempoten — aman dijalankan berulang kali.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDefaultOgMeta, renderOgMetaBlock } from '../worker/index.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const START = '<!-- spa-bootstrap:start -->';
const END = '<!-- spa-bootstrap:end -->';

function detectRepoName() {
  try {
    const remote = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const match = remote.match(/([^/:]+?)(?:\.git)?$/);
    if (match && match[1]) return match[1];
  } catch {
    // Fallback di bawah.
  }
  return 'BdpSukses';
}

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function syncSpaFiles() {
  const repoName = detectRepoName();
  const bootstrapSource = readFileSync(join(ROOT, 'scripts', 'spa-bootstrap.js'), 'utf8').trim();
  const notFoundRedirectSource = readFileSync(join(ROOT, 'scripts', 'spa-404.js'), 'utf8').trim();

  const indexPath = join(ROOT, 'index.html');
  let html = readFileSync(indexPath, 'utf8');

  // 1. Bahasa dokumen sesuai konten situs (Bahasa Indonesia).
  html = html.replace(/<html lang="en">/i, '<html lang="id">');

  // 2. Aset relatif terhadap <base> dinamis (aman untuk root maupun subfolder /BdpSukses/).
  html = html
    .replace(/(src|href)="\/assets\//g, '$1="./assets/')
    .replace(/(href)="\/favicon\.png"/g, '$1="./favicon.png"');

  if (!html.includes('rel="icon"')) {
    html = html.replace(
      /(\s*)(<link rel="preconnect")/i,
      '$1<link rel="icon" type="image/png" href="./favicon.png">$1$2',
    );
  }

  // 2b. Pastikan stylesheet Artikel editorial & Portal (Auth/Admin/AI) termuat dengan path relatif.
  html = html.replace(/href="\/assets\/(artikel|portal)\.css"/g, 'href="./assets/$1.css"');
  if (!html.includes('assets/portal.css')) {
    if (html.includes('assets/artikel.css')) {
      html = html.replace(
        /([ \t]*<link rel="stylesheet" href="\.\/assets\/artikel\.css"[^>]*>)/i,
        '$1\n    <link rel="stylesheet" href="./assets/portal.css">',
      );
    } else {
      html = html.replace(
        /<\/head>/i,
        '    <link rel="stylesheet" href="./assets/artikel.css">\n    <link rel="stylesheet" href="./assets/portal.css">\n  </head>',
      );
    }
  }

  // 2c. Meta Open Graph / Twitter Card untuk preview tautan WhatsApp (komunitas alumni BDP Globin).
  // Worker menimpa blok <!-- bdp-og:start/end --> ini untuk tautan bagikan /sorotan/:id.
  const ogBlock = `    ${renderOgMetaBlock(getDefaultOgMeta())}`;
  const ogPattern = /[ \t]*<!-- bdp-og:start -->[\s\S]*?<!-- bdp-og:end -->/;
  if (ogPattern.test(html)) {
    html = html.replace(ogPattern, () => ogBlock);
  } else if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/([ \t]*<title>[\s\S]*?<\/title>)/i, (_, titleTag) => `${titleTag}\n${ogBlock}`);
  } else {
    html = html.replace(/<\/head>/i, `${ogBlock}\n  </head>`);
  }

  // 3. Sisipkan / perbarui blok bootstrap SPA tepat setelah meta viewport.
  const bootstrapBlock = [
    `    ${START}`,
    `    <meta name="bdp-repo" content="${escapeHtml(repoName)}" />`,
    '    <script>',
    bootstrapSource
      .split('\n')
      .map((line) => (line ? `      ${line}` : line))
      .join('\n'),
    '    </script>',
    `    ${END}`,
  ].join('\n');

  if (html.includes(START) && html.includes(END)) {
    const pattern = /[ \t]*<!-- spa-bootstrap:start -->[\s\S]*?<!-- spa-bootstrap:end -->/;
    html = html.replace(pattern, () => bootstrapBlock);
  } else {
    const viewportRegex = /([ \t]*<meta name="viewport"[^>]*>\r?\n)/i;
    if (!viewportRegex.test(html)) {
      throw new Error('[sync-spa] Tag <meta name="viewport"> tidak ditemukan di index.html.');
    }
    html = html.replace(viewportRegex, (_, viewportLine) => `${viewportLine}${bootstrapBlock}\n`);
  }

  writeFileSync(indexPath, html, 'utf8');
  writeFileSync(join(ROOT, '200.html'), html, 'utf8');

  // 4. 404.html: alihkan deep-link ke SPA agar refresh tidak menampilkan halaman 404.
  const notFoundRedirectHtml = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="bdp-repo" content="${escapeHtml(repoName)}" />
    <title>Mengalihkan... | BDP 2023-2026</title>
    <script>
${notFoundRedirectSource
  .split('\n')
  .map((line) => (line ? `      ${line}` : line))
  .join('\n')}
    </script>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #f8fafc;
        color: #0f172a;
        font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
        text-align: center;
        padding: 1.5rem;
      }
      .box {
        max-width: 24rem;
        padding: 2rem;
        border: 3px solid #000;
        border-radius: 1.25rem;
        background: #fff;
        box-shadow: 6px 6px 0 #000;
      }
      .spinner {
        width: 2.25rem;
        height: 2.25rem;
        margin: 0 auto 1rem;
        border: 4px solid #dbeafe;
        border-top-color: #2563eb;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
      a { color: #1d4ed8; font-weight: 700; }
    </style>
  </head>
  <body>
    <main class="box">
      <div class="spinner" aria-hidden="true"></div>
      <p><strong>Mengarahkan kembali ke halaman BDP 2023-2026...</strong></p>
      <noscript>
        <p>JavaScript diperlukan untuk membuka halaman ini. <a href="/">Kembali ke Beranda</a>.</p>
      </noscript>
    </main>
  </body>
</html>
`;
  writeFileSync(join(ROOT, '404.html'), notFoundRedirectHtml, 'utf8');

  return { repoName };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { repoName } = syncSpaFiles();
  console.log(`[sync-spa] Konfigurasi SPA diperbarui (repo: ${repoName}).`);
}

#!/usr/bin/env node
/**
 * Server preview statis lokal tanpa dependensi dengan SPA fallback ke index.html
 * (meniru aturan mod_rewrite pada .htaccess agar deep-link seperti /artikel/:slug
 * tetap dapat dibuka/di-refresh).
 *
 * Jalankan: node scripts/serve.mjs
 * Opsional: PORT=4173 HOST=0.0.0.0 node scripts/serve.mjs
 * Simulasi subfolder: BASE_PATH=/BdpSukses PORT=4174 node scripts/serve.mjs
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const rawBasePath = (process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '');
const BASE_PATH = rawBasePath ? `/${rawBasePath}` : '';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

function resolveSafePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }
  const target = resolve(ROOT, `.${normalize(decoded)}`);
  if (target !== ROOT && !target.startsWith(`${ROOT}/`)) return null;
  // Jangan sajikan folder .git.
  if (target.startsWith(join(ROOT, '.git'))) return null;
  return target;
}

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }

  let requestUrl = req.url || '/';
  if (BASE_PATH) {
    const parsed = new URL(requestUrl, 'http://localhost');
    if (parsed.pathname === BASE_PATH) {
      res.writeHead(308, { Location: `${BASE_PATH}/${parsed.search}` });
      res.end();
      return;
    }
    if (!parsed.pathname.startsWith(`${BASE_PATH}/`)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    requestUrl = `${parsed.pathname.slice(BASE_PATH.length) || '/'}${parsed.search}`;
  }

  let filePath = resolveSafePath(requestUrl);
  if (!filePath) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, 'index.html');
  }

  let isSpaFallback = false;
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    const ext = extname(filePath);
    // Permintaan file aset yang jelas memiliki ekstensi -> 404 asli.
    if (ext && ext !== '.html') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    filePath = join(ROOT, 'index.html');
    isSpaFallback = true;
  }

  const stat = statSync(filePath);
  const contentType = MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
  const headers = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control':
      isSpaFallback || filePath.endsWith('index.html')
        ? 'no-cache'
        : 'public, max-age=3600',
  };

  // Dukungan HTTP Range agar <audio>/<video> dapat diputar & di-seek.
  const range = req.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range)) {
    const [startRaw, endRaw] = range.replace('bytes=', '').split('-');
    const start = startRaw ? Number(startRaw) : Math.max(0, stat.size - Number(endRaw));
    const end = endRaw && startRaw ? Math.min(Number(endRaw), stat.size - 1) : stat.size - 1;
    if (start >= stat.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') return res.end();
    createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(
    `[preview] BDP 2023-2026 berjalan di http://${HOST}:${PORT}${BASE_PATH || '/'} (SPA fallback aktif)`,
  );
});

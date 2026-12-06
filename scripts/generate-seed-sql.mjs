#!/usr/bin/env node
/**
 * Membuat `supabase/seed.sql` secara deterministik dari:
 *  - `shared/asset-catalog.json` (99 letak gambar/media)
 *  - `src/artikel/articles.js`   (4 artikel bawaan)
 *  - pengaturan default musik & modal AI
 *
 * Menggunakan ON CONFLICT DO NOTHING agar menjalankan ulang seed tidak pernah
 * menimpa artikel/pengaturan yang sudah diedit admin di database.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTIKEL_LIST } from '../src/artikel/articles.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'shared', 'asset-catalog.json'), 'utf8'));

function sqlStr(value) {
  if (value === null || value === undefined) return 'null';
  return `'${String(value).replace(/'/g, "''")}'`;
}
function sqlJson(value) {
  return `${sqlStr(JSON.stringify(value))}::jsonb`;
}
function sqlTextArray(arr) {
  if (!Array.isArray(arr) || !arr.length) return `'{}'::text[]`;
  return `array[${arr.map((x) => sqlStr(x)).join(', ')}]`;
}

const lines = [];
lines.push('-- ============================================================================');
lines.push('-- BDP 2023-2026 Portal — Seed Data (dibuat otomatis oleh scripts/generate-seed-sql.mjs)');
lines.push('-- Jalankan SETELAH supabase/migrations/20261206000000_init_bdp_portal.sql');
lines.push('-- Aman dijalankan ulang: tidak menimpa perubahan admin (ON CONFLICT DO NOTHING).');
lines.push('-- ============================================================================');
lines.push('begin;');

// 1. Katalog aset (referensi judul & letak semua gambar).
lines.push('\n-- 1. Katalog judul & letak gambar/media di setiap halaman');
for (const item of catalog.items) {
  lines.push(
    `insert into public.asset_catalog (slot_key, page, page_label, section, title, kind, default_url, alt) values (` +
      [
        sqlStr(item.slotKey),
        sqlStr(item.page),
        sqlStr(item.pageLabel),
        sqlStr(item.section),
        sqlStr(item.title),
        sqlStr(item.kind),
        sqlStr(item.defaultUrl),
        sqlStr(item.alt),
      ].join(', ') +
      `) on conflict (slot_key) do update set page = excluded.page, page_label = excluded.page_label, section = excluded.section, title = excluded.title, kind = excluded.kind, default_url = excluded.default_url;`,
  );
}

// 2. Pengaturan default musik & modal AI.
lines.push('\n-- 2. Pengaturan default musik latar & kustomisasi modal AI');
lines.push(
  `insert into public.site_settings (key, value) values ('music', ${sqlJson({
    title: 'Lagu Latar BDP 2023-2026',
    url: 'https://www.image2url.com/r2/default/audio/1777913496649-4bad056a-ef8f-4d51-bfa5-c4d3492fb78b.mp3',
  })}) on conflict (key) do nothing;`,
);
lines.push(
  `insert into public.site_settings (key, value) values ('ai_modal', ${sqlJson({
    title: 'Tanya AI',
    assistantName: 'BDP Assistant',
    greeting:
      'Halo! Aku adalah AI Asisten BDP 2023-2026. Ada yang bisa aku bantu? Kamu bisa menanyakan sesuatu seperti berapa total member disini? Hingga hal kecil Seperti Siapa nama Ibu kantin disana',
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
  })}) on conflict (key) do nothing;`,
);

// 3. Artikel bawaan (blok terstruktur).
lines.push('\n-- 3. Empat artikel bawaan BDP');
for (const art of ARTIKEL_LIST) {
  const publishedAt = art.date ? `${art.date}T08:00:00+07:00` : '2026-12-06T08:00:00+07:00';
  lines.push(
    `insert into public.articles (` +
      `slug, title, short_title, excerpt, category, tags, author_name, thumbnail_url, thumbnail_alt, thumbnail_credit, ` +
      `read_minutes, content_format, content_html, content_blocks, status, is_featured, published_at` +
      `) values (` +
      [
        sqlStr(art.slug),
        sqlStr(art.title),
        sqlStr(art.shortTitle || art.title),
        sqlStr(art.excerpt || ''),
        sqlStr(art.category || 'Umum'),
        sqlTextArray(art.tags || []),
        sqlStr(art.author || 'Tim BDP 2023-2026'),
        sqlStr(art.image || ''),
        sqlStr(art.imageAlt || art.title),
        sqlStr(art.imageCredit || ''),
        String(Number(art.readMinutes) || 3),
        sqlStr('blocks'),
        sqlStr(''),
        sqlJson(art.blocks || []),
        sqlStr('published'),
        art.featured ? 'true' : 'false',
        sqlStr(publishedAt),
      ].join(', ') +
      `) on conflict (slug) do nothing;`,
  );
}

lines.push('\ncommit;');
mkdirSync(join(ROOT, 'supabase'), { recursive: true });
writeFileSync(join(ROOT, 'supabase', 'seed.sql'), `${lines.join('\n')}\n`, 'utf8');
console.log(`[seed] supabase/seed.sql dibuat (${catalog.items.length} slot aset, ${ARTIKEL_LIST.length} artikel).`);

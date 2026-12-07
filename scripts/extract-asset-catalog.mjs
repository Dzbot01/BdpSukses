#!/usr/bin/env node
/**
 * Mengekstrak seluruh gambar/media statis dari bundle produksi ke dalam katalog terstruktur
 * `shared/asset-catalog.json` (dipakai oleh halaman Pengaturan admin, runtime interceptor,
 * dan seed Supabase). Setiap entri mencatat: slotKey, page, pageLabel, section (letak),
 * title, kind (image|video|audio|favicon), dan defaultUrl.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUNDLE = readFileSync(join(ROOT, 'assets', 'index-B_CSv1h9.js'), 'utf8');
const START = BUNDLE.indexOf('N2=j.createContext');
const END = BUNDLE.indexOf('/*__BDP_ARTIKEL_START__*/');
const app = BUNDLE.slice(START, END);

function sliceBetween(startNeedle, endNeedle, fromIndex = 0) {
  const a = app.indexOf(startNeedle, fromIndex);
  if (a === -1) throw new Error(`[catalog] Anchor awal tidak ditemukan: ${startNeedle}`);
  const b = endNeedle ? app.indexOf(endNeedle, a + startNeedle.length) : app.length;
  if (b === -1) throw new Error(`[catalog] Anchor akhir tidak ditemukan: ${endNeedle}`);
  return app.slice(a, b);
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

const items = [];
const seenSlot = new Set();
function add({ slotKey, page, pageLabel, section, title, kind = 'image', defaultUrl, alt = '', aliases = [] }) {
  if (!defaultUrl) return;
  if (seenSlot.has(slotKey)) throw new Error(`[catalog] Duplikat slotKey: ${slotKey}`);
  seenSlot.add(slotKey);
  const entry = { slotKey, page, pageLabel, section, title, kind, defaultUrl, alt: alt || title };
  if (aliases.length) entry.aliases = aliases;
  items.push(entry);
}

// 1. Global — Header logo, popup Terms/The End Version, favicon, musik latar.
const LOGO_URL = '/assets/portal/logo-smk-globin.png';
const LEGACY_LOGO_URL = 'https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg';
add({
  slotKey: 'global.header-logo',
  page: 'global', pageLabel: 'Global / Semua Halaman',
  section: 'Header atas (kiri) — di samping judul BDP 2023-2026 & avatar Tanya AI',
  title: 'Logo SMK Globin Bogor di Header',
  defaultUrl: LOGO_URL,
  aliases: [LEGACY_LOGO_URL],
});
add({
  slotKey: 'global.popup-video-poster',
  page: 'global', pageLabel: 'Global / Semua Halaman',
  section: 'Modal popup "THE END VERSION" (setelah Accept Terms) — thumbnail video',
  title: 'Poster Video Popup The End Version',
  defaultUrl: 'https://cdn.phototourl.com/free/2026-04-23-e8e1f57a-6426-409c-bb44-cc0048394005.jpg',
});
add({
  slotKey: 'global.popup-video',
  page: 'global', pageLabel: 'Global / Semua Halaman',
  section: 'Modal popup "THE END VERSION" — sumber video MP4',
  title: 'Video The End Version',
  kind: 'video',
  defaultUrl: 'https://videotourl.com/videos/1779813385507-735379fc-2b31-405c-88d5-de6a42123b66.mp4',
});
add({
  slotKey: 'global.favicon',
  page: 'global', pageLabel: 'Global / Semua Halaman',
  section: 'Tab browser — ikon situs (favicon)',
  title: 'Favicon Situs',
  defaultUrl: '/favicon.png',
});

// 2. Home (mL = [uL, dL, pL])
const homeHero = sliceBetween('uL=()=>', 'dL=()=>');
const homeHeroUrls = [...homeHero.matchAll(/src:"(https:[^"]+)"[^}]*?alt:"([^"]+)"/g)];
for (const [, url, alt] of homeHeroUrls) {
  add({
    slotKey: `home.highlight-${slugify(alt)}`,
    page: 'home', pageLabel: 'Home (/)',
    section: `Bagian Highlight utama — kartu tautan "${alt}"`,
    title: `Gambar Highlight ${alt} (Home)`,
    defaultUrl: url, alt,
  });
}
const homeCommunity = sliceBetween('dL=()=>', 'pL=()=>');
const communityMatch = homeCommunity.match(/src:"(https:[^"]+)"[^}]*?alt:"([^"]+)"/);
if (communityMatch) {
  add({
    slotKey: 'home.community-photo',
    page: 'home', pageLabel: 'Home (/)',
    section: 'Bagian "BDP Community" — foto komunitas utama',
    title: 'Foto BDP Community (Home)',
    defaultUrl: communityMatch[1], alt: communityMatch[2],
  });
}

// 3. Members — objek map Nama: "url" tepat sebelum xL=gL.map
const memberBlock = app.slice(app.lastIndexOf('{Yusuf:', app.indexOf('xL=gL.map')), app.indexOf('},xL=gL.map'));
const memberPairs = [...memberBlock.matchAll(/([A-Za-z0-9_]+|"[^"]+"):"(https:[^"]+)"/g)];
if (memberPairs.length === 0) throw new Error('[catalog] Peta foto member tidak ditemukan.');
for (const [, rawName, url] of memberPairs) {
  const name = rawName.replace(/^"|"$/g, '');
  add({
    slotKey: `members.${slugify(name)}`,
    page: 'members', pageLabel: 'Members (/members)',
    section: 'Daftar anggota kelas — kartu profil anggota',
    title: `Foto Anggota: ${name}`,
    defaultUrl: url, alt: `Foto ${name}`,
  });
}

// 4. Guru Produktif — PS=[{id, name, role, image, desc}]
const psBlock = sliceBetween('PS=[', '],oE=');
for (const m of psBlock.matchAll(/name:"([^"]+)"[^}]*?role:"([^"]+)"[^}]*?image:"(https:[^"]+)"/g)) {
  add({
    slotKey: `guru-produktif.${slugify(m[1])}`,
    page: 'guru-produktif', pageLabel: 'Guru Produktif (/guru-produktif)',
    section: `Kartu guru — ${m[2]}`,
    title: `Foto ${m[1]}`,
    defaultUrl: m[3], alt: m[1],
  });
}

// 5. History Walas — g8=[{grade, walas, image}]
const g8Block = sliceBetween('g8=[', '],v8=');
for (const m of g8Block.matchAll(/grade:"([^"]+)"[^}]*?walas:"([^"]+)"[^}]*?image:"(https:[^"]+)"/g)) {
  add({
    slotKey: `history-walas.kelas-${slugify(m[1])}`,
    page: 'history-walas', pageLabel: 'History Walas (/history-walas)',
    section: `Linimasa Wali Kelas — Kelas ${m[1]}`,
    title: `Foto ${m[2]} (Wali Kelas ${m[1]})`,
    defaultUrl: m[3], alt: m[2],
  });
}

// 6. Memo — n2 (marquee 1), i2 (marquee 2), uk (Stacks of Memories)
for (const [varName, section, prefix] of [
  ['n2', 'Gulir otomatis (marquee) baris 1 — "Menyimpan setiap kenangan dalam satu gulir"', 'memo.marquee-atas'],
  ['i2', 'Gulir otomatis (marquee) baris 2 — bergerak dari kiri ke kanan', 'memo.marquee-bawah'],
  ['uk', 'Bagian "Stacks of Memories" — tumpukan foto kenangan', 'memo.stacks'],
]) {
  const block = sliceBetween(`${varName}=[`, ']');
  const urls = [...block.matchAll(/"(https:[^"]+)"/g)].map((m) => m[1]);
  urls.forEach((url, idx) => {
    add({
      slotKey: `${prefix}-${idx + 1}`,
      page: 'memo', pageLabel: 'Memo (/memo)',
      section,
      title: `Foto Memo ${prefix.endsWith('stacks') ? 'Stack' : 'Marquee'} #${idx + 1}${idx >= 10 && varName === 'uk' ? ' (cadangan di luar 10 tampilan awal)' : ''}`,
      defaultUrl: url,
    });
  });
}

// 7. Ujikom 2026 — Im=[{id, url, desc}]
const imBlock = sliceBetween('Im=[', '],xk=');
for (const m of imBlock.matchAll(/id:(\d+),url:"(https:[^"]+)",desc:"([^"]+)"/g)) {
  const num = Number(m[1]);
  add({
    slotKey: `ujikom-2026.foto-${m[1]}`,
    page: 'ujikom-2026', pageLabel: 'Ujikom 2026 (/ujikom-2026)',
    section: num === 1 ? 'Dokumentasi utama (atas) — Uji Kompetensi Keahlian' : `Galeri dokumentasi Ujikom — kartu #${num}`,
    title: `Ujikom: ${m[3].replace(/\.$/, '')}`,
    defaultUrl: m[2], alt: m[3],
  });
}

// 8. Tanya AI — avatar AI & user + (logo AI berbagi URL logo header, tetap dicatat terpisah agar jelas letaknya)
add({
  slotKey: 'tanya-ai.user-avatar',
  page: 'tanya-ai', pageLabel: 'Tanya AI (/tanya-ai)',
  section: 'Gelembung percakapan — avatar sisi pengguna (kanan)',
  title: 'Avatar Pengguna di Tanya AI',
  defaultUrl: 'https://api.dicebear.com/7.x/pixel-art/svg?seed=user',
});

// 9. Challenge Success, Kata Kita & Kontribusi — aset portal komunitas
add({
  slotKey: 'challenge-success.roadmap',
  page: 'challenge-success', pageLabel: 'Challenge Success (/challenge-success)',
  section: 'Peta perjalanan utama (tanpa kartu) — 1 Kunjungan Industri → 2 PKL → 3 Sidang → 4 Ujian',
  title: 'Roadmap Challenge Success',
  defaultUrl: '/assets/portal/challenge-roadmap.webp',
  alt: 'Roadmap Challenge Success: Kunjungan Industri, PKL, Sidang, dan Ujian — Successfully Passed',
});
add({
  slotKey: 'kontribusi.banner',
  page: 'kontribusi', pageLabel: 'Kontribusi (/kontribusi)',
  section: 'Banner modal di bagian atas halaman Kontribusi',
  title: 'Foto Banner Halaman Kontribusi',
  defaultUrl: 'https://cdn.phototourl.com/free/2026-04-23-e8e1f57a-6426-409c-bb44-cc0048394005.jpg',
  alt: 'Banner Kontribusi BDP 2023-2026',
});
add({
  slotKey: 'kontribusi.qris',
  page: 'kontribusi', pageLabel: 'Kontribusi (/kontribusi)',
  section: 'Modal pembayaran "Bayar" — kode QRIS Boosteryuk',
  title: 'QRIS Pembayaran Kontribusi (Boosteryuk)',
  defaultUrl: '/assets/portal/qris-kontribusi.png',
  alt: 'QRIS Boosteryuk untuk pembayaran kontribusi BDP',
});

// 10. Artikel — gambar default artikel bawaan & foto lokal Yogya
const { ARTIKEL_LIST } = await import('../src/artikel/articles.js');
for (const art of ARTIKEL_LIST) {
  if (art.image) {
    add({
      slotKey: `artikel.thumbnail-${art.slug}`,
      page: 'artikel', pageLabel: 'Artikel (/artikel)',
      section: `Thumbnail daftar & sampul artikel — "${art.title.slice(0, 60)}"`,
      title: `Thumbnail Artikel: ${art.shortTitle || art.title}`,
      defaultUrl: art.image,
      alt: art.imageAlt || art.title,
    });
  }
  for (const [idx, block] of (art.blocks || []).entries()) {
    if (block.type === 'figure' && (block.src || block.image)) {
      const url = block.src || block.image;
      add({
        slotKey: `artikel.inline-${art.slug}-${idx + 1}`,
        page: 'artikel', pageLabel: 'Artikel (/artikel)',
        section: `Isi artikel "${art.title.slice(0, 50)}" — gambar pendukung`,
        title: block.caption ? `Gambar: ${block.caption.slice(0, 70)}` : `Gambar dalam artikel (${art.slug})`,
        defaultUrl: url,
      });
    }
  }
}

const catalog = {
  generatedAt: '2026-12-06',
  totalSlots: items.length,
  pages: [...new Set(items.map((i) => i.page))],
  items,
};

mkdirSync(join(ROOT, 'shared'), { recursive: true });
writeFileSync(join(ROOT, 'shared', 'asset-catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

const byPage = {};
for (const i of items) byPage[i.page] = (byPage[i.page] || 0) + 1;
console.log('[catalog] Katalog aset dibuat:', byPage, 'total =', items.length);

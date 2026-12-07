#!/usr/bin/env node
/**
 * Build & integrasi fitur Artikel BDP 2023-2026.
 *
 * Repositori ini saat ini hanya menyimpan hasil build produksi Vite (tanpa
 * source React aslinya). Skrip ini mengompilasi sumber JSX yang terawat di
 * `src/artikel/` dan menyambungkannya secara idempoten ke
 * `assets/index-B_CSv1h9.js` tanpa mengubah bagian bundle lainnya.
 *
 * Cara menjalankan:
 *   node scripts/build.mjs   (atau langsung: node scripts/build-artikel.mjs)
 *
 * Selain modul Artikel, skrip ini juga memasang <Route path="*"> (NotFoundPage),
 * meneruskan window.__BDP_BASENAME__ ke <BrowserRouter>, dan menyinkronkan
 * berkas fallback hosting statis melalui scripts/sync-spa.mjs.
 *
 * Jika nantinya source asli Vite dipulihkan, cukup impor `ArtikelListPage`,
 * `ArtikelDetailPage`, dan `NotFoundPage` langsung ke router, set `basename`
 * pada `<BrowserRouter>`, serta tambahkan item menu "Artikel".
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncSpaFiles } from './sync-spa.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BUNDLE_PATH = join(ROOT, 'assets', 'index-B_CSv1h9.js');
const ENTRY_PATH = join(ROOT, 'src', 'artikel', 'entry.jsx');

const START_MARK = '/*__BDP_ARTIKEL_START__*/';
const END_MARK = '/*__BDP_ARTIKEL_END__*/';

const LEGACY_NAV_ANCHOR = '{name:"Kata Kita",path:"/kata-kita",icon:A.jsx(I3,{size:20})}';
const NAV_ANCHOR = '{name:"More",path:"/more",icon:A.jsx(b3,{size:20})}';
const NAV_ITEM =
  '{name:"Artikel",path:"/artikel",icon:A.jsx(__BDP_ARTIKEL__.ArtikelNavIcon,{size:20})}';
const NAV_ITEM_SOROTAN =
  '{name:"Sorotan",path:"/sorotan",icon:A.jsx(__BDP_ARTIKEL__.SorotanNavIcon,{size:20})}';
const NAV_ITEM_ROOM_CHAT =
  '{name:"Room Chat",path:"/room-chat",icon:A.jsx(__BDP_ARTIKEL__.RoomChatNavIcon,{size:20})}';
const NAV_EXTRA_ITEMS = [NAV_ITEM, NAV_ITEM_SOROTAN, NAV_ITEM_ROOM_CHAT];
const NAV_GROUP = NAV_EXTRA_ITEMS.join(',');

const ROUTE_ANCHOR = 'A.jsx(mi,{path:"/ujikom-2026",element:A.jsx(xk,{})})';
const ROUTE_ITEMS =
  ',A.jsx(mi,{path:"/artikel",element:A.jsx(__BDP_ARTIKEL__.ArtikelListPage,{})})' +
  ',A.jsx(mi,{path:"/artikel/:slug",element:A.jsx(__BDP_ARTIKEL__.ArtikelDetailPage,{})})';

const NOT_FOUND_ROUTE_ANCHOR =
  'A.jsx(mi,{path:"/artikel/:slug",element:A.jsx(__BDP_ARTIKEL__.ArtikelDetailPage,{})})';
const NOT_FOUND_ROUTE_ITEM =
  ',A.jsx(mi,{path:"*",element:A.jsx(__BDP_ARTIKEL__.NotFoundPage,{})})';

const COMMUNITY_ROUTE_ITEMS =
  ',A.jsx(mi,{path:"/profil",element:A.jsx(__BDP_ARTIKEL__.ProfilPage,{})})' +
  ',A.jsx(mi,{path:"/profil/:id",element:A.jsx(__BDP_ARTIKEL__.ProfilPage,{})})' +
  ',A.jsx(mi,{path:"/kontribusi",element:A.jsx(__BDP_ARTIKEL__.KontribusiPage,{})})' +
  ',A.jsx(mi,{path:"/room-chat",element:A.jsx(__BDP_ARTIKEL__.RoomChatPage,{})})' +
  ',A.jsx(mi,{path:"/room-chat/:id",element:A.jsx(__BDP_ARTIKEL__.RoomChatPage,{})})' +
  ',A.jsx(mi,{path:"/sorotan",element:A.jsx(__BDP_ARTIKEL__.SorotanPage,{})})';
const SOROTAN_LIST_ROUTE = ',A.jsx(mi,{path:"/sorotan",element:A.jsx(__BDP_ARTIKEL__.SorotanPage,{})})';
const SOROTAN_DETAIL_ROUTE = ',A.jsx(mi,{path:"/sorotan/:id",element:A.jsx(__BDP_ARTIKEL__.SorotanPage,{})})';

const ADMIN_ROUTE_ITEMS =
  ',A.jsx(mi,{path:"/admin",element:A.jsx(__BDP_ARTIKEL__.PengaturanPage,{})})' +
  ',A.jsx(mi,{path:"/admin/pengaturan",element:A.jsx(__BDP_ARTIKEL__.PengaturanPage,{})})' +
  ',A.jsx(mi,{path:"/admin/buat-artikel",element:A.jsx(__BDP_ARTIKEL__.ArticleEditorPage,{})})' +
  ',A.jsx(mi,{path:"/admin/buat-artikel/:slug",element:A.jsx(__BDP_ARTIKEL__.ArticleEditorPage,{})})' +
  ',A.jsx(mi,{path:"/admin/users",element:A.jsx(__BDP_ARTIKEL__.UsersPage,{})})';

const BROWSER_ROUTER_ANCHOR = 'A.jsx(cR,{children:A.jsxs(ZC,{children:[';
const BROWSER_ROUTER_PATCHED =
  'A.jsx(cR,{children:A.jsx(__BDP_ARTIKEL__.PortalProvider,{children:A.jsxs(ZC,{basename:(typeof window<"u"&&window.__BDP_BASENAME__||"/"),children:[';

const AUDIO_ORIGINAL =
  'cR=({children:t})=>{const[e,n]=j.useState(!1),[a,r]=j.useState("https://www.image2url.com/r2/default/audio/1776991240001-5205bfda-73bf-499f-bb22-6c6abaceb2c3.mp3"),l=j.useRef(null);' +
  'j.useEffect(()=>{const h=new Date("May 5, 2026 13:00:00").getTime(),d="https://www.image2url.com/r2/default/audio/1777913496649-4bad056a-ef8f-4d51-bfa5-c4d3492fb78b.mp3",' +
  'm=()=>{Date.now()>=h&&a!==d&&(r(d),l.current&&(l.current.load(),e&&l.current.play().catch(()=>{})))},g=setInterval(m,1e3);return m(),()=>clearInterval(g)},[a,e]);';
const AUDIO_PATCHED =
  'cR=({children:t})=>{const[e,n]=j.useState(!1),[a,r]=j.useState(()=>typeof window<"u"&&window.__BDP_MUSIC_URL__||"https://www.image2url.com/r2/default/audio/1777913496649-4bad056a-ef8f-4d51-bfa5-c4d3492fb78b.mp3"),l=j.useRef(null);' +
  'j.useEffect(()=>{const m=h=>{const d=h.detail?.url||(typeof window<"u"&&window.__BDP_MUSIC_URL__);d&&r(d)};' +
  'return window.addEventListener("bdp:music-changed",m),()=>window.removeEventListener("bdp:music-changed",m)},[]),' +
  'j.useEffect(()=>{l.current&&e&&l.current.play().catch(()=>{})},[a,e]);';

const HEADER_MUSIC_BTN_ORIGINAL =
  'A.jsx("button",{onClick:e,className:"p-2 text-black hover:text-blue-600 transition-colors",children:t?A.jsx(W3,{size:28}):A.jsx(Y3,{size:28})}),';
const HEADER_MUSIC_BTN_PATCHED =
  'A.jsxs("div",{className:"flex items-center gap-2 sm:gap-3",children:[A.jsx(__BDP_ARTIKEL__.HeaderAuth,{}),' +
  'A.jsx("button",{onClick:e,className:"p-2 text-black hover:text-blue-600 transition-colors","aria-label":t?"Jeda musik":"Putar musik",children:t?A.jsx(W3,{size:28}):A.jsx(Y3,{size:28})})]}),';

function replaceOnce(source, anchor, replacement, label) {
  const first = source.indexOf(anchor);
  if (first === -1) {
    throw new Error(
      `[build-artikel] Anchor tidak ditemukan (${label}). ` +
        'Bundle mungkin telah berubah; periksa assets/index-B_CSv1h9.js.',
    );
  }
  const second = source.indexOf(anchor, first + anchor.length);
  if (second !== -1) {
    throw new Error(`[build-artikel] Anchor tidak unik (${label}).`);
  }
  return source.slice(0, first) + replacement + source.slice(first + anchor.length);
}

/** Patch penanda menu aktif hanya di dalam fungsi Navbar (uR). */
function patchNavbarActiveState(navSource) {
  if (navSource.includes('__bdpPathname')) return navSource;

  let out = replaceOnce(
    navSource,
    'uR=()=>{const{isPlaying:t,togglePlay:e}=P2(),',
    'uR=()=>{const{pathname:__bdpPathname}=Ca(),{isPlaying:t,togglePlay:e}=P2(),',
    'Navbar location hook',
  );

  out = replaceOnce(
    out,
    'children:f.map(h=>A.jsx("li",{children:A.jsxs(Oo,{to:h.path,',
    'children:f.map(h=>{const __bdpActive=h.path==="/"?__bdpPathname==="/":__bdpPathname===h.path||__bdpPathname.startsWith(h.path+"/");' +
      'return A.jsx("li",{children:A.jsxs(Oo,{to:h.path,"aria-current":__bdpActive?"page":void 0,',
    'Navbar map start',
  );

  out = replaceOnce(
    out,
    '`,onClick:()=>a(!1),children:[A.jsx("span",{className:`${r?"text-gray-500',
    '`+(__bdpActive?(r?" bdp-nav-link-active-dark":" bdp-nav-link-active"):""),onClick:()=>a(!1),children:[A.jsx("span",{className:`${r?"text-gray-500',
    'Navbar active className',
  );

  out = replaceOnce(
    out,
    ']})},h.name))',
    ']})},h.name);})',
    'Navbar map close',
  );

  return out;
}

function findEsbuild() {
  const localBin = join(ROOT, 'node_modules', '.bin', 'esbuild');
  if (existsSync(localBin)) return { cmd: localBin, prefix: [] };
  return { cmd: 'npx', prefix: ['-y', 'esbuild@0.24.0'] };
}

function compileArtikelModule() {
  const { cmd, prefix } = findEsbuild();
  const compiled = execFileSync(
    cmd,
    [
      ...prefix,
      ENTRY_PATH,
      '--bundle',
      '--format=iife',
      '--global-name=__bdp_artikel_module__',
      '--jsx-factory=__bdpSafeJsx',
      '--jsx-fragment=A.Fragment',
      '--target=es2020',
      '--minify',
      '--legal-comments=none',
      '--log-level=warning',
    ],
    { encoding: 'utf8', cwd: ROOT, maxBuffer: 16 * 1024 * 1024 },
  ).trim();

  // Ikat runtime bundle host secara eksplisit agar tidak terjadi tabrakan variabel.
  // Transformasi classic JSX esbuild memanggil (type, props, ...children), sedangkan
  // jsx-runtime React 19 (A.jsx) mengharapkan (type, { ...props, children }, key).
  // __bdpSafeJsx menjembatani keduanya sekaligus menormalkan props null (fragmen <>).
  return (
    `const __BDP_ARTIKEL__=(function(A,j,wt,Oo,Ca,A2){\n` +
    `const __bdpSafeJsx=(type,props,...children)=>{const next={...(props||{})};` +
    `if(children.length===1)next.children=children[0];` +
    `else if(children.length>1)next.children=children;` +
    `return A.jsx(type,next);};\n${compiled}\n` +
    `return __bdp_artikel_module__;})(A,j,wt,Oo,Ca,A2);`
  );
}

/** Temukan indeks akhir pemanggilan fungsi (menjaga string & kurung seimbang). */
function findCallEnd(source, startIdx) {
  const openIdx = source.indexOf('(', startIdx);
  if (openIdx === -1) return -1;
  let depth = 0;
  let quote = '';
  for (let i = openIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function replaceJsxCall(source, startAnchor, replacement, label) {
  const start = typeof startAnchor === 'number' ? startAnchor : source.indexOf(startAnchor);
  if (start < 0) throw new Error(`[build-artikel] Elemen tidak ditemukan (${label}).`);
  const end = findCallEnd(source, start);
  if (end === -1) throw new Error(`[build-artikel] Kurung tidak seimbang (${label}).`);
  return source.slice(0, start) + replacement + source.slice(end);
}

function assertValidJavaScript(code) {
  const tempDir = mkdtempSync(join(tmpdir(), 'bdp-artikel-check-'));
  const tempFile = join(tempDir, 'bundle.mjs');
  try {
    writeFileSync(tempFile, code, 'utf8');
    execFileSync(process.execPath, ['--check', tempFile], { stdio: 'pipe' });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function main() {
  const moduleCode = compileArtikelModule();
  let bundle = readFileSync(BUNDLE_PATH, 'utf8');

  // 1. Sisipkan / perbarui modul Artikel (idempoten).
  const wrappedModule = `${START_MARK}\n${moduleCode}\n${END_MARK}\n`;
  const startIdx = bundle.indexOf(START_MARK);
  const endIdx = bundle.indexOf(END_MARK);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    let replaceEnd = endIdx + END_MARK.length;
    if (bundle[replaceEnd] === '\n') replaceEnd += 1;
    bundle = bundle.slice(0, startIdx) + wrappedModule + bundle.slice(replaceEnd);
  } else {
    bundle = replaceOnce(
      bundle,
      'function Ak(){',
      `${wrappedModule}function Ak(){`,
      'App root',
    );
  }

  // 2. Letakkan menu Artikel, Sorotan & Room Chat di dekat bagian bawah, tepat sebelum More/About.
  for (const item of NAV_EXTRA_ITEMS) {
    bundle = bundle.split(`,${item}`).join('').split(`${item},`).join('');
  }
  if (bundle.includes(LEGACY_NAV_ANCHOR) && !bundle.includes(NAV_ANCHOR)) {
    bundle = replaceOnce(bundle, LEGACY_NAV_ANCHOR, `${LEGACY_NAV_ANCHOR},${NAV_GROUP}`, 'Sidebar nav (legacy)');
  } else {
    bundle = replaceOnce(bundle, NAV_ANCHOR, `${NAV_GROUP},${NAV_ANCHOR}`, 'Sidebar nav (before More/About)');
  }

  // 3. Tambahkan rute /artikel dan /artikel/:slug.
  if (!bundle.includes('path:"/artikel/:slug"')) {
    bundle = replaceOnce(
      bundle,
      ROUTE_ANCHOR,
      `${ROUTE_ANCHOR}${ROUTE_ITEMS}`,
      'Router routes',
    );
  }

  // 3b. Tambahkan rute Admin Panel (Pengaturan, Buat Artikel, Data User) + wildcard 404.
  if (!bundle.includes('path:"/admin/users"')) {
    bundle = replaceOnce(
      bundle,
      NOT_FOUND_ROUTE_ANCHOR,
      `${NOT_FOUND_ROUTE_ANCHOR}${ADMIN_ROUTE_ITEMS}${NOT_FOUND_ROUTE_ITEM}`,
      'Admin & Wildcard routes',
    );
  }

  // 3b-2. Dedup wildcard 404 ganda (jika ada) & tambahkan rute komunitas sebelum wildcard.
  while (bundle.includes(`${NOT_FOUND_ROUTE_ITEM}${NOT_FOUND_ROUTE_ITEM}`)) {
    bundle = bundle.replace(`${NOT_FOUND_ROUTE_ITEM}${NOT_FOUND_ROUTE_ITEM}`, NOT_FOUND_ROUTE_ITEM);
  }
  if (!bundle.includes('path:"/room-chat/:id"')) {
    bundle = replaceOnce(
      bundle,
      NOT_FOUND_ROUTE_ITEM,
      `${COMMUNITY_ROUTE_ITEMS}${NOT_FOUND_ROUTE_ITEM}`,
      'Community routes',
    );
  }
  if (!bundle.includes('path:"/sorotan/:id"')) {
    bundle = replaceOnce(
      bundle,
      SOROTAN_LIST_ROUTE,
      `${SOROTAN_LIST_ROUTE}${SOROTAN_DETAIL_ROUTE}`,
      'Sorotan share detail route',
    );
  }

  // 3c. Bungkus BrowserRouter dengan PortalProvider (sesi auth + konfigurasi situs) & teruskan basename.
  if (!bundle.includes('window.__BDP_BASENAME__')) {
    bundle = replaceOnce(bundle, BROWSER_ROUTER_ANCHOR, BROWSER_ROUTER_PATCHED, 'BrowserRouter basename');
  }
  if (!bundle.includes('__BDP_ARTIKEL__.PortalProvider')) {
    bundle = replaceOnce(
      bundle,
      'A.jsx(cR,{children:A.jsxs(ZC,{basename:',
      'A.jsx(cR,{children:A.jsx(__BDP_ARTIKEL__.PortalProvider,{children:A.jsxs(ZC,{basename:',
      'PortalProvider wrap',
    );
    bundle = replaceOnce(
      bundle,
      'A.jsx(fR,{})]})]})})}Cw.createRoot',
      'A.jsx(fR,{})]})]})})})}Cw.createRoot',
      'App root close PortalProvider',
    );
  }
  if (!bundle.includes('bdp-app-shell min-h-screen')) {
    bundle = replaceOnce(
      bundle,
      'className:"min-h-screen font-cartoon text-black bg-[#f8fafc]"',
      'className:"bdp-app-shell min-h-screen font-cartoon text-black bg-[#f8fafc]"',
      'App shell class',
    );
  }

  // 3d. AudioProvider: hapus interval reset lagu hardcoded & dengarkan perubahan lagu dari Pengaturan.
  if (!bundle.includes('window.addEventListener("bdp:music-changed",m)')) {
    bundle = replaceOnce(bundle, AUDIO_ORIGINAL, AUDIO_PATCHED, 'AudioProvider dynamic music');
  }

  // 3e. Ganti halaman Tanya AI (mk) dengan versi yang membaca kustomisasi admin secara live.
  if (!bundle.includes('__BDP_ARTIKEL__.TanyaAiPage')) {
    const mkStart = bundle.indexOf('mk=()=>{');
    const mkEnd = bundle.indexOf(',gk=()=>', mkStart);
    if (mkStart === -1 || mkEnd === -1) {
      throw new Error('[build-artikel] Komponen Tanya AI (mk) tidak ditemukan.');
    }
    bundle = bundle.slice(0, mkStart) + 'mk=()=>A.jsx(__BDP_ARTIKEL__.TanyaAiPage,{})' + bundle.slice(mkEnd);
  }

  // 3f. Kata Kita (rk): hapus kanvas animasi background (ik), pertahankan seluruh konten halaman.
  {
    const rkStart = bundle.indexOf('rk=()=>');
    if (rkStart !== -1) {
      const canvasAnchor = 'A.jsx("div",{className:"absolute inset-0 z-0 pointer-events-none",children:A.jsx(ik,';
      const canvasStart = bundle.indexOf(canvasAnchor, rkStart);
      const rkEndBound = bundle.indexOf(',dk=()=>', rkStart);
      if (canvasStart !== -1 && (rkEndBound === -1 || canvasStart < rkEndBound)) {
        const canvasEnd = findCallEnd(bundle, canvasStart);
        if (canvasEnd === -1) throw new Error('[build-artikel] Kurung kanvas Kata Kita tidak seimbang.');
        // Hapus juga koma pemisah tepat setelah elemen kanvas.
        const removeEnd = bundle[canvasEnd] === ',' ? canvasEnd + 1 : canvasEnd;
        bundle = bundle.slice(0, canvasStart) + bundle.slice(removeEnd);
      }
    }
  }

  // 3g. Challenge Success (dk): ganti kartu berisi SVG jalan + node min-w-[800px] dengan gambar roadmap transparan.
  if (!bundle.includes('__BDP_ARTIKEL__.ChallengeRoadmap')) {
    const dkStart = bundle.indexOf('dk=()=>');
    const cardAnchor = 'A.jsx("div",{className:"relative p-4 md:p-8 cartoon-card bg-gray-50 border-4 border-black overflow-x-auto no-scrollbar';
    const cardStart = bundle.indexOf(cardAnchor, dkStart === -1 ? 0 : dkStart);
    if (cardStart === -1) throw new Error('[build-artikel] Kartu Challenge Success tidak ditemukan.');
    bundle = replaceJsxCall(bundle, cardStart, 'A.jsx(__BDP_ARTIKEL__.ChallengeRoadmap,{})', 'Challenge Success roadmap');
  }

  // 3h. Home Hero (uL): hapus 2 tombol lama (Uiverse cL & "Lihat Galeri") -> 1 CTA profesional "Jelajahi" ke /sorotan.
  if (!bundle.includes('__BDP_ARTIKEL__.HomeExploreCta')) {
    const HOME_CTA_ORIGINAL =
      'A.jsxs("div",{className:"flex flex-wrap justify-center gap-6 mb-8",children:[A.jsx(cL,{}),A.jsx(Oo,{to:"/memo",className:"cartoon-button bg-white text-black text-xl inline-block text-center h-[54px] flex items-center justify-center",children:"Lihat Galeri"})]})';
    const HOME_CTA_PATCHED =
      'A.jsx("div",{className:"bdp-home-cta-wrap flex justify-center mb-8",children:A.jsx(__BDP_ARTIKEL__.HomeExploreCta,{})})';
    bundle = replaceOnce(bundle, HOME_CTA_ORIGINAL, HOME_CTA_PATCHED, 'Home Hero single CTA Jelajahi');
  }

  // 4. Penanda menu aktif + tombol Masuk di header + menu Admin Panel pada sidebar (segmen uR).
  const navStart = bundle.indexOf('uR=()=>{');
  const navEnd = bundle.indexOf('fR=()=>', navStart);
  if (navStart === -1 || navEnd === -1) {
    throw new Error('[build-artikel] Segmen Navbar (uR) tidak ditemukan.');
  }
  let navSegment = patchNavbarActiveState(bundle.slice(navStart, navEnd));
  if (!navSegment.includes('__BDP_ARTIKEL__.HeaderAuth')) {
    navSegment = replaceOnce(navSegment, HEADER_MUSIC_BTN_ORIGINAL, HEADER_MUSIC_BTN_PATCHED, 'Header Masuk button');
  }
  // Header: datar tanpa kartu di paling atas (scrollY=0), berubah menjadi kartu transparan saat di-scroll.
  if (!navSegment.includes('__bdpScrolled')) {
    navSegment = replaceOnce(
      navSegment,
      'uR=()=>{const{pathname:__bdpPathname}=Ca(),',
      'uR=()=>{const{pathname:__bdpPathname}=Ca(),[__bdpScrolled,__bdpSetScrolled]=j.useState(()=>typeof window<"u"&&window.scrollY>24),',
      'Header scroll state',
    );
    navSegment = replaceOnce(
      navSegment,
      'return j.useEffect(()=>{const h=d=>{c.current',
      'return j.useEffect(()=>{if(typeof window>"u")return;const __onScroll=()=>__bdpSetScrolled(window.scrollY>24);__onScroll();window.addEventListener("scroll",__onScroll,{passive:!0});return()=>window.removeEventListener("scroll",__onScroll)},[]),' +
        'j.useEffect(()=>{const h=d=>{c.current',
      'Header scroll effect',
    );
  }
  if (navSegment.includes('className:"sticky top-0 z-50 bg-white border-b-2 border-gray-200 px-4 py-2 md:py-4 shadow-sm"')) {
    navSegment = replaceOnce(
      navSegment,
      'className:"sticky top-0 z-50 bg-white border-b-2 border-gray-200 px-4 py-2 md:py-4 shadow-sm"',
      'className:"bdp-site-header sticky top-0 z-50 px-4 py-2 md:py-3 "+(__bdpScrolled?"bdp-header-scrolled":"bdp-header-top")+(!__bdpScrolled&&__bdpPathname==="/kata-kita"?" is-on-dark":"")',
      'Header dynamic className',
    );
  }
  // Sidemenu & backdrop dikeluarkan dari <header> agar position:fixed tidak terjebak
  // containing-block backdrop-filter saat header berubah menjadi kartu saat scroll.
  if (!navSegment.includes('bdp-sidemenu fixed top-0')) {
    navSegment = replaceOnce(
      navSegment,
      'return j.useEffect(()=>{if(typeof window>"u")return;const __onScroll=',
      'return j.useEffect(()=>{if(typeof document>"u"||!document.body||!n||window.matchMedia("(min-width: 1024px)").matches)return;const __prevOverflow=document.body.style.overflow;document.body.style.overflow=__prevOverflow;return()=>{if(typeof document<"u"&&document.body)document.body.style.overflow=__prevOverflow}},[n]),' +
        'j.useEffect(()=>{if(typeof window>"u")return;const __onScroll=',
      'Sidemenu mobile scroll lock',
    );
    navSegment = replaceOnce(
      navSegment,
      'A.jsx("header",{className:"bdp-site-header ',
      'A.jsxs(A.Fragment,{children:[A.jsx("header",{className:"bdp-site-header ',
      'Header Fragment open',
    );
    navSegment = replaceOnce(
      navSegment,
      'children:t?A.jsx(W3,{size:28}):A.jsx(Y3,{size:28})})]}),A.jsxs("div",{className:`fixed top-0 left-0 h-full w-72 z-[60] shadow-2xl transition-all duration-200 ${n?"translate-x-0":"-translate-x-full"} ${r?"bg-[#0a0a0a]":"bg-white"}`',
      'children:t?A.jsx(W3,{size:28}):A.jsx(Y3,{size:28})})]})]})}),A.jsxs("div",{className:`bdp-sidemenu fixed top-0 left-0 h-full w-72 z-[60] shadow-2xl transition-all duration-200 ${n?"translate-x-0":"-translate-x-full"} ${r?"is-dark bg-[#0a0a0a]":"bg-white"}`',
      'Sidemenu sibling of header',
    );
    navSegment = replaceOnce(
      navSegment,
      'className:`p-6 border-b flex items-center justify-between ${r?"border-gray-800":"border-gray-100"}`',
      'className:`bdp-sidemenu-head p-6 border-b flex items-center justify-between ${r?"border-gray-800":"border-gray-100"}`',
      'Sidemenu head class',
    );
    navSegment = replaceOnce(
      navSegment,
      'className:`font-black text-lg ${r?"text-white":"text-black"}`',
      'className:`bdp-sidemenu-title font-black text-lg ${r?"text-white":"text-black"}`',
      'Sidemenu title class',
    );
    navSegment = replaceOnce(
      navSegment,
      'A.jsx("button",{onClick:()=>a(!1),className:`p-1 rounded-lg transition-colors',
      'A.jsx("button",{onClick:()=>a(!1),"aria-label":"Tutup menu",className:`bdp-sidemenu-close p-1 rounded-lg transition-colors',
      'Sidemenu close button class',
    );
    navSegment = replaceOnce(
      navSegment,
      'n&&A.jsx("div",{className:"fixed inset-0 bg-black/20 z-[55]",onClick:()=>a(!1)})]})})}',
      'n&&A.jsx("div",{className:"bdp-sidemenu-backdrop fixed inset-0 bg-black/20 z-[55]",onClick:()=>a(!1)})]})}',
      'Header Fragment close & backdrop',
    );
  }
  // Pindahkan judul teks header ("BDP 2023-2026") ke header sidemenu menggantikan "Navigator".
  if (!navSegment.includes('bdp-sidemenu-brand')) {
    navSegment = replaceOnce(
      navSegment,
      'A.jsxs(Oo,{to:"/",className:"flex items-center gap-3 group",children:[A.jsx("img",{src:"https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg",alt:"BDP Logo",className:"w-10 h-10 md:w-12 md:h-12 object-contain"}),A.jsx("h1",{className:"pixel-font text-xs sm:text-lg text-black tracking-tighter",children:"BDP 2023-2026"})]})',
      'A.jsx(Oo,{to:"/","aria-label":"BDP 2023-2026 — Beranda",className:"bdp-header-logo-link flex items-center gap-3 group",children:A.jsx("img",{src:"https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg",alt:"BDP Logo",className:"w-10 h-10 md:w-12 md:h-12 object-contain"})})',
      'Header brand logo only',
    );
    navSegment = replaceOnce(
      navSegment,
      'A.jsx("h2",{className:`bdp-sidemenu-title font-black text-lg ${r?"text-white":"text-black"}`,children:"Navigator"})',
      'A.jsxs(Oo,{to:"/",className:"bdp-sidemenu-brand flex items-center gap-2 min-w-0",onClick:()=>a(!1),children:[A.jsx("img",{src:"https://cdn.phototourl.com/free/2026-04-23-7c5b3087-d424-412c-83d9-43f7388cabf9.jpg",alt:"",className:"bdp-sidemenu-brand-logo w-7 h-7 object-contain shrink-0"}),A.jsx("h2",{className:`bdp-sidemenu-title pixel-font text-black tracking-tighter ${r?"text-white":"text-black"}`,children:"BDP 2023-2026"})]})',
      'Sidemenu brand title replacing Navigator',
    );
  }
  if (navSegment.includes('className:"p-4 overflow-y-auto h-[calc(100%-80px)] no-scrollbar"')) {
    navSegment = replaceOnce(
      navSegment,
      'className:"p-4 overflow-y-auto h-[calc(100%-80px)] no-scrollbar"',
      'className:"bdp-sidemenu-nav p-4 overflow-y-auto h-[calc(100%-80px)] no-scrollbar"',
      'Sidemenu bottom spacing class',
    );
  }
  if (!navSegment.includes('__BDP_ARTIKEL__.AdminNavItems')) {
    navSegment = replaceOnce(
      navSegment,
      'children:A.jsx("ul",{className:"flex flex-col gap-1",children:f.map(',
      'children:A.jsx("ul",{className:"flex flex-col gap-1",children:[f.map(',
      'Sidebar ul open',
    );
    navSegment = replaceOnce(
      navSegment,
      ']})},h.name);})',
      ']})},h.name);}),A.jsx(__BDP_ARTIKEL__.AdminNavItems,{dark:r,onNavigate:()=>a(!1)})]',
      'Sidebar AdminNavItems',
    );
  }
  bundle = bundle.slice(0, navStart) + navSegment + bundle.slice(navEnd);

  // 5. Sinkronkan index.html, 200.html, dan 404.html.
  syncSpaFiles();

  // 6. Validasi sintaks penuh sebelum menimpa bundle asli.
  assertValidJavaScript(bundle);
  writeFileSync(BUNDLE_PATH, bundle, 'utf8');

  const addedBytes = moduleCode.length;
  console.log(
    `[build-artikel] Berhasil: modul Artikel & 404 (${(addedBytes / 1024).toFixed(1)} KB ter-minify) ` +
      'terintegrasi ke assets/index-B_CSv1h9.js; konfigurasi SPA hosting tersinkron.',
  );
}

main();

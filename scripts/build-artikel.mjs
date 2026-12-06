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

const NAV_ANCHOR = '{name:"Kata Kita",path:"/kata-kita",icon:A.jsx(I3,{size:20})}';
const NAV_ITEM =
  '{name:"Artikel",path:"/artikel",icon:A.jsx(__BDP_ARTIKEL__.ArtikelNavIcon,{size:20})}';

const ROUTE_ANCHOR = 'A.jsx(mi,{path:"/ujikom-2026",element:A.jsx(xk,{})})';
const ROUTE_ITEMS =
  ',A.jsx(mi,{path:"/artikel",element:A.jsx(__BDP_ARTIKEL__.ArtikelListPage,{})})' +
  ',A.jsx(mi,{path:"/artikel/:slug",element:A.jsx(__BDP_ARTIKEL__.ArtikelDetailPage,{})})';

const NOT_FOUND_ROUTE_ANCHOR =
  'A.jsx(mi,{path:"/artikel/:slug",element:A.jsx(__BDP_ARTIKEL__.ArtikelDetailPage,{})})';
const NOT_FOUND_ROUTE_ITEM =
  ',A.jsx(mi,{path:"*",element:A.jsx(__BDP_ARTIKEL__.NotFoundPage,{})})';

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
    `const __BDP_ARTIKEL__=(function(A,j,wt,Oo,Ca){\n` +
    `const __bdpSafeJsx=(type,props,...children)=>{const next={...(props||{})};` +
    `if(children.length===1)next.children=children[0];` +
    `else if(children.length>1)next.children=children;` +
    `return A.jsx(type,next);};\n${compiled}\n` +
    `return __bdp_artikel_module__;})(A,j,wt,Oo,Ca);`
  );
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

  // 2. Tambahkan item menu "Artikel" setelah "Kata Kita".
  if (!bundle.includes(NAV_ITEM)) {
    bundle = replaceOnce(bundle, NAV_ANCHOR, `${NAV_ANCHOR},${NAV_ITEM}`, 'Sidebar nav');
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

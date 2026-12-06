#!/usr/bin/env node
/**
 * Titik masuk build utama untuk repositori hasil-build ini.
 * Mengompilasi modul src/ (Artikel + halaman 404 React Router), menambal
 * BrowserRouter (basename & wildcard route), dan menyinkronkan berkas
 * fallback hosting statis (index.html, 404.html, 200.html, _redirects, vercel.json).
 */
import './build-artikel.mjs';

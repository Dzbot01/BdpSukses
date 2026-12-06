/**
 * Mengubah path aset lokal (mis. "/assets/artikel/foto.jpg") agar mengikuti
 * base path deployment ("/" pada root domain, "/BdpSukses/" pada GitHub Pages).
 * URL eksternal (https://...) dikembalikan apa adanya.
 */
export function assetUrl(path) {
  if (!path || /^(?:[a-z]+:)?\/\//i.test(path) || path.startsWith('data:')) {
    return path;
  }
  const base =
    (typeof window !== 'undefined' && window.__BDP_BASE_URL__) || '/';
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}` || '/';
}

/* global j, wt, Oo */
/**
 * Halaman 404 di dalam React Router (<Route path="*">).
 * Menggantikan tampilan <main> kosong untuk URL yang benar-benar tidak dikenal,
 * tanpa bergantung pada CDN eksternal (Tailwind browser / Lottie).
 */
const { useEffect } = j;
const motion = wt;
const Link = Oo;

export function NotFoundPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = '404 - Halaman Tidak Ditemukan | BDP 2023-2026';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="bdp-notfound">
      <div className="bdp-notfound-blob is-blue" aria-hidden="true" />
      <div className="bdp-notfound-blob is-purple" aria-hidden="true" />
      <motion.div
        className="bdp-notfound-card cartoon-card"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="bdp-notfound-emoji" aria-hidden="true">
          🧭
        </div>
        <p className="pixel-font bdp-notfound-code">404</p>
        <h1>Oops! Halaman tidak ditemukan</h1>
        <p className="bdp-notfound-desc">
          Halaman yang kamu cari mungkin sudah dipindahkan, dihapus, atau
          alamatnya kurang tepat. Yuk kembali ke tempat yang aman!
        </p>
        <div className="bdp-notfound-actions">
          <Link to="/" className="cartoon-button bdp-notfound-btn">
            ← Kembali ke Beranda
          </Link>
          <Link to="/artikel" className="cartoon-button bdp-notfound-btn is-secondary">
            Baca Artikel BDP
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

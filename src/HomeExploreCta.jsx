import { Link } from './router.js';

/**
 * CTA tunggal profesional di Hero Home: menggantikan dua tombol lama
 * (tombol Uiverse & "Lihat Galeri") dan mengarah ke halaman Sorotan.
 */
export function HomeExploreCta() {
  return (
    <Link to="/sorotan" className="bdp-home-explore-cta" aria-label="Jelajahi Sorotan komunitas alumni BDP">
      <span className="bdp-home-explore-cta-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9.5" />
          <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" fill="currentColor" fillOpacity="0.16" />
        </svg>
      </span>
      <span className="bdp-home-explore-cta-label">Jelajahi</span>
      <span className="bdp-home-explore-cta-arrow" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      </span>
    </Link>
  );
}

import { usePortal } from './store.jsx';
import { getAssetUrl } from './mediaInterceptor.js';

/**
 * Peta perjalanan Challenge Success — gambar jalan berliku transparan tanpa kartu,
 * responsif di layar ponsel maupun desktop, dan mengikuti override slot
 * `challenge-success.roadmap` dari Pengaturan Admin secara langsung.
 */
export function ChallengeRoadmap() {
  usePortal(); // re-render saat runtime config aset diperbarui
  const src = getAssetUrl('challenge-success.roadmap');

  return (
    <figure className="bdp-roadmap-figure" aria-labelledby="bdp-roadmap-caption">
      <img
        src={src}
        alt="Roadmap perjalanan BDP 2023-2026: 1 Kunjungan Industri, 2 PKL, 3 Sidang, dan 4 Ujian — Successfully Passed"
        className="bdp-roadmap-image"
        loading="lazy"
        decoding="async"
      />
      <figcaption id="bdp-roadmap-caption" className="bdp-roadmap-caption">
        Perjalanan 4 tahap: <strong>Kunjungan Industri</strong> → <strong>PKL</strong> → <strong>Sidang</strong> → <strong>Ujian</strong>
      </figcaption>
    </figure>
  );
}

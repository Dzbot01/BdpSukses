/* global Oo, Ca */
import { usePortal } from '../store.jsx';

const Link = Oo;
const useLocation = Ca;

const TABS = [
  { to: '/admin/pengaturan', label: 'Pengaturan', desc: 'Gambar halaman, musik & modal AI' },
  { to: '/admin/buat-artikel', label: 'Buat Artikel', desc: 'Tulis & kelola artikel' },
  { to: '/admin/users', label: 'Data User', desc: 'Kelola peran & status akun' },
];

export function AdminLayout({ title, subtitle, actions, children, allowContributor = false }) {
  const { authLoaded, user, isAdmin, canWrite, canEdit, openLogin, supabaseConfigured } = usePortal();
  const { pathname } = useLocation();
  const canAccess = isAdmin || (allowContributor && (canWrite || canEdit));
  const visibleTabs = isAdmin ? TABS : TABS.filter((t) => t.to === '/admin/buat-artikel');

  if (!authLoaded) {
    return (
      <div className="bdp-admin bdp-admin-center">
        <div className="bdp-admin-spinner" aria-label="Memeriksa sesi" />
        <p>Memeriksa sesi akses…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bdp-admin bdp-admin-center">
        <div className="bdp-admin-gate">
          <span className="bdp-admin-gate-eyebrow">Admin Panel</span>
          <h1>Masuk sebagai Admin</h1>
          <p>Halaman ini hanya dapat diakses oleh pengelola. Silakan masuk menggunakan akun Google admin Anda.</p>
          <button type="button" className="bdp-btn-primary" onClick={openLogin}>Masuk dengan Google</button>
        </div>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="bdp-admin bdp-admin-center">
        <div className="bdp-admin-gate">
          <span className="bdp-admin-gate-eyebrow">Akses Dibatasi · 403</span>
          <h1>{allowContributor ? 'Memerlukan Izin Menulis / Mengedit' : 'Akses Khusus Admin'}</h1>
          <p>
            Akun <strong>{user.email}</strong> terdaftar dengan peran <strong>User</strong>. Hubungi admin utama
            untuk meminta {allowContributor ? 'izin menulis atau mengedit artikel' : 'peningkatan peran'}.
          </p>
          <Link to="/" className="bdp-btn-primary">Kembali ke Beranda</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bdp-admin">
      <div className="bdp-admin-topbar">
        <div className="bdp-admin-container bdp-admin-topbar-inner">
          <div>
            <p className="bdp-admin-eyebrow">{isAdmin ? 'BDP 2023–2026 · Admin Panel' : 'BDP 2023–2026 · Ruang Kontributor'}</p>
            <h1>{title}</h1>
            {subtitle ? <p className="bdp-admin-subtitle">{subtitle}</p> : null}
          </div>
          <div className="bdp-admin-topbar-actions">{actions}</div>
        </div>
      </div>

      <div className="bdp-admin-tabs-bar">
        <div className="bdp-admin-container">
          <nav className="bdp-admin-tabs" aria-label="Menu Admin Panel">
            {visibleTabs.map((tab) => {
              const active = pathname === tab.to || pathname.startsWith(`${tab.to}/`);
              return (
                <Link key={tab.to} to={tab.to} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined}>
                  <strong>{tab.label}</strong>
                  <span>{tab.desc}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {!supabaseConfigured ? (
        <div className="bdp-admin-container">
          <div className="bdp-admin-banner is-warning" role="status">
            <strong>Mode pratinjau — Supabase belum terhubung di server.</strong>{' '}
            Setel <code>SUPABASE_PUBLISHABLE_KEY</code> di Cloudflare Secrets dan jalankan migrasi SQL di proyek Supabase
            agar perubahan dapat disimpan permanen.
          </div>
        </div>
      ) : null}

      <div className="bdp-admin-container bdp-admin-body">{children}</div>
    </div>
  );
}

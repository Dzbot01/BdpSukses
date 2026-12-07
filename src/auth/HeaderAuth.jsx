/* global j, Oo, Ca */
import { usePortal } from '../store.jsx';
import { withBase } from '../mediaInterceptor.js';

const { useState, useRef, useEffect } = j;
const Link = Oo;
const useLocation = Ca;

export function HeaderAuth() {
  const { user, authLoaded, openLogin, logout, isAdmin, hasAnyPermission, canWrite, canEdit } = usePortal();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!authLoaded) {
    return <span className="bdp-header-auth-skeleton" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <button type="button" className="bdp-header-login-btn" onClick={openLogin}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <polyline points="10 17 15 12 10 7" />
          <line x1="15" y1="12" x2="3" y2="12" />
        </svg>
        <span>Masuk</span>
      </button>
    );
  }

  const initial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase();
  const handleLogout = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await logout();
    } finally {
      // Setelah keluar selalu kembali ke Dashboard (Home), dari halaman mana pun.
      setOpen(false);
      if (typeof window !== 'undefined') {
        window.location.assign(withBase('/'));
      }
    }
  };

  return (
    <div className="bdp-header-user" ref={wrapRef}>
      <button
        type="button"
        className="bdp-header-user-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {user.avatar ? (
          <img src={user.avatar} alt={user.name} className="bdp-header-avatar" referrerPolicy="no-referrer" />
        ) : (
          <span className="bdp-header-avatar is-fallback">{initial}</span>
        )}
        <span className="bdp-header-user-meta">
          <span className="bdp-header-user-name">{user.name}</span>
          <span className={`bdp-role-pill ${isAdmin ? 'is-admin' : 'is-user'}`}>{isAdmin ? 'Admin' : 'User'}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open ? (
        <div className="bdp-header-dropdown" role="menu">
          <div className="bdp-header-dropdown-head">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <Link to="/profil" role="menuitem" onClick={() => setOpen(false)}>👤 Profil Saya</Link>
          {hasAnyPermission ? (
            <Link to="/kontribusi" role="menuitem" onClick={() => setOpen(false)}>🤝 Kontribusi</Link>
          ) : null}
          {!isAdmin && (canWrite || canEdit) ? (
            <Link to="/admin/buat-artikel" role="menuitem" onClick={() => setOpen(false)}>✍️ Tulis / Kelola Artikel</Link>
          ) : null}
          {isAdmin ? (
            <>
              <div className="bdp-header-dropdown-divider" aria-hidden="true" />
              <Link to="/admin/pengaturan" role="menuitem" onClick={() => setOpen(false)}>⚙️ Pengaturan</Link>
              <Link to="/admin/buat-artikel" role="menuitem" onClick={() => setOpen(false)}>✍️ Buat Artikel</Link>
              <Link to="/admin/users" role="menuitem" onClick={() => setOpen(false)}>👥 Data User</Link>
            </>
          ) : null}
          <div className="bdp-header-dropdown-divider" aria-hidden="true" />
          <button type="button" role="menuitem" onClick={handleLogout} disabled={busy}>
            {busy ? 'Keluar...' : 'Keluar'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

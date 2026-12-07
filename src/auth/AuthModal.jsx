/* global j */
import { usePortal } from '../store.jsx';
import { loginWithGoogle } from '../api.js';
import { getAssetUrl } from '../mediaInterceptor.js';

const { useEffect } = j;

export function GoogleIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a11.98 11.98 0 0 0 0 10.76l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

export function AuthModal() {
  const { loginModalOpen, closeLogin, user, authError, supabaseConfigured, config } = usePortal();

  useEffect(() => {
    if (!loginModalOpen || typeof document === 'undefined') return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeLogin(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [loginModalOpen, closeLogin]);

  if (!loginModalOpen || user) return null;

  const handleGoogle = () => {
    const next = `${window.location.pathname}${window.location.search}${window.location.hash}` || '/';
    loginWithGoogle(next);
  };

  return (
    <div
      className="bdp-auth-overlay"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeLogin(); }}
    >
      <div className="bdp-auth-modal" role="dialog" aria-modal="true" aria-labelledby="bdp-auth-title">
        <button type="button" className="bdp-auth-close" onClick={closeLogin} aria-label="Tutup modal masuk">
          ✕
        </button>
        <div className="bdp-auth-brand">
          <img src={getAssetUrl('global.header-logo')} alt="Logo BDP" />
        </div>
        <p className="bdp-auth-eyebrow">BDP 2023–2026 Community</p>
        <h2 id="bdp-auth-title">Masuk ke Akun Anda</h2>
        <p className="bdp-auth-subtitle">
          Gunakan akun Google untuk mengakses fitur komunitas dan panel pengelolaan sesuai peran Anda.
        </p>

        {authError ? (
          <div className="bdp-auth-alert is-error" role="alert">
            {authError}
          </div>
        ) : null}
        {!supabaseConfigured ? (
          <div className="bdp-auth-alert is-info">
            Mode pratinjau: koneksi Supabase belum aktif di server. Setelah <code>SUPABASE_PUBLISHABLE_KEY</code> disetel
            di Cloudflare Secrets, tombol Google akan langsung mengarahkan ke halaman login.
          </div>
        ) : null}
        {supabaseConfigured && config?.googleEnabled === false && !authError ? (
          <div className="bdp-auth-alert is-info" role="status">
            Login Google sedang belum aktif di server autentikasi. Silakan coba lagi nanti atau hubungi admin.
          </div>
        ) : null}

        <button type="button" className="bdp-auth-google-btn" onClick={handleGoogle}>
          <GoogleIcon size={20} />
          <span>Lanjutkan dengan Google</span>
        </button>

        <div className="bdp-auth-roles">
          <div>
            <span className="bdp-role-dot is-user" />
            <div>
              <strong>User</strong>
              <p>Akses membaca artikel dan fitur komunitas BDP.</p>
            </div>
          </div>
          <div>
            <span className="bdp-role-dot is-admin" />
            <div>
              <strong>Admin</strong>
              <p>Mengelola artikel, gambar &amp; lagu tiap halaman, modal AI, serta data user.</p>
            </div>
          </div>
        </div>

        <p className="bdp-auth-footnote">
          Dengan masuk, Anda menyetujui ketentuan penggunaan komunitas BDP 2023–2026.
        </p>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef } from '../reactHooks.js';
import { usePortal } from '../store.jsx';
import { api, fileToDataUrl } from '../api.js';
import { Link } from '../router.js';

const DEFAULT_TITLE = 'BDP 2023-2026 Community || The End Version';

export function usePageTitle(title) {
  useEffect(() => {
    if (typeof document === 'undefined' || !document?.body) return undefined;
    const prev = document.title;
    document.title = title ? `${title} | BDP 2023-2026` : DEFAULT_TITLE;
    return () => {
      if (typeof document !== 'undefined' && document?.body) document.title = prev || DEFAULT_TITLE;
    };
  }, [title]);
}

export function formatRupiah(value) {
  const n = Number(value) || 0;
  return `Rp ${n.toLocaleString('id-ID')}`;
}

export function parseRupiahInput(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  return digits ? Math.min(100_000_000, parseInt(digits, 10)) : 0;
}

export function formatDateTimeIndo(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatClock(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function Avatar({ src, name = 'U', size = 40, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  const initial = String(name || 'U').trim().charAt(0).toUpperCase() || 'U';
  const style = { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.4)) };
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        className={`bdp-com-avatar ${className}`}
        style={style}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className={`bdp-com-avatar is-fallback ${className}`} style={style} aria-hidden="true">
      {initial}
    </span>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, wide = false, labelledBy }) {
  const panelRef = useRef(null);
  const titleId = labelledBy || `bdp-modal-${String(title || 'dialog').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  useEffect(() => {
    if (!open || typeof document === 'undefined' || !document?.body) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const focusable = panelRef.current?.querySelector('input, textarea, select, button:not([disabled])');
    focusable?.focus?.();
    return () => {
      if (typeof document !== 'undefined' && document?.body) {
        document.body.style.overflow = prevOverflow;
        document.removeEventListener('keydown', onKey);
      }
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="bdp-com-modal-backdrop"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      role="presentation"
    >
      <div
        ref={panelRef}
        className={`bdp-com-modal ${wide ? 'is-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="bdp-com-modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="bdp-com-icon-btn" onClick={onClose} aria-label="Tutup dialog">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="bdp-com-modal-body">{children}</div>
        {footer ? <div className="bdp-com-modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

/**
 * Gerbang halaman komunitas: menangani status memuat sesi, belum login,
 * akun nonaktif, dan syarat izin (mis. hasAnyPermission untuk Kontribusi).
 */
export function CommunityShell({
  title,
  eyebrow = 'Komunitas BDP 2023–2026',
  subtitle,
  actions,
  requireAuth = false,
  requireAnyPermission = false,
  permissionMessage,
  children,
  wide = false,
}) {
  const { authLoaded, user, isAdmin, hasAnyPermission, openLogin } = usePortal();
  usePageTitle(title);

  let gate = null;
  if (!authLoaded) {
    gate = (
      <div className="bdp-com-gate" role="status">
        <div className="bdp-admin-spinner" aria-hidden="true" />
        <p>Memeriksa sesi Anda…</p>
      </div>
    );
  } else if (requireAuth && !user) {
    gate = (
      <div className="bdp-com-gate">
        <span className="bdp-com-gate-icon" aria-hidden="true">🔐</span>
        <h2>Masuk untuk Melanjutkan</h2>
        <p>Halaman <strong>{title}</strong> memerlukan akun Google yang terhubung ke portal BDP 2023–2026.</p>
        <button type="button" className="bdp-btn-primary" onClick={openLogin}>Masuk dengan Google</button>
        <Link to="/" className="bdp-com-back-link">← Kembali ke Beranda</Link>
      </div>
    );
  } else if (user?.status === 'suspended') {
    gate = (
      <div className="bdp-com-gate">
        <span className="bdp-com-gate-icon" aria-hidden="true">⛔</span>
        <h2>Akun Dinonaktifkan</h2>
        <p>Akun <strong>{user.email}</strong> sedang dinonaktifkan oleh admin. Hubungi admin utama untuk informasi lebih lanjut.</p>
        <Link to="/" className="bdp-btn-secondary">Kembali ke Beranda</Link>
      </div>
    );
  } else if (requireAnyPermission && (!user || (!isAdmin && !hasAnyPermission))) {
    gate = (
      <div className="bdp-com-gate">
        <span className="bdp-com-gate-icon" aria-hidden="true">🤝</span>
        <h2>Khusus Kontributor Berizin</h2>
        <p>
          {permissionMessage ||
            'Halaman Kontribusi dapat diakses oleh Admin dan pengguna yang telah diberi minimal satu izin (Menulis, Mengedit, atau Upload) oleh admin.'}
        </p>
        <p className="bdp-muted" style={{ fontSize: '0.875rem' }}>
          Masuk sebagai <strong>{user?.email}</strong>. Silakan hubungi admin utama untuk mengaktifkan izin akun Anda di menu Data User.
        </p>
        <Link to="/" className="bdp-btn-secondary">Kembali ke Beranda</Link>
      </div>
    );
  }

  return (
    <div className="bdp-com-page">
      <div className={`bdp-com-container ${wide ? 'is-wide' : ''}`}>
        <header className="bdp-com-page-head">
          <div>
            <p className="bdp-com-eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            {subtitle ? <p className="bdp-com-subtitle">{subtitle}</p> : null}
          </div>
          {actions && !gate ? <div className="bdp-com-page-actions">{actions}</div> : null}
        </header>
        {gate || children}
      </div>
    </div>
  );
}

/**
 * Input URL media + unggah file. Untuk admin memakai /api/admin/upload (kecuali forceUserUpload),
 * untuk user login memakai /api/upload (profil: semua user aktif; konten: butuh izin Upload).
 */
export function MediaUploadInput({
  value,
  onChange,
  context = 'content',
  accept = 'image/*',
  label,
  hint,
  placeholder = 'https://... atau unggah file',
  requireUploadPermission = false,
  disabled = false,
}) {
  const { isAdmin, canUpload } = usePortal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const isVideoAccept = String(accept).includes('video/');
  const maxBytes = isVideoAccept && String(accept).includes('image/') === false
    ? 9 * 1024 * 1024
    : 4 * 1024 * 1024;
  const canUploadHere = context === 'profile' || isAdmin || (!requireUploadPermission || canUpload);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const limit = file.type.startsWith('video/') ? 9 * 1024 * 1024 : maxBytes;
      const dataUrl = await fileToDataUrl(file, limit);
      const res = isAdmin && context !== 'profile' && !requireUploadPermission
        ? await api.uploadMedia(dataUrl)
        : await api.uploadUserMedia(dataUrl, context);
      onChange(res.url);
    } catch (err) {
      setError(err.message || 'Gagal mengunggah file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bdp-com-field">
      {label ? <label className="bdp-com-label">{label}</label> : null}
      <div className="bdp-com-media-row">
        <input
          type="text"
          inputMode="url"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={label || placeholder}
          disabled={disabled}
        />
        <input ref={fileRef} type="file" accept={accept} onChange={handleFile} hidden />
        <button
          type="button"
          className="bdp-btn-secondary"
          onClick={() => fileRef.current?.click()}
          disabled={disabled || busy || !canUploadHere}
          title={!canUploadHere ? 'Memerlukan izin Upload dari admin' : 'Unggah dari perangkat'}
        >
          {busy ? 'Mengunggah…' : canUploadHere ? 'Unggah File' : 'Butuh Izin Upload'}
        </button>
      </div>
      {hint ? <p className="bdp-field-hint">{hint}</p> : null}
      {error ? <p className="bdp-field-error" role="alert">{error}</p> : null}
    </div>
  );
}

export function Notice({ notice, onDismiss }) {
  if (!notice) return null;
  return (
    <div className={`bdp-admin-banner is-${notice.type || 'info'}`} role={notice.type === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      {onDismiss ? (
        <button type="button" className="bdp-com-notice-close" onClick={onDismiss} aria-label="Tutup notifikasi">×</button>
      ) : null}
    </div>
  );
}

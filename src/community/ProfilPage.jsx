import { useState, useEffect, useMemo } from '../reactHooks.js';
import { usePortal } from '../store.jsx';
import { api } from '../api.js';
import { Link, useLocation } from '../router.js';
import { CommunityShell, Avatar, MediaUploadInput, Notice } from './ui.jsx';

const EMPTY_EDIT = {
  name: '',
  avatar: '',
  bannerUrl: '',
  headline: '',
  occupation: '',
  bio: '',
  links: [],
};

function profileToForm(p) {
  return {
    name: p?.name || '',
    avatar: p?.avatar || '',
    bannerUrl: p?.bannerUrl || '',
    headline: p?.headline || '',
    occupation: p?.occupation || '',
    bio: p?.bio || '',
    links: Array.isArray(p?.links) ? p.links.map((l, idx) => ({ ...l, id: l.id || `link-${idx}` })) : [],
  };
}

function safeExternalUrl(url) {
  return /^https?:\/\/[^\s]+$/i.test(String(url || '').trim());
}

function LinkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function ProfileCardPreview({ profile, roleLabel, isAdminRole = false, isSelf, onEdit, editing }) {
  const bannerStyle = profile.bannerUrl ? { backgroundImage: `url("${profile.bannerUrl.replace(/["\\\n\r]/g, '')}")` } : undefined;
  return (
    <section className="bdp-profile-card" aria-label="Pratinjau profil">
      <div className={`bdp-profile-banner ${profile.bannerUrl ? 'has-image' : ''}`} style={bannerStyle}>
        {!profile.bannerUrl ? <span className="bdp-profile-banner-pattern" aria-hidden="true" /> : null}
        {isSelf && !editing ? (
          <button type="button" className="bdp-btn-secondary bdp-profile-edit-float" onClick={onEdit}>
            ✏️ Edit Profil
          </button>
        ) : null}
      </div>
      <div className="bdp-profile-card-body">
        <div className="bdp-profile-avatar-wrap">
          <Avatar src={profile.avatar} name={profile.name} size={112} className="bdp-profile-avatar-lg" />
        </div>
        <div className="bdp-profile-headline-row">
          <div>
            <div className="bdp-profile-name-row">
              <h2>{profile.name || 'Tanpa Nama'}</h2>
              {roleLabel ? <span className={`bdp-role-pill ${isAdminRole ? 'is-admin' : 'is-user'}`}>{roleLabel}</span> : null}
            </div>
            {profile.headline ? <p className="bdp-profile-headline">{profile.headline}</p> : null}
            {profile.occupation ? (
              <p className="bdp-profile-occupation">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                </svg>
                {profile.occupation}
              </p>
            ) : null}
          </div>
        </div>
        {profile.bio ? (
          <div className="bdp-profile-bio">
            <h3>Bio Data</h3>
            <p>{profile.bio}</p>
          </div>
        ) : null}
        <div className="bdp-profile-links-block">
          <h3>Tautan Tambahan</h3>
          {profile.links?.length ? (
            <div className="bdp-profile-links">
              {profile.links.filter((l) => safeExternalUrl(l.url)).map((l) => (
                <a key={l.id || l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="bdp-profile-link-chip">
                  <LinkIcon />
                  <span>{l.label}</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M7 17 17 7M7 7h10v10" />
                  </svg>
                </a>
              ))}
            </div>
          ) : (
            <p className="bdp-muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              {isSelf ? 'Belum ada tautan tambahan. Tambahkan Instagram, LinkedIn, portofolio, atau tautan lainnya lewat Edit Profil.' : 'Belum ada tautan yang dibagikan.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function ProfilPage() {
  const { pathname } = useLocation();
  const { user, authLoaded, isAdmin, permissions, refreshUser, openLogin } = usePortal();
  const targetId = useMemo(() => {
    const m = pathname.match(/^\/profil\/([^/]+)$/);
    return m ? decodeURIComponent(m[1]) : '';
  }, [pathname]);
  const isSelfMode = !targetId || targetId === user?.id;

  const [viewProfile, setViewProfile] = useState(null);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [publicError, setPublicError] = useState('');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_EDIT);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  // Inisialisasi form dari sesi user sendiri.
  useEffect(() => {
    if (!isSelfMode || !user) return;
    const base = {
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      ...(user.profile || {}),
    };
    setViewProfile(base);
    setForm(profileToForm(base));
    setLoadingPublic(false);
  }, [isSelfMode, user]);

  // Muat profil publik anggota lain.
  useEffect(() => {
    if (!authLoaded || isSelfMode || !targetId) return undefined;
    let active = true;
    setLoadingPublic(true);
    setPublicError('');
    api.getProfile(targetId)
      .then((res) => { if (active) setViewProfile(res.profile); })
      .catch((err) => { if (active) setPublicError(err.message); })
      .finally(() => { if (active) setLoadingPublic(false); });
    return () => { active = false; };
  }, [authLoaded, isSelfMode, targetId]);

  if (!isSelfMode) {
    return (
      <CommunityShell title="Profil Anggota" subtitle="Kenali perjalanan, pekerjaan, dan tautan anggota komunitas BDP 2023–2026.">
        {loadingPublic ? (
          <p className="bdp-muted">Memuat profil anggota…</p>
        ) : publicError ? (
          <div className="bdp-com-gate">
            <h2>Profil tidak ditemukan</h2>
            <p>{publicError}</p>
            <Link to="/sorotan" className="bdp-btn-secondary">← Lihat Sorotan</Link>
          </div>
        ) : viewProfile ? (
          <>
            {user ? (
              <Link to="/profil" className="bdp-com-back-link" style={{ display: 'inline-block', marginBottom: '1rem' }}>
                ← Profil Saya
              </Link>
            ) : (
              <button type="button" className="bdp-btn-secondary" style={{ marginBottom: '1rem' }} onClick={openLogin}>
                Masuk untuk mengatur profil Anda
              </button>
            )}
            <ProfileCardPreview
              profile={viewProfile}
              roleLabel="Anggota BDP"
              isSelf={false}
            />
          </>
        ) : null}
      </CommunityShell>
    );
  }

  const setField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));
  const addLink = () => {
    if (form.links.length >= 12) return;
    setForm((prev) => ({
      ...prev,
      links: [...prev.links, { id: `new-${Date.now()}-${prev.links.length}`, label: '', url: '' }],
    }));
  };
  const updateLink = (id, key, val) => {
    setForm((prev) => ({ ...prev, links: prev.links.map((l) => (l.id === id ? { ...l, [key]: val } : l)) }));
  };
  const removeLink = (id) => setForm((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== id) }));

  const handleSave = async (e) => {
    e.preventDefault();
    setNotice(null);
    if (!form.name.trim()) {
      setNotice({ type: 'error', text: 'Nama tidak boleh kosong.' });
      return;
    }
    setSaving(true);
    try {
      const cleanedLinks = form.links
        .filter((l) => l.label.trim() || l.url.trim())
        .map((l) => ({ id: l.id, label: l.label.trim(), url: l.url.trim() }));
      const res = await api.saveProfile({ ...form, links: cleanedLinks });
      setViewProfile(res.profile);
      setForm(profileToForm(res.profile));
      await refreshUser();
      setEditing(false);
      setNotice({ type: 'success', text: 'Profil berhasil disimpan! Nama & foto Anda di seluruh portal telah diperbarui.' });
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const permBadges = [
    isAdmin ? 'Admin Penuh' : null,
    !isAdmin && permissions.canWrite ? 'Izin Menulis' : null,
    !isAdmin && permissions.canEdit ? 'Izin Mengedit' : null,
    !isAdmin && permissions.canUpload ? 'Izin Upload' : null,
  ].filter(Boolean);

  return (
    <CommunityShell
      title="Profil Saya"
      subtitle="Atur banner, foto profil, bio data, pekerjaan, dan tautan tambahan Anda. Perubahan tampil di Room Chat, Sorotan, dan Artikel."
      requireAuth
      actions={
        !editing && viewProfile ? (
          <button type="button" className="bdp-btn-primary" onClick={() => { setEditing(true); setNotice(null); }}>
            ✏️ Edit Profil
          </button>
        ) : null
      }
    >
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
      {viewProfile && !editing ? (
        <>
          <ProfileCardPreview
            profile={viewProfile}
            roleLabel={isAdmin ? 'Admin' : 'User'}
            isAdminRole={isAdmin}
            isSelf
            editing={editing}
            onEdit={() => setEditing(true)}
          />
          <section className="bdp-com-panel" style={{ marginTop: '1.25rem' }} aria-label="Informasi akun dan izin">
            <h2 className="bdp-com-panel-title">Akun &amp; Izin Akses</h2>
            <div className="bdp-profile-account-grid">
              <div>
                <span>Email Akun Google</span>
                <strong>{user?.email}</strong>
              </div>
              <div>
                <span>Izin Aktif dari Admin</span>
                <div className="bdp-perm-badge-row">
                  {permBadges.length ? permBadges.map((b) => <span key={b} className="bdp-perm-badge is-on">{b}</span>) : (
                    <span className="bdp-muted" style={{ fontSize: '0.875rem' }}>Belum ada izin khusus — Anda tetap dapat mengatur profil &amp; membuat/bergabung ke Room Chat.</span>
                  )}
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}

      {editing ? (
        <form className="bdp-com-panel bdp-profile-form" onSubmit={handleSave}>
          <div className="bdp-com-panel-head">
            <h2 className="bdp-com-panel-title">Edit Profil</h2>
            <button type="button" className="bdp-btn-ghost" onClick={() => { setForm(profileToForm(viewProfile)); setEditing(false); }} disabled={saving}>
              Batal
            </button>
          </div>

          <div className="bdp-profile-edit-media">
            <div className="bdp-profile-edit-banner" style={form.bannerUrl ? { backgroundImage: `url("${form.bannerUrl.replace(/["\\\n\r]/g, '')}")` } : undefined}>
              <Avatar src={form.avatar} name={form.name} size={88} className="bdp-profile-avatar-lg" />
            </div>
            <MediaUploadInput
              label="Foto Banner"
              context="profile"
              accept="image/*"
              value={form.bannerUrl}
              onChange={(v) => setField('bannerUrl', v)}
              hint="Rekomendasi gambar lanskap (mis. 1500×500 px), maksimal 4 MB. Semua user login dapat mengganti banner & foto profilnya."
            />
            <MediaUploadInput
              label="Foto Profil"
              context="profile"
              accept="image/*"
              value={form.avatar}
              onChange={(v) => setField('avatar', v)}
              hint="Gambar persegi (mis. 400×400 px), maksimal 4 MB."
            />
          </div>

          <div className="bdp-field-grid-2">
            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="profil-nama">Nama Lengkap / Nama Tampilan *</label>
              <input id="profil-nama" type="text" value={form.name} maxLength={120} onChange={(e) => setField('name', e.target.value)} required />
            </div>
            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="profil-status">Status / Headline Singkat</label>
              <input id="profil-status" type="text" value={form.headline} maxLength={160} placeholder="Contoh: Alumni BDP 2026 · Digital Marketer" onChange={(e) => setField('headline', e.target.value)} />
            </div>
          </div>

          <div className="bdp-com-field">
            <label className="bdp-com-label" htmlFor="profil-pekerjaan">Pekerjaan / Kesibukan Saat Ini</label>
            <input id="profil-pekerjaan" type="text" value={form.occupation} maxLength={120} placeholder="Contoh: Admin E-Commerce di PT Toserba Yogya / Mahasiswa / Wirausaha" onChange={(e) => setField('occupation', e.target.value)} />
          </div>

          <div className="bdp-com-field">
            <label className="bdp-com-label" htmlFor="profil-bio">Bio Data</label>
            <textarea id="profil-bio" rows={4} value={form.bio} maxLength={2000} placeholder="Ceritakan sedikit tentang dirimu, minat, pengalaman PKL/kerja, atau pesan untuk teman-teman BDP…" onChange={(e) => setField('bio', e.target.value)} />
            <p className="bdp-field-hint">{form.bio.length}/2000 karakter</p>
          </div>

          <div className="bdp-com-field">
            <div className="bdp-profile-links-head">
              <div>
                <span className="bdp-com-label">Daftar Tautan Tambahan</span>
                <p className="bdp-field-hint" style={{ margin: '0.15rem 0 0' }}>Tambahkan URL media sosial, portofolio, toko online, dsb. (maksimal 12 tautan, diawali https://).</p>
              </div>
              <button type="button" className="bdp-btn-secondary" onClick={addLink} disabled={form.links.length >= 12}>
                + Tambah URL
              </button>
            </div>
            {form.links.length ? (
              <div className="bdp-profile-link-editor">
                {form.links.map((link, idx) => (
                  <div key={link.id} className="bdp-profile-link-row">
                    <span className="bdp-profile-link-num">{idx + 1}</span>
                    <input
                      type="text"
                      value={link.label}
                      maxLength={80}
                      placeholder="Label (mis. Instagram)"
                      aria-label={`Label tautan ${idx + 1}`}
                      onChange={(e) => updateLink(link.id, 'label', e.target.value)}
                    />
                    <input
                      type="url"
                      value={link.url}
                      maxLength={500}
                      placeholder="https://instagram.com/username"
                      aria-label={`URL tautan ${idx + 1}`}
                      onChange={(e) => updateLink(link.id, 'url', e.target.value)}
                    />
                    <button type="button" className="bdp-com-icon-btn is-danger" onClick={() => removeLink(link.id)} aria-label={`Hapus tautan ${idx + 1}`}>
                      🗑
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="bdp-com-empty-inline">Belum ada tautan. Klik <strong>+ Tambah URL</strong> untuk menambahkan.</p>
            )}
          </div>

          <div className="bdp-com-form-actions">
            <button type="submit" className="bdp-btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan Perubahan Profil'}
            </button>
            <button type="button" className="bdp-btn-secondary" disabled={saving} onClick={() => { setForm(profileToForm(viewProfile)); setEditing(false); }}>
              Batal
            </button>
          </div>
        </form>
      ) : null}
    </CommunityShell>
  );
}

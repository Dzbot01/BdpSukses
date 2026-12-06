/* global Oo */
import { useState, useEffect, useMemo } from '../reactHooks.js';
import { AdminLayout } from './AdminLayout.jsx';
import { MediaUrlField } from './MediaUrlField.jsx';
import { api } from '../api.js';
import { usePortal } from '../store.jsx';
import { DEFAULT_SITE_CONFIG } from '../defaults.js';
import { getAssetUrl } from '../mediaInterceptor.js';

const Link = Oo;

const PAGE_FILTERS = [
  { id: 'all', label: 'Semua Halaman' },
  { id: 'global', label: 'Global (Header, Popup, Favicon)' },
  { id: 'home', label: 'Home (/)' },
  { id: 'members', label: 'Members (/members)' },
  { id: 'guru-produktif', label: 'Guru Produktif (/guru-produktif)' },
  { id: 'history-walas', label: 'History Walas (/history-walas)' },
  { id: 'memo', label: 'Memo (/memo)' },
  { id: 'ujikom-2026', label: 'Ujikom 2026 (/ujikom-2026)' },
  { id: 'tanya-ai', label: 'Tanya AI (/tanya-ai)' },
  { id: 'artikel', label: 'Artikel (/artikel)' },
];

const PAGE_ROUTE = {
  global: '/',
  home: '/',
  members: '/members',
  'guru-produktif': '/guru-produktif',
  'history-walas': '/history-walas',
  memo: '/memo',
  'ujikom-2026': '/ujikom-2026',
  'tanya-ai': '/tanya-ai',
  artikel: '/artikel',
};

function AssetPreview({ item, url }) {
  if (item.kind === 'video') {
    return <video src={url} muted playsInline preload="metadata" aria-label={item.title} />;
  }
  return <img src={url || item.defaultUrl} alt={item.alt || item.title} loading="lazy" onError={(e) => { e.currentTarget.style.opacity = '0.25'; }} />;
}

export function PengaturanPage() {
  const { isAdmin, config, applyConfig, refreshConfig } = usePortal();
  const [section, setSection] = useState('images');

  return (
    <AdminLayout
      title="Pengaturan"
      subtitle="Kelola seluruh gambar tiap halaman, musik latar, dan tampilan serta perilaku modal Tanya AI."
    >
      <div className="bdp-subtabs" role="tablist" aria-label="Bagian pengaturan">
        <button type="button" role="tab" aria-selected={section === 'images'} className={section === 'images' ? 'is-active' : ''} onClick={() => setSection('images')}>
          Gambar &amp; Media Halaman
        </button>
        <button type="button" role="tab" aria-selected={section === 'music'} className={section === 'music' ? 'is-active' : ''} onClick={() => setSection('music')}>
          Musik Latar
        </button>
        <button type="button" role="tab" aria-selected={section === 'ai'} className={section === 'ai' ? 'is-active' : ''} onClick={() => setSection('ai')}>
          Kustomisasi Modal AI
        </button>
      </div>

      {!isAdmin ? null : section === 'images' ? (
        <ImagesSettings config={config} applyConfig={applyConfig} refreshConfig={refreshConfig} />
      ) : section === 'music' ? (
        <MusicSettings config={config} applyConfig={applyConfig} refreshConfig={refreshConfig} />
      ) : (
        <AiSettings config={config} applyConfig={applyConfig} refreshConfig={refreshConfig} />
      )}
    </AdminLayout>
  );
}

// ============================================================================
// 1. GAMBAR & MEDIA TIAP HALAMAN
// ============================================================================
function ImagesSettings({ config, applyConfig, refreshConfig }) {
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [pageFilter, setPageFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.getCatalog()
      .then((res) => { if (active) setItems(res.items || []); })
      .catch((err) => { if (active) setNotice({ type: 'error', text: err.message }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const getDraftUrl = (item) => drafts[item.slotKey]?.url ?? (config.assets[item.slotKey]?.url || item.defaultUrl);
  const dirtyItems = useMemo(() => items.filter((item) => {
    const d = drafts[item.slotKey];
    if (!d) return false;
    const currentEffective = config.assets[item.slotKey]?.url || item.defaultUrl;
    return d.url !== currentEffective;
  }), [items, drafts, config.assets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (pageFilter !== 'all' && item.page !== pageFilter) return false;
      if (onlyChanged && getDraftUrl(item) === item.defaultUrl) return false;
      if (!q) return true;
      return [item.title, item.section, item.pageLabel, item.slotKey, item.alt].join(' ').toLowerCase().includes(q);
    });
  }, [items, pageFilter, onlyChanged, search, drafts, config.assets]);

  const countByPage = useMemo(() => {
    const map = { all: items.length };
    items.forEach((i) => { map[i.page] = (map[i.page] || 0) + 1; });
    return map;
  }, [items]);

  const setUrl = (slotKey, url) => setDrafts((prev) => ({ ...prev, [slotKey]: { ...(prev[slotKey] || {}), url } }));

  const saveChanges = async (targetItems = dirtyItems) => {
    if (!targetItems.length) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload = targetItems.map((item) => ({ slotKey: item.slotKey, url: getDraftUrl(item).trim() }));
      await api.saveAssets(payload);
      const nextOverrides = { ...config.assets };
      for (const p of payload) {
        const def = items.find((i) => i.slotKey === p.slotKey);
        if (!p.url || p.url === def?.defaultUrl) delete nextOverrides[p.slotKey];
        else nextOverrides[p.slotKey] = { url: p.url };
      }
      applyConfig({ assets: nextOverrides });
      setDrafts((prev) => {
        const next = { ...prev };
        for (const p of payload) delete next[p.slotKey];
        return next;
      });
      await refreshConfig();
      setNotice({ type: 'success', text: `${payload.length} gambar/media berhasil disimpan & langsung diterapkan ke situs.` });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Pengaturan gambar dan media">
      <div className="bdp-panel-head">
        <div>
          <h2>Katalog Gambar &amp; Letaknya</h2>
          <p>
            Terdapat <strong>{items.length}</strong> slot gambar/media di seluruh halaman. Setiap baris mencatat{' '}
            <strong>judul gambar</strong>, <strong>halaman</strong>, dan <strong>letak bagian</strong> tempat gambar tampil.
          </p>
        </div>
        <div className="bdp-panel-head-actions">
          <button type="button" className="bdp-btn-primary" disabled={saving || dirtyItems.length === 0} onClick={() => saveChanges()}>
            {saving ? 'Menyimpan…' : `Simpan Perubahan${dirtyItems.length ? ` (${dirtyItems.length})` : ''}`}
          </button>
        </div>
      </div>

      {notice ? <div className={`bdp-admin-banner is-${notice.type}`} role="status">{notice.text}</div> : null}

      <div className="bdp-page-chips" role="group" aria-label="Filter halaman">
        {PAGE_FILTERS.map((pf) => (
          <button
            key={pf.id}
            type="button"
            className={pageFilter === pf.id ? 'is-active' : ''}
            onClick={() => setPageFilter(pf.id)}
            aria-pressed={pageFilter === pf.id}
          >
            {pf.label}
            <span>{countByPage[pf.id] || 0}</span>
          </button>
        ))}
      </div>

      <div className="bdp-filter-bar">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari judul gambar, nama anggota, atau letak bagian…"
          aria-label="Cari gambar atau letak"
        />
        <label className="bdp-checkbox-label">
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
          Hanya yang sudah diganti
        </label>
      </div>

      {loading ? (
        <p className="bdp-muted">Memuat katalog gambar…</p>
      ) : filtered.length === 0 ? (
        <p className="bdp-muted">Tidak ada gambar yang cocok dengan filter.</p>
      ) : (
        <div className="bdp-asset-list">
          {filtered.map((item) => {
            const currentUrl = getDraftUrl(item);
            const changed = Boolean(currentUrl && currentUrl !== item.defaultUrl);
            return (
              <article key={item.slotKey} className={`bdp-asset-row ${changed ? 'is-changed' : ''}`}>
                <div className={`bdp-asset-preview is-${item.kind}`}>
                  <AssetPreview item={item} url={currentUrl} />
                </div>
                <div className="bdp-asset-info">
                  <div className="bdp-asset-title-row">
                    <h3>{item.title}</h3>
                    {changed ? <span className="bdp-badge-changed">Diganti</span> : null}
                  </div>
                  <p className="bdp-asset-location">
                    <Link to={PAGE_ROUTE[item.page] || '/'} target="_blank" rel="noreferrer">{item.pageLabel}</Link>
                    <span aria-hidden="true"> · </span>
                    <span>{item.section}</span>
                  </p>
                  <MediaUrlField
                    compact
                    value={currentUrl}
                    onChange={(url) => setUrl(item.slotKey, url)}
                    accept={item.kind === 'video' ? 'video/*' : 'image/*'}
                    isOverridden={changed}
                    onReset={() => {
                      setUrl(item.slotKey, item.defaultUrl);
                    }}
                  />
                  {changed ? (
                    <button
                      type="button"
                      className="bdp-inline-save"
                      disabled={saving}
                      onClick={() => saveChanges([item])}
                    >
                      Simpan gambar ini
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 2. MUSIK LATAR
// ============================================================================
function MusicSettings({ config, applyConfig, refreshConfig }) {
  const [title, setTitle] = useState(config.music?.title || DEFAULT_SITE_CONFIG.music.title);
  const [url, setUrl] = useState(config.music?.url || DEFAULT_SITE_CONFIG.music.url);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    setTitle(config.music?.title || DEFAULT_SITE_CONFIG.music.title);
    setUrl(config.music?.url || DEFAULT_SITE_CONFIG.music.url);
  }, [config.music]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const music = { title: title.trim() || 'Lagu Latar', url: url.trim() };
      await api.saveSettings({ music });
      applyConfig({ music });
      await refreshConfig();
      setNotice({ type: 'success', text: 'Lagu latar berhasil diperbarui dan langsung diterapkan ke pemutar musik di header.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bdp-settings-grid">
      <form className="bdp-panel" onSubmit={save}>
        <h2>Lagu Latar Situs</h2>
        <p className="bdp-panel-desc">
          Mengganti musik latar yang diputar dari tombol speaker di pojok kanan header. Anda dapat menempelkan tautan
          MP3 eksternal (https) atau mengunggah file audio ke Supabase Storage.
        </p>
        {notice ? <div className={`bdp-admin-banner is-${notice.type}`} role="status">{notice.text}</div> : null}
        <label className="bdp-field">
          <span>Judul / Keterangan Lagu</span>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Backsound BDP 2023-2026" />
        </label>
        <MediaUrlField
          label="Sumber Audio (MP3)"
          value={url}
          onChange={setUrl}
          accept="audio/mpeg,audio/*"
          onReset={() => { setUrl(DEFAULT_SITE_CONFIG.music.url); setTitle(DEFAULT_SITE_CONFIG.music.title); }}
          isOverridden={url !== DEFAULT_SITE_CONFIG.music.url}
        />
        <div className="bdp-form-actions">
          <button
            type="button"
            className="bdp-btn-secondary"
            disabled={!url.trim()}
            onClick={() => setPreviewing((v) => !v)}
          >
            {previewing ? 'Sembunyikan Uji Dengar' : 'Uji Dengar'}
          </button>
          <button type="submit" className="bdp-btn-primary" disabled={saving || !url.trim()}>
            {saving ? 'Menyimpan…' : 'Simpan Lagu'}
          </button>
        </div>
      </form>

      <aside className="bdp-panel bdp-preview-panel">
        <h3>Pratinjau Pemutar</h3>
        <p className="bdp-muted">Lagu aktif saat ini: <strong>{config.music?.title}</strong></p>
        {previewing && url ? (
          <audio controls src={url} className="bdp-audio-preview">Browser tidak mendukung audio.</audio>
        ) : (
          <div className="bdp-music-card-preview">
            <span className="bdp-music-disc" aria-hidden="true">♫</span>
            <div>
              <strong>{title || 'Tanpa judul'}</strong>
              <p>Tombol play/pause berada di kanan atas header situs.</p>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

// ============================================================================
// 3. KUSTOMISASI MODAL AI
// ============================================================================
function AiSettings({ config, applyConfig, refreshConfig }) {
  const defaults = DEFAULT_SITE_CONFIG.ai_modal;
  const [form, setForm] = useState({ ...defaults, ...(config.ai_modal || {}) });
  const [newPrompt, setNewPrompt] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    setForm({ ...defaults, ...(config.ai_modal || {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.ai_modal]);

  const set = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));
  const quickPrompts = Array.isArray(form.quickPrompts) ? form.quickPrompts : [];

  const addPrompt = () => {
    const q = newPrompt.trim();
    if (!q) return;
    if (quickPrompts.length >= 10) return;
    set('quickPrompts', [...quickPrompts, q]);
    setNewPrompt('');
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const payload = { ...form, temperature: Number(form.temperature) };
      await api.saveSettings({ ai_modal: payload });
      applyConfig({ ai_modal: payload });
      await refreshConfig();
      setNotice({ type: 'success', text: 'Kustomisasi Tanya AI tersimpan & langsung aktif di halaman /tanya-ai.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      {notice ? <div className={`bdp-admin-banner is-${notice.type}`} role="status">{notice.text}</div> : null}
      <div className="bdp-settings-grid is-ai">
        <div className="bdp-panel">
          <div className="bdp-panel-head">
            <h2>Tampilan &amp; Identitas AI</h2>
            <Link to="/tanya-ai" target="_blank" className="bdp-btn-ghost">Buka /tanya-ai ↗</Link>
          </div>
          <div className="bdp-field-grid-2">
            <label className="bdp-field">
              <span>Judul Halaman</span>
              <input type="text" value={form.title || ''} onChange={(e) => set('title', e.target.value)} maxLength={80} />
            </label>
            <label className="bdp-field">
              <span>Nama Asisten</span>
              <input type="text" value={form.assistantName || ''} onChange={(e) => set('assistantName', e.target.value)} maxLength={80} />
            </label>
          </div>
          <label className="bdp-field">
            <span>Pesan Sapaan Awal</span>
            <textarea rows={3} value={form.greeting || ''} onChange={(e) => set('greeting', e.target.value)} maxLength={1500} />
          </label>
          <div className="bdp-field-grid-2">
            <label className="bdp-field">
              <span>Placeholder Kolom Pesan</span>
              <input type="text" value={form.placeholder || ''} onChange={(e) => set('placeholder', e.target.value)} maxLength={120} />
            </label>
            <label className="bdp-field">
              <span>Warna Aksen</span>
              <div className="bdp-color-input">
                <input type="color" value={form.accentColor || '#2563eb'} onChange={(e) => set('accentColor', e.target.value)} aria-label="Pilih warna aksen" />
                <input type="text" value={form.accentColor || ''} onChange={(e) => set('accentColor', e.target.value)} pattern="#[0-9a-fA-F]{6}" />
              </div>
            </label>
          </div>
          <MediaUrlField
            label="Avatar Asisten AI"
            value={form.avatarUrl || ''}
            onChange={(v) => set('avatarUrl', v)}
            onReset={() => set('avatarUrl', defaults.avatarUrl)}
            isOverridden={form.avatarUrl !== defaults.avatarUrl}
          />
        </div>

        <aside className="bdp-panel bdp-ai-live-preview" style={{ '--ai-accent': form.accentColor || '#2563eb' }}>
          <h3>Pratinjau Langsung</h3>
          <div className="bdp-ai-mini-shell">
            <div className="bdp-ai-mini-head">
              <img src={form.avatarUrl || defaults.avatarUrl} alt="" />
              <div>
                <strong>{form.assistantName || 'Asisten'}</strong>
                <small>● Online</small>
              </div>
            </div>
            <div className="bdp-ai-mini-body">
              <div className="bdp-ai-mini-bubble is-ai">{form.greeting || defaults.greeting}</div>
              <div className="bdp-ai-mini-bubble is-user" style={{ background: form.accentColor || '#2563eb' }}>
                Siapa saja guru produktif BDP?
              </div>
            </div>
            <div className="bdp-ai-mini-input">{form.placeholder || 'Tulis pesan...'}</div>
          </div>
        </aside>
      </div>

      <div className="bdp-panel" style={{ marginTop: '1.5rem' }}>
        <h2>Perilaku, Persona &amp; Saran Pertanyaan</h2>
        <p className="bdp-panel-desc">
          Pengetahuan dasar komunitas BDP (44 anggota, guru, PKL, kantin) selalu disertakan. Teks di bawah ini
          ditambahkan sebagai instruksi &amp; persona khusus dari admin.
        </p>
        <label className="bdp-field">
          <span>Instruksi / System Prompt Tambahan</span>
          <textarea
            rows={6}
            value={form.systemPrompt || ''}
            onChange={(e) => set('systemPrompt', e.target.value)}
            placeholder="Contoh: Panggil pengguna dengan sebutan 'Sobat BDP'. Fokus membantu tips PKL, ritel, dan persiapan Ujikom. Akhiri jawaban dengan semangat #BDPSukses."
            maxLength={12000}
          />
        </label>
        <div className="bdp-field-grid-2">
          <label className="bdp-field">
            <span>Endpoint API AI</span>
            <input type="url" value={form.endpoint || ''} onChange={(e) => set('endpoint', e.target.value)} />
          </label>
          <label className="bdp-field">
            <span>Kreativitas (Temperature): <strong>{Number(form.temperature ?? 0.7).toFixed(1)}</strong></span>
            <input
              type="range"
              min="0"
              max="1.5"
              step="0.1"
              value={form.temperature ?? 0.7}
              onChange={(e) => set('temperature', Number(e.target.value))}
            />
            <small className="bdp-field-hint">0.0 = konsisten &amp; faktual · 1.0+ = lebih kreatif</small>
          </label>
        </div>

        <div className="bdp-field">
          <span>Saran Pertanyaan Cepat (maks. 10)</span>
          <div className="bdp-quick-add">
            <input
              type="text"
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPrompt(); } }}
              placeholder="Tulis pertanyaan lalu tekan Tambah…"
            />
            <button type="button" className="bdp-btn-secondary" onClick={addPrompt} disabled={!newPrompt.trim() || quickPrompts.length >= 10}>
              + Tambah
            </button>
          </div>
          {quickPrompts.length ? (
            <ul className="bdp-quick-list">
              {quickPrompts.map((q, idx) => (
                <li key={`${q}-${idx}`}>
                  <span>{q}</span>
                  <button type="button" aria-label={`Hapus ${q}`} onClick={() => set('quickPrompts', quickPrompts.filter((_, i) => i !== idx))}>✕</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bdp-field-hint">Belum ada saran pertanyaan — kolom saran akan disembunyikan.</p>
          )}
        </div>

        <div className="bdp-form-actions">
          <button type="button" className="bdp-btn-ghost" onClick={() => setForm({ ...defaults })}>Kembalikan ke Bawaan</button>
          <button type="submit" className="bdp-btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan Kustomisasi AI'}
          </button>
        </div>
      </div>
    </form>
  );
}

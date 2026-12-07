/* global Oo, Ca */
import { useState, useEffect, useMemo, useCallback } from '../reactHooks.js';
import { AdminLayout } from './AdminLayout.jsx';
import { MediaUrlField } from './MediaUrlField.jsx';
import { EditorWord } from './EditorWord.jsx';
import { api } from '../api.js';
import { usePortal } from '../store.jsx';
import { sanitizeAndExtract, htmlToExcerpt, slugifyHeading } from '../sanitizeHtml.js';
import { ArticleProse, ArticleImage } from '../artikel/ArtikelApp.jsx';
import { invalidateArticlesCache } from '../artikel/useArticles.js';
import { ARTIKEL_LIST } from '../artikel/articles.js';

const Link = Oo;
const useLocation = Ca;

const DEFAULT_CATEGORIES = ['Dunia Ritel', 'PKL & Kurikulum SMK', 'Tips & Karier', 'Umum'];
const DRAFT_KEY = 'bdp_article_draft_v1';

const EMPTY_FORM = {
  title: '',
  shortTitle: '',
  slug: '',
  category: 'Dunia Ritel',
  tags: [],
  author: '',
  excerpt: '',
  image: '',
  imageAlt: '',
  imageCredit: '',
  status: 'published',
  featured: false,
  contentHtml: '<p><br></p>',
};

function loadLocalDraft() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function formatDbDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function ArticleEditorPage() {
  const { pathname } = useLocation();
  const { isAdmin, user, canWrite, canEdit } = usePortal();
  const editSlug = useMemo(() => {
    const m = pathname.match(/^\/admin\/buat-artikel\/([^/]+)$/);
    return m ? decodeURIComponent(m[1]) : '';
  }, [pathname]);

  const [tab, setTab] = useState(editSlug ? 'write' : 'write');
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, author: user?.name || 'Admin BDP' }));
  const [editingId, setEditingId] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [savedSlug, setSavedSlug] = useState('');
  const [localDraftAvailable, setLocalDraftAvailable] = useState(() => Boolean(loadLocalDraft()));
  const [dirty, setDirty] = useState(false);

  // Muat artikel untuk mode edit.
  useEffect(() => {
    if ((!isAdmin && !canWrite && !canEdit) || !editSlug) return;
    let active = true;
    setNotice(null);
    api.getArticle(editSlug)
      .then((res) => {
        if (!active) return;
        const item = res.item;
        if (!item) {
          setNotice({ type: 'error', text: 'Artikel tidak ditemukan di database.' });
          return;
        }
        if (item.contentFormat === 'blocks' && item.blocks?.length) {
          setNotice({
            type: 'info',
            text: 'Artikel bawaan menggunakan blok terstruktur. Menyimpan salinannya akan mengonversinya menjadi format editor HTML.',
          });
          const html = blocksToEditableHtml(item.blocks);
          setForm({
            title: item.title,
            shortTitle: item.shortTitle || '',
            slug: item.slug,
            category: item.category || 'Umum',
            tags: item.tags || [],
            author: item.author || 'Admin BDP',
            excerpt: item.excerpt || '',
            image: item.image || '',
            imageAlt: item.imageAlt || '',
            imageCredit: item.imageCredit || '',
            status: item.status || 'published',
            featured: Boolean(item.featured),
            contentHtml: html,
          });
        } else {
          setForm({
            title: item.title || '',
            shortTitle: item.shortTitle || '',
            slug: item.slug || '',
            category: item.category || 'Umum',
            tags: item.tags || [],
            author: item.author || user?.name || 'Admin BDP',
            excerpt: item.excerpt || '',
            image: item.image || '',
            imageAlt: item.imageAlt || '',
            imageCredit: item.imageCredit || '',
            status: item.status || 'published',
            featured: Boolean(item.featured),
            contentHtml: item.contentHtml || '<p><br></p>',
          });
        }
        setEditingId(item.id || null);
        setSlugTouched(true);
        setTab('write');
        setDirty(false);
      })
      .catch((err) => { if (active) setNotice({ type: 'error', text: err.message }); });
    return () => { active = false; };
  }, [editSlug, isAdmin, user?.name]);

  // Simpan draf lokal otomatis saat menulis artikel baru.
  useEffect(() => {
    if (!isAdmin || editingId || !dirty) return undefined;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...form, savedAt: Date.now() }));
        setLocalDraftAvailable(true);
      } catch { /* penyimpanan penuh / tidak tersedia */ }
    }, 1200);
    return () => clearTimeout(t);
  }, [form, dirty, editingId, isAdmin]);

  const set = useCallback((key, val) => {
    setDirty(true);
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'title' && !slugTouched && !editingId) {
        next.slug = slugifyHeading(val);
      }
      return next;
    });
  }, [slugTouched, editingId]);

  const handleEditorChange = useCallback((html) => {
    setDirty(true);
    setForm((prev) => ({ ...prev, contentHtml: html }));
  }, []);

  const addTag = () => {
    const t = tagInput.trim();
    if (!t) return;
    if (!form.tags.some((x) => x.toLowerCase() === t.toLowerCase()) && form.tags.length < 12) {
      set('tags', [...form.tags, t]);
    }
    setTagInput('');
  };

  const resetForm = () => {
    setForm({ ...EMPTY_FORM, author: user?.name || 'Admin BDP' });
    setEditingId(null);
    setSlugTouched(false);
    setDirty(false);
    setSavedSlug('');
    setNotice(null);
  };

  const restoreLocalDraft = () => {
    const d = loadLocalDraft();
    if (!d) return;
    const { savedAt, ...rest } = d;
    setForm({ ...EMPTY_FORM, ...rest });
    setSlugTouched(Boolean(rest.slug));
    setDirty(true);
    setLocalDraftAvailable(false);
    setNotice({ type: 'info', text: 'Draf lokal dipulihkan.' });
  };

  const discardLocalDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* abaikan */ }
    setLocalDraftAvailable(false);
  };

  const handleSave = async (targetStatus) => {
    if (!editingId && !isAdmin && !canWrite) {
      setNotice({ type: 'error', text: 'Membuat artikel baru memerlukan izin menulis dari admin.' });
      return;
    }
    if (!form.title.trim()) {
      setNotice({ type: 'error', text: 'Judul artikel wajib diisi.' });
      return;
    }
    const { html, text, headings } = sanitizeAndExtract(form.contentHtml || '');
    if (!text.trim()) {
      setNotice({ type: 'error', text: 'Isi artikel tidak boleh kosong.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        title: form.title.trim(),
        shortTitle: (form.shortTitle || form.title).trim(),
        slug: (form.slug || slugifyHeading(form.title)).trim(),
        category: form.category || 'Umum',
        tags: form.tags,
        author: form.author || user?.name || 'Admin BDP',
        excerpt: form.excerpt.trim() || htmlToExcerpt(html, 220),
        image: form.image.trim(),
        imageAlt: form.imageAlt.trim() || form.title.trim(),
        imageCredit: form.imageCredit.trim(),
        status: targetStatus || form.status,
        featured: Boolean(form.featured),
        contentFormat: 'html',
        contentHtml: html,
        readMinutes: Math.max(1, Math.ceil(text.split(/\s+/).filter(Boolean).length / 200)),
      };
      const res = editingId
        ? await api.updateArticle(editingId, payload)
        : await api.createArticle(payload);
      invalidateArticlesCache();
      setEditingId(res.item.id);
      setForm((prev) => ({ ...prev, ...payload, slug: res.item.slug }));
      setSavedSlug(res.item.slug);
      setSlugTouched(true);
      setDirty(false);
      discardLocalDraft();
      setNotice({
        type: 'success',
        text: `Artikel berhasil ${payload.status === 'draft' ? 'disimpan sebagai draf' : 'diterbitkan'} (${headings.length} bagian Daftar Isi).`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const previewArticle = useMemo(() => ({
    title: form.title || 'Judul Artikel Anda',
    shortTitle: form.shortTitle || form.title || 'Judul Artikel',
    excerpt: form.excerpt || htmlToExcerpt(form.contentHtml),
    category: form.category,
    author: form.author || 'Admin BDP',
    readMinutes: Math.max(1, Math.ceil((htmlToExcerpt(form.contentHtml, 1000000).split(/\s+/).filter(Boolean).length) / 200)),
    date: '2026-12-06',
    dateLabel: 'Pratinjau',
    image: form.image,
    imageAlt: form.imageAlt || form.title,
    imageCredit: form.imageCredit,
    contentFormat: 'html',
    contentHtml: form.contentHtml,
    tags: form.tags,
  }), [form]);

  const previewHeadings = useMemo(() => sanitizeAndExtract(form.contentHtml || '').headings, [form.contentHtml]);

  return (
    <AdminLayout
      allowContributor
      title={isAdmin ? 'Buat Artikel' : 'Ruang Artikel Kontributor'}
      subtitle={isAdmin
        ? 'Tulis artikel baru dengan editor format profesional ala Word, lengkapi thumbnail, lalu terbitkan atau simpan sebagai draf.'
        : 'Tulis dan kelola artikel milik Anda. Artikel bawaan dan milik penulis lain hanya dapat dikelola oleh admin.'}
      actions={(
        <div className="bdp-subtabs is-inline">
          <button type="button" className={tab === 'write' ? 'is-active' : ''} onClick={() => setTab('write')}>Editor</button>
          <button type="button" className={tab === 'manage' ? 'is-active' : ''} onClick={() => setTab('manage')}>{isAdmin ? 'Kelola Artikel' : 'Artikel Saya'}</button>
        </div>
      )}
    >
      {tab === 'manage' ? (
        <ManageArticles onEdit={(slug) => {
          window.history.pushState({}, '', `/admin/buat-artikel/${encodeURIComponent(slug)}`);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }} />
      ) : (
        <>
          {notice ? (
            <div className={`bdp-admin-banner is-${notice.type}`} role="status">
              <span>{notice.text}</span>
              {savedSlug && notice.type === 'success' && form.status !== 'draft' ? (
                <Link to={`/artikel/${savedSlug}`} className="bdp-banner-link">Lihat Artikel ↗</Link>
              ) : null}
            </div>
          ) : null}

          {localDraftAvailable && !editingId && !dirty ? (
            <div className="bdp-admin-banner is-info">
              <span>Ditemukan draf otomatis yang belum diterbitkan di perangkat ini.</span>
              <span className="bdp-banner-actions">
                <button type="button" className="bdp-btn-secondary" onClick={restoreLocalDraft}>Pulihkan Draf</button>
                <button type="button" className="bdp-btn-ghost" onClick={discardLocalDraft}>Abaikan</button>
              </span>
            </div>
          ) : null}

          <div className="bdp-editor-top-actions">
            {editingId && (isAdmin || canWrite) ? (
              <button type="button" className="bdp-btn-ghost" onClick={resetForm}>+ Tulis Artikel Baru</button>
            ) : <span />}
            <div>
              <button type="button" className={`bdp-btn-secondary ${showPreview ? 'is-active' : ''}`} onClick={() => setShowPreview((v) => !v)}>
                {showPreview ? 'Tutup Pratinjau' : 'Pratinjau Editorial'}
              </button>
              <button type="button" className="bdp-btn-secondary" disabled={saving} onClick={() => handleSave('draft')}>
                {saving ? 'Menyimpan…' : 'Simpan Draf'}
              </button>
              <button type="button" className="bdp-btn-primary" disabled={saving} onClick={() => { set('status', 'published'); handleSave('published'); }}>
                {saving ? 'Menerbitkan…' : editingId ? 'Perbarui & Terbitkan' : 'Terbitkan Artikel'}
              </button>
            </div>
          </div>

          <div className={`bdp-editor-grid ${showPreview ? 'has-preview' : ''}`}>
            <div className="bdp-editor-main">
              <div className="bdp-panel">
                <label className="bdp-field">
                  <span>Judul Artikel <em>*</em></span>
                  <input
                    type="text"
                    className="bdp-title-input"
                    value={form.title}
                    onChange={(e) => set('title', e.target.value)}
                    placeholder="Tulis judul artikel yang jelas dan menarik…"
                    maxLength={300}
                  />
                </label>
                <div className="bdp-field-grid-2">
                  <label className="bdp-field">
                    <span>Judul Singkat (untuk daftar)</span>
                    <input type="text" value={form.shortTitle} onChange={(e) => set('shortTitle', e.target.value)} placeholder="Opsional — default sama dengan judul" maxLength={160} />
                  </label>
                  <label className="bdp-field">
                    <span>Slug URL</span>
                    <div className="bdp-slug-input">
                      <span>/artikel/</span>
                      <input
                        type="text"
                        value={form.slug}
                        onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')); }}
                        placeholder="otomatis-dari-judul"
                      />
                    </div>
                  </label>
                </div>
                <label className="bdp-field">
                  <span>Ringkasan / Kutipan Pembuka</span>
                  <textarea rows={2} value={form.excerpt} onChange={(e) => set('excerpt', e.target.value)} placeholder="Kosongkan untuk membuat ringkasan otomatis dari paragraf pertama." maxLength={500} />
                </label>
              </div>

              <div style={{ marginTop: '1.25rem' }}>
                <EditorWord value={form.contentHtml} onChange={handleEditorChange} />
              </div>
            </div>

            <aside className="bdp-editor-side">
              <div className="bdp-panel">
                <h3>Publikasi</h3>
                <label className="bdp-field">
                  <span>Status</span>
                  <select value={form.status} onChange={(e) => set('status', e.target.value)}>
                    <option value="published">Terbit (Publik)</option>
                    <option value="draft">Draf (Hanya Admin)</option>
                  </select>
                </label>
                <label className="bdp-field">
                  <span>Penulis</span>
                  <input type="text" value={form.author} onChange={(e) => set('author', e.target.value)} maxLength={120} />
                </label>
                <label className="bdp-field">
                  <span>Kategori</span>
                  <select
                    value={DEFAULT_CATEGORIES.includes(form.category) ? form.category : '__custom'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom') { setCustomCategory(''); set('category', e.target.value); }
                      else setCustomCategory(' ');
                    }}
                  >
                    {DEFAULT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    <option value="__custom">+ Kategori Baru…</option>
                  </select>
                </label>
                {(customCategory || !DEFAULT_CATEGORIES.includes(form.category)) ? (
                  <label className="bdp-field">
                    <span>Nama Kategori Baru</span>
                    <input
                      type="text"
                      value={DEFAULT_CATEGORIES.includes(form.category) ? customCategory.trim() : form.category}
                      onChange={(e) => { setCustomCategory(e.target.value || ' '); set('category', e.target.value.trim() || 'Umum'); }}
                      placeholder="Contoh: E-Commerce & Digital"
                    />
                  </label>
                ) : null}

                <div className="bdp-field">
                  <span>Tag (maks. 12)</span>
                  <div className="bdp-quick-add">
                    <input type="text" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} placeholder="Tambah tag…" />
                    <button type="button" className="bdp-btn-secondary" onClick={addTag}>+</button>
                  </div>
                  {form.tags.length ? (
                    <div className="bdp-tag-chips">
                      {form.tags.map((t) => (
                        <span key={t}>
                          {t}
                          <button type="button" aria-label={`Hapus tag ${t}`} onClick={() => set('tags', form.tags.filter((x) => x !== t))}>✕</button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                {isAdmin ? (
                  <label className="bdp-checkbox-card">
                    <input type="checkbox" checked={form.featured} onChange={(e) => set('featured', e.target.checked)} />
                    <span>
                      <strong>Jadikan Sorotan Utama</strong>
                      <small>Tampil sebagai artikel utama di bagian teratas halaman Artikel.</small>
                    </span>
                  </label>
                ) : null}
              </div>

              <div className="bdp-panel" style={{ marginTop: '1.25rem' }}>
                <h3>Thumbnail Artikel</h3>
                <p className="bdp-field-hint" style={{ marginTop: 0 }}>Ditampilkan bersih tanpa label/teks di atas gambar. Rasio ideal 16:9.</p>
                <div className="bdp-thumb-editor-preview">
                  {form.image ? (
                    <img src={form.image} alt={form.imageAlt || 'Pratinjau thumbnail'} />
                  ) : (
                    <span>Belum ada thumbnail</span>
                  )}
                </div>
                <MediaUrlField
                  value={form.image}
                  onChange={(v) => set('image', v)}
                  placeholder="https://… atau unggah gambar"
                  onReset={() => set('image', '')}
                  isOverridden={Boolean(form.image)}
                />
                <label className="bdp-field">
                  <span>Teks Alternatif (Alt)</span>
                  <input type="text" value={form.imageAlt} onChange={(e) => set('imageAlt', e.target.value)} placeholder="Deskripsi singkat gambar untuk aksesibilitas" />
                </label>
                <label className="bdp-field">
                  <span>Kredit / Sumber Foto</span>
                  <input type="text" value={form.imageCredit} onChange={(e) => set('imageCredit', e.target.value)} placeholder="Contoh: Dokumentasi BDP 2026" />
                </label>
              </div>

              <div className="bdp-panel" style={{ marginTop: '1.25rem' }}>
                <h3>Daftar Isi Otomatis ({previewHeadings.length})</h3>
                {previewHeadings.length ? (
                  <ol className="bdp-editor-toc-list">
                    {previewHeadings.map((h) => <li key={h.id} className={`is-level-${h.level}`}>{h.text}</li>)}
                  </ol>
                ) : (
                  <p className="bdp-field-hint">Gunakan gaya <strong>Judul Bagian (H2)</strong> atau <strong>Subjudul (H3)</strong> pada teks — Daftar Isi akan dibuat otomatis.</p>
                )}
              </div>
            </aside>
          </div>

          {showPreview ? (
            <section className="bdp-editor-preview-shell" aria-label="Pratinjau artikel">
              <div className="bdp-editor-preview-bar">Pratinjau tampilan pembaca di halaman Artikel</div>
              <div className="bdp-ed bdp-ed-detail-page" style={{ minHeight: 0, padding: '2rem 1.5rem' }}>
                <div className="bdp-ed-container">
                  <header className="bdp-ed-article-header">
                    <span className="bdp-ed-category-text">{previewArticle.category}</span>
                    <h1 className="bdp-ed-detail-title">{previewArticle.title}</h1>
                    {previewArticle.excerpt ? <p className="bdp-ed-detail-excerpt">{previewArticle.excerpt}</p> : null}
                  </header>
                  {previewArticle.image ? (
                    <figure className="bdp-ed-hero-figure">
                      <ArticleImage src={previewArticle.image} alt={previewArticle.imageAlt} eager />
                    </figure>
                  ) : null}
                  <div className="bdp-ed-detail-grid is-single">
                    <ArticleProse article={previewArticle} />
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </>
      )}
    </AdminLayout>
  );
}

/** Konversi blok terstruktur artikel bawaan menjadi HTML sederhana agar dapat disunting di editor Word. */
function blocksToEditableHtml(blocks = []) {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bold = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return blocks.map((b) => {
    switch (b.type) {
      case 'lead': return `<p><strong>${bold(b.text)}</strong></p>`;
      case 'heading': return `<h2>${esc(b.text)}</h2>`;
      case 'paragraph': return `<p>${bold(b.text)}</p>`;
      case 'list': {
        const tag = b.style === 'number' ? 'ol' : 'ul';
        return `<${tag}>${(b.items || []).map((i) => `<li>${bold(i)}</li>`).join('')}</${tag}>`;
      }
      case 'callout': return `<blockquote>${b.title ? `<p><strong>${esc(b.title)}</strong></p>` : ''}<p>${bold(b.text)}</p></blockquote>`;
      case 'figure': return `<figure><img src="${esc(b.src)}" alt="${esc(b.alt)}" /><figcaption>${esc(b.caption || b.alt || '')}</figcaption></figure>`;
      default: return '';
    }
  }).filter(Boolean).join('\n') || '<p><br></p>';
}

// ============================================================================
// TAB KELOLA ARTIKEL
// ============================================================================
function ManageArticles() {
  const { isAdmin } = usePortal();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listArticles(true);
      const map = new Map(
        (isAdmin ? ARTIKEL_LIST : []).map((a) => [a.slug, { ...a, source: 'bundled', status: 'published' }]),
      );
      for (const row of res.items || []) map.set(row.slug, row);
      setItems([...map.values()].sort((a, b) => String(b.updatedAt || b.date || '').localeCompare(String(a.updatedAt || a.date || ''))));
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { load(); }, [load]);

  const filtered = items.filter((item) => {
    if (statusFilter !== 'all' && (item.status || 'published') !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${item.title} ${item.category} ${item.author || ''}`.toLowerCase().includes(q);
  });

  const remove = async (item, archive) => {
    if (item.source === 'bundled' && !item.id) {
      setNotice({
        type: 'info',
        text: 'Artikel bawaan tersimpan di kode situs. Jalankan seed SQL agar artikel bawaan masuk ke database Supabase, lalu Anda dapat menyunting/mengarsipkannya dari sini.',
      });
      return;
    }
    const ok = window.confirm(archive
      ? `Arsipkan artikel "${item.title}"? Artikel akan disembunyikan dari publik.`
      : `Hapus permanen artikel "${item.title}"? Tindakan ini tidak dapat dibatalkan.`);
    if (!ok) return;
    setBusyId(item.id);
    try {
      await api.deleteArticle(item.id, archive);
      invalidateArticlesCache();
      await load();
      setNotice({ type: 'success', text: archive ? 'Artikel diarsipkan.' : 'Artikel dihapus.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId('');
    }
  };

  return (
    <section>
      <div className="bdp-panel-head">
        <div>
          <h2>Semua Artikel ({items.length})</h2>
          <p>Kelola artikel yang diterbitkan, draf, maupun arsip.</p>
        </div>
        <Link to="/admin/buat-artikel" className="bdp-btn-primary">+ Artikel Baru</Link>
      </div>
      {notice ? <div className={`bdp-admin-banner is-${notice.type}`} role="status">{notice.text}</div> : null}
      <div className="bdp-filter-bar">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari judul, kategori, penulis…" aria-label="Cari artikel" />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status">
          <option value="all">Semua Status</option>
          <option value="published">Terbit</option>
          <option value="draft">Draf</option>
          <option value="archived">Arsip</option>
        </select>
      </div>
      {loading ? <p className="bdp-muted">Memuat artikel…</p> : (
        <div className="bdp-table-wrap">
          <table className="bdp-admin-table">
            <thead>
              <tr>
                <th>Artikel</th>
                <th>Kategori</th>
                <th>Status</th>
                <th>Diperbarui</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.slug}>
                  <td>
                    <strong>{item.shortTitle || item.title}</strong>
                    <small>{item.author || 'Tim BDP'} · {item.readMinutes || 3} mnt baca{item.featured ? ' · ★ Sorotan' : ''}</small>
                  </td>
                  <td>{item.category}</td>
                  <td>
                    <span className={`bdp-status-pill is-${item.status || 'published'}`}>
                      {item.status === 'draft' ? 'Draf' : item.status === 'archived' ? 'Arsip' : 'Terbit'}
                    </span>
                  </td>
                  <td>{formatDbDate(item.updatedAt || item.publishedAt || item.date)}</td>
                  <td>
                    <div className="bdp-row-actions">
                      {item.status !== 'draft' ? <Link to={`/artikel/${item.slug}`} target="_blank">Lihat</Link> : null}
                      {item.source === 'supabase' ? <Link to={`/admin/buat-artikel/${item.slug}`}>Edit</Link> : null}
                      {item.source === 'supabase' && item.status !== 'archived' && isAdmin ? (
                        <button type="button" disabled={busyId === item.id} onClick={() => remove(item, true)}>Arsipkan</button>
                      ) : null}
                      {item.source === 'supabase' ? (
                        <button type="button" className="is-danger" disabled={busyId === item.id} onClick={() => remove(item, false)}>Hapus</button>
                      ) : <small className="bdp-muted">Bawaan</small>}
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length ? (
                <tr><td colSpan={5} className="bdp-muted">Tidak ada artikel yang cocok.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

import { useState, useEffect, useCallback, useRef } from '../reactHooks.js';
import { usePortal } from '../store.jsx';
import { api } from '../api.js';
import { Link, useLocation } from '../router.js';
import { withBase } from '../mediaInterceptor.js';
import { CommunityShell, Modal, Notice, Avatar, MediaUploadInput, formatDateTimeIndo } from './ui.jsx';

const KIND_META = {
  video: { label: 'Video', icon: '🎬' },
  image: { label: 'Gambar', icon: '🖼️' },
  thread: { label: 'Utasan', icon: '🧵' },
};

function getYouTubeId(url) {
  const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i);
  return m ? m[1] : '';
}

function isDirectVideo(url) {
  return /\.(mp4|webm|ogv)(?:[?#].*)?$/i.test(String(url || '')) || String(url || '').includes('/storage/v1/object/public/user-media/');
}

function VideoBlock({ url, title }) {
  const [play, setPlay] = useState(false);
  const ytId = getYouTubeId(url);

  if (ytId) {
    if (play) {
      return (
        <div className="bdp-sorotan-video-frame">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`}
            title={title || 'Video Sorotan YouTube'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      );
    }
    return (
      <button type="button" className="bdp-sorotan-yt-poster" onClick={() => setPlay(true)} aria-label={`Putar video ${title || 'YouTube'}`}>
        <img src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`} alt="" loading="lazy" />
        <span className="bdp-sorotan-play-badge">▶ Putar Video YouTube</span>
      </button>
    );
  }

  if (isDirectVideo(url)) {
    return (
      <div className="bdp-sorotan-video-frame is-native">
        <video src={url} controls playsInline preload="metadata" aria-label={title || 'Video Sorotan'} />
      </div>
    );
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="bdp-sorotan-external-video">
      <span style={{ fontSize: '2rem' }} aria-hidden="true">🎬</span>
      <div>
        <strong>Tonton Video Eksternal</strong>
        <small>{url.slice(0, 80)}{url.length > 80 ? '…' : ''}</small>
      </div>
      <span>↗</span>
    </a>
  );
}

function getThreadParagraphs(item) {
  if (Array.isArray(item.threadItems) && item.threadItems.length) {
    return item.threadItems.map((t) => String(t?.text || '').trim()).filter(Boolean);
  }
  return String(item.body || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

export function getSorotanShareUrl(item) {
  const id = item?.userId || item?.id || '';
  const path = withBase(`/sorotan/${encodeURIComponent(id)}`);
  if (typeof window === 'undefined' || !window.location?.origin) return path;
  return `${window.location.origin}${path}`;
}

function getSorotanShareText(item) {
  const author = item?.author?.name || 'Anggota BDP';
  const kind = KIND_META[item?.kind]?.label || 'Sorotan';
  if (item?.title) return `${item.title} — Sorotan ${author} | BDP Sukses`;
  return `Sorotan ${kind} oleh ${author} di komunitas alumni BDP SMK Globin`;
}

function ShareSorotanModal({ item, onClose }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const inputRef = useRef(null);
  const shareUrl = getSorotanShareUrl(item);
  const shareText = getSorotanShareText(item);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyUrl = async () => {
    setCopyError('');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        inputRef.current?.focus?.();
        inputRef.current?.select?.();
        const ok = typeof document !== 'undefined' && document.execCommand?.('copy');
        if (!ok) throw new Error('Salin otomatis tidak didukung');
      }
      setCopied(true);
    } catch {
      inputRef.current?.focus?.();
      inputRef.current?.select?.();
      setCopyError('Salin manual URL di kolom yang sudah dipilih, atau kirim langsung lewat tombol WhatsApp.');
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: shareText, text: shareText, url: shareUrl });
    } catch { /* dibatalkan pengguna */ }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Bagikan Sorotan"
      subtitle="Kirim URL ini ke WhatsApp — pratinjau judul, caption, dan gambar sorotan otomatis tampil."
    >
      <div className="bdp-sorotan-share-summary">
        <Avatar src={item.author?.avatar} name={item.author?.name} size={40} />
        <div>
          <strong>{item.title || `${KIND_META[item.kind]?.label || 'Sorotan'} oleh ${item.author?.name || 'Anggota BDP'}`}</strong>
          <span>{item.author?.name || 'Anggota BDP'} • Komunitas Alumni BDP SMK Globin</span>
        </div>
      </div>
      <div className="bdp-com-field" style={{ marginTop: '1rem' }}>
        <label className="bdp-com-label" htmlFor="sorotan-share-url">URL Bagikan</label>
        <div className="bdp-sorotan-share-row">
          <input
            ref={inputRef}
            id="sorotan-share-url"
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.target.select()}
            aria-label="URL bagikan sorotan"
          />
          <button type="button" className="bdp-btn-primary" onClick={copyUrl}>
            {copied ? '✓ Tersalin' : 'Salin URL'}
          </button>
        </div>
      </div>
      {copied ? <p className="bdp-sorotan-share-feedback" role="status">URL sorotan berhasil disalin. Tempelkan di chat WhatsApp untuk melihat pratinjaunya.</p> : null}
      {copyError ? <p className="bdp-field-hint" role="alert">{copyError}</p> : null}
      <div className="bdp-com-form-actions" style={{ marginTop: '1.1rem' }}>
        <a href={waUrl} target="_blank" rel="noopener noreferrer" className="bdp-btn-primary bdp-sorotan-wa-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.96L2 22l5.17-1.5A9.94 9.94 0 1 0 12.04 2Zm0 18.06a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.07.89.9-2.99-.2-.31a8.13 8.13 0 1 1 6.8 3.72Zm4.45-6.08c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.52.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.44-1.35-1.68-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.59 4.11 3.63.57.25 1.02.4 1.37.51.58.18 1.1.16 1.52.1.46-.07 1.44-.59 1.64-1.16.2-.57.2-1.05.14-1.16-.06-.1-.22-.16-.46-.28Z" />
          </svg>
          Bagikan ke WhatsApp
        </a>
        {canNativeShare ? (
          <button type="button" className="bdp-btn-secondary" onClick={nativeShare}>Bagikan via Perangkat…</button>
        ) : null}
        <button type="button" className="bdp-btn-secondary" onClick={onClose}>Tutup</button>
      </div>
    </Modal>
  );
}

function SorotanCard({ item, currentUserId, isAdmin, canEditOwn, onEdit, onDelete, onPreviewImage, onShare }) {
  const [expanded, setExpanded] = useState(false);
  const meta = KIND_META[item.kind] || KIND_META.thread;
  const paragraphs = item.kind === 'thread' ? getThreadParagraphs(item) : [];
  const isLongThread = paragraphs.length > 3 || paragraphs.join('\n').length > 700;
  const shownParagraphs = expanded || !isLongThread ? paragraphs : paragraphs.slice(0, 3);
  const canModify = Boolean(currentUserId && (item.userId === currentUserId ? canEditOwn : isAdmin));

  return (
    <article id={`sorotan-${item.userId}`} className={`bdp-sorotan-card is-${item.kind}`} data-kind={item.kind} data-sorotan-id={item.userId}>
      <header className="bdp-sorotan-card-head">
        <Link to={`/profil/${item.userId}`} className="bdp-sorotan-author">
          <Avatar src={item.author?.avatar} name={item.author?.name} size={44} />
          <div>
            <strong>{item.author?.name || 'Anggota BDP'}</strong>
            <span>{item.author?.headline || item.author?.occupation || formatDateTimeIndo(item.updatedAt)}</span>
          </div>
        </Link>
        <div className="bdp-sorotan-head-right">
          <span className={`bdp-sorotan-kind is-${item.kind}`}>{meta.icon} {meta.label}</span>
          {canModify ? (
            <div className="bdp-sorotan-card-actions">
              <button type="button" onClick={() => onEdit(item)} title={item.userId === currentUserId ? 'Edit sorotan saya' : 'Edit sebagai admin'}>Edit</button>
              <button type="button" className="is-danger" onClick={() => onDelete(item)} title="Hapus sorotan">Hapus</button>
            </div>
          ) : null}
        </div>
      </header>

      {item.title ? <h2 className="bdp-sorotan-title">{item.title}</h2> : null}

      {item.kind === 'image' && item.mediaUrl ? (
        <button type="button" className="bdp-sorotan-image-btn" onClick={() => onPreviewImage(item)} aria-label={`Perbesar gambar ${item.title || ''}`}>
          <img src={item.mediaUrl} alt={item.title || `Sorotan oleh ${item.author?.name || 'Anggota'}`} loading="lazy" />
        </button>
      ) : null}

      {item.kind === 'video' && item.mediaUrl ? <VideoBlock url={item.mediaUrl} title={item.title} /> : null}

      {item.kind === 'thread' ? (
        <div className="bdp-thread-body">
          {item.mediaUrl ? (
            <button type="button" className="bdp-sorotan-image-btn is-thread-cover" onClick={() => onPreviewImage(item)}>
              <img src={item.mediaUrl} alt={item.title || 'Gambar pendukung utasan'} loading="lazy" />
            </button>
          ) : null}
          <ol className="bdp-thread-list" start={1}>
            {shownParagraphs.map((p, idx) => (
              <li key={idx}>
                <span className="bdp-thread-num">{idx + 1}/</span>
                <p>{p}</p>
              </li>
            ))}
          </ol>
          {!expanded && isLongThread && paragraphs.length > 3 ? (
            <p className="bdp-muted" style={{ fontSize: '0.85rem', margin: '0 0 0.5rem' }}>… {paragraphs.length - 3} paragraf berikutnya</p>
          ) : null}
          {isLongThread ? (
            <button type="button" className="bdp-com-inline-link" onClick={() => setExpanded((v) => !v)}>
              {expanded ? 'Ringkas utasan ↑' : `Baca selengkapnya (${paragraphs.length} bagian) ↓`}
            </button>
          ) : null}
        </div>
      ) : item.body ? (
        <p className="bdp-sorotan-caption">{item.body}</p>
      ) : null}

      <footer className="bdp-sorotan-card-foot">
        <time dateTime={item.updatedAt}>Diperbarui {formatDateTimeIndo(item.updatedAt)}</time>
        <div className="bdp-sorotan-foot-actions">
          <Link to={`/sorotan/${item.userId}`} className="bdp-sorotan-permalink" title="Buka tautan sorotan">Tautan</Link>
          <button type="button" className="bdp-sorotan-share-btn" onClick={() => onShare(item)} aria-label={`Bagikan sorotan ${item.title || item.author?.name || ''}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
              <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
            </svg>
            <span>Bagikan</span>
          </button>
        </div>
      </footer>
    </article>
  );
}

const EMPTY_HIGHLIGHT_FORM = {
  kind: 'image',
  title: '',
  mediaUrl: '',
  body: '',
  threadItems: [{ text: '' }],
};

function SorotanEditorModal({ editingItem, canUpload, onClose, onSaved }) {
  const isNew = !editingItem;
  const [form, setForm] = useState(() => {
    if (!editingItem) return EMPTY_HIGHLIGHT_FORM;
    const paras = getThreadParagraphs(editingItem);
    return {
      kind: editingItem.kind || 'image',
      title: editingItem.title || '',
      mediaUrl: editingItem.mediaUrl || '',
      body: editingItem.kind === 'thread' ? '' : editingItem.body || '',
      threadItems: paras.length ? paras.map((text) => ({ text })) : [{ text: '' }],
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setKind = (kind) => setForm((prev) => ({ ...prev, kind }));
  const addPara = () => {
    if (form.threadItems.length >= 30) return;
    setForm((prev) => ({ ...prev, threadItems: [...prev.threadItems, { text: '' }] }));
  };
  const setPara = (idx, text) => setForm((prev) => ({
    ...prev,
    threadItems: prev.threadItems.map((p, i) => (i === idx ? { text } : p)),
  }));
  const removePara = (idx) => setForm((prev) => ({
    ...prev,
    threadItems: prev.threadItems.length > 1 ? prev.threadItems.filter((_, i) => i !== idx) : [{ text: '' }],
  }));
  const movePara = (idx, dir) => setForm((prev) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= prev.threadItems.length) return prev;
    const copy = [...prev.threadItems];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    return { ...prev, threadItems: copy };
  });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        kind: form.kind,
        title: form.title,
        mediaUrl: form.kind === 'thread' ? form.mediaUrl : form.mediaUrl,
        body: form.kind === 'thread' ? '' : form.body,
        threadItems: form.kind === 'thread' ? form.threadItems.filter((p) => p.text.trim()) : [],
      };
      const res = editingItem
        ? await api.updateHighlight(editingItem.userId, payload)
        : await api.createHighlight(payload);
      onSaved(res.item);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => { if (!busy) onClose(); }}
      title={isNew ? 'Buat Sorotan Saya' : 'Edit Sorotan'}
      subtitle="Setiap pengguna memiliki 1 slot Sorotan (video, gambar, atau utasan)."
      wide
    >
      <form onSubmit={submit}>
        <div className="bdp-com-field">
          <span className="bdp-com-label">Jenis Sorotan</span>
          <div className="bdp-kind-tabs" role="radiogroup" aria-label="Jenis sorotan">
            {Object.entries(KIND_META).map(([key, m]) => (
              <label key={key} className={form.kind === key ? 'is-active' : ''}>
                <input type="radio" name="sorotan-kind" value={key} checked={form.kind === key} onChange={() => setKind(key)} />
                <span>{m.icon} {m.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="bdp-com-field">
          <label className="bdp-com-label" htmlFor="sorotan-title">Judul {form.kind === 'thread' ? 'Utasan' : '(opsional)'}</label>
          <input id="sorotan-title" type="text" value={form.title} maxLength={160} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder={form.kind === 'thread' ? 'Contoh: Pengalaman PKL di Toserba Yogya — Pelajaran Berharga' : 'Judul singkat sorotan'} />
        </div>

        {form.kind !== 'thread' ? (
          <>
            <MediaUploadInput
              label={form.kind === 'video' ? 'Video Sorotan *' : 'Gambar Sorotan *'}
              accept={form.kind === 'video' ? 'video/mp4,video/webm' : 'image/*'}
              context="content"
              requireUploadPermission
              value={form.mediaUrl}
              onChange={(v) => setForm((p) => ({ ...p, mediaUrl: v }))}
              placeholder={form.kind === 'video' ? 'https://youtu.be/... atau https://.../video.mp4' : 'https://.../foto.jpg'}
              hint={
                form.kind === 'video'
                  ? `Dukung tautan YouTube atau file MP4/WebM (maks 9 MB). ${canUpload ? '' : 'Unggah file memerlukan izin Upload; tautan https:// tetap bisa digunakan.'}`
                  : `Gambar maks 4 MB. ${canUpload ? '' : 'Unggah file memerlukan izin Upload; tautan https:// tetap bisa digunakan.'}`
              }
            />
            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="sorotan-caption">Keterangan / Caption (opsional)</label>
              <textarea id="sorotan-caption" rows={3} maxLength={8000} value={form.body} onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))} placeholder="Ceritakan momen di balik sorotan ini…" />
            </div>
          </>
        ) : (
          <>
            <div className="bdp-com-field">
              <div className="bdp-profile-links-head">
                <div>
                  <span className="bdp-com-label">Paragraf Utasan *</span>
                  <p className="bdp-field-hint" style={{ margin: '0.15rem 0 0' }}>Susun cerita bersambung seperti thread (maksimal 30 bagian, masing-masing 2000 karakter).</p>
                </div>
                <button type="button" className="bdp-btn-secondary" onClick={addPara} disabled={form.threadItems.length >= 30}>+ Tambah Bagian</button>
              </div>
              <div className="bdp-thread-editor">
                {form.threadItems.map((p, idx) => (
                  <div key={idx} className="bdp-thread-editor-row">
                    <span className="bdp-thread-num">{idx + 1}/</span>
                    <div style={{ flex: 1 }}>
                      <textarea
                        rows={2}
                        value={p.text}
                        maxLength={2000}
                        onChange={(e) => setPara(idx, e.target.value)}
                        placeholder={idx === 0 ? 'Tulis pembuka utasan Anda di sini…' : `Bagian ${idx + 1} utasan…`}
                        aria-label={`Bagian utasan ${idx + 1}`}
                      />
                      <small className="bdp-muted">{p.text.length}/2000</small>
                    </div>
                    <div className="bdp-thread-row-btns">
                      <button type="button" className="bdp-com-icon-btn" onClick={() => movePara(idx, -1)} disabled={idx === 0} aria-label="Naikkan bagian">↑</button>
                      <button type="button" className="bdp-com-icon-btn" onClick={() => movePara(idx, 1)} disabled={idx === form.threadItems.length - 1} aria-label="Turunkan bagian">↓</button>
                      <button type="button" className="bdp-com-icon-btn is-danger" onClick={() => removePara(idx)} disabled={form.threadItems.length <= 1} aria-label="Hapus bagian">×</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <MediaUploadInput
              label="Gambar Pendukung Utasan (opsional)"
              accept="image/*"
              context="content"
              requireUploadPermission
              value={form.mediaUrl}
              onChange={(v) => setForm((p) => ({ ...p, mediaUrl: v }))}
              hint="Gambar sampul opsional untuk menemani utasan."
            />
          </>
        )}

        {error ? <p className="bdp-field-error" role="alert">{error}</p> : null}
        <div className="bdp-com-form-actions">
          <button type="submit" className="bdp-btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : isNew ? 'Terbitkan Sorotan' : 'Simpan Perubahan'}</button>
          <button type="button" className="bdp-btn-secondary" onClick={onClose} disabled={busy}>Batal</button>
        </div>
      </form>
    </Modal>
  );
}

export function SorotanPage() {
  const { user, isAdmin, canWrite, canEdit, canUpload, openLogin } = usePortal();
  const { pathname } = useLocation();
  const focusId = (pathname.match(/^\/sorotan\/([0-9a-fA-F-]{36})\/?$/)?.[1] || '').toLowerCase();
  const [items, setItems] = useState([]);
  const [mine, setMine] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorItem, setEditorItem] = useState(undefined); // undefined = tertutup, null = buat baru
  const [previewImage, setPreviewImage] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.listHighlights();
      setItems(res.items || []);
      setMine(res.mine || null);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load, user?.id]);

  const focusedItem = focusId ? items.find((i) => String(i.userId || i.id).toLowerCase() === focusId) : null;
  const visibleItems = focusId ? (focusedItem ? [focusedItem] : []) : items;
  const canCreateNew = Boolean(user && (isAdmin || canWrite) && !mine);
  const canEditOwn = Boolean(isAdmin || canWrite || canEdit);

  const openCreate = () => {
    if (!user) { openLogin(); return; }
    if (mine && canEditOwn) { setEditorItem(mine); return; }
    if (!canWrite && !isAdmin) {
      setNotice({ type: 'info', text: 'Untuk membuat Sorotan, akun Anda memerlukan "izin menulis" dari admin. Silakan hubungi admin utama.' });
      return;
    }
    setEditorItem(null);
  };

  const handleDelete = async (item) => {
    if (!window.confirm('Hapus Sorotan ini secara permanen? Slot Sorotan akan kembali kosong.')) return;
    try {
      await api.deleteHighlight(item.userId);
      setNotice({ type: 'success', text: 'Sorotan berhasil dihapus.' });
      await load();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  return (
    <CommunityShell
      title="Sorotan"
      eyebrow="Cerita & Momen Pilihan Komunitas"
      subtitle="Video dan gambar beserta caption serta cerita pilihan dari admin & anggota alumni BDP berizin."
      wide
      actions={
        user && (canCreateNew || (mine && canEditOwn)) ? (
          <button type="button" className="bdp-btn-primary" onClick={openCreate}>
            {mine ? '✏️ Edit Sorotan Saya' : '✨ Buat Sorotan Saya'}
          </button>
        ) : !user ? (
          <button type="button" className="bdp-btn-secondary" onClick={openLogin}>Masuk untuk Menyorot</button>
        ) : null
      }
    >
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
      {user && mine && !canEditOwn ? (
        <div className="bdp-admin-banner is-warning" role="status">
          Izin menulis/mengedit Anda sedang dicabut admin. Sorotan Anda tetap tampil, tetapi hanya dapat diubah setelah izin diaktifkan kembali.
        </div>
      ) : null}

      {focusId ? (
        <div className="bdp-sorotan-shared-bar">
          <span>Sorotan yang dibagikan</span>
          <Link to="/sorotan" className="bdp-btn-secondary">← Lihat Semua Sorotan</Link>
        </div>
      ) : null}

      {loading ? (
        <p className="bdp-muted">Memuat sorotan komunitas…</p>
      ) : error ? (
        <div className="bdp-admin-banner is-error" role="alert">{error}</div>
      ) : focusId && !focusedItem ? (
        <div className="bdp-com-empty">
          <span style={{ fontSize: '2.5rem' }} aria-hidden="true">🔗</span>
          <h2>Sorotan tidak ditemukan</h2>
          <p>Sorotan ini mungkin sudah dihapus oleh pemiliknya. Jelajahi sorotan lain dari komunitas alumni BDP.</p>
          <Link to="/sorotan" className="bdp-btn-primary">Lihat Semua Sorotan</Link>
        </div>
      ) : visibleItems.length ? (
        <div className={`bdp-sorotan-grid${focusId ? ' is-single-focus' : ''}`}>
          {visibleItems.map((item) => (
            <SorotanCard
              key={item.userId}
              item={item}
              currentUserId={user?.id}
              isAdmin={isAdmin}
              canEditOwn={canEditOwn}
              onEdit={(it) => setEditorItem(it)}
              onDelete={handleDelete}
              onPreviewImage={setPreviewImage}
              onShare={setShareItem}
            />
          ))}
        </div>
      ) : (
        <div className="bdp-com-empty">
          <span style={{ fontSize: '2.5rem' }} aria-hidden="true">✨</span>
          <h2>Belum ada Sorotan yang dibagikan</h2>
          <p>Sorotan video, gambar beserta caption, dan utasan dari admin & anggota berizin akan tampil di sini.</p>
          {canCreateNew ? <button type="button" className="bdp-btn-primary" onClick={openCreate}>Buat Sorotan Pertama</button> : null}
        </div>
      )}

      {editorItem !== undefined ? (
        <SorotanEditorModal
          editingItem={editorItem}
          canUpload={canUpload}
          onClose={() => setEditorItem(undefined)}
          onSaved={async () => {
            setEditorItem(undefined);
            setNotice({ type: 'success', text: 'Sorotan berhasil disimpan & ditampilkan ke komunitas!' });
            await load();
          }}
        />
      ) : null}

      {shareItem ? <ShareSorotanModal item={shareItem} onClose={() => setShareItem(null)} /> : null}

      <Modal open={Boolean(previewImage)} onClose={() => setPreviewImage(null)} title={previewImage?.title || `Gambar oleh ${previewImage?.author?.name || 'Anggota'}`} wide>
        {previewImage ? <img src={previewImage.mediaUrl} alt={previewImage.title || 'Pratinjau gambar sorotan'} className="bdp-contrib-banner-full" /> : null}
      </Modal>
    </CommunityShell>
  );
}

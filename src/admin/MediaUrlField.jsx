import { useState, useRef } from '../reactHooks.js';
import { api, fileToDataUrl } from '../api.js';
import { usePortal } from '../store.jsx';

/**
 * Input URL media + unggah file ke Supabase Storage.
 * Admin memakai /api/admin/upload; kontributor berizin memakai /api/upload (butuh izin Upload).
 * Dipakai di Pengaturan aset, Musik, Kustomisasi AI, dan Thumbnail artikel.
 */
export function MediaUrlField({
  value,
  onChange,
  accept = 'image/*',
  placeholder = 'https://... atau /assets/...',
  label,
  hint,
  onReset,
  isOverridden = false,
  compact = false,
}) {
  const { isAdmin, canUpload } = usePortal();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const uploadAllowed = isAdmin || canUpload;

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = isAdmin ? await api.uploadMedia(dataUrl) : await api.uploadUserMedia(dataUrl, 'content');
      onChange(res.url);
    } catch (err) {
      setError(err.message || 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={`bdp-media-field ${compact ? 'is-compact' : ''}`}>
      {label ? (
        <div className="bdp-media-field-label">
          <span>{label}</span>
          {isOverridden ? <span className="bdp-badge-changed">Diubah</span> : null}
        </div>
      ) : null}
      <div className="bdp-media-field-row">
        <input
          type="url"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={label || placeholder}
        />
        <input ref={fileRef} type="file" accept={accept} onChange={handleFile} hidden />
        {!String(accept).includes('video/') ? (
          <button
            type="button"
            className="bdp-btn-secondary"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || !uploadAllowed}
            title={uploadAllowed ? 'Unggah ke Supabase Storage' : 'Memerlukan izin Upload dari admin — Anda tetap dapat menempelkan URL https://'}
          >
            {uploading ? 'Mengunggah…' : uploadAllowed ? 'Unggah' : 'Butuh Izin Upload'}
          </button>
        ) : null}
        {onReset ? (
          <button type="button" className="bdp-btn-ghost" onClick={onReset} disabled={!isOverridden || uploading} title="Kembalikan ke bawaan">
            Reset
          </button>
        ) : null}
      </div>
      {hint ? <p className="bdp-field-hint">{hint}</p> : null}
      {!uploadAllowed && !isAdmin ? <p className="bdp-field-hint">Unggah file memerlukan <strong>izin Upload</strong> dari admin; Anda tetap dapat menempelkan URL gambar https://.</p> : null}
      {error ? <p className="bdp-field-error" role="alert">{error}</p> : null}
    </div>
  );
}

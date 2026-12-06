import { useState, useEffect, useRef, useMemo } from '../reactHooks.js';
import { sanitizeAndExtract } from '../sanitizeHtml.js';
import { api, fileToDataUrl } from '../api.js';

const BLOCK_OPTIONS = [
  { value: 'P', label: 'Paragraf Normal' },
  { value: 'H2', label: 'Judul Bagian (H2)' },
  { value: 'H3', label: 'Subjudul (H3)' },
  { value: 'H4', label: 'Sub-subjudul (H4)' },
  { value: 'BLOCKQUOTE', label: 'Kutipan' },
  { value: 'PRE', label: 'Blok Kode' },
];

const FONT_OPTIONS = [
  { value: '', label: 'Font Bawaan' },
  { value: 'Georgia, serif', label: 'Georgia (Serif)' },
  { value: 'Inter, sans-serif', label: 'Inter (Sans)' },
  { value: 'Courier New, monospace', label: 'Courier (Mono)' },
];

const SIZE_OPTIONS = [
  { value: '', label: 'Ukuran' },
  { value: '14px', label: '14 px' },
  { value: '16px', label: '16 px' },
  { value: '18px', label: '18 px' },
  { value: '22px', label: '22 px' },
  { value: '28px', label: '28 px' },
];

const HIGHLIGHT_COLORS = [
  { value: '#fef08a', label: 'Kuning' },
  { value: '#bbf7d0', label: 'Hijau' },
  { value: '#bfdbfe', label: 'Biru' },
  { value: '#fecaca', label: 'Merah muda' },
];

function ToolButton({ title, label, active, disabled, onClick, children }) {
  return (
    <button
      type="button"
      className={`bdp-wys-btn ${active ? 'is-active' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={typeof active === 'boolean' ? active : undefined}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children ?? label}
    </button>
  );
}

function Divider() {
  return <span className="bdp-wys-divider" aria-hidden="true" />;
}

export function EditorWord({ value = '', onChange, placeholder = 'Mulai menulis isi artikel di sini…' }) {
  const editorRef = useRef(null);
  const savedRangeRef = useRef(null);
  const fileRef = useRef(null);
  const lastExternalRef = useRef(value);
  const [mode, setMode] = useState('visual'); // visual | html
  const [sourceHtml, setSourceHtml] = useState(value);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [showImageMenu, setShowImageMenu] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [stats, setStats] = useState({ words: 0, chars: 0, headings: [] });
  const [activeState, setActiveState] = useState({});

  const syncFromDom = () => {
    const el = editorRef.current;
    if (!el) return '';
    const html = el.innerHTML;
    const { headings, text } = sanitizeAndExtract(html);
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    setStats({ words, chars: text.length, headings });
    lastExternalRef.current = html;
    onChange?.(html);
    return html;
  };

  // Hanya perbarui innerHTML saat nilai datang dari luar (mis. memuat artikel lain / undo eksternal),
  // BUKAN saat pengguna mengetik, agar posisi kursor tidak melompat.
  useEffect(() => {
    const el = editorRef.current;
    if (el && value !== lastExternalRef.current && el.innerHTML !== value) {
      el.innerHTML = value || '';
      const { headings, text } = sanitizeAndExtract(value || '');
      setStats({ words: text ? text.split(/\s+/).filter(Boolean).length : 0, chars: text.length, headings });
      lastExternalRef.current = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    if (mode === 'visual') {
      const el = editorRef.current;
      if (el && el.innerHTML !== value) {
        el.innerHTML = value || '';
        lastExternalRef.current = value;
        const { headings, text } = sanitizeAndExtract(value || '');
        setStats({ words: text ? text.split(/\s+/).filter(Boolean).length : 0, chars: text.length, headings });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Lacak status tombol toolbar mengikuti posisi kursor/seleksi.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const updateState = () => {
      const sel = document.getSelection?.();
      if (!sel || !editorRef.current || !sel.anchorNode || !editorRef.current.contains(sel.anchorNode)) return;
      let block = '';
      let node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
      while (node && node !== editorRef.current) {
        if (['P', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'PRE', 'DIV', 'LI'].includes(node.tagName)) {
          block = node.tagName;
          if (block !== 'DIV' && block !== 'LI') break;
        }
        node = node.parentElement;
      }
      const q = (cmd) => { try { return Boolean(document.queryCommandState?.(cmd)); } catch { return false; } };
      const qv = (cmd) => { try { return String(document.queryCommandValue?.(cmd) || ''); } catch { return ''; } };
      setActiveState({
        bold: q('bold'), italic: q('italic'), underline: q('underline'), strike: q('strikeThrough'),
        ul: q('insertUnorderedList'), ol: q('insertOrderedList'),
        justifyLeft: q('justifyLeft'), justifyCenter: q('justifyCenter'), justifyRight: q('justifyRight'), justifyFull: q('justifyFull'),
        block: block === 'DIV' ? 'P' : block || 'P',
        fontName: qv('fontName').replace(/["']/g, ''),
      });
    };
    document.addEventListener('selectionchange', updateState);
    return () => document.removeEventListener('selectionchange', updateState);
  }, []);

  const exec = (command, arg = null) => {
    if (mode !== 'visual') return;
    editorRef.current?.focus();
    try {
      document.execCommand('styleWithCSS', false, command === 'fontName' || command === 'fontSize' || command === 'foreColor' || command === 'hiliteColor' || command.startsWith('justify'));
      document.execCommand(command, false, arg);
    } catch { /* browser tidak mendukung command tertentu */ }
    syncFromDom();
  };

  const applyInlineStyle = (prop, val) => {
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || !editorRef.current?.contains(sel.anchorNode)) {
      editorRef.current?.focus();
      return;
    }
    try {
      document.execCommand('styleWithCSS', false, true);
      if (prop === 'fontSize') document.execCommand('fontSize', false, '7');
      if (prop === 'fontFamily') document.execCommand('fontName', false, val);
    } catch { /* fallback di bawah */ }
    if (prop === 'fontSize') {
      editorRef.current.querySelectorAll('font[size="7"]').forEach((fontEl) => {
        const span = document.createElement('span');
        span.style.fontSize = val;
        while (fontEl.firstChild) span.appendChild(fontEl.firstChild);
        fontEl.replaceWith(span);
      });
    }
    syncFromDom();
  };

  const saveSelection = () => {
    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    editorRef.current?.focus();
    const range = savedRangeRef.current;
    if (range) {
      const sel = window.getSelection?.();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  };

  const insertLink = () => {
    const sel = window.getSelection?.();
    const selectedText = sel && !sel.isCollapsed && editorRef.current?.contains(sel.anchorNode) ? sel.toString() : '';
    const url = window.prompt('Masukkan URL tautan (https://… atau #id-bagian):', 'https://');
    if (!url || url === 'https://') return;
    editorRef.current?.focus();
    if (selectedText) exec('createLink', url);
    else exec('insertHTML', `<a href="${url.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">${url.replace(/</g, '&lt;')}</a>`);
  };

  const insertImageTag = (src, alt = '') => {
    restoreSelection();
    const safeSrc = String(src).replace(/"/g, '&quot;');
    const safeAlt = String(alt || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    exec('insertHTML', `<figure><img src="${safeSrc}" alt="${safeAlt}" /><figcaption>${safeAlt}</figcaption></figure><p><br /></p>`);
    setShowImageMenu(false);
    setImageUrl('');
    setImageAlt('');
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      let src = dataUrl;
      try {
        const res = await api.uploadMedia(dataUrl);
        src = res.url;
      } catch {
        // Jika Supabase belum aktif (pratinjau lokal), tetap sisipkan sebagai data URL agar tidak hilang.
      }
      insertImageTag(src, imageAlt || file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      window.alert(err.message || 'Gagal membaca gambar.');
    } finally {
      setUploadingImg(false);
    }
  };

  const insertTable = () => {
    const r = Math.min(12, Math.max(1, Number(tableRows) || 3));
    const c = Math.min(8, Math.max(1, Number(tableCols) || 3));
    let html = '<table><thead><tr>';
    for (let j = 0; j < c; j += 1) html += `<th>Kolom ${j + 1}</th>`;
    html += '</tr></thead><tbody>';
    for (let i = 0; i < r; i += 1) {
      html += '<tr>';
      for (let j = 0; j < c; j += 1) html += '<td>Isi sel</td>';
      html += '</tr>';
    }
    html += '</tbody></table><p><br /></p>';
    exec('insertHTML', html);
    setShowTableMenu(false);
  };

  const switchMode = (next) => {
    if (next === mode) return;
    if (next === 'html') {
      const clean = sanitizeAndExtract(syncFromDom()).html;
      setSourceHtml(clean);
      lastExternalRef.current = clean;
      onChange?.(clean);
      setMode('html');
    } else {
      const clean = sanitizeAndExtract(sourceHtml).html;
      lastExternalRef.current = clean;
      onChange?.(clean);
      setMode('visual');
    }
  };

  const readingMinutes = useMemo(() => Math.max(1, Math.ceil(stats.words / 200)), [stats.words]);
  const isVisual = mode === 'visual';

  return (
    <div className="bdp-word">
      <div className="bdp-word-titlebar">
        <div className="bdp-word-docname">
          <span className="bdp-word-icon" aria-hidden="true">W</span>
          <span>Editor Dokumen Artikel</span>
        </div>
        <div className="bdp-word-modes" role="tablist" aria-label="Mode editor">
          <button type="button" role="tab" aria-selected={isVisual} className={isVisual ? 'is-active' : ''} onClick={() => switchMode('visual')}>Visual</button>
          <button type="button" role="tab" aria-selected={!isVisual} className={!isVisual ? 'is-active' : ''} onClick={() => switchMode('html')}>Sumber HTML</button>
        </div>
      </div>

      <div className="bdp-word-ribbon" role="toolbar" aria-label="Toolbar pemformatan teks">
        <div className="bdp-wys-group">
          <ToolButton title="Urungkan (Ctrl+Z)" label="↶" disabled={!isVisual} onClick={() => exec('undo')} />
          <ToolButton title="Ulangi (Ctrl+Y)" label="↷" disabled={!isVisual} onClick={() => exec('redo')} />
        </div>
        <Divider />
        <div className="bdp-wys-group">
          <select
            className="bdp-wys-select is-block"
            value={activeState.block || 'P'}
            disabled={!isVisual}
            aria-label="Gaya paragraf"
            onMouseDown={saveSelection}
            onChange={(e) => exec('formatBlock', `<${e.target.value}>`)}
          >
            {BLOCK_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            className="bdp-wys-select"
            value={FONT_OPTIONS.some((f) => activeState.fontName?.toLowerCase().includes(f.value.split(',')[0].toLowerCase())) ? FONT_OPTIONS.find((f) => activeState.fontName?.toLowerCase().includes(f.value.split(',')[0].toLowerCase()))?.value : ''}
            disabled={!isVisual}
            aria-label="Jenis font"
            onMouseDown={saveSelection}
            onChange={(e) => { if (e.target.value) applyInlineStyle('fontFamily', e.target.value); }}
          >
            {FONT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select
            className="bdp-wys-select is-size"
            defaultValue=""
            disabled={!isVisual}
            aria-label="Ukuran teks"
            onMouseDown={saveSelection}
            onChange={(e) => { if (e.target.value) applyInlineStyle('fontSize', e.target.value); e.target.value = ''; }}
          >
            {SIZE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <Divider />
        <div className="bdp-wys-group">
          <ToolButton title="Tebal (Ctrl+B)" active={activeState.bold} disabled={!isVisual} onClick={() => exec('bold')}><strong>B</strong></ToolButton>
          <ToolButton title="Miring (Ctrl+I)" active={activeState.italic} disabled={!isVisual} onClick={() => exec('italic')}><em>I</em></ToolButton>
          <ToolButton title="Garis bawah (Ctrl+U)" active={activeState.underline} disabled={!isVisual} onClick={() => exec('underline')}><u>U</u></ToolButton>
          <ToolButton title="Coret" active={activeState.strike} disabled={!isVisual} onClick={() => exec('strikeThrough')}><s>S</s></ToolButton>
          <ToolButton title="Superskrip" disabled={!isVisual} onClick={() => exec('superscript')}>x²</ToolButton>
          <ToolButton title="Subskrip" disabled={!isVisual} onClick={() => exec('subscript')}>x₂</ToolButton>
          <label className="bdp-wys-color" title="Warna teks">
            <span style={{ color: '#dc2626', fontWeight: 800 }}>A</span>
            <input type="color" defaultValue="#18181b" disabled={!isVisual} onMouseDown={saveSelection} onChange={(e) => exec('foreColor', e.target.value)} aria-label="Warna teks" />
          </label>
          <select
            className="bdp-wys-select is-highlight"
            defaultValue=""
            disabled={!isVisual}
            aria-label="Warna sorotan"
            title="Sorotan teks (highlight)"
            onMouseDown={saveSelection}
            onChange={(e) => { if (e.target.value) exec('hiliteColor', e.target.value); e.target.value = ''; }}
          >
            <option value="">Sorot</option>
            {HIGHLIGHT_COLORS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <Divider />
        <div className="bdp-wys-group">
          <ToolButton title="Rata kiri" active={activeState.justifyLeft} disabled={!isVisual} onClick={() => exec('justifyLeft')}>☰</ToolButton>
          <ToolButton title="Rata tengah" active={activeState.justifyCenter} disabled={!isVisual} onClick={() => exec('justifyCenter')}>≡</ToolButton>
          <ToolButton title="Rata kanan" active={activeState.justifyRight} disabled={!isVisual} onClick={() => exec('justifyRight')}>☰</ToolButton>
          <ToolButton title="Rata kanan-kiri (justify)" active={activeState.justifyFull} disabled={!isVisual} onClick={() => exec('justifyFull')}>☷</ToolButton>
        </div>
        <Divider />
        <div className="bdp-wys-group">
          <ToolButton title="Daftar poin" active={activeState.ul} disabled={!isVisual} onClick={() => exec('insertUnorderedList')}>• List</ToolButton>
          <ToolButton title="Daftar nomor" active={activeState.ol} disabled={!isVisual} onClick={() => exec('insertOrderedList')}>1. List</ToolButton>
          <ToolButton title="Kurangi inden" disabled={!isVisual} onClick={() => exec('outdent')}>⇤</ToolButton>
          <ToolButton title="Tambah inden" disabled={!isVisual} onClick={() => exec('indent')}>⇥</ToolButton>
        </div>
        <Divider />
        <div className="bdp-wys-group">
          <ToolButton title="Sisipkan / ubah tautan" disabled={!isVisual} onClick={insertLink}>🔗</ToolButton>
          <ToolButton title="Hapus tautan" disabled={!isVisual} onClick={() => exec('unlink')}>⛓</ToolButton>

          <div className="bdp-wys-popover-wrap">
            <ToolButton title="Sisipkan gambar" active={showImageMenu} disabled={!isVisual} onClick={() => { saveSelection(); setShowImageMenu((v) => !v); setShowTableMenu(false); }}>🖼</ToolButton>
            {showImageMenu && isVisual ? (
              <div className="bdp-wys-popover" onMouseDown={(e) => e.stopPropagation()}>
                <strong>Sisipkan Gambar</strong>
                <input type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://… URL gambar" />
                <input type="text" value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Keterangan / teks alternatif" />
                <div className="bdp-wys-popover-actions">
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleImageUpload} />
                  <button type="button" className="bdp-btn-secondary" onClick={() => fileRef.current?.click()} disabled={uploadingImg}>
                    {uploadingImg ? 'Mengunggah…' : 'Unggah File'}
                  </button>
                  <button type="button" className="bdp-btn-primary" disabled={!imageUrl.trim() || uploadingImg} onClick={() => insertImageTag(imageUrl.trim(), imageAlt)}>
                    Sisipkan URL
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="bdp-wys-popover-wrap">
            <ToolButton title="Sisipkan tabel" active={showTableMenu} disabled={!isVisual} onClick={() => { saveSelection(); setShowTableMenu((v) => !v); setShowImageMenu(false); }}>▦</ToolButton>
            {showTableMenu && isVisual ? (
              <div className="bdp-wys-popover" onMouseDown={(e) => e.stopPropagation()}>
                <strong>Sisipkan Tabel</strong>
                <div className="bdp-wys-popover-grid">
                  <label>Baris <input type="number" min="1" max="12" value={tableRows} onChange={(e) => setTableRows(e.target.value)} /></label>
                  <label>Kolom <input type="number" min="1" max="8" value={tableCols} onChange={(e) => setTableCols(e.target.value)} /></label>
                </div>
                <button type="button" className="bdp-btn-primary" onClick={insertTable}>Buat Tabel {tableRows}×{tableCols}</button>
              </div>
            ) : null}
          </div>

          <ToolButton title="Garis pemisah horizontal" disabled={!isVisual} onClick={() => exec('insertHorizontalRule')}>―</ToolButton>
          <ToolButton title="Bersihkan format" disabled={!isVisual} onClick={() => exec('removeFormat')}>Tx</ToolButton>
        </div>
      </div>

      {isVisual ? (
        <div className="bdp-word-page-wrap">
          <div
            ref={editorRef}
            className="bdp-word-page bdp-ed-prose"
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Isi artikel"
            data-placeholder={placeholder}
            onInput={syncFromDom}
            onBlur={saveSelection}
            onKeyUp={saveSelection}
            onMouseUp={saveSelection}
          />
        </div>
      ) : (
        <textarea
          className="bdp-word-source"
          value={sourceHtml}
          onChange={(e) => setSourceHtml(e.target.value)}
          spellCheck={false}
          aria-label="Sumber HTML artikel"
        />
      )}

      <div className="bdp-word-statusbar">
        <span><strong>{stats.words}</strong> kata</span>
        <span><strong>{stats.chars}</strong> karakter</span>
        <span>± <strong>{readingMinutes}</strong> menit baca</span>
        <span className="bdp-word-toc-count"><strong>{stats.headings.length}</strong> bagian di Daftar Isi</span>
      </div>
    </div>
  );
}

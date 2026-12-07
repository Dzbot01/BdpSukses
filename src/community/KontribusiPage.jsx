import { useState, useEffect, useCallback, useMemo } from '../reactHooks.js';
import { usePortal } from '../store.jsx';
import { api } from '../api.js';
import { getAssetUrl, withBase } from '../mediaInterceptor.js';
import { DEFAULT_DEVELOPER_NOTE } from '../defaults.js';
import { CommunityShell, Modal, Notice, MediaUploadInput, formatRupiah, parseRupiahInput, formatDateTimeIndo } from './ui.jsx';

export const DOMAIN_OPTIONS = [
  { value: 'com', label: 'Ganti Domain pake .com biar profesional' },
  { value: 'myid', label: 'Mungkin my.id masih Worth it' },
];

const COM_AMOUNT = 3111;
const QUICK_AMOUNTS = [5000, 10000, 25000, 50000];

function domainLabel(choice) {
  return DOMAIN_OPTIONS.find((o) => o.value === choice)?.label || choice;
}

function StatusBadge({ status }) {
  const ok = status === 'sukses';
  return (
    <span className={`bdp-contrib-status ${ok ? 'is-sukses' : 'is-proses'}`}>
      <span className="bdp-contrib-dot" aria-hidden="true" />
      {ok ? 'sukses' : 'proses'}
    </span>
  );
}

export function KontribusiPage() {
  const { user, isAdmin, config, applyConfig } = usePortal();
  const [donorName, setDonorName] = useState(user?.name || '');
  const [domainChoice, setDomainChoice] = useState('com');
  const [customAmountRaw, setCustomAmountRaw] = useState('10.000');
  const [note, setNote] = useState('');

  const [data, setData] = useState({ stats: null, wall: [], mine: [], all: null });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(null);

  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [qrisOpen, setQrisOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');

  const [adminFilter, setAdminFilter] = useState('all');
  const [busyId, setBusyId] = useState('');

  const [devEditOpen, setDevEditOpen] = useState(false);
  const [devNoteDraft, setDevNoteDraft] = useState(config.kontribusi?.developerNote || DEFAULT_DEVELOPER_NOTE);
  const [bannerDraft, setBannerDraft] = useState('');
  const [savingDev, setSavingDev] = useState(false);

  const bannerUrl = getAssetUrl('kontribusi.banner');
  const qrisUrl = getAssetUrl('kontribusi.qris');
  const developerNote = config.kontribusi?.developerNote || DEFAULT_DEVELOPER_NOTE;

  useEffect(() => { if (user?.name && !donorName) setDonorName(user.name); }, [user?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const amount = domainChoice === 'com' ? COM_AMOUNT : parseRupiahInput(customAmountRaw);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.listContributions(isAdmin);
      setData({ stats: res.stats, wall: res.wall || [], mine: res.mine || [], all: res.all || null });
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { if (user) load(); }, [user, load]);

  const stats = data.stats || { total: 0, sukses: 0, proses: 0, comVotes: 0, myidVotes: 0, suksesAmount: 0 };
  const totalVotes = Math.max(0, (stats.comVotes || 0) + (stats.myidVotes || 0));
  const comPct = totalVotes ? Math.round((stats.comVotes / totalVotes) * 100) : 50;
  const myidPct = totalVotes ? 100 - comPct : 50;

  const filteredAdminItems = useMemo(() => {
    const list = data.all || [];
    return adminFilter === 'all' ? list : list.filter((i) => i.status === adminFilter);
  }, [data.all, adminFilter]);

  const handleOpenQris = (e) => {
    e.preventDefault();
    setNotice(null);
    setPayError('');
    if (!donorName.trim()) {
      setNotice({ type: 'error', text: 'Isi nama Anda terlebih dahulu sebelum membayar.' });
      return;
    }
    if (domainChoice === 'myid' && amount < 1) {
      setNotice({ type: 'error', text: 'Masukkan nominal kontribusi minimal Rp 1 untuk opsi my.id.' });
      return;
    }
    setQrisOpen(true);
  };

  const handleConfirmPaid = async () => {
    setSubmitting(true);
    setPayError('');
    try {
      const res = await api.createContribution({
        donorName: donorName.trim(),
        domainChoice,
        amount,
        note: note.trim(),
      });
      setQrisOpen(false);
      setNote('');
      setNotice({
        type: 'success',
        text: `Terima kasih, ${res.item.donorName}! Kontribusi ${formatRupiah(res.item.amount)} tercatat dengan status "proses" dan menunggu verifikasi admin menjadi "sukses".`,
      });
      await load();
    } catch (err) {
      setPayError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const changeStatus = async (item, nextStatus) => {
    setBusyId(item.id);
    setNotice(null);
    try {
      await api.updateContribution(item.id, nextStatus);
      setNotice({
        type: 'success',
        text: `Kontribusi ${item.donorName} (${formatRupiah(item.amount)}) diperbarui menjadi "${nextStatus}".`,
      });
      await load();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId('');
    }
  };

  const removeContribution = async (item) => {
    if (!window.confirm(`Hapus catatan kontribusi ${item.donorName} (${formatRupiah(item.amount)})? Tindakan ini tidak dapat dibatalkan.`)) return;
    setBusyId(item.id);
    try {
      await api.deleteContribution(item.id);
      await load();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId('');
    }
  };

  const openDevEditor = () => {
    setDevNoteDraft(developerNote);
    setBannerDraft(bannerUrl);
    setDevEditOpen(true);
  };

  const saveDevSettings = async (e) => {
    e.preventDefault();
    setSavingDev(true);
    setNotice(null);
    try {
      await api.saveSettings({ kontribusi: { developerNote: devNoteDraft.trim(), bannerUrl: bannerDraft.trim() } });
      const res = await api.getConfig();
      applyConfig(res);
      setDevEditOpen(false);
      setNotice({ type: 'success', text: 'Banner & Catatan Developer berhasil diperbarui.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSavingDev(false);
    }
  };

  return (
    <CommunityShell
      title="Kontribusi"
      eyebrow="Dukung Rumah Digital Kita"
      subtitle="Bantu biaya domain & pengembangan portal BDP 2023–2026 sambil memberikan suara untuk masa depan domain kita."
      requireAuth
      requireAnyPermission
      wide
      actions={
        isAdmin ? (
          <button type="button" className="bdp-btn-secondary" onClick={openDevEditor}>
            ⚙️ Atur Banner &amp; Catatan
          </button>
        ) : null
      }
    >
      <Notice notice={notice} onDismiss={() => setNotice(null)} />

      {/* Banner foto modal di bagian atas */}
      <section className="bdp-contrib-banner" aria-label="Banner Kontribusi">
        <button type="button" className="bdp-contrib-banner-btn" onClick={() => setBannerModalOpen(true)} title="Klik untuk melihat foto banner ukuran penuh">
          <img src={bannerUrl} alt="Banner Kontribusi BDP 2023-2026" />
          <span className="bdp-contrib-banner-overlay">
            <span className="bdp-contrib-banner-tag">BDP 2023–2026 · Gotong Royong</span>
            <strong>Bersama Menjaga Kenangan Tetap Daring</strong>
            <span className="bdp-contrib-banner-zoom">🔍 Lihat Foto Penuh</span>
          </span>
        </button>
      </section>

      {/* Catatan developer */}
      <section className="bdp-dev-note" aria-labelledby="catatan-dev-title">
        <div className="bdp-dev-note-icon" aria-hidden="true">💻</div>
        <div>
          <p className="bdp-com-eyebrow" style={{ marginBottom: '0.25rem' }}>Dari Developer</p>
          <h2 id="catatan-dev-title">Catatan Developer</h2>
          <p className="bdp-dev-note-text">{developerNote}</p>
        </div>
      </section>

      {/* Statistik opini domain */}
      <section className="bdp-com-panel bdp-opinion-panel" aria-labelledby="opinion-stats-title">
        <div className="bdp-opinion-head">
          <div>
            <h2 id="opinion-stats-title" className="bdp-com-panel-title">Suara Komunitas untuk Domain</h2>
            <p className="bdp-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.875rem' }}>
              {totalVotes} opini masuk · {stats.sukses} kontribusi terverifikasi ({formatRupiah(stats.suksesAmount)}) · {stats.proses} menunggu verifikasi
            </p>
          </div>
        </div>
        <div className="bdp-opinion-bar" role="img" aria-label={`${comPct}% memilih ganti .com, ${myidPct}% memilih my.id masih worth it`}>
          <div className="is-com" style={{ width: `${comPct}%` }} />
          <div className="is-myid" style={{ width: `${myidPct}%` }} />
        </div>
        <div className="bdp-opinion-legend">
          <div>
            <span className="bdp-opinion-swatch is-com" />
            <strong>.com lebih profesional</strong>
            <span>{stats.comVotes} suara ({totalVotes ? comPct : 0}%)</span>
          </div>
          <div>
            <span className="bdp-opinion-swatch is-myid" />
            <strong>my.id masih worth it</strong>
            <span>{stats.myidVotes} suara ({totalVotes ? myidPct : 0}%)</span>
          </div>
        </div>
      </section>

      <div className="bdp-contrib-grid">
        {/* Form Kontribusi */}
        <section className="bdp-com-panel" aria-labelledby="form-kontribusi-title">
          <h2 id="form-kontribusi-title" className="bdp-com-panel-title">Form Kontribusi</h2>
          <p className="bdp-muted" style={{ margin: '0.25rem 0 1.25rem', fontSize: '0.875rem' }}>
            Isi data di bawah, klik <strong>Bayar</strong> untuk memindai QRIS, lalu konfirmasi setelah transfer berhasil.
          </p>
          <form onSubmit={handleOpenQris}>
            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="kontribusi-nama">Nama *</label>
              <input
                id="kontribusi-nama"
                type="text"
                value={donorName}
                maxLength={120}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="Nama yang ditampilkan di catatan kontribusi"
                required
              />
            </div>

            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="kontribusi-domain">Opini Domain *</label>
              <select id="kontribusi-domain" value={domainChoice} onChange={(e) => setDomainChoice(e.target.value)} required>
                {DOMAIN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="kontribusi-nominal">Nominal Kontribusi</label>
              {domainChoice === 'com' ? (
                <>
                  <div className="bdp-locked-amount">
                    <span>Rp.</span>
                    <strong>3.111</strong>
                    <span className="bdp-locked-pill">🔒 Otomatis untuk .com</span>
                  </div>
                  <input id="kontribusi-nominal" type="text" value="Rp. 3.111" readOnly aria-readonly="true" className="bdp-sr-only-input" tabIndex={-1} />
                  <p className="bdp-field-hint">Nominal terkunci <strong>Rp. 3.111</strong> sebagai dukungan simbolis patungan ganti domain .com.</p>
                </>
              ) : (
                <>
                  <div className="bdp-amount-input-wrap">
                    <span>Rp</span>
                    <input
                      id="kontribusi-nominal"
                      type="text"
                      inputMode="numeric"
                      value={customAmountRaw}
                      onChange={(e) => {
                        const n = parseRupiahInput(e.target.value);
                        setCustomAmountRaw(n ? n.toLocaleString('id-ID') : '');
                      }}
                      placeholder="Contoh: 10.000"
                      aria-describedby="kontribusi-nominal-hint"
                      required
                    />
                  </div>
                  <div className="bdp-quick-amounts" aria-label="Pilihan nominal cepat">
                    {QUICK_AMOUNTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        className={amount === q ? 'is-active' : ''}
                        onClick={() => setCustomAmountRaw(q.toLocaleString('id-ID'))}
                      >
                        {formatRupiah(q)}
                      </button>
                    ))}
                  </div>
                  <p id="kontribusi-nominal-hint" className="bdp-field-hint">Nominal bebas sesuai kerelaan Anda (minimal Rp 1).</p>
                </>
              )}
            </div>

            <div className="bdp-com-field">
              <label className="bdp-com-label" htmlFor="kontribusi-catatan">Pesan / Catatan (opsional)</label>
              <textarea
                id="kontribusi-catatan"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Semangat Dimas & tim dev BDP! 🔥"
              />
            </div>

            <button type="submit" className="bdp-btn-primary bdp-btn-block bdp-pay-btn">
              Bayar {formatRupiah(amount)} via QRIS →
            </button>
          </form>
        </section>

        <div className="bdp-contrib-side">
          {/* Riwayat kontribusi saya */}
          <section className="bdp-com-panel" aria-labelledby="riwayat-saya-title">
            <h2 id="riwayat-saya-title" className="bdp-com-panel-title">Riwayat Kontribusi Saya</h2>
            {loading ? (
              <p className="bdp-muted">Memuat riwayat…</p>
            ) : loadError ? (
              <p className="bdp-field-error">{loadError}</p>
            ) : data.mine.length ? (
              <ul className="bdp-contrib-history">
                {data.mine.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{formatRupiah(item.amount)}</strong>
                      <span>{domainLabel(item.domainChoice)}</span>
                      <small>{formatDateTimeIndo(item.createdAt)}</small>
                    </div>
                    <StatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bdp-muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                Belum ada kontribusi tercatat. Setelah Anda membayar &amp; mengonfirmasi, statusnya akan tampil di sini sebagai <strong>proses</strong>.
              </p>
            )}
          </section>

          {/* Papan apresiasi donatur sukses */}
          <section className="bdp-com-panel" aria-labelledby="apresiasi-title">
            <h2 id="apresiasi-title" className="bdp-com-panel-title">💛 Terima Kasih, Donatur!</h2>
            {data.wall.length ? (
              <ul className="bdp-contrib-wall">
                {data.wall.map((w, idx) => (
                  <li key={`${w.donorName}-${w.confirmedAt}-${idx}`}>
                    <span className="bdp-contrib-wall-avatar" aria-hidden="true">{w.donorName.charAt(0).toUpperCase()}</span>
                    <div>
                      <strong>{w.donorName}</strong>
                      <small>{w.domainChoice === 'com' ? 'Tim .com profesional 🚀' : 'Tim my.id worth it 💙'} · {formatDateTimeIndo(w.confirmedAt)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bdp-muted" style={{ margin: 0, fontSize: '0.875rem' }}>Jadilah donatur pertama yang namanya tampil di papan apresiasi ini setelah diverifikasi admin!</p>
            )}
          </section>
        </div>
      </div>

      {/* Panel Verifikasi Admin */}
      {isAdmin ? (
        <section className="bdp-com-panel" style={{ marginTop: '1.5rem' }} aria-labelledby="admin-kontribusi-title">
          <div className="bdp-com-panel-head" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 id="admin-kontribusi-title" className="bdp-com-panel-title">Verifikasi Kontribusi (Admin)</h2>
              <p className="bdp-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.85rem' }}>
                Cocokkan dana masuk di merchant QRIS Boosteryuk (NMID ID1026490960824), lalu ubah status <strong>proses</strong> → <strong>sukses</strong>.
              </p>
            </div>
            <div className="bdp-com-chip-group" role="group" aria-label="Filter status kontribusi">
              {[['all', 'Semua'], ['proses', 'Proses'], ['sukses', 'Sukses']].map(([val, lbl]) => (
                <button key={val} type="button" className={adminFilter === val ? 'is-active' : ''} onClick={() => setAdminFilter(val)}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <div className="bdp-table-wrap" style={{ marginTop: '1rem' }}>
            <table className="bdp-admin-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Nama &amp; Akun</th>
                  <th>Opini Domain</th>
                  <th>Nominal</th>
                  <th>Catatan</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdminItems.map((item) => (
                  <tr key={item.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTimeIndo(item.createdAt)}</td>
                    <td>
                      <strong>{item.donorName}</strong>
                      {item.user?.name && item.user.name !== item.donorName ? (
                        <small style={{ display: 'block', color: '#71717a' }}>Akun: {item.user.name}</small>
                      ) : null}
                    </td>
                    <td>{domainLabel(item.domainChoice)}</td>
                    <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatRupiah(item.amount)}</td>
                    <td>{item.note || '—'}</td>
                    <td><StatusBadge status={item.status} /></td>
                    <td>
                      <div className="bdp-row-actions">
                        {item.status === 'proses' ? (
                          <button type="button" disabled={busyId === item.id} onClick={() => changeStatus(item, 'sukses')}>
                            ✓ Tandai Sukses
                          </button>
                        ) : (
                          <button type="button" disabled={busyId === item.id} onClick={() => changeStatus(item, 'proses')}>
                            ↺ Jadikan Proses
                          </button>
                        )}
                        <button type="button" className="is-danger" disabled={busyId === item.id} onClick={() => removeContribution(item)}>
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!filteredAdminItems.length ? (
                  <tr>
                    <td colSpan={7} className="bdp-muted">Belum ada kontribusi pada filter ini.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Modal Pratinjau Foto Banner */}
      <Modal open={bannerModalOpen} onClose={() => setBannerModalOpen(false)} title="Banner Kontribusi BDP 2023–2026" wide>
        <img src={bannerUrl} alt="Banner Kontribusi BDP 2023-2026 ukuran penuh" className="bdp-contrib-banner-full" />
      </Modal>

      {/* Modal Pembayaran QRIS Boosteryuk */}
      <Modal
        open={qrisOpen}
        onClose={() => { if (!submitting) setQrisOpen(false); }}
        title="Pembayaran QRIS"
        subtitle="Pindai kode QRIS Boosteryuk di bawah menggunakan aplikasi pembayaran apa pun."
        footer={
          <div className="bdp-com-modal-actions-split">
            <a href={withBase('/assets/portal/qris-kontribusi.png')} download="QRIS-Kontribusi-BDP.png" className="bdp-btn-secondary" target="_blank" rel="noopener noreferrer">
              ⬇ Simpan QRIS
            </a>
            <button type="button" className="bdp-btn-primary" onClick={handleConfirmPaid} disabled={submitting}>
              {submitting ? 'Mencatat…' : '✓ Saya Sudah Bayar'}
            </button>
          </div>
        }
      >
        <div className="bdp-qris-summary">
          <div><span>Nama</span><strong>{donorName.trim()}</strong></div>
          <div><span>Opini</span><strong>{domainLabel(domainChoice)}</strong></div>
          <div className="is-total"><span>Total Bayar</span><strong>{domainChoice === 'com' ? 'Rp. 3.111' : formatRupiah(amount)}</strong></div>
        </div>
        {domainChoice === 'com' ? (
          <p className="bdp-qris-warning">
            ⚠️ Pastikan Anda memasukkan nominal tepat <strong>Rp 3.111</strong> di aplikasi pembayaran agar mudah diverifikasi admin.
          </p>
        ) : null}
        <div className="bdp-qris-frame">
          <img src={qrisUrl} alt="Kode QRIS Boosteryuk NMID ID1026490960824" />
        </div>
        <ol className="bdp-qris-steps">
          <li>Buka GoPay, OVO, DANA, ShopeePay, BCA mobile, Livin&apos;, atau aplikasi pembayaran QRIS lain.</li>
          <li>Pindai QRIS <strong>Boosteryuk</strong> (NMID ID1026490960824) di atas.</li>
          <li>Masukkan nominal <strong>{domainChoice === 'com' ? 'Rp 3.111' : formatRupiah(amount)}</strong> lalu selesaikan pembayaran.</li>
          <li>Setelah pembayaran berhasil, klik <strong>✓ Saya Sudah Bayar</strong>. Status akan tercatat <strong>proses</strong> hingga diverifikasi admin menjadi <strong>sukses</strong>.</li>
        </ol>
        {payError ? <p className="bdp-field-error" role="alert">{payError}</p> : null}
      </Modal>

      {/* Modal Edit Banner & Catatan Developer (Admin) */}
      <Modal open={devEditOpen} onClose={() => setDevEditOpen(false)} title="Atur Banner & Catatan Developer" wide>
        <form onSubmit={saveDevSettings}>
          <MediaUploadInput
            label="URL Foto Banner Kontribusi"
            value={bannerDraft}
            onChange={setBannerDraft}
            hint="Tampil sebagai banner modal di bagian atas halaman Kontribusi. Tersimpan juga di slot aset kontribusi.banner."
          />
          <div className="bdp-com-field">
            <label className="bdp-com-label" htmlFor="dev-note-edit">Catatan Developer</label>
            <textarea id="dev-note-edit" rows={6} maxLength={4000} value={devNoteDraft} onChange={(e) => setDevNoteDraft(e.target.value)} required />
            <p className="bdp-field-hint">{devNoteDraft.length}/4000 karakter</p>
          </div>
          <div className="bdp-com-form-actions">
            <button type="submit" className="bdp-btn-primary" disabled={savingDev}>{savingDev ? 'Menyimpan…' : 'Simpan Pengaturan'}</button>
            <button type="button" className="bdp-btn-secondary" onClick={() => setDevEditOpen(false)} disabled={savingDev}>Batal</button>
          </div>
        </form>
      </Modal>
    </CommunityShell>
  );
}

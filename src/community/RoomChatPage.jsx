import { useState, useEffect, useCallback, useMemo, useRef } from '../reactHooks.js';
import { usePortal } from '../store.jsx';
import { api } from '../api.js';
import { Link, useLocation, useNavigate } from '../router.js';
import { CommunityShell, Modal, Notice, Avatar, formatClock, formatDateTimeIndo } from './ui.jsx';

function LockIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function GlobeIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function UsersIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function PinInput({ value, onChange, id, autoFocus = false, label = 'PIN 6 Digit' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="bdp-pin-wrap">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]{6}"
        maxLength={6}
        value={value}
        autoFocus={autoFocus}
        placeholder="••••••"
        aria-label={label}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="bdp-pin-input"
      />
      <button type="button" className="bdp-pin-toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Sembunyikan PIN' : 'Tampilkan PIN'}>
        {show ? '🙈' : '👁'}
      </button>
    </div>
  );
}

function CreateRoomModal({ open, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [maxMembers, setMaxMembers] = useState(20);
  const [isPrivate, setIsPrivate] = useState(false);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setError(''); setPin(''); }
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Nama room wajib diisi.');
    if (isPrivate && !/^\d{6}$/.test(pin)) return setError('PIN room privat wajib tepat 6 digit angka.');
    setBusy(true);
    try {
      const res = await api.createRoom({ name: name.trim(), maxMembers: Number(maxMembers), isPrivate, pin: isPrivate ? pin : '' });
      setName('');
      setMaxMembers(20);
      setIsPrivate(false);
      setPin('');
      onClose();
      onCreated(res.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} title="Buat Room Chat Baru" subtitle="Buat ruang ngobrol publik atau privat bersama teman-teman BDP.">
      <form onSubmit={submit}>
        <div className="bdp-com-field">
          <label className="bdp-com-label" htmlFor="room-name">Nama Room *</label>
          <input id="room-name" type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Kangen BDP 2026 / Bahas Kerjaan & PKL" required />
        </div>

        <div className="bdp-com-field">
          <label className="bdp-com-label" htmlFor="room-max">Maksimal User: <strong>{maxMembers} orang</strong></label>
          <div className="bdp-room-range-row">
            <input id="room-max" type="range" min={2} max={100} value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value))} />
            <input type="number" min={2} max={100} value={maxMembers} aria-label="Jumlah maksimal user (angka)" onChange={(e) => setMaxMembers(Math.min(100, Math.max(2, Number(e.target.value) || 2)))} />
          </div>
          <p className="bdp-field-hint">Antara 2 hingga 100 anggota dalam satu room.</p>
        </div>

        <div className="bdp-com-field">
          <span className="bdp-com-label">Privasi Room</span>
          <div className="bdp-privacy-options" role="radiogroup" aria-label="Privasi room">
            <label className={`bdp-privacy-card ${!isPrivate ? 'is-active' : ''}`}>
              <input type="radio" name="room-privacy" checked={!isPrivate} onChange={() => setIsPrivate(false)} />
              <GlobeIcon size={20} />
              <strong>Publik</strong>
              <span>Semua user login bisa langsung bergabung tanpa PIN.</span>
            </label>
            <label className={`bdp-privacy-card ${isPrivate ? 'is-active' : ''}`}>
              <input type="radio" name="room-privacy" checked={isPrivate} onChange={() => setIsPrivate(true)} />
              <LockIcon size={20} />
              <strong>Privat (PIN)</strong>
              <span>Terkunci — hanya yang tahu PIN 6 digit bisa masuk.</span>
            </label>
          </div>
        </div>

        {isPrivate ? (
          <div className="bdp-com-field">
            <label className="bdp-com-label" htmlFor="room-pin">PIN Room (Tepat 6 Digit Angka) *</label>
            <PinInput id="room-pin" value={pin} onChange={setPin} label="PIN room baru 6 digit" />
            <p className="bdp-field-hint">Bagikan PIN ini hanya kepada teman yang ingin Anda ajak masuk.</p>
          </div>
        ) : null}

        <p className="bdp-field-hint">
          ℹ️ Riwayat chat tersimpan selama room aktif. Saat Anda menutup/membubarkan room, <strong>seluruh histori chat dihapus permanen</strong>.
        </p>
        {error ? <p className="bdp-field-error" role="alert">{error}</p> : null}
        <div className="bdp-com-form-actions">
          <button type="submit" className="bdp-btn-primary" disabled={busy}>{busy ? 'Membuat Room…' : 'Buat & Masuk Room'}</button>
          <button type="button" className="bdp-btn-secondary" onClick={onClose} disabled={busy}>Batal</button>
        </div>
      </form>
    </Modal>
  );
}

function JoinPinModal({ room, onClose, onJoined }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setPin(''); setError(''); }, [room?.id]);

  const submit = async (e) => {
    e.preventDefault();
    if (!room) return;
    if (!/^\d{6}$/.test(pin)) return setError('Masukkan tepat 6 digit angka PIN.');
    setBusy(true);
    setError('');
    try {
      await api.joinRoom(room.id, pin);
      onJoined(room.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(room)}
      onClose={() => { if (!busy) onClose(); }}
      title={`🔒 Room Terkunci: ${room?.name || ''}`}
      subtitle={`Room privat oleh ${room?.creatorName || 'Anggota BDP'} · ${room?.memberCount ?? 0}/${room?.maxMembers ?? 0} user`}
    >
      <form onSubmit={submit}>
        <div className="bdp-com-field">
          <label className="bdp-com-label" htmlFor="join-pin">Masukkan PIN 6 Digit</label>
          <PinInput id="join-pin" value={pin} onChange={setPin} autoFocus label="PIN untuk bergabung ke room privat" />
        </div>
        {error ? <p className="bdp-field-error" role="alert">{error}</p> : null}
        <div className="bdp-com-form-actions">
          <button type="submit" className="bdp-btn-primary" disabled={busy || pin.length !== 6}>{busy ? 'Memeriksa PIN…' : 'Buka & Gabung Room'}</button>
          <button type="button" className="bdp-btn-secondary" onClick={onClose} disabled={busy}>Batal</button>
        </div>
      </form>
    </Modal>
  );
}

function RoomsGridView() {
  const { user, isAdmin, openLogin } = usePortal();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [pinRoom, setPinRoom] = useState(null);
  const [joiningId, setJoiningId] = useState('');
  const [notice, setNotice] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.listRooms();
      setItems(res.items || []);
      setError('');
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') load(true);
    }, 12000);
    return () => clearInterval(t);
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (filter === 'public' && r.isPrivate) return false;
      if (filter === 'private' && !r.isPrivate) return false;
      if (filter === 'mine' && !(r.isMember || r.isCreator)) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.creatorName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, filter, search]);

  const enterRoom = async (room) => {
    if (room.isMember || (isAdmin && user)) {
      navigate(`/room-chat/${room.id}`);
      return;
    }
    if (!user) { openLogin(); return; }
    if (room.isFull) {
      setNotice({ type: 'error', text: `Room "${room.name}" sudah penuh (${room.memberCount}/${room.maxMembers} user).` });
      return;
    }
    if (room.isPrivate) { setPinRoom(room); return; }
    setJoiningId(room.id);
    setNotice(null);
    try {
      await api.joinRoom(room.id);
      navigate(`/room-chat/${room.id}`);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      await load(true);
    } finally {
      setJoiningId('');
    }
  };

  return (
    <CommunityShell
      title="Room Chat"
      eyebrow="Ngobrol Langsung · BDP 2023–2026"
      subtitle="Gabung ke ruang diskusi yang sedang aktif atau buat room publik / privat dengan PIN 6 digit Anda sendiri."
      wide
      actions={
        <button type="button" className="bdp-btn-primary" onClick={() => { if (!user) openLogin(); else setCreateOpen(true); }}>
          + Buat Room
        </button>
      }
    >
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
      {!user ? (
        <div className="bdp-admin-banner is-warning" role="status">
          Anda sedang melihat sebagai tamu. <button type="button" className="bdp-com-inline-link" onClick={openLogin}>Masuk dengan Google</button> untuk membuat room, bergabung, dan mengirim pesan.
        </div>
      ) : null}

      <div className="bdp-com-toolbar">
        <div className="bdp-com-chip-group" role="group" aria-label="Filter room">
          {[['all', 'Semua Room'], ['public', '🌐 Publik'], ['private', '🔒 Privat'], ...(user ? [['mine', '✓ Room Saya']] : [])].map(([val, lbl]) => (
            <button key={val} type="button" className={filter === val ? 'is-active' : ''} onClick={() => setFilter(val)}>
              {lbl}
            </button>
          ))}
        </div>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama room atau pembuat…" aria-label="Cari room" className="bdp-com-search" />
      </div>

      {loading ? (
        <p className="bdp-muted">Memuat daftar room aktif…</p>
      ) : error ? (
        <div className="bdp-admin-banner is-error" role="alert">{error}</div>
      ) : filtered.length ? (
        <div className="bdp-room-grid">
          {filtered.map((room) => {
            const pct = Math.min(100, Math.round((room.memberCount / room.maxMembers) * 100));
            return (
              <article key={room.id} className={`bdp-room-card ${room.isPrivate ? 'is-private' : 'is-public'} ${room.isFull && !room.isMember ? 'is-full' : ''}`}>
                <div className="bdp-room-card-top">
                  <span className={`bdp-room-privacy-pill ${room.isPrivate ? 'is-private' : 'is-public'}`}>
                    {room.isPrivate ? <><LockIcon size={13} /> Privat · PIN</> : <><GlobeIcon size={13} /> Publik</>}
                  </span>
                  {room.isMember ? <span className="bdp-room-joined-pill">✓ Bergabung</span> : null}
                  {room.isFull && !room.isMember ? <span className="bdp-room-full-pill">Penuh</span> : null}
                </div>
                <h2 className="bdp-room-card-title">{room.name}</h2>
                <div className="bdp-room-creator">
                  <Avatar src={room.creatorAvatar} name={room.creatorName} size={24} />
                  <span>Host: <Link to={`/profil/${room.creatorId}`}>{room.creatorName}</Link>{room.isCreator ? ' (Anda)' : ''}</span>
                </div>

                <div className="bdp-room-members-info">
                  <div className="bdp-room-members-count">
                    <span><UsersIcon size={15} /> <strong>{room.memberCount}</strong> / {room.maxMembers} user</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="bdp-room-capacity-track"><div style={{ width: `${pct}%` }} /></div>
                  <div className="bdp-room-avatar-stack">
                    {room.previewMembers?.length ? (
                      <>
                        {room.previewMembers.map((m) => <Avatar key={m.id} src={m.avatar} name={m.name} size={28} />)}
                        {room.memberCount > room.previewMembers.length ? <span className="bdp-room-more-count">+{room.memberCount - room.previewMembers.length}</span> : null}
                        <span className="bdp-room-stack-label">{room.previewMembers.slice(0, 2).map((m) => m.name.split(' ')[0]).join(', ')}{room.memberCount > 2 ? '…' : ''} di dalam</span>
                      </>
                    ) : (
                      <span className="bdp-muted" style={{ fontSize: '0.8125rem' }}>Belum ada anggota</span>
                    )}
                  </div>
                </div>

                <div className="bdp-room-card-foot">
                  <small>{formatDateTimeIndo(room.createdAt)}</small>
                  <button
                    type="button"
                    className={`bdp-btn-primary bdp-room-enter-btn ${room.isFull && !room.isMember ? 'is-disabled' : ''}`}
                    disabled={joiningId === room.id || (room.isFull && !room.isMember && !isAdmin)}
                    onClick={() => enterRoom(room)}
                  >
                    {joiningId === room.id
                      ? 'Bergabung…'
                      : room.isMember
                        ? 'Buka Chat →'
                        : room.isFull && !isAdmin
                          ? 'Room Penuh'
                          : room.isPrivate
                            ? '🔒 Masukkan PIN'
                            : 'Gabung Room →'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bdp-com-empty">
          <span aria-hidden="true" style={{ fontSize: '2.5rem' }}>💬</span>
          <h2>{items.length ? 'Tidak ada room yang cocok' : 'Belum ada room yang aktif'}</h2>
          <p>{items.length ? 'Coba ubah kata kunci pencarian atau filter room.' : 'Jadilah yang pertama membuka ruang ngobrol untuk teman-teman BDP!'}</p>
          <button type="button" className="bdp-btn-primary" onClick={() => { if (!user) openLogin(); else setCreateOpen(true); }}>
            + Buat Room Pertama
          </button>
        </div>
      )}

      <CreateRoomModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(id) => navigate(`/room-chat/${id}`)} />
      <JoinPinModal room={pinRoom} onClose={() => setPinRoom(null)} onJoined={(id) => { setPinRoom(null); navigate(`/room-chat/${id}`); }} />
    </CommunityShell>
  );
}

function RoomDetailView({ roomId }) {
  const { user, isAdmin, openLogin } = usePortal();
  const navigate = useNavigate();
  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [closedInfo, setClosedInfo] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pin, setPin] = useState('');
  const [membersOpen, setMembersOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const listRef = useRef(null);
  const stickToBottomRef = useRef(true);

  const scrollBottom = useCallback((smooth = false) => {
    const el = listRef.current;
    if (el) el.scrollTo?.({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    else if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const loadRoom = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.getRoom(roomId);
      setRoom(res.room);
      setMessages(res.messages || []);
      setClosedInfo('');
      setError('');
      if (!silent || stickToBottomRef.current) {
        requestAnimationFrame(() => scrollBottom(Boolean(silent)));
      }
      return res;
    } catch (err) {
      if (err.status === 404) {
        setClosedInfo(err.message || 'Room ini sudah ditutup / dibubarkan. Seluruh histori chat-nya telah dihapus.');
        setRoom(null);
        setMessages([]);
      } else if (!silent) {
        setError(err.message);
      }
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, [roomId, scrollBottom]);

  useEffect(() => {
    setLoading(true);
    setClosedInfo('');
    setRoom(null);
    setMessages([]);
    stickToBottomRef.current = true;
    loadRoom();
  }, [loadRoom]);

  const canPoll = Boolean(room?.canRead && !closedInfo);
  useEffect(() => {
    if (!canPoll) return undefined;
    const t = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') loadRoom(true);
    }, 3000);
    return () => clearInterval(t);
  }, [canPoll, loadRoom]);

  const handleJoin = async (e) => {
    e?.preventDefault();
    if (!user) { openLogin(); return; }
    if (room?.isPrivate && !/^\d{6}$/.test(pin)) {
      setNotice({ type: 'error', text: 'Masukkan PIN 6 digit angka untuk room privat ini.' });
      return;
    }
    setJoining(true);
    setNotice(null);
    try {
      await api.joinRoom(roomId, room?.isPrivate ? pin : '');
      setPin('');
      stickToBottomRef.current = true;
      await loadRoom();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setJoining(false);
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await api.sendRoomMessage(roomId, text);
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === res.item.id) ? prev : [...prev, res.item]));
      stickToBottomRef.current = true;
      requestAnimationFrame(() => scrollBottom(true));
    } catch (err) {
      if (err.status === 404) loadRoom(true);
      else setNotice({ type: 'error', text: err.message });
    } finally {
      setSending(false);
    }
  };

  const onComposerKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleDeleteMessage = async (msg) => {
    try {
      await api.deleteRoomMessage(msg.id);
      setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const handleLeave = async () => {
    if (!window.confirm('Keluar dari room ini? Anda dapat bergabung kembali kapan saja selama room masih aktif.')) return;
    setActionBusy(true);
    try {
      await api.leaveRoom(roomId);
      navigate('/room-chat');
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      setActionBusy(false);
    }
  };

  const handleClose = async () => {
    if (!window.confirm(`Tutup & bubarkan room "${room?.name}"?\n\nPERINGATAN: SELURUH histori chat di room ini akan DIHAPUS PERMANEN dan semua anggota akan dikeluarkan. Tindakan ini tidak dapat dibatalkan.`)) return;
    setActionBusy(true);
    try {
      await api.closeRoom(roomId);
      navigate('/room-chat');
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      setActionBusy(false);
    }
  };

  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  if (loading) {
    return (
      <CommunityShell title="Room Chat">
        <p className="bdp-muted">Memuat room…</p>
      </CommunityShell>
    );
  }

  if (closedInfo || error || !room) {
    return (
      <CommunityShell title="Room Chat">
        <div className="bdp-com-gate">
          <span className="bdp-com-gate-icon" aria-hidden="true">🚪</span>
          <h2>{closedInfo ? 'Room Telah Ditutup' : 'Tidak Dapat Membuka Room'}</h2>
          <p>{closedInfo || error || 'Room tidak ditemukan.'}</p>
          <Link to="/room-chat" className="bdp-btn-primary">← Kembali ke Daftar Room</Link>
        </div>
      </CommunityShell>
    );
  }

  const canManageClose = room.isCreator || isAdmin;

  return (
    <CommunityShell title={room.name} eyebrow="Room Chat Aktif" wide>
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
      <div className="bdp-chat-shell">
        <header className="bdp-chat-header">
          <div className="bdp-chat-header-left">
            <Link to="/room-chat" className="bdp-com-icon-btn" aria-label="Kembali ke daftar room">←</Link>
            <div>
              <div className="bdp-chat-title-row">
                <h2>{room.name}</h2>
                <span className={`bdp-room-privacy-pill ${room.isPrivate ? 'is-private' : 'is-public'}`}>
                  {room.isPrivate ? <><LockIcon size={12} /> Privat</> : <><GlobeIcon size={12} /> Publik</>}
                </span>
              </div>
              <button type="button" className="bdp-chat-member-trigger" onClick={() => setMembersOpen(true)}>
                <UsersIcon size={14} /> {room.memberCount}/{room.maxMembers} anggota · Host: {room.creatorName}
              </button>
            </div>
          </div>
          <div className="bdp-chat-header-actions">
            <button type="button" className="bdp-btn-secondary bdp-btn-sm" onClick={() => setMembersOpen(true)}>👥 Anggota</button>
            {user && room.isMember && !room.isCreator ? (
              <button type="button" className="bdp-btn-secondary bdp-btn-sm" onClick={handleLeave} disabled={actionBusy}>Keluar</button>
            ) : null}
            {user && canManageClose ? (
              <button type="button" className="bdp-btn-danger bdp-btn-sm" onClick={handleClose} disabled={actionBusy} title="Bubarkan room & hapus seluruh histori chat">
                Tutup &amp; Hapus Room
              </button>
            ) : null}
          </div>
        </header>

        {!room.canRead ? (
          <div className="bdp-chat-join-gate">
            <span style={{ fontSize: '2.5rem' }} aria-hidden="true">{room.isPrivate ? '🔒' : '💬'}</span>
            <h3>{room.isPrivate ? 'Room ini terkunci dengan PIN' : 'Bergabung untuk ikut mengobrol'}</h3>
            <p>
              {room.memberCount} dari {room.maxMembers} slot terisi. Histori percakapan hanya dapat dilihat oleh anggota room.
            </p>
            {user ? (
              <form onSubmit={handleJoin} className="bdp-chat-join-form">
                {room.isPrivate ? <PinInput id="detail-join-pin" value={pin} onChange={setPin} label="PIN 6 digit room" /> : null}
                <button type="submit" className="bdp-btn-primary" disabled={joining || room.isFull || (room.isPrivate && pin.length !== 6)}>
                  {joining ? 'Bergabung…' : room.isFull ? 'Room Sudah Penuh' : 'Gabung ke Room'}
                </button>
              </form>
            ) : (
              <button type="button" className="bdp-btn-primary" onClick={openLogin}>Masuk dengan Google untuk Bergabung</button>
            )}
          </div>
        ) : (
          <>
            <div ref={listRef} className="bdp-chat-messages" onScroll={onListScroll} aria-live="polite" aria-label="Riwayat pesan room">
              <div className="bdp-chat-history-note">
                🔒 Histori chat tersimpan selama room ini aktif &amp; akan <strong>dihapus otomatis saat room ditutup</strong>.
              </div>
              {messages.map((msg, idx) => {
                const mine = msg.userId === user?.id;
                const prev = messages[idx - 1];
                const showAuthor = !mine && (!prev || prev.userId !== msg.userId);
                return (
                  <div key={msg.id} className={`bdp-chat-msg ${mine ? 'is-mine' : 'is-other'} ${showAuthor ? 'is-first' : ''}`}>
                    {!mine ? (
                      showAuthor ? (
                        <Link to={`/profil/${msg.userId}`} title={`Profil ${msg.authorName}`}><Avatar src={msg.authorAvatar} name={msg.authorName} size={32} /></Link>
                      ) : <span style={{ width: 32, flexShrink: 0 }} />
                    ) : null}
                    <div className="bdp-chat-bubble-wrap">
                      {showAuthor ? (
                        <Link to={`/profil/${msg.userId}`} className="bdp-chat-author">
                          {msg.authorName}{msg.userId === room.creatorId ? <em> · Host</em> : null}
                        </Link>
                      ) : null}
                      <div className="bdp-chat-bubble">
                        <p>{msg.body}</p>
                        <div className="bdp-chat-bubble-meta">
                          <time dateTime={msg.createdAt}>{formatClock(msg.createdAt)}</time>
                          {(mine || isAdmin) ? (
                            <button type="button" onClick={() => handleDeleteMessage(msg)} aria-label="Hapus pesan" title="Hapus pesan">🗑</button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {!messages.length ? (
                <div className="bdp-chat-empty-msgs">
                  <p>Belum ada pesan. Sapa teman-temanmu untuk memulai percakapan! 👋</p>
                </div>
              ) : null}
            </div>

            {room.isMember ? (
              <form className="bdp-chat-composer" onSubmit={handleSend}>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.slice(0, 2000))}
                  onKeyDown={onComposerKeyDown}
                  placeholder="Tulis pesan… (Enter untuk kirim, Shift+Enter baris baru)"
                  rows={1}
                  maxLength={2000}
                  aria-label="Tulis pesan"
                />
                <button type="submit" className="bdp-btn-primary bdp-chat-send" disabled={sending || !draft.trim()} aria-label="Kirim pesan">
                  {sending ? '…' : 'Kirim ➤'}
                </button>
              </form>
            ) : (
              <div className="bdp-chat-readonly-bar">
                Anda melihat room ini sebagai <strong>{isAdmin ? 'Admin (moderator)' : 'pengunjung'}</strong>.{' '}
                {!isAdmin ? (
                  <button type="button" className="bdp-com-inline-link" onClick={handleJoin} disabled={joining}>Bergabung untuk mengirim pesan →</button>
                ) : null}
              </div>
            )}
          </>
        )}
      </div>

      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={`Anggota Room (${room.memberCount}/${room.maxMembers})`} subtitle={room.name}>
        <ul className="bdp-member-list">
          {(room.members || []).map((m) => (
            <li key={m.id}>
              <Link to={`/profil/${m.id}`}><Avatar src={m.avatar} name={m.name} size={40} /></Link>
              <div>
                <Link to={`/profil/${m.id}`} className="bdp-member-name">
                  <strong>{m.name}</strong>
                  {m.id === user?.id ? <span className="bdp-muted"> (Anda)</span> : null}
                </Link>
                {m.headline || m.occupation ? <small>{m.headline || m.occupation}</small> : null}
              </div>
              {m.isCreator ? <span className="bdp-role-pill is-admin">Host</span> : null}
            </li>
          ))}
        </ul>
      </Modal>
    </CommunityShell>
  );
}

export function RoomChatPage() {
  const { pathname } = useLocation();
  const match = pathname.match(/^\/room-chat\/([^/]+)$/);
  if (match) return <RoomDetailView roomId={decodeURIComponent(match[1])} />;
  return <RoomsGridView />;
}

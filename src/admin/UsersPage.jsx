import { useState, useEffect, useCallback } from '../reactHooks.js';
import { AdminLayout } from './AdminLayout.jsx';
import { api } from '../api.js';
import { usePortal } from '../store.jsx';
import { PRIMARY_ADMIN_EMAIL } from '../defaults.js';

function formatDateTime(value) {
  if (!value) return 'Belum pernah';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function UsersPage() {
  const { isAdmin, user: currentUser } = usePortal();
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({ totalUsers: 0, totalAdmins: 0, activeLast7Days: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const perPage = 15;
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    setErrorCode('');
    try {
      const res = await api.listUsers({ q: debouncedSearch, role: roleFilter, page, perPage });
      setItems(res.items || []);
      setTotal(res.total || 0);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, debouncedSearch, roleFilter, page]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  const changeRole = async (target, nextRole) => {
    if (target.isPrimaryAdmin) return;
    if (target.id === currentUser?.id && nextRole !== 'admin') {
      if (!window.confirm('Anda akan menurunkan peran akun Anda sendiri menjadi User dan kehilangan akses Admin Panel. Lanjutkan?')) return;
    }
    setBusyId(target.id);
    setNotice(null);
    try {
      await api.updateUser(target.id, { role: nextRole });
      setNotice({ type: 'success', text: `Peran ${target.full_name || target.email} diubah menjadi ${nextRole === 'admin' ? 'Admin' : 'User'}.` });
      if (target.id === currentUser?.id && nextRole !== 'admin') window.location.assign('/');
      else await load();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId('');
    }
  };

  const toggleStatus = async (target) => {
    if (target.isPrimaryAdmin || target.id === currentUser?.id) return;
    const next = target.status === 'suspended' ? 'active' : 'suspended';
    if (next === 'suspended' && !window.confirm(`Nonaktifkan akses admin/penulisan untuk ${target.email}?`)) return;
    setBusyId(target.id);
    setNotice(null);
    try {
      await api.updateUser(target.id, { status: next });
      setNotice({ type: 'success', text: `Status akun diperbarui menjadi ${next === 'active' ? 'Aktif' : 'Nonaktif'}.` });
      await load();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId('');
    }
  };

  return (
    <AdminLayout
      title="Data User"
      subtitle={`Pantau seluruh pengguna yang masuk dengan Google, atur peran User / Admin, dan kelola status akun. Admin utama: ${PRIMARY_ADMIN_EMAIL}`}
    >
      {!isAdmin ? null : (
        <>
          <div className="bdp-stat-grid">
            <div className="bdp-stat-box">
              <span>Total Pengguna</span>
              <strong>{stats.totalUsers}</strong>
              <small>Akun Google terdaftar</small>
            </div>
            <div className="bdp-stat-box">
              <span>Admin</span>
              <strong>{stats.totalAdmins}</strong>
              <small>Memiliki akses Admin Panel</small>
            </div>
            <div className="bdp-stat-box">
              <span>Aktif 7 Hari Terakhir</span>
              <strong>{stats.activeLast7Days}</strong>
              <small>Login dalam seminggu terakhir</small>
            </div>
            <div className="bdp-stat-box">
              <span>User Biasa</span>
              <strong>{Math.max(0, stats.totalUsers - stats.totalAdmins)}</strong>
              <small>Akses membaca &amp; komunitas</small>
            </div>
          </div>

          {notice ? <div className={`bdp-admin-banner is-${notice.type}`} role="status">{notice.text}</div> : null}

          <div className="bdp-filter-bar">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau alamat email…"
              aria-label="Cari nama atau email user"
            />
            <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} aria-label="Filter peran">
              <option value="">Semua Peran</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>
          </div>

          {error ? (
            <div className="bdp-admin-banner is-error" role="alert">
              <strong>Gagal memuat data user:</strong> {error}
              {errorCode === 'SCHEMA_MISSING' ? (
                <p style={{ margin: '0.5rem 0 0' }}>
                  Jalankan <code>supabase/migrations/20261206000000_init_bdp_portal.sql</code> lalu <code>supabase/seed.sql</code> di SQL Editor proyek Supabase Anda.
                </p>
              ) : null}
            </div>
          ) : loading ? (
            <p className="bdp-muted">Memuat data pengguna…</p>
          ) : (
            <>
              <div className="bdp-table-wrap">
                <table className="bdp-admin-table bdp-users-table">
                  <thead>
                    <tr>
                      <th>Pengguna</th>
                      <th>Peran</th>
                      <th>Status</th>
                      <th>Artikel</th>
                      <th>Login Terakhir</th>
                      <th style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((u) => {
                      const locked = Boolean(u.isPrimaryAdmin || String(u.email).toLowerCase() === PRIMARY_ADMIN_EMAIL);
                      const isSelf = u.id === currentUser?.id;
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="bdp-user-cell">
                              {u.avatar_url ? (
                                <img src={u.avatar_url} alt="" referrerPolicy="no-referrer" />
                              ) : (
                                <span className="bdp-user-cell-fallback">{(u.full_name || u.email || 'U').charAt(0).toUpperCase()}</span>
                              )}
                              <div>
                                <strong>
                                  {u.full_name || 'Tanpa Nama'}
                                  {isSelf ? <em className="bdp-you-tag"> (Anda)</em> : null}
                                </strong>
                                <small>{u.email}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`bdp-role-pill ${u.role === 'admin' ? 'is-admin' : 'is-user'}`}>
                              {locked ? 'Admin Utama' : u.role === 'admin' ? 'Admin' : 'User'}
                            </span>
                          </td>
                          <td>
                            <span className={`bdp-status-pill ${u.status === 'suspended' ? 'is-archived' : 'is-published'}`}>
                              {u.status === 'suspended' ? 'Nonaktif' : 'Aktif'}
                            </span>
                          </td>
                          <td>{u.articleCount || 0}</td>
                          <td>{formatDateTime(u.last_sign_in_at)}</td>
                          <td>
                            <div className="bdp-row-actions">
                              {locked ? (
                                <small className="bdp-muted" title="Email admin utama tidak dapat diubah perannya">🔒 Terkunci</small>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === u.id}
                                    onClick={() => changeRole(u, u.role === 'admin' ? 'user' : 'admin')}
                                  >
                                    {u.role === 'admin' ? 'Jadikan User' : 'Jadikan Admin'}
                                  </button>
                                  {!isSelf ? (
                                    <button
                                      type="button"
                                      className={u.status === 'suspended' ? '' : 'is-danger'}
                                      disabled={busyId === u.id}
                                      onClick={() => toggleStatus(u)}
                                    >
                                      {u.status === 'suspended' ? 'Aktifkan' : 'Nonaktifkan'}
                                    </button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!items.length ? (
                      <tr>
                        <td colSpan={6} className="bdp-muted">
                          Belum ada pengguna yang cocok. Pengguna akan otomatis tercatat setelah pertama kali masuk dengan Google.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 ? (
                <div className="bdp-pagination">
                  <button type="button" className="bdp-btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Sebelumnya</button>
                  <span>Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> ({total} user)</span>
                  <button type="button" className="bdp-btn-secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Berikutnya →</button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </AdminLayout>
  );
}

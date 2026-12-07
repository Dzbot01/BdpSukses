/**
 * Klien API same-origin ke Cloudflare Worker (`/api/*`).
 * Tidak ada kunci Supabase di sisi browser — semuanya disimpan di Cloudflare Secrets.
 */

export class ApiError extends Error {
  constructor(message, status = 500, code = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 0, 'NETWORK');
  }
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    throw new ApiError(data?.error || `Permintaan gagal (HTTP ${res.status}).`, res.status, data?.code || '');
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  getConfig: () => request('/api/config'),
  getMe: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  listArticles: (all = false) => request(`/api/articles${all ? '?all=1' : ''}`),
  getArticle: (slug) => request(`/api/articles/${encodeURIComponent(slug)}`),
  createArticle: (payload) => request('/api/articles', { method: 'POST', body: payload }),
  updateArticle: (id, payload) => request(`/api/articles/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  deleteArticle: (id, archive = false) =>
    request(`/api/articles/${encodeURIComponent(id)}${archive ? '?mode=archive' : ''}`, { method: 'DELETE' }),
  getCatalog: () => request('/api/admin/catalog'),
  saveAssets: (items) => request('/api/admin/assets', { method: 'PUT', body: { items } }),
  resetAsset: (slotKey) => request(`/api/admin/assets/${encodeURIComponent(slotKey)}`, { method: 'DELETE' }),
  saveSettings: (payload) => request('/api/admin/settings', { method: 'PUT', body: payload }),
  listUsers: ({ q = '', role = '', page = 1, perPage = 25 } = {}) => {
    const params = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    if (q) params.set('q', q);
    if (role) params.set('role', role);
    return request(`/api/admin/users?${params.toString()}`);
  },
  updateUser: (id, patch) => request(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch }),
  uploadMedia: (dataUrl) => request('/api/admin/upload', { method: 'POST', body: { dataUrl } }),

  // Profil & media pengguna
  getProfile: (id) => request(`/api/profile${id ? `?id=${encodeURIComponent(id)}` : ''}`),
  saveProfile: (payload) => request('/api/profile', { method: 'PUT', body: payload }),
  uploadUserMedia: (dataUrl, context = 'content') => request('/api/upload', { method: 'POST', body: { dataUrl, context } }),

  // Kontribusi (QRIS)
  listContributions: (all = false) => request(`/api/contributions${all ? '?all=1' : ''}`),
  createContribution: (payload) => request('/api/contributions', { method: 'POST', body: payload }),
  updateContribution: (id, status) => request(`/api/contributions/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } }),
  deleteContribution: (id) => request(`/api/contributions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Room Chat
  listRooms: () => request('/api/rooms'),
  createRoom: (payload) => request('/api/rooms', { method: 'POST', body: payload }),
  getRoom: (id) => request(`/api/rooms/${encodeURIComponent(id)}`),
  joinRoom: (id, pin = '') => request(`/api/rooms/${encodeURIComponent(id)}/join`, { method: 'POST', body: { pin } }),
  leaveRoom: (id) => request(`/api/rooms/${encodeURIComponent(id)}/leave`, { method: 'POST' }),
  closeRoom: (id) => request(`/api/rooms/${encodeURIComponent(id)}/close`, { method: 'POST' }),
  sendRoomMessage: (id, text) => request(`/api/rooms/${encodeURIComponent(id)}/messages`, { method: 'POST', body: { body: text } }),
  deleteRoomMessage: (messageId) => request(`/api/rooms/messages/${encodeURIComponent(messageId)}`, { method: 'DELETE' }),

  // Sorotan (1 per user)
  listHighlights: () => request('/api/highlights'),
  createHighlight: (payload) => request('/api/highlights', { method: 'POST', body: payload }),
  updateHighlight: (userId, payload) => request(`/api/highlights/${encodeURIComponent(userId)}`, { method: 'PUT', body: payload }),
  deleteHighlight: (userId) => request(`/api/highlights/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
};

export function loginWithGoogle(nextPath) {
  const next = nextPath || `${window.location.pathname}${window.location.search}${window.location.hash}` || '/';
  window.location.assign(`/api/auth/google?next=${encodeURIComponent(next)}`);
}

export function fileToDataUrl(file, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('File tidak ditemukan.'));
    if (file.size > maxBytes) {
      const mb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      return reject(new Error(`Ukuran file maksimal ${mb} MB.`));
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

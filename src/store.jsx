/* global j */
/**
 * PortalProvider — state global untuk konfigurasi situs (gambar/media, musik, modal AI)
 * serta sesi autentikasi user/admin. Ditempatkan membungkus aplikasi di dalam AudioProvider.
 */
import { api } from './api.js';
import { installMediaInterceptor, setAssetOverrides } from './mediaInterceptor.js';
import { DEFAULT_SITE_CONFIG } from './defaults.js';
import { AuthModal } from './auth/AuthModal.jsx';

const { createContext, useContext, useState, useEffect, useCallback, useMemo } = j;

const PortalContext = createContext(null);

export const EMPTY_PERMISSIONS = Object.freeze({
  canWrite: false,
  canEdit: false,
  canUpload: false,
  hasAny: false,
});

export function getUserPermissions(user) {
  if (!user || user.status === 'suspended') return EMPTY_PERMISSIONS;
  if (user.role === 'admin') {
    return { canWrite: true, canEdit: true, canUpload: true, hasAny: true };
  }
  const p = user.permissions || {};
  const canWrite = Boolean(p.canWrite);
  const canEdit = Boolean(p.canEdit);
  const canUpload = Boolean(p.canUpload);
  return { canWrite, canEdit, canUpload, hasAny: Boolean(p.hasAny || canWrite || canEdit || canUpload) };
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    return {
      config: DEFAULT_SITE_CONFIG,
      configLoaded: false,
      supabaseConfigured: false,
      user: null,
      authLoaded: true,
      isAdmin: false,
      permissions: EMPTY_PERMISSIONS,
      canWrite: false,
      canEdit: false,
      canUpload: false,
      hasAnyPermission: false,
      loginModalOpen: false,
      openLogin: () => {},
      closeLogin: () => {},
      logout: async () => {},
      applyConfig: () => {},
      refreshConfig: async () => {},
      refreshUser: async () => {},
      setUser: () => {},
    };
  }
  return ctx;
}

function applyRuntimeConfig(cfg) {
  const merged = {
    ...DEFAULT_SITE_CONFIG,
    ...(cfg || {}),
    music: { ...DEFAULT_SITE_CONFIG.music, ...(cfg?.music || {}) },
    ai_modal: { ...DEFAULT_SITE_CONFIG.ai_modal, ...(cfg?.ai_modal || {}) },
    kontribusi: { ...DEFAULT_SITE_CONFIG.kontribusi, ...(cfg?.kontribusi || {}) },
    assets: cfg?.assets || {},
  };
  setAssetOverrides(merged.assets);
  if (merged.music?.url && typeof window !== 'undefined') {
    window.__BDP_MUSIC_URL__ = merged.music.url;
    window.dispatchEvent(new CustomEvent('bdp:music-changed', { detail: merged.music }));
  }
  return merged;
}

function consumeAuthErrorQuery() {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  const err = url.searchParams.get('auth_error');
  if (err) {
    url.searchParams.delete('auth_error');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
  return err || '';
}

export function PortalProvider({ children }) {
  installMediaInterceptor();

  const [config, setConfig] = useState(() => applyRuntimeConfig(null));
  const [configLoaded, setConfigLoaded] = useState(false);
  const [user, setUser] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [authError, setAuthError] = useState(() => consumeAuthErrorQuery());

  useEffect(() => {
    if (authError) setLoginModalOpen(true);
  }, [authError]);

  const refreshConfig = useCallback(async () => {
    try {
      const remote = await api.getConfig();
      const next = applyRuntimeConfig(remote);
      setConfig(next);
      return next;
    } catch {
      return config;
    } finally {
      setConfigLoaded(true);
    }
  }, [config]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.getMe();
      setUser(data?.user || null);
      return data?.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.getConfig().catch(() => null),
      api.getMe().catch(() => ({ user: null })),
    ]).then(([remoteCfg, me]) => {
      if (cancelled) return;
      if (remoteCfg) setConfig(applyRuntimeConfig(remoteCfg));
      setConfigLoaded(true);
      setUser(me?.user || null);
      setAuthLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const logout = useCallback(async () => {
    try { await api.logout(); } catch { /* tetap bersihkan state lokal */ }
    setUser(null);
  }, []);

  const openLogin = useCallback(() => setLoginModalOpen(true), []);
  const closeLogin = useCallback(() => { setLoginModalOpen(false); setAuthError(''); }, []);
  const applyConfig = useCallback((partial) => {
    setConfig((prev) => applyRuntimeConfig({ ...prev, ...partial }));
  }, []);

  const permissions = useMemo(() => getUserPermissions(user), [user]);

  const value = useMemo(
    () => ({
      config,
      configLoaded,
      supabaseConfigured: Boolean(config.configured),
      user,
      authLoaded,
      isAdmin: user?.role === 'admin' && user?.status !== 'suspended',
      permissions,
      canWrite: permissions.canWrite,
      canEdit: permissions.canEdit,
      canUpload: permissions.canUpload,
      hasAnyPermission: permissions.hasAny,
      loginModalOpen,
      authError,
      openLogin,
      closeLogin,
      logout,
      applyConfig,
      refreshConfig,
      refreshUser,
      setUser,
    }),
    [config, configLoaded, user, authLoaded, permissions, loginModalOpen, authError, openLogin, closeLogin, logout, applyConfig, refreshConfig, refreshUser],
  );

  return (
    <PortalContext.Provider value={value}>
      {children}
      <AuthModal />
    </PortalContext.Provider>
  );
}

/* global j */
import { ARTIKEL_LIST } from './articles.js';
import { api } from '../api.js';

const { useState, useEffect, useCallback } = j;

let cache = null;
let inflight = null;
const listeners = new Set();

export function normalizeBundledArticle(art) {
  return {
    ...art,
    contentFormat: 'blocks',
    contentHtml: '',
    status: 'published',
    source: 'bundled',
  };
}

function mergeArticles(dbItems) {
  const map = new Map(ARTIKEL_LIST.map((a) => [a.slug, normalizeBundledArticle(a)]));
  for (const row of dbItems || []) {
    if (!row?.slug) continue;
    if (row.status === 'archived') {
      map.delete(row.slug);
      continue;
    }
    if (row.status === 'draft') continue;
    map.set(row.slug, row);
  }
  const all = [...map.values()];
  all.sort((a, b) => {
    if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
    return String(b.date || '').localeCompare(String(a.date || ''));
  });
  return all;
}

export async function fetchArticlesMerged({ force = false, all = false } = {}) {
  if (!force && cache && !all) return cache;
  if (inflight && !force) return inflight;
  inflight = (async () => {
    let dbItems = [];
    try {
      const res = await api.listArticles(all);
      dbItems = res?.items || [];
      if (all) {
        // Mode admin: tampilkan juga draft & arsip.
        const map = new Map(ARTIKEL_LIST.map((a) => [a.slug, normalizeBundledArticle(a)]));
        for (const row of dbItems) if (row?.slug) map.set(row.slug, row);
        const merged = [...map.values()].sort((a, b) => String(b.updatedAt || b.date || '').localeCompare(String(a.updatedAt || a.date || '')));
        if (!all) cache = merged;
        return merged;
      }
      cache = mergeArticles(dbItems);
      return cache;
    } catch {
      if (!cache) cache = mergeArticles([]);
      return cache;
    } finally {
      inflight = null;
      listeners.forEach((fn) => fn());
    }
  })();
  return inflight;
}

export function invalidateArticlesCache() {
  cache = null;
}

export function useArticles() {
  const [articles, setArticles] = useState(() => cache || mergeArticles([]));
  const [loading, setLoading] = useState(!cache);

  const reload = useCallback(async (force = true) => {
    setLoading(true);
    if (force) invalidateArticlesCache();
    const items = await fetchArticlesMerged({ force });
    setArticles(items);
    setLoading(false);
    return items;
  }, []);

  useEffect(() => {
    let active = true;
    const sync = () => { if (active && cache) setArticles(cache); };
    listeners.add(sync);
    if (!cache) {
      fetchArticlesMerged().then((items) => {
        if (!active) return;
        setArticles(items);
        setLoading(false);
      });
    }
    return () => { active = false; listeners.delete(sync); };
  }, []);

  return { articles, loading, reload };
}

export function formatDateIndo(article) {
  if (article?.dateLabel && article.source !== 'supabase') return article.dateLabel;
  const raw = article?.date || article?.publishedAt;
  if (!raw) return '';
  const d = new Date(raw.length === 10 ? `${raw}T00:00:00+07:00` : raw);
  if (Number.isNaN(d.getTime())) return article.dateLabel || raw;
  try {
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(d);
  } catch {
    return raw.slice(0, 10);
  }
}

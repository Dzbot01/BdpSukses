/* global A, j, wt, Oo, Ca */
/**
 * Halaman Artikel BDP 2023-2026 — desain editorial profesional (tanpa kartu kartun,
 * tanpa label di atas thumbnail, sidebar Daftar Isi dengan scroll-spy & progres baca).
 *
 * Mendukung dua format konten:
 *  - `blocks` : blok terstruktur bawaan (lead, heading, timeline, steps, table, figure, dll.)
 *  - `html`   : HTML dari editor WYSIWYG admin — disanitasi via sanitizeAndExtract() & otomatis
 *               menghasilkan Daftar Isi dari heading H2/H3/H4.
 */
import { ARTIKEL_CATEGORIES } from './articles.js';
import { assetUrl } from '../baseUrl.js';
import { sanitizeAndExtract } from '../sanitizeHtml.js';
import { usePortal } from '../store.jsx';
import { useArticles, formatDateIndo } from './useArticles.js';

const { useState, useEffect, useMemo, useRef } = j;
const motion = wt;
const Link = Oo;

const DEFAULT_TITLE = 'BDP 2023-2026 Community || The End Version';

function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} | Artikel BDP 2023-2026` : DEFAULT_TITLE;
    return () => { document.title = previous || DEFAULT_TITLE; };
  }, [title]);
}

/** Render aman untuk penekanan **tebal** pada blok terstruktur. */
function RichText({ text }) {
  if (!text || !text.includes('**')) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : part,
  );
}

export function ArtikelNavIcon({ size = 20, className = '' }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0V9a2 2 0 0 1 2-2h2" />
      <path d="M18 14h-8" />
      <path d="M15 18h-5" />
      <path d="M10 6h8v4h-8V6Z" />
    </svg>
  );
}

function ArrowRightIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function ArrowLeftIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" /><path d="m12 19-7-7 7-7" />
    </svg>
  );
}

function SearchIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function ClockIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

/**
 * Gambar artikel bersih tanpa label/badge apa pun di atas thumbnail.
 * Fallback halus bila CDN gagal dimuat.
 */
export function ArticleImage({ src, alt, title = 'Artikel BDP', className = '', imgClassName = '', eager = false }) {
  const [status, setStatus] = useState('loading');
  useEffect(() => { setStatus('loading'); }, [src]);

  if (!src) {
    return (
      <div className={`bdp-ed-thumb is-empty ${className}`.trim()} data-status="empty" aria-hidden="true">
        <ArtikelNavIcon size={28} />
      </div>
    );
  }

  return (
    <div className={`bdp-ed-thumb ${className}`.trim()} data-status={status}>
      {status !== 'loaded' && (
        <div className="bdp-ed-thumb-placeholder" aria-hidden={status === 'loaded'}>
          <ArtikelNavIcon size={26} />
          {status === 'error' ? <span>{title}</span> : null}
        </div>
      )}
      {status !== 'error' && (
        <img
          src={assetUrl(src)}
          alt={alt || title}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`bdp-ed-thumb-img ${status === 'loaded' ? 'is-loaded' : ''} ${imgClassName}`.trim()}
        />
      )}
    </div>
  );
}

function ReadMeta({ article, showDate = false }) {
  const dateText = formatDateIndo(article);
  return (
    <div className="bdp-ed-meta">
      <span className="bdp-ed-readtime"><ClockIcon />{article.readMinutes || 3} menit baca</span>
      {showDate && dateText ? (
        <>
          <span aria-hidden="true">·</span>
          <time dateTime={article.date}>{dateText}</time>
        </>
      ) : null}
    </div>
  );
}

function getArticleHeadings(article) {
  if (!article) return [];
  if (article.contentFormat === 'html' || (!article.blocks?.length && article.contentHtml)) {
    return sanitizeAndExtract(article.contentHtml || '').headings;
  }
  const list = (article.blocks || [])
    .filter((b) => b.type === 'heading' && b.id)
    .map((b) => ({ id: b.id, text: b.text, level: 2 }));
  if ((article.blocks || []).some((b) => b.type === 'sources')) {
    list.push({ id: 'artikel-sumber-heading', text: 'Sumber & Referensi', level: 2 });
  }
  return list;
}

// ============================================================================
// HALAMAN DAFTAR ARTIKEL — editorial bersih + sidebar Daftar Isi / Indeks Topik
// ============================================================================
export function ArtikelListPage() {
  useDocumentTitle('Artikel');
  const { isAdmin } = usePortal();
  const { articles, loading } = useArticles();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Semua');

  const categories = useMemo(() => {
    const dynamic = new Set(ARTIKEL_CATEGORIES.filter((c) => c !== 'Semua'));
    articles.forEach((a) => { if (a.category) dynamic.add(a.category); });
    return ['Semua', ...dynamic];
  }, [articles]);

  const countsByCategory = useMemo(() => {
    const map = { Semua: articles.length };
    articles.forEach((a) => { map[a.category] = (map[a.category] || 0) + 1; });
    return map;
  }, [articles]);

  const normalizedQuery = query.trim().toLowerCase();
  const isDefaultView = normalizedQuery === '' && category === 'Semua';

  const filtered = useMemo(() => articles.filter((article) => {
    if (category !== 'Semua' && article.category !== category) return false;
    if (!normalizedQuery) return true;
    const haystack = [article.title, article.shortTitle, article.excerpt, article.category, article.author, ...(article.tags || [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  }), [articles, category, normalizedQuery]);

  const featuredArticle = isDefaultView ? filtered.find((a) => a.featured) || null : null;
  const restArticles = featuredArticle ? filtered.filter((a) => a.slug !== featuredArticle.slug) : filtered;

  const scrollToSection = (id) => (e) => {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === 'function') {
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="bdp-ed bdp-ed-list-page">
      <div className="bdp-ed-container">
        <header className="bdp-ed-header">
          <div>
            <p className="bdp-ed-eyebrow">Wawasan &amp; Catatan</p>
            <h1>Artikel BDP</h1>
            <p className="bdp-ed-subtitle">
              Catatan mendalam seputar Praktik Kerja Lapangan (PKL), industri ritel modern, pelayanan prima,
              dan kompetensi Bisnis Daring &amp; Pemasaran 2023–2026.
            </p>
          </div>
          {isAdmin ? (
            <Link to="/admin/buat-artikel" className="bdp-ed-admin-cta">+ Tulis Artikel</Link>
          ) : null}
        </header>

        <div className="bdp-ed-list-layout">
          <main className="bdp-ed-main-col">
            <p className="bdp-ed-result-line" aria-live="polite">
              Menampilkan <strong>{filtered.length}</strong> dari <strong>{articles.length}</strong> artikel
              {category !== 'Semua' ? <> dalam topik <strong>{category}</strong></> : null}
              {normalizedQuery ? <> untuk <strong>&ldquo;{query.trim()}&rdquo;</strong></> : null}
              {loading ? <span className="bdp-ed-sync-hint"> · menyinkronkan…</span> : null}
            </p>

            {filtered.length === 0 ? (
              <div className="bdp-ed-empty">
                <h2>Tidak ada artikel yang cocok</h2>
                <p>Coba kata kunci lain seperti <strong>PKL</strong>, <strong>Yogya</strong>, atau <strong>pelayanan</strong>.</p>
                <button type="button" onClick={() => { setQuery(''); setCategory('Semua'); }} className="bdp-ed-text-btn">
                  Tampilkan Semua Artikel
                </button>
              </div>
            ) : (
              <>
                {featuredArticle ? (
                  <article id="sorotan-utama" className="bdp-ed-featured" data-article-slug={featuredArticle.slug}>
                    <Link to={`/artikel/${featuredArticle.slug}`} className="bdp-ed-featured-media" aria-label={featuredArticle.title}>
                      <ArticleImage src={featuredArticle.image} alt={featuredArticle.imageAlt} title={featuredArticle.shortTitle} eager />
                    </Link>
                    <div className="bdp-ed-featured-body">
                      <div className="bdp-ed-kicker-row">
                        <span className="bdp-ed-category-text">{featuredArticle.category}</span>
                        <span className="bdp-ed-featured-note">Sorotan Utama</span>
                      </div>
                      <h2>
                        <Link to={`/artikel/${featuredArticle.slug}`}>{featuredArticle.title}</Link>
                      </h2>
                      <p className="bdp-ed-excerpt">{featuredArticle.excerpt}</p>
                      <div className="bdp-ed-row-footer">
                        <ReadMeta article={featuredArticle} showDate />
                        <Link to={`/artikel/${featuredArticle.slug}`} className="bdp-ed-read-link">
                          Baca selengkapnya <ArrowRightIcon />
                        </Link>
                      </div>
                    </div>
                  </article>
                ) : null}

                <section id="semua-artikel" className="bdp-ed-rows" aria-label="Daftar artikel">
                  {restArticles.map((article) => (
                    <article key={article.slug} id={`artikel-item-${article.slug}`} className="bdp-ed-row" data-article-slug={article.slug}>
                      <Link to={`/artikel/${article.slug}`} className="bdp-ed-row-media" aria-label={article.title}>
                        <ArticleImage src={article.image} alt={article.imageAlt} title={article.shortTitle} />
                      </Link>
                      <div className="bdp-ed-row-body">
                        <span className="bdp-ed-category-text">{article.category}</span>
                        <h2>
                          <Link to={`/artikel/${article.slug}`}>{article.shortTitle || article.title}</Link>
                        </h2>
                        <p className="bdp-ed-excerpt">{article.excerpt}</p>
                        <div className="bdp-ed-row-footer">
                          <ReadMeta article={article} showDate />
                          <Link to={`/artikel/${article.slug}`} className="bdp-ed-read-link" aria-label={`Baca ${article.title}`}>
                            Baca <ArrowRightIcon size={15} />
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </section>
              </>
            )}
          </main>

          <aside className="bdp-ed-sidebar" aria-label="Navigasi dan daftar isi artikel">
            <div className="bdp-ed-sidebar-sticky">
              <div className="bdp-ed-search-box">
                <label htmlFor="artikel-search-input">Cari Artikel</label>
                <div className="bdp-ed-search-field">
                  <SearchIcon />
                  <input
                    id="artikel-search-input"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="PKL, Yogya, pelayanan…"
                  />
                  {query ? (
                    <button type="button" onClick={() => setQuery('')} aria-label="Hapus pencarian">✕</button>
                  ) : null}
                </div>
              </div>

              <nav className="bdp-ed-index" aria-label="Daftar isi halaman artikel">
                <h2>Daftar Isi</h2>
                <ol className="bdp-ed-index-sections">
                  {featuredArticle ? (
                    <li><a href="#sorotan-utama" onClick={scrollToSection('sorotan-utama')}>Sorotan Utama</a></li>
                  ) : null}
                  <li><a href="#semua-artikel" onClick={scrollToSection('semua-artikel')}>Semua Artikel ({filtered.length})</a></li>
                </ol>
                <ul className="bdp-ed-index-articles">
                  {filtered.map((article, idx) => (
                    <li key={article.slug}>
                      <Link to={`/artikel/${article.slug}`}>
                        <span className="bdp-ed-index-num">{String(idx + 1).padStart(2, '0')}</span>
                        <span>
                          <strong>{article.shortTitle || article.title}</strong>
                          <small>{article.category} · {article.readMinutes || 3} mnt</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="bdp-ed-topics" role="group" aria-label="Filter topik artikel">
                <h2>Topik</h2>
                <ul>
                  {categories.map((cat) => (
                    <li key={cat}>
                      <button
                        type="button"
                        aria-pressed={category === cat}
                        className={`bdp-ed-topic-btn ${category === cat ? 'is-active' : ''}`}
                        onClick={() => setCategory(cat)}
                      >
                        <span>{cat}</span>
                        <span className="bdp-ed-topic-count">{countsByCategory[cat] || 0}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PERENDER BLOK TERSTRUKTUR (artikel bawaan)
// ============================================================================
function ExternalCredit({ credit, creditUrl }) {
  if (!credit) return null;
  if (!creditUrl) return <span>{credit}</span>;
  return <a href={creditUrl} target="_blank" rel="noopener noreferrer">{credit}</a>;
}

function ArticleBlock({ block }) {
  switch (block.type) {
    case 'lead':
      return <p className="bdp-ed-lead"><RichText text={block.text} /></p>;
    case 'heading':
      return <h2 id={block.id}>{block.text}</h2>;
    case 'paragraph':
      return <p><RichText text={block.text} /></p>;
    case 'list': {
      const ListTag = block.style === 'number' ? 'ol' : 'ul';
      return (
        <ListTag>
          {block.items.map((item, i) => <li key={i}><RichText text={item} /></li>)}
        </ListTag>
      );
    }
    case 'callout':
      return (
        <aside className={`bdp-ed-callout is-${block.tone || 'info'}`}>
          {block.title ? <p className="bdp-ed-callout-title">{block.title}</p> : null}
          <p><RichText text={block.text} /></p>
        </aside>
      );
    case 'steps':
      return (
        <ol className="bdp-ed-steps">
          {block.items.map((step, i) => (
            <li key={i} className="bdp-ed-step">
              <div className="bdp-ed-step-num" aria-hidden="true">{i + 1}</div>
              <div className="bdp-ed-step-body">
                <span className="bdp-ed-step-label">Tahap {i + 1}</span>
                <h3>{step.title}</h3>
                <p><RichText text={step.text} /></p>
                {step.points?.length ? (
                  <ul>{step.points.map((point, pi) => <li key={pi}><RichText text={point} /></li>)}</ul>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      );
    case 'timeline':
      return (
        <ol className="bdp-ed-timeline">
          {block.items.map((item, i) => (
            <li key={i} className="bdp-ed-timeline-item">
              <span className="bdp-ed-timeline-year">{item.year}</span>
              <div>
                <h3>{item.title}</h3>
                <p><RichText text={item.text} /></p>
              </div>
            </li>
          ))}
        </ol>
      );
    case 'figure':
      return (
        <figure className="bdp-ed-figure">
          <ArticleImage src={block.src} alt={block.alt} />
          <figcaption>
            <span>{block.caption}</span>
            {block.credit ? <span className="bdp-ed-credit"> <ExternalCredit credit={block.credit} creditUrl={block.creditUrl} /></span> : null}
          </figcaption>
        </figure>
      );
    case 'table':
      return (
        <div className="bdp-ed-table-wrap" tabIndex={0} role="region" aria-label={block.caption || 'Tabel artikel'}>
          <table>
            {block.caption ? <caption>{block.caption}</caption> : null}
            <thead>
              <tr>{block.headers.map((header, i) => <th key={i} scope="col">{header}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>{row.map((cell, ci) => <td key={ci}><RichText text={cell} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'sources':
      return (
        <section className="bdp-ed-sources" aria-labelledby="artikel-sumber-heading">
          <h2 id="artikel-sumber-heading">Sumber &amp; Referensi</h2>
          <ul>
            {block.items.map((item, i) => (
              <li key={i}><a href={item.url} target="_blank" rel="noopener noreferrer">{item.label} ↗</a></li>
            ))}
          </ul>
        </section>
      );
    default:
      return null;
  }
}

export function ArticleProse({ article }) {
  const sanitized = useMemo(() => {
    if (article.contentFormat === 'html' || (!article.blocks?.length && article.contentHtml)) {
      return sanitizeAndExtract(article.contentHtml || '').html;
    }
    return null;
  }, [article]);

  if (sanitized !== null) {
    return <div className="bdp-ed-prose bdp-ed-html-prose" dangerouslySetInnerHTML={{ __html: sanitized }} />;
  }
  return (
    <div className="bdp-ed-prose">
      {(article.blocks || []).map((block, index) => (
        <ArticleBlock key={block.id || `${block.type}-${index}`} block={block} />
      ))}
    </div>
  );
}

// ============================================================================
// HALAMAN DETAIL ARTIKEL — progres baca + sidebar Daftar Isi profesional
// ============================================================================
export function ArtikelDetailPage() {
  const { pathname, hash } = Ca();
  const { isAdmin } = usePortal();
  const { articles, loading } = useArticles();

  const rawSlug = pathname.replace(/^\/artikel\/?/, '').split('/')[0];
  let slug = rawSlug;
  try { slug = decodeURIComponent(rawSlug); } catch { /* slug tak valid -> 404 */ }

  const article = useMemo(() => articles.find((a) => a.slug === slug) || null, [articles, slug]);
  useDocumentTitle(article ? (article.shortTitle || article.title) : 'Artikel Tidak Ditemukan');

  const [copied, setCopied] = useState(false);
  const [activeHeading, setActiveHeading] = useState('');
  const [progress, setProgress] = useState(0);
  const proseWrapRef = useRef(null);
  const copyTimerRef = useRef(null);

  const headings = useMemo(() => getArticleHeadings(article), [article]);
  const related = useMemo(() => {
    if (!article) return [];
    const sameCat = articles.filter((a) => a.slug !== article.slug && a.category === article.category);
    const others = articles.filter((a) => a.slug !== article.slug && a.category !== article.category);
    return [...sameCat, ...others].slice(0, 3);
  }, [articles, article]);

  useEffect(() => {
    setCopied(false);
    setActiveHeading(headings[0]?.id || '');
    return () => { if (copyTimerRef.current) clearTimeout(copyTimerRef.current); };
  }, [slug, headings]);

  // Scroll-spy + progres membaca.
  useEffect(() => {
    if (!article || typeof window === 'undefined') return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const wrap = proseWrapRef.current;
      if (wrap) {
        const rect = wrap.getBoundingClientRect();
        const total = Math.max(1, rect.height - window.innerHeight * 0.55);
        const passed = Math.min(Math.max(-rect.top + 140, 0), total);
        setProgress(Math.round((passed / total) * 100));
      }
      if (headings.length) {
        let current = headings[0].id;
        for (const h of headings) {
          const el = document.getElementById(h.id);
          if (el && el.getBoundingClientRect().top <= 160) current = h.id;
        }
        setActiveHeading(current);
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [article, headings]);

  // Pulihkan scroll #hash setelah refresh deep-link.
  useEffect(() => {
    if (!article || !hash) return undefined;
    const targetId = hash.slice(1);
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(raf);
  }, [article, hash]);

  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    let success = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        success = true;
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        success = document.execCommand('copy');
        document.body.removeChild(textarea);
      }
    } catch { success = false; }
    if (success) {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    }
  };

  if (!article) {
    return (
      <div className="bdp-ed bdp-ed-detail-page">
        <div className="bdp-ed-container is-narrow">
          <div className="bdp-ed-empty">
            <p className="bdp-ed-eyebrow">404</p>
            <h1>Artikel tidak ditemukan</h1>
            <p>{loading ? 'Memuat artikel…' : 'Artikel yang Anda cari mungkin telah dipindahkan, diarsipkan, atau tautannya kurang tepat.'}</p>
            <Link to="/artikel" className="bdp-ed-text-btn"><ArrowLeftIcon /> Kembali ke Daftar Artikel</Link>
          </div>
        </div>
      </div>
    );
  }

  const tocNav = (mobile = false) => (
    <nav className={`bdp-ed-toc ${mobile ? 'is-mobile' : ''}`} aria-label="Daftar isi artikel">
      <div className="bdp-ed-toc-head">
        <span>Daftar Isi</span>
        <span className="bdp-ed-toc-progress">{progress}%</span>
      </div>
      <div className="bdp-ed-toc-bar" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
      <ol>
        {headings.map((h) => (
          <li key={h.id} className={`is-level-${h.level || 2}`}>
            <a
              href={`#${h.id}`}
              className={activeHeading === h.id ? 'is-active' : ''}
              aria-current={activeHeading === h.id ? 'location' : undefined}
              onClick={() => setActiveHeading(h.id)}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ol>
      {article.tags?.length ? (
        <div className="bdp-ed-toc-tags">
          {article.tags.map((tag) => <span key={tag}>#{String(tag).replace(/\s+/g, '')}</span>)}
        </div>
      ) : null}
    </nav>
  );

  const authorInitial = (article.author || 'B').trim().charAt(0).toUpperCase();

  return (
    <div className="bdp-ed bdp-ed-detail-page">
      <div className="bdp-ed-reading-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
      <div className="bdp-ed-container">
        <nav className="bdp-ed-breadcrumb" aria-label="Breadcrumb">
          <Link to="/artikel"><ArrowLeftIcon size={15} /> Artikel</Link>
          <span aria-hidden="true">/</span>
          <span>{article.category}</span>
        </nav>

        <motion.header className="bdp-ed-article-header" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <span className="bdp-ed-category-text">{article.category}</span>
          <h1 className="bdp-ed-detail-title">{article.title}</h1>
          {article.excerpt ? <p className="bdp-ed-detail-excerpt">{article.excerpt}</p> : null}
          <div className="bdp-ed-byline">
            <div className="bdp-ed-author">
              <span className="bdp-ed-author-avatar" aria-hidden="true">{authorInitial}</span>
              <div>
                <strong>{article.author || 'Tim BDP'}</strong>
                <ReadMeta article={article} showDate />
              </div>
            </div>
            <div className="bdp-ed-header-actions">
              {isAdmin && article.source === 'supabase' && article.id ? (
                <Link to={`/admin/buat-artikel/${article.slug}`} className="bdp-ed-action-btn">✎ Edit</Link>
              ) : null}
              <button type="button" onClick={handleCopyLink} className={`bdp-ed-action-btn ${copied ? 'is-copied' : ''}`} aria-live="polite">
                {copied ? '✓ Tautan Disalin' : 'Salin Tautan'}
              </button>
            </div>
          </div>
        </motion.header>

        {article.image ? (
          <figure className="bdp-ed-hero-figure">
            <ArticleImage src={article.image} alt={article.imageAlt} title={article.shortTitle} eager />
            {article.imageAlt || article.imageCredit ? (
              <figcaption>
                <span>{article.imageAlt}</span>
                {article.imageCredit ? (
                  <span className="bdp-ed-credit"> — Sumber: <ExternalCredit credit={article.imageCredit} creditUrl={article.imageCreditUrl} /></span>
                ) : null}
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        {headings.length > 0 ? (
          <details className="bdp-ed-toc-mobile-wrap">
            <summary>Daftar Isi ({headings.length} bagian)</summary>
            {tocNav(true)}
          </details>
        ) : null}

        <div className={`bdp-ed-detail-grid ${headings.length === 0 ? 'is-single' : ''}`}>
          <div ref={proseWrapRef} className="bdp-ed-prose-col">
            <ArticleProse article={article} />
          </div>
          {headings.length > 0 ? (
            <aside className="bdp-ed-toc-col">{tocNav(false)}</aside>
          ) : null}
        </div>

        {related.length > 0 ? (
          <section className="bdp-ed-related" aria-labelledby="bdp-ed-related-title">
            <div className="bdp-ed-related-head">
              <h2 id="bdp-ed-related-title">Baca Juga</h2>
              <Link to="/artikel" className="bdp-ed-read-link">Semua artikel <ArrowRightIcon size={15} /></Link>
            </div>
            <div className="bdp-ed-related-list">
              {related.map((item) => (
                <Link key={item.slug} to={`/artikel/${item.slug}`} className="bdp-ed-related-item">
                  <ArticleImage src={item.image} alt={item.imageAlt} title={item.shortTitle} className="is-compact" />
                  <div>
                    <span className="bdp-ed-category-text">{item.category}</span>
                    <h3>{item.shortTitle || item.title}</h3>
                    <ReadMeta article={item} />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

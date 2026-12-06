/* global A, j, wt, Oo, Ca, __bdpSafeJsx */
/**
 * Halaman Artikel BDP 2023-2026.
 *
 * Runtime diikat oleh `scripts/build-artikel.mjs` ke simbol pada bundle aplikasi:
 *   A  = react/jsx-runtime   (Fragment; JSX ditransformasi via __bdpSafeJsx -> A.jsx)
 *   j  = react               (useState, useEffect, useMemo, useRef)
 *   wt = framer-motion       (motion)
 *   Oo = react-router-dom    (Link)
 *   Ca = react-router-dom    (useLocation)
 *
 * Seluruh styling khusus artikel berada di `assets/artikel.css` (namespace `.bdp-artikel`)
 * sehingga tidak bergantung pada regenerasi build Tailwind.
 */
import {
  ARTIKEL_CATEGORIES,
  ARTIKEL_LIST,
  getArtikelBySlug,
  getRelatedArtikel,
} from './articles.js';
import { assetUrl } from '../baseUrl.js';

const { useState, useEffect, useMemo, useRef } = j;
const motion = wt;
const Link = Oo;

const DEFAULT_TITLE = 'BDP 2023-2026 Community || The End Version';

const ACCENT_LABEL = {
  red: 'RITEL',
  blue: 'PKL SMK',
  yellow: 'LAYANAN',
  purple: 'UJIKOM',
};

function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} | Artikel BDP 2023-2026` : DEFAULT_TITLE;
    return () => {
      document.title = previous || DEFAULT_TITLE;
    };
  }, [title]);
}

/** Render aman untuk penekanan **tebal** tanpa dangerouslySetInnerHTML. */
function RichText({ text }) {
  if (!text || !text.includes('**')) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={index}>{part.slice(2, -2)}</strong>
    ) : (
      part
    ),
  );
}

/** Ikon menu gaya Lucide (newspaper) agar konsisten dengan ikon navigasi lainnya. */
export function ArtikelNavIcon({ size = 20, className = '' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0V9a2 2 0 0 1 2-2h2" />
      <path d="M18 14h-8" />
      <path d="M15 18h-5" />
      <path d="M10 6h8v4h-8V6Z" />
    </svg>
  );
}

function ArrowRightIcon({ size = 18 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function ArrowLeftIcon({ size = 18 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

function SearchIcon({ size = 20 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function ClockIcon({ size = 14 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

/**
 * Gambar dengan fallback bermerek jika CDN eksternal gagal dimuat,
 * sehingga kartu artikel tidak pernah menampilkan ikon gambar rusak.
 */
export function ArticleImage({
  src,
  alt,
  title = 'Artikel BDP',
  className = '',
  imgClassName = '',
  eager = false,
}) {
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    setStatus('loading');
  }, [src]);

  return (
    <div className={`bdp-artikel-thumb ${className}`.trim()} data-status={status}>
      <div className="bdp-artikel-thumb-fallback" aria-hidden={status === 'loaded'}>
        <span className="pixel-font">BDP</span>
        <span className="bdp-artikel-thumb-fallback-label">
          {status === 'error' ? title : '2023 — 2026'}
        </span>
      </div>
      {status !== 'error' && (
        <img
          src={assetUrl(src)}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`bdp-artikel-thumb-img ${status === 'loaded' ? 'is-loaded' : ''} ${imgClassName}`.trim()}
        />
      )}
    </div>
  );
}

function CategoryBadge({ article }) {
  return (
    <span className={`bdp-artikel-badge is-${article.accent || 'blue'}`}>
      {article.category}
    </span>
  );
}

function ReadMeta({ article, showDate = false }) {
  return (
    <div className="bdp-artikel-meta">
      <span className="bdp-artikel-readtime">
        <ClockIcon />
        {article.readMinutes} menit baca
      </span>
      {showDate && (
        <>
          <span aria-hidden="true">•</span>
          <time dateTime={article.date}>{article.dateLabel}</time>
        </>
      )}
    </div>
  );
}

export function ArticleCard({ article, variant = 'grid', index = 0 }) {
  const isFeatured = variant === 'featured';
  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.24) }}
      className={`bdp-artikel-card-wrap ${isFeatured ? 'is-featured' : ''}`}
    >
      <Link
        to={`/artikel/${article.slug}`}
        className={`bdp-artikel-card cartoon-card ${isFeatured ? 'is-featured' : ''}`}
        aria-label={`Baca artikel: ${article.title}`}
      >
        <div className="bdp-artikel-card-media">
          <ArticleImage
            src={article.image}
            alt={article.imageAlt}
            title={article.shortTitle}
          />
          <div className="bdp-artikel-card-badges">
            {isFeatured && (
              <span className="bdp-artikel-badge is-featured-tag">UTAMA</span>
            )}
            <CategoryBadge article={article} />
          </div>
        </div>
        <div className="bdp-artikel-card-body">
          <ReadMeta article={article} showDate={isFeatured} />
          <h2 className="bdp-artikel-card-title">
            {isFeatured ? article.title : article.shortTitle}
          </h2>
          <p className="bdp-artikel-card-excerpt">{article.excerpt}</p>
          <div className="bdp-artikel-card-footer">
            <span className="bdp-artikel-readmore">
              Baca Selengkapnya <ArrowRightIcon size={16} />
            </span>
          </div>
        </div>
      </Link>
    </motion.article>
  );
}

export function ArtikelListPage() {
  useDocumentTitle('Artikel');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Semua');

  const normalizedQuery = query.trim().toLowerCase();
  const isDefaultView = normalizedQuery === '' && category === 'Semua';

  const filtered = useMemo(() => {
    return ARTIKEL_LIST.filter((article) => {
      const matchesCategory =
        category === 'Semua' || article.category === category;
      if (!matchesCategory) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        article.title,
        article.shortTitle,
        article.excerpt,
        article.category,
        ...(article.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [category, normalizedQuery]);

  const featuredArticle =
    isDefaultView ? filtered.find((a) => a.featured) : null;
  const gridArticles = featuredArticle
    ? filtered.filter((a) => a.slug !== featuredArticle.slug)
    : filtered;

  const resetFilters = () => {
    setQuery('');
    setCategory('Semua');
  };

  return (
    <div className="bdp-artikel bdp-artikel-list-page">
      <div className="bdp-artikel-container">
        <header className="bdp-artikel-hero">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="bdp-artikel-eyebrow">ARTIKEL &amp; WAWASAN</span>
            <h1 className="bdp-artikel-page-title">Artikel BDP</h1>
            <p className="bdp-artikel-page-subtitle">
              Catatan dan wawasan seputar PKL, dunia ritel modern, pelayanan
              prima, hingga perjalanan kompetensi Bisnis Daring &amp; Pemasaran
              2023-2026.
            </p>
            <div className="bdp-artikel-title-bar" aria-hidden="true" />
          </motion.div>
        </header>

        <section
          className="bdp-artikel-toolbar cartoon-card"
          aria-label="Pencarian dan filter artikel"
        >
          <div className="bdp-artikel-search">
            <label htmlFor="artikel-search-input" className="bdp-artikel-sr-only">
              Cari artikel
            </label>
            <span className="bdp-artikel-search-icon">
              <SearchIcon />
            </span>
            <input
              id="artikel-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari topik: PKL, Toserba Yogya, kasir, pelayanan..."
              className="bdp-artikel-search-input"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="bdp-artikel-search-clear"
                aria-label="Hapus kata kunci pencarian"
              >
                ✕
              </button>
            )}
          </div>
          <div
            className="bdp-artikel-filters"
            role="group"
            aria-label="Filter kategori artikel"
          >
            {ARTIKEL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                className={`bdp-artikel-filter-btn ${category === cat ? 'is-active' : ''}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        <p className="bdp-artikel-result-count" aria-live="polite">
          Menampilkan <strong>{filtered.length}</strong> dari{' '}
          <strong>{ARTIKEL_LIST.length}</strong> artikel
          {category !== 'Semua' && (
            <>
              {' '}
              pada kategori <strong>{category}</strong>
            </>
          )}
          {normalizedQuery && (
            <>
              {' '}
              untuk kata kunci <strong>&ldquo;{query.trim()}&rdquo;</strong>
            </>
          )}
        </p>

        {filtered.length === 0 ? (
          <div className="bdp-artikel-empty cartoon-card">
            <div className="bdp-artikel-empty-icon" aria-hidden="true">
              🔎
            </div>
            <h2>Artikel tidak ditemukan</h2>
            <p>
              Coba gunakan kata kunci lain seperti <strong>PKL</strong>,{' '}
              <strong>Yogya</strong>, atau <strong>pelayanan</strong>, atau
              tampilkan semua kategori.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="cartoon-button bdp-artikel-btn-reset"
            >
              Tampilkan Semua Artikel
            </button>
          </div>
        ) : (
          <div className="bdp-artikel-list-content">
            {featuredArticle && (
              <ArticleCard article={featuredArticle} variant="featured" />
            )}
            <div className="bdp-artikel-grid">
              {gridArticles.map((article, index) => (
                <ArticleCard
                  key={article.slug}
                  article={article}
                  index={index}
                />
              ))}
            </div>
          </div>
        )}

        <aside className="bdp-artikel-note cartoon-card">
          <span className="bdp-artikel-note-icon" aria-hidden="true">
            💡
          </span>
          <p>
            Thumbnail artikel menggunakan dokumentasi asli kegiatan komunitas
            BDP 2023-2026 serta foto resmi Toserba Yogya. Kredit foto dan sumber
            referensi dicantumkan secara transparan pada setiap artikel.
          </p>
        </aside>
      </div>
    </div>
  );
}

function ExternalCredit({ credit, creditUrl }) {
  if (!credit) return null;
  if (!creditUrl) return <span>{credit}</span>;
  return (
    <a href={creditUrl} target="_blank" rel="noopener noreferrer">
      {credit}
    </a>
  );
}

function ArticleBlock({ block }) {
  switch (block.type) {
    case 'lead':
      return (
        <p className="bdp-artikel-lead">
          <RichText text={block.text} />
        </p>
      );
    case 'heading':
      return (
        <h2 id={block.id} className="bdp-artikel-h2">
          {block.text}
        </h2>
      );
    case 'paragraph':
      return (
        <p className="bdp-artikel-p">
          <RichText text={block.text} />
        </p>
      );
    case 'list': {
      const ListTag = block.style === 'number' ? 'ol' : 'ul';
      return (
        <ListTag
          className={`bdp-artikel-list ${block.style === 'number' ? 'is-number' : 'is-bullet'}`}
        >
          {block.items.map((item, i) => (
            <li key={i}>
              <RichText text={item} />
            </li>
          ))}
        </ListTag>
      );
    }
    case 'callout':
      return (
        <aside className={`bdp-artikel-callout is-${block.tone || 'info'}`}>
          {block.title && (
            <p className="bdp-artikel-callout-title">{block.title}</p>
          )}
          <p>
            <RichText text={block.text} />
          </p>
        </aside>
      );
    case 'steps':
      return (
        <ol className="bdp-artikel-steps">
          {block.items.map((step, i) => (
            <li key={i} className="bdp-artikel-step">
              <div className="bdp-artikel-step-num" aria-hidden="true">
                {i + 1}
              </div>
              <div className="bdp-artikel-step-card">
                <span className="bdp-artikel-step-label">Tahap {i + 1}</span>
                <h3>{step.title}</h3>
                <p>
                  <RichText text={step.text} />
                </p>
                {step.points && step.points.length > 0 && (
                  <ul>
                    {step.points.map((point, pi) => (
                      <li key={pi}>
                        <RichText text={point} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      );
    case 'timeline':
      return (
        <ol className="bdp-artikel-timeline">
          {block.items.map((item, i) => (
            <li key={i} className="bdp-artikel-timeline-item">
              <span className="pixel-font bdp-artikel-timeline-year">
                {item.year}
              </span>
              <div>
                <h3>{item.title}</h3>
                <p>
                  <RichText text={item.text} />
                </p>
              </div>
            </li>
          ))}
        </ol>
      );
    case 'figure':
      return (
        <figure className="bdp-artikel-figure">
          <ArticleImage src={block.src} alt={block.alt} />
          <figcaption>
            <span>{block.caption}</span>
            {block.credit && (
              <span className="bdp-artikel-credit">
                {' '}
                <ExternalCredit credit={block.credit} creditUrl={block.creditUrl} />
              </span>
            )}
          </figcaption>
        </figure>
      );
    case 'table':
      return (
        <div className="bdp-artikel-table-wrap" tabIndex={0} role="region" aria-label={block.caption || 'Tabel artikel'}>
          <table className="bdp-artikel-table">
            {block.caption && <caption>{block.caption}</caption>}
            <thead>
              <tr>
                {block.headers.map((header, i) => (
                  <th key={i} scope="col">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>
                      <RichText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'sources':
      return (
        <section className="bdp-artikel-sources" aria-labelledby="artikel-sumber-heading">
          <h2 id="artikel-sumber-heading" className="bdp-artikel-h2">
            Sumber &amp; Referensi
          </h2>
          <ul>
            {block.items.map((item, i) => (
              <li key={i}>
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {item.label} ↗
                </a>
              </li>
            ))}
          </ul>
        </section>
      );
    default:
      return null;
  }
}

export function ArtikelDetailPage() {
  const { pathname, hash } = Ca();
  const rawSlug = pathname.replace(/^\/artikel\/?/, '').split('/')[0];
  let slug = rawSlug;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    // Biarkan slug apa adanya bila URI tidak valid -> ditangani sebagai tidak ditemukan.
  }

  const article = getArtikelBySlug(slug);
  useDocumentTitle(article ? article.shortTitle : 'Artikel Tidak Ditemukan');

  const [copied, setCopied] = useState(false);
  const [activeHeading, setActiveHeading] = useState('');
  const copyTimerRef = useRef(null);

  const headings = useMemo(
    () =>
      article
        ? article.blocks.filter((b) => b.type === 'heading' && b.id)
        : [],
    [article],
  );

  const related = useMemo(
    () => (article ? getRelatedArtikel(article.slug, 2) : []),
    [article],
  );

  useEffect(() => {
    setCopied(false);
    setActiveHeading(headings[0]?.id || '');
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [slug, headings]);

  useEffect(() => {
    if (!article || headings.length === 0 || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveHeading(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0 },
    );
    headings.forEach((heading) => {
      const el = document.getElementById(heading.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [article, headings]);

  // Saat user me-refresh deep-link dengan #anchor (mis. /artikel/slug#alur-pelaksanaan-pkl),
  // browser mencoba scroll sebelum React selesai merender. Gulir ke heading setelah konten siap.
  useEffect(() => {
    if (!article || !hash) return undefined;
    const targetId = hash.slice(1);
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'start' });
      }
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
    } catch {
      success = false;
    }
    if (success) {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    }
  };

  if (!article) {
    return (
      <div className="bdp-artikel bdp-artikel-detail-page">
        <div className="bdp-artikel-container">
          <div className="bdp-artikel-empty cartoon-card">
            <div className="bdp-artikel-empty-icon" aria-hidden="true">
              📭
            </div>
            <h1 className="bdp-artikel-notfound-title">Artikel tidak ditemukan</h1>
            <p>
              Artikel yang kamu cari mungkin sudah dipindahkan atau tautannya
              kurang tepat. Yuk kembali ke daftar artikel BDP.
            </p>
            <Link to="/artikel" className="cartoon-button bdp-artikel-back-btn">
              <ArrowLeftIcon /> Kembali ke Artikel
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bdp-artikel bdp-artikel-detail-page">
      <div className="bdp-artikel-container">
        <nav className="bdp-artikel-breadcrumb" aria-label="Breadcrumb">
          <Link to="/artikel" className="bdp-artikel-back-link">
            <ArrowLeftIcon size={16} /> Semua Artikel
          </Link>
          <span aria-hidden="true">/</span>
          <CategoryBadge article={article} />
        </nav>

        <motion.header
          className="bdp-artikel-detail-header"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <h1 className="bdp-artikel-detail-title">{article.title}</h1>
          <p className="bdp-artikel-detail-excerpt">{article.excerpt}</p>
          <div className="bdp-artikel-detail-meta-row">
            <div className="bdp-artikel-author">
              <span className="bdp-artikel-author-avatar pixel-font" aria-hidden="true">
                B
              </span>
              <div>
                <strong>{article.author}</strong>
                <ReadMeta article={article} showDate />
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className={`bdp-artikel-share-btn ${copied ? 'is-copied' : ''}`}
              aria-live="polite"
            >
              {copied ? '✓ Tautan Disalin' : '🔗 Salin Tautan'}
            </button>
          </div>
        </motion.header>

        <figure className="bdp-artikel-hero-figure cartoon-card">
          <ArticleImage
            src={article.image}
            alt={article.imageAlt}
            title={article.shortTitle}
            eager
          />
          <figcaption>
            <span>{article.imageAlt}.</span>
            <span className="bdp-artikel-credit">
              {' '}
              Sumber:{' '}
              <ExternalCredit
                credit={article.imageCredit}
                creditUrl={article.imageCreditUrl}
              />
            </span>
          </figcaption>
        </figure>

        <div className="bdp-artikel-detail-layout">
          {headings.length > 0 && (
            <aside className="bdp-artikel-toc-wrap">
              <nav className="bdp-artikel-toc" aria-label="Daftar isi artikel">
                <p className="pixel-font bdp-artikel-toc-title">DAFTAR ISI</p>
                <ol>
                  {headings.map((heading) => (
                    <li key={heading.id}>
                      <a
                        href={`#${heading.id}`}
                        className={activeHeading === heading.id ? 'is-active' : ''}
                        onClick={() => setActiveHeading(heading.id)}
                      >
                        {heading.text}
                      </a>
                    </li>
                  ))}
                </ol>
                <div className="bdp-artikel-toc-tags">
                  {article.tags.map((tag) => (
                    <span key={tag}>#{tag.replace(/\s+/g, '')}</span>
                  ))}
                </div>
              </nav>
            </aside>
          )}

          <motion.article
            className="bdp-artikel-prose cartoon-card"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            aria-label={`Isi artikel ${article.title}`}
          >
            {article.blocks.map((block, index) => (
              <ArticleBlock key={block.id || `${block.type}-${index}`} block={block} />
            ))}
          </motion.article>
        </div>

        {related.length > 0 && (
          <section className="bdp-artikel-related" aria-labelledby="artikel-terkait-heading">
            <div className="bdp-artikel-related-header">
              <h2 id="artikel-terkait-heading">Baca Artikel Lainnya</h2>
              <Link to="/artikel" className="bdp-artikel-readmore">
                Lihat Semua <ArrowRightIcon size={16} />
              </Link>
            </div>
            <div className="bdp-artikel-grid is-two-col">
              {related.map((item, index) => (
                <ArticleCard key={item.slug} article={item} index={index} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export { ACCENT_LABEL };

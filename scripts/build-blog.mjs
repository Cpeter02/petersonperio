// Builds the blog from content/blog/*.md into blog/index.html and blog/<slug>.html.
// No dependencies. Run from the repo root:  node scripts/build-blog.mjs
// The nav and footer are copied from about.html, so the blog always matches the site.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, basename } from 'node:path';

const SITE = 'https://www.petersonperio.com';
const SRC = 'content/blog';
const OUT = 'blog';
const DEFAULT_AUTHOR = 'Dr. Christopher Peterson';
const DEFAULT_IMAGE = '/staff.jpeg';

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ── Front matter ──
function parse(file) {
  const raw = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing front matter (--- ... ---)`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  const slug = meta.slug || basename(file, '.md');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`${file}: slug "${slug}" must be lowercase words joined by hyphens`);
  for (const k of ['title', 'date', 'description']) if (!meta[k]) throw new Error(`${file}: missing ${k}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${file}: date must be YYYY-MM-DD`);
  return { ...meta, slug, author: meta.author || DEFAULT_AUTHOR, image: meta.image || DEFAULT_IMAGE, body: m[2] };
}

// ── Small Markdown subset: ## headings, paragraphs, - / 1. lists, > quotes, **bold**, *italic*, [links](url) ──
function inline(text) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const raw = href.replace(/&amp;/g, '&');
    if (!/^(https?:\/\/|\/|#|mailto:|tel:)/.test(raw)) return label; // drop unsafe link schemes
    const ext = /^https?:\/\//.test(raw) && !raw.startsWith(SITE);
    return `<a href="${esc(raw)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return s;
}

function markdown(md) {
  const out = [];
  const blocks = md.trim().split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    const first = lines[0];
    let h;
    if ((h = first.match(/^(#{1,4})\s+(.*)$/)) && lines.length === 1) {
      const level = Math.min(Math.max(h[1].length, 2), 4); // the post title is the only h1
      const id = h[2].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      out.push(`<h${level} id="${id}">${inline(h[2])}</h${level}>`);
    } else if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
      out.push('<ul>\n' + lines.map((l) => `  <li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('\n') + '\n</ul>');
    } else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
      out.push('<ol>\n' + lines.map((l) => `  <li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('\n') + '\n</ol>');
    } else if (lines.every((l) => l.startsWith('>'))) {
      out.push(`<blockquote><p>${inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</p></blockquote>`);
    } else {
      out.push(`<p>${inline(lines.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

// ── Shared pieces from about.html ──
const about = readFileSync('about.html', 'utf8');
const pick = (re, what) => { const m = about.match(re); if (!m) throw new Error(`about.html: could not find ${what}`); return m[0]; };
const NAV = pick(/<nav id="navbar">[\s\S]*?<\/nav>/, 'nav');
const FOOTER = pick(/<footer>[\s\S]*?<\/footer>/, 'footer');
const SCRIPT = pick(/<script>[\s\S]*?<\/script>(?=\s*<\/body>)/, 'closing script');
const FONTS = pick(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, 'font link');

// Authors with their own page in the blog (content/blog/authors.json): slug -> {name, title, photo, intro, bio[]}
const AUTHORS = existsSync(join(SRC, 'authors.json')) ? JSON.parse(readFileSync(join(SRC, 'authors.json'), 'utf8')) : {};
const authorSlug = (name) => Object.keys(AUTHORS).find((k) => AUTHORS[k].name === name);
const byline = (name) => { const k = authorSlug(name); return k ? `<a href="/blog/${k}" style="color:inherit;">${esc(name)}</a>` : esc(name); };

const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
const abs = (p) => (p.startsWith('http') ? p : SITE + p);

const CSS = `
    .page-header { padding: 160px 80px 70px; background: var(--cream); border-bottom: 1px solid var(--light-gray); }
    .page-header .section-body { max-width: 680px; }
    .post-meta { font-size: 0.78rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--mid-gray); margin-top: 8px; }
    .page { padding: 80px 80px 100px; max-width: 1100px; }
    .article { max-width: 760px; }
    .article h2 { font-family: 'Cormorant Garamond', serif; font-weight: 300; font-size: 2rem; color: var(--black); margin: 48px 0 16px; line-height: 1.2; }
    .article h3 { font-family: 'Cormorant Garamond', serif; font-weight: 500; font-size: 1.4rem; color: var(--black); margin: 32px 0 10px; }
    .article h4 { font-weight: 500; font-size: 1rem; color: var(--black); margin: 24px 0 8px; }
    .article p, .article li { font-size: 1.05rem; line-height: 1.9; color: var(--mid-gray); }
    .article p { margin-bottom: 18px; }
    .article ul, .article ol { margin: 0 0 18px 22px; }
    .article li { margin-bottom: 6px; }
    .article strong { color: var(--text); font-weight: 500; }
    .article a { color: var(--bronze); }
    .article blockquote { border-left: 2px solid var(--bronze); padding-left: 20px; margin: 24px 0; }
    .article blockquote p { font-style: italic; color: var(--text); }
    .post-note { font-size: 0.85rem !important; line-height: 1.7 !important; border-top: 1px solid var(--light-gray); padding-top: 24px; margin-top: 48px; }
    .page-cta { margin-top: 40px; display: flex; gap: 16px; flex-wrap: wrap; }
    .page .btn { color: var(--bronze); text-decoration: none; }
    .page .btn:hover { color: #fff; }
    .back-link { display: inline-block; margin-top: 40px; font-size: 0.85rem; color: var(--bronze); text-decoration: none; letter-spacing: 0.06em; }
    .post-list { list-style: none; max-width: 760px; }
    .post-item { padding: 36px 0; border-top: 1px solid var(--light-gray); }
    .post-item:last-child { border-bottom: 1px solid var(--light-gray); }
    .post-item time { font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--bronze); }
    .post-item h2 { font-family: 'Cormorant Garamond', serif; font-weight: 400; font-size: 1.9rem; line-height: 1.25; margin: 10px 0 12px; }
    .post-item h2 a { color: var(--black); text-decoration: none; }
    .post-item h2 a:hover { color: var(--bronze); }
    .post-item p { font-size: 1rem; line-height: 1.8; color: var(--mid-gray); max-width: 680px; }
    .read-more { display: inline-block; margin-top: 12px; font-size: 0.78rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--bronze); text-decoration: none; }
    .post-by { font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--mid-gray); }
    .author-card { display: grid; grid-template-columns: 240px 1fr; gap: 48px; align-items: start; margin-bottom: 56px; max-width: 1000px; }
    .author-card img { width: 100%; aspect-ratio: 4 / 5; object-fit: cover; object-position: top; }
    .empty { font-size: 1.05rem; line-height: 1.85; color: var(--mid-gray); max-width: 680px; }
    @media (max-width: 1024px) {
      .page-header { padding: 130px 40px 56px; }
      .page { padding: 60px 40px 80px; }
    }
    @media (max-width: 760px) {
      .page-header { padding: 120px 28px 48px; }
      .page { padding: 48px 28px 64px; }
      .post-item h2 { font-size: 1.6rem; }
      .author-card { grid-template-columns: 1fr; gap: 28px; }
      .author-card img { max-width: 280px; }
    }`;

function page({ title, description, url, image, ogType = 'website', extraHead = '', body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}"/>
  <link rel="canonical" href="${esc(url)}"/>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml"/>
  <link rel="alternate" type="application/rss+xml" title="Peterson Periodontics Blog" href="${SITE}/blog/feed.xml"/>
  <meta property="og:type" content="${ogType}"/>
  <meta property="og:site_name" content="Peterson Periodontics"/>
  <meta property="og:title" content="${esc(title)}"/>
  <meta property="og:description" content="${esc(description)}"/>
  <meta property="og:url" content="${esc(url)}"/>
  <meta property="og:image" content="${esc(abs(image))}"/>
  <meta name="twitter:card" content="summary_large_image"/>
${extraHead}  ${FONTS}
  <link rel="stylesheet" href="/styles.css"/>
  <style>${CSS}
  </style>
</head>
<body>

${NAV}

${body}

${FOOTER}

${SCRIPT}
</body>
</html>
`;
}

function postPage(p) {
  const url = `${SITE}/blog/${p.slug}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: p.title,
    description: p.description,
    datePublished: p.date,
    ...(p.updated ? { dateModified: p.updated } : {}),
    author: authorSlug(p.author) ? { '@type': 'Person', name: p.author, url: `${SITE}/blog/${authorSlug(p.author)}` } : { '@type': p.author.startsWith('Dr.') ? 'Person' : 'Organization', name: p.author },
    publisher: { '@type': 'Dentist', name: 'Peterson Periodontics', url: SITE },
    image: abs(p.image),
    mainEntityOfPage: url,
  };
  const extraHead =
    `  <meta property="article:published_time" content="${p.date}"/>\n` +
    `  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n`;
  const body = `<header class="page-header">
  <div class="section-eyebrow"><a href="/blog" style="color:inherit;text-decoration:none;">Blog</a></div>
  <div class="divider"></div>
  <h1 class="section-title">${esc(p.title)}</h1>
  <p class="post-meta"><time datetime="${p.date}">${fmtDate(p.date)}</time> · ${byline(p.author)}</p>
</header>

<main class="page">
  <article class="article">
${markdown(p.body).split('\n').map((l) => '    ' + l).join('\n')}

    <p class="post-note">This article is general information about periodontal health. It isn't a diagnosis or a substitute for an exam, so please talk with your dentist or periodontist about your own situation.</p>
    <div class="page-cta">
      <a href="/#contact" class="btn">Request an Appointment</a>
      <a href="/referral" class="btn">Refer a Patient</a>
    </div>
    <a href="/blog" class="back-link">← All articles</a>
  </article>
</main>`;
  return page({ title: `${p.title} | Peterson Periodontics Blog`, description: p.description, url, image: p.image, ogType: 'article', extraHead, body });
}

function postList(posts) {
  return `<ul class="post-list">\n${posts.map((p) => `    <li class="post-item">
      <time datetime="${p.date}">${fmtDate(p.date)}</time>${authorSlug(p.author) ? ` <span class="post-by">· ${esc(p.author)}</span>` : ''}
      <h2><a href="/blog/${p.slug}">${esc(p.title)}</a></h2>
      <p>${esc(p.description)}</p>
      <a href="/blog/${p.slug}" class="read-more">Read more</a>
    </li>`).join('\n')}\n  </ul>`;
}

function authorPage(slug, a, posts) {
  const mine = posts.filter((p) => p.author === a.name);
  const body = `<header class="page-header">
  <div class="section-eyebrow"><a href="/blog" style="color:inherit;text-decoration:none;">Blog</a></div>
  <div class="divider"></div>
  <h1 class="section-title">${esc(a.title)}</h1>
  <p class="section-body">${esc(a.intro)}</p>
</header>

<main class="page">
  <div class="author-card">
    <img src="${esc(a.photo)}" alt="${esc(a.name)}"/>
    <div class="article">
${a.bio.map((b) => `      <p>${esc(b)}</p>`).join('\n')}
      <p><a href="/about#doctors">More about our doctors</a></p>
    </div>
  </div>
  ${mine.length ? postList(mine) : `<p class="empty">${esc(a.name)}'s first articles are on the way.</p>`}
  <a href="/blog" class="back-link">← All articles</a>
</main>`;
  return page({ title: `${a.title} | Peterson Periodontics Blog`, description: a.intro, url: `${SITE}/blog/${slug}`, image: a.photo, ogType: 'profile', body });
}

function indexPage(posts) {
  const list = posts.length
    ? postList(posts)
    : `<p class="empty">New articles are on the way. In the meantime, you can read about our <a href="/services" style="color:var(--bronze);">services</a> or <a href="/#contact" style="color:var(--bronze);">get in touch</a>.</p>`;
  const body = `<header class="page-header">
  <div class="section-eyebrow">Blog</div>
  <div class="divider"></div>
  <h1 class="section-title">Notes on gum health</h1>
  <p class="section-body">Articles from Peterson Periodontics on gum and bone health, the treatments we offer, and what to expect.</p>
${Object.entries(AUTHORS).map(([k, a]) => `  <p class="post-meta"><a href="/blog/${k}" style="color:var(--bronze);text-decoration:none;">Articles by ${esc(a.name)} →</a></p>`).join('\n')}
</header>

<main class="page">
  ${list}
</main>`;
  return page({ title: 'Blog | Peterson Periodontics, San Diego', description: 'Articles from Peterson Periodontics in San Diego on gum and bone health, periodontal treatment, and what to expect.', url: `${SITE}/blog`, image: DEFAULT_IMAGE, body });
}

function feed(posts) {
  const items = posts.slice(0, 20).map((p) => `  <item>
    <title>${esc(p.title)}</title>
    <link>${SITE}/blog/${p.slug}</link>
    <guid>${SITE}/blog/${p.slug}</guid>
    <pubDate>${new Date(p.date + 'T16:00:00Z').toUTCString()}</pubDate>
    <description>${esc(p.description)}</description>
  </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>Peterson Periodontics Blog</title>
  <link>${SITE}/blog</link>
  <description>Articles from Peterson Periodontics in San Diego on gum and bone health.</description>
  <language>en-us</language>
${items}
</channel>
</rss>
`;
}

// ── Build ──
mkdirSync(OUT, { recursive: true });
const files = existsSync(SRC) ? readdirSync(SRC).filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').sort() : [];
const posts = files.map((f) => parse(join(SRC, f)));
const slugs = new Set();
for (const p of posts) { if (slugs.has(p.slug)) throw new Error(`duplicate slug ${p.slug}`); slugs.add(p.slug); }
posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

// remove pages for posts that no longer exist
for (const f of readdirSync(OUT)) {
  if (f.endsWith('.html') && f !== 'index.html' && !(f.slice(0, -5) in AUTHORS) && !slugs.has(basename(f, '.html'))) unlinkSync(join(OUT, f));
}
for (const k of Object.keys(AUTHORS)) if (slugs.has(k)) throw new Error(`author page ${k} clashes with a post slug`);
for (const [k, a] of Object.entries(AUTHORS)) writeFileSync(join(OUT, `${k}.html`), authorPage(k, a, posts));
for (const p of posts) writeFileSync(join(OUT, `${p.slug}.html`), postPage(p));
writeFileSync(join(OUT, 'index.html'), indexPage(posts));
writeFileSync(join(OUT, 'feed.xml'), feed(posts));
console.log(`Built ${posts.length} post(s): ${posts.map((p) => p.slug).join(', ') || '(none)'}`);

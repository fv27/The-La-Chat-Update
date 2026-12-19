// =====================================================================
// BUILD SCRIPT
// Turns the article files into the website. Cloudflare runs this
// automatically ("npm run build") every time something changes on GitHub.
//
//   content/articles/*.md  ->  one file per article (written in Pages CMS)
//   media/                 ->  photos uploaded in Pages CMS
//   site/                  ->  the design: index.html, logo, icons
//
// The finished website goes into the folder dist/:
//   dist/index.html, dist/img/...        the design, copied as it is
//   dist/data/articles.json              the list of every article (title, writers, section...)
//   dist/data/b/0.json, 1.json ...       the full text, 25 articles per file
//   dist/media/...                       the photos (large ones are shrunk to load faster)
//
// If an article is missing its title, date, writer or section, or names a
// section that doesn't exist, the build stops with a message saying which
// file is wrong. Cloudflare then keeps the last working version online.
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'dist');
const ARTICLES = path.join(ROOT, 'content/articles');
const PER_FILE = 25;          // articles per text file in dist/data/b/
const MAX_WIDTH = 900;        // photos wider than this are shrunk

// The section keys an article can use. They must match SEC in site/index.html.
const SECTIONS = ['spotlight', 'news', 'local', 'global', 'features', 'critics', 'lit', 'music', 'movies',
  'fun', 'chestnuts', 'poetry', 'stories', 'campus', 'misc', 'night', 'archive'];

// copy a whole folder
function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, f.name), b = path.join(to, f.name);
    f.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
}

// a date from the file, as YYYY-MM-DD (YAML may read it as a real date)
const ymd = d => d instanceof Date ? d.toISOString().slice(0, 10) : String(d || '').slice(0, 10);
// a list from the file: accepts one value or a list, drops empty entries
const list = v => (Array.isArray(v) ? v : v ? [v] : []).map(x => String(x).trim()).filter(Boolean);
// plain text from HTML, for summaries
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// Clean the article text: Pages CMS saves HTML, older or hand-written files may be Markdown.
// Scripts and inline event handlers are removed so an article can never run code on the site.
function bodyHtml(raw) {
  let h = raw.trim();
  if (!h.startsWith('<')) h = marked.parse(h);
  return h
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*"javascript:[^"]*"/gi, 'href="#"')
    .replace(/<img\b(?![^>]*\bloading=)/gi, '<img loading="lazy"');
}

// ---------------------------------------------------------------------
// 1. Read every article file and check it
// ---------------------------------------------------------------------
const errors = [];
const articles = [];
for (const file of fs.readdirSync(ARTICLES).filter(f => f.endsWith('.md'))) {
  const { data: d, content } = matter(fs.readFileSync(path.join(ARTICLES, file), 'utf8'));
  const id = file.replace(/\.md$/, '');
  const sections = list(d.sections || d.section);
  const a = {
    id,
    t: String(d.title || '').trim(),
    d: ymd(d.date),
    w: list(d.writers || d.writer),
    c: sections,
    p: d.photo ? '/' + String(d.photo).replace(/^\/+/, '') : '',
    u: d.original ? String(d.original) : '',
    g: list(d.tags),
    html: bodyHtml(content || ''),
    b: String(d.summary || '').trim(),
  };
  const bad = [];
  if (!a.t) bad.push('a title');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.d)) bad.push('a date');
  if (!a.c.length) bad.push('a section');
  const unknown = a.c.filter(c => !SECTIONS.includes(c));
  if (unknown.length) bad.push(`a known section (not "${unknown.join(', ')}")`);
  // an article needs some text, or at least a picture or video (a main photo on its own is enough)
  if (!a.p && !text(a.html) && !/<(img|iframe|video|audio)\b/i.test(a.html)) bad.push('some article text');
  if (a.p && !fs.existsSync(path.join(ROOT, a.p))) bad.push(`its photo (${a.p} was not found)`);
  if (bad.length) { errors.push(`${file} needs ${bad.join(', ')}`); continue; }
  // no summary written? use the first 200 characters of the text
  if (!a.b) { const t = text(a.html); a.b = t.length > 200 ? t.slice(0, 200).replace(/\s\S*$/, '') + '…' : t; }
  articles.push(a);
}
if (errors.length) {
  console.error('\nThe site was NOT updated. Please fix:\n  - ' + errors.join('\n  - ') + '\n');
  process.exit(1);
}

// newest first; articles on the same day keep a fixed order (by file name)
articles.sort((x, y) => y.d.localeCompare(x.d) || y.id.localeCompare(x.id));

// ---------------------------------------------------------------------
// 2. Write the website into dist/
// ---------------------------------------------------------------------
fs.rmSync(OUT, { recursive: true, force: true });
copyDir(path.join(ROOT, 'site'), OUT);
copyDir(path.join(ROOT, 'media'), path.join(OUT, 'media'));

// shrink big photos (phone photos can be 5 MB) so pages load quickly
let sharp = null;
try { sharp = (await import('sharp')).default; } catch { console.warn('sharp not available: photos copied at full size'); }
if (sharp) {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(dir, f.name)) : [path.join(dir, f.name)]);
  for (const f of walk(path.join(OUT, 'media')).filter(f => /\.(jpe?g|png|webp)$/i.test(f))) {
    try {
      const img = sharp(fs.readFileSync(f), { failOn: 'none' }).rotate();
      const { width } = await img.metadata();
      if (width > MAX_WIDTH || fs.statSync(f).size > 400_000) {
        const buf = await img.resize({ width: Math.min(width, MAX_WIDTH), withoutEnlargement: true })
          .toFormat(/\.png$/i.test(f) ? 'png' : /\.webp$/i.test(f) ? 'webp' : 'jpeg', { quality: 78 }).toBuffer();
        fs.writeFileSync(f, buf);
      }
    } catch (e) { console.warn('could not shrink', f, e.message); }
  }
}

// the article list: [id, title, date, writers, sections, summary, photo, original link, tags]
fs.mkdirSync(path.join(OUT, 'data/b'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'data/articles.json'),
  JSON.stringify(articles.map(a => [a.id, a.t, a.d, a.w, a.c, a.b, a.p, a.u, a.g])));
// the full texts, 25 per file, in the same order as the list
for (let i = 0; i < articles.length; i += PER_FILE) {
  const chunk = Object.fromEntries(articles.slice(i, i + PER_FILE).map(a => [a.id, a.html]));
  fs.writeFileSync(path.join(OUT, `data/b/${i / PER_FILE}.json`), JSON.stringify(chunk));
}
const writers = new Set(articles.flatMap(a => a.w));
console.log(`Built ${articles.length} articles by ${writers.size} writers into dist/`);

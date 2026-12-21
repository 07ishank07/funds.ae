// Search-engine basics for the static site (npm run seo): each public page gets a description, share previews
// (Open Graph and Twitter card) and, once settings.json publicBaseUrl is set, a canonical address; the site root
// gets sitemap.xml (every public page, story page and job page) and robots.txt. The block in each page sits
// between <!-- SEO --> markers, so running the command again (for example after moving to funds.ae) rewrites it.
// Story pages carry their own description and share tags (templates/story.html, pipeline/storyPages.js).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

/** Public pages: description and share image (a licensed photo in frontend_demo/img, see CREDITS.md). */
export const SEO_PAGES = [
  { file: 'this.html', image: 'hero-dubai.jpg', priority: '1.0', changefreq: 'daily',
    description: 'UAE real estate, funds and private capital news, checked by editors and linked to the original publishers, with business funding, events and finance careers.' },
  { file: 'RealEstateNews.dc.html', image: 're-residential.jpg', priority: '0.9', changefreq: 'daily' },
  { file: 'FundsNews.dc.html', image: 'pillars/funds-asset-managers.jpg', priority: '0.8', changefreq: 'daily' },
  { file: 'PrivateCapitalNews.dc.html', image: 'pillars/pc-private-equity.jpg', priority: '0.8', changefreq: 'daily' },
  { file: 'WealthNews.dc.html', image: 'pillars/wealth-management.jpg', priority: '0.8', changefreq: 'daily' },
  { file: 'MarketsNews.dc.html', image: 'pillars/markets-economy.jpg', priority: '0.8', changefreq: 'daily' },
  { file: 'GrantsFunding.dc.html', image: 'grants-hero.jpg', priority: '0.8', changefreq: 'weekly',
    description: 'Business grants, loans and funding programmes in the UAE by type and emirate, with the latest business funding news.' },
  { file: 'FundingDirectory.dc.html', image: 'grants-hero.jpg', priority: '0.8', changefreq: 'weekly',
    description: 'The UAE Grants & Business Funding Directory: government grants, startup support, SME financing, innovation programmes and investment, by emirate and business stage.' },
  { file: 'Events.dc.html', image: 'hero-dubai.jpg', priority: '0.7', changefreq: 'weekly',
    description: 'Industry events and expos for real estate, funds and private capital in the UAE and the Gulf: summits, forums and conferences by date and city.' },
  { file: 'Videos.dc.html', image: 'hero-dubai.jpg', priority: '0.6', changefreq: 'weekly',
    description: 'Videos and podcasts on UAE real estate, funds and private capital: interviews, explainers and event highlights.' },
  { file: 'PodcastEpisode.dc.html', image: 'hero-dubai.jpg', priority: '0.5', changefreq: 'monthly',
    description: 'A Funds.ae podcast episode: conversations with the investors, fund managers and founders shaping capital in the UAE.' },
  { file: 'Careers.dc.html', image: 'careers-banner.jpg', priority: '0.7', changefreq: 'daily',
    description: 'Finance jobs in the UAE: real estate, private equity, wealth, banking and fund services roles, with top hiring companies and career resources.' },
  { file: 'PostJob.dc.html', image: 'careers-banner.jpg', priority: '0.4', changefreq: 'monthly',
    description: 'Post a finance job on Funds.ae and reach professionals in real estate, private capital, wealth and banking across the UAE.' },
  { file: 'PartnerWithUs.dc.html', image: 'partner-banner.jpg', priority: '0.6', changefreq: 'monthly',
    description: 'Partner with Funds.ae: sponsorship packages that reach the UAE\'s investors, fund managers, family offices and finance professionals.' },
  { file: 'About.dc.html', image: 'partner-banner.jpg', priority: '0.5', changefreq: 'monthly',
    description: 'About Funds.ae: a UAE news and resource hub for real estate and private capital, with six news pillars, funding opportunities, events and careers.' },
  { file: 'Privacy.dc.html', image: 'hero-dubai.jpg', priority: '0.2', changefreq: 'yearly', description: 'How Funds.ae collects, uses and protects personal data.' },
  { file: 'Terms.dc.html', image: 'hero-dubai.jpg', priority: '0.2', changefreq: 'yearly', description: 'The terms of use for Funds.ae.' }
];

const START = '<!-- SEO: written by `npm run seo` (backend/src/pipeline/seo.js) from settings.json publicBaseUrl. -->';
const END = '<!-- /SEO -->';
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** The page's own <title> text (the first real one: this.html also holds a template copy, written with </title>). */
export function pageTitle(html) {
  const m = html.match(/<title>([^<]*)<\/title>/);
  return m ? decode(m[1].trim()) : 'Funds.ae';
}

/** The page's own description (its line, or the one an earlier run moved into the SEO block). */
function ownDescription(html) {
  const m = html.match(/<meta name="description" content="([^"]*)">/);
  return m ? decode(m[1]) : '';
}

function blockRe() {
  return /<!-- SEO: written by [^\n]*-->\r?\n[\s\S]*?<!-- \/SEO -->\r?\n?/;
}

/** The SEO block for one page. base: publicBaseUrl ('' leaves out the canonical address and absolute URLs). */
export function seoBlock(page, { title, description, base }) {
  const url = base ? `${base}frontend_demo/${page.file}` : '';
  const image = base ? `${base}frontend_demo/img/${page.image}` : '';
  return [
    START,
    `<meta name="description" content="${attr(description)}">`,
    url && `<link rel="canonical" href="${attr(url)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Funds.ae">',
    `<meta property="og:title" content="${attr(title)}">`,
    `<meta property="og:description" content="${attr(description)}">`,
    url && `<meta property="og:url" content="${attr(url)}">`,
    image && `<meta property="og:image" content="${attr(image)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    END
  ].filter(Boolean).join('\n');
}

/** The page with its SEO block written (or rewritten) right after its <title>, and no other description line. */
export function applySeo(html, page, base) {
  const nl = html.includes('\r\n') ? '\r\n' : '\n';
  const description = page.description || ownDescription(html);
  if (!description) throw new Error(`${page.file}: no description`);
  let out = html.replace(blockRe(), '');
  out = out.replace(/^<meta name="description" content="[^"]*">\r?\n/m, '');
  const block = seoBlock(page, { title: pageTitle(out), description, base }).split('\n').join(nl);
  const at = out.indexOf('</title>');
  if (at < 0) throw new Error(`${page.file}: no <title>`);
  const lineEnd = out.indexOf('\n', at) + 1;
  return out.slice(0, lineEnd) + block + nl + out.slice(lineEnd);
}

/** sitemap.xml: the public pages, then every story page and job page (lastmod from the published lists). */
export function sitemapXml({ base, stories = [], jobs = [] }) {
  const entry = (loc, { lastmod, changefreq, priority } = {}) => [
    '  <url>',
    `    <loc>${xml(loc)}</loc>`,
    lastmod ? `    <lastmod>${xml(lastmod.slice(0, 10))}</lastmod>` : '',
    changefreq ? `    <changefreq>${changefreq}</changefreq>` : '',
    priority ? `    <priority>${priority}</priority>` : '',
    '  </url>'
  ].filter(Boolean).join('\n');
  const urls = [
    ...SEO_PAGES.map((p) => entry(`${base}frontend_demo/${p.file}`, p)),
    ...stories.map((s) => entry(`${base}frontend_demo/news/${s.file}`, { lastmod: s.lastmod, priority: '0.6' })),
    ...jobs.map((j) => entry(`${base}frontend_demo/jobs/${j.file}`, { lastmod: j.lastmod, priority: '0.4' }))
  ];
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}

/** robots.txt: crawl the site, not the code, data or Studio folders; point at the sitemap. */
export function robotsTxt(base) {
  const root = base ? new URL(base).pathname : '/';
  return [
    'User-agent: *',
    'Allow: /',
    ...['backend/', 'studio/', 'docs/', 'api/'].map((d) => `Disallow: ${root}${d}`),
    ...(base ? [`Sitemap: ${base}sitemap.xml`] : []),
    ''
  ].join('\n');
}

/** Lists the .html pages in a folder with their lastmod, matched by slug from a published list (api/v1). */
function pagesIn(dir, listFile, dateOf) {
  if (!existsSync(dir)) return [];
  let items = [];
  try { items = JSON.parse(readFileSync(listFile, 'utf8')).items || []; } catch { items = []; }
  const bySlug = new Map(items.filter((i) => i && i.slug).map((i) => [i.slug, dateOf(i)]));
  return readdirSync(dir).filter((f) => f.endsWith('.html')).sort()
    .map((file) => ({ file, lastmod: bySlug.get(file.replace(/\.html$/, '')) || null }));
}

/** Writes every page's SEO block, sitemap.xml and robots.txt (sitemap only with a base address). */
export function writeSeo({ repoDir, base }) {
  const site = path.join(repoDir, 'frontend_demo');
  for (const page of SEO_PAGES) {
    const file = path.join(site, page.file);
    const html = readFileSync(file, 'utf8');
    const next = applySeo(html, page, base);
    if (next !== html) writeFileSync(file, next);
  }
  const stories = pagesIn(path.join(site, 'news'), path.join(repoDir, 'api', 'v1', 'news.json'), (s) => s.updatedAt || s.liveAt || s.publishedAt);
  const jobs = pagesIn(path.join(site, 'jobs'), path.join(repoDir, 'api', 'v1', 'jobs.json'), (j) => j.postedAt);
  if (base) writeFileSync(path.join(repoDir, 'sitemap.xml'), sitemapXml({ base, stories, jobs }));
  writeFileSync(path.join(repoDir, 'robots.txt'), robotsTxt(base));
  return { pages: SEO_PAGES.length, stories: stories.length, jobs: jobs.length, sitemap: Boolean(base) };
}

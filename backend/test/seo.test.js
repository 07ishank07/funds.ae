// Search-engine basics: every public page has a description and share previews (and a canonical address with a base
// URL), the block is rewritten in place, and sitemap.xml and robots.txt list the right things.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..', '..');
const { SEO_PAGES, applySeo, seoBlock, sitemapXml, robotsTxt, writeSeo, pageTitle } = await import('../src/pipeline/seo.js');
const BASE = 'https://funds.example/';

test('every public page is covered, and each shipped page carries its block', () => {
  const moved = ['Advertise.dc.html', 'Contact.dc.html', 'BusinessFundingNews.dc.html', 'Careers.dc.html', 'PostJob.dc.html',
    'RealEstateNews.dc.html', 'FundsNews.dc.html', 'PrivateCapitalNews.dc.html', 'WealthNews.dc.html', 'MarketsNews.dc.html'];
  const pages = readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !moved.includes(f));
  assert.deepEqual(SEO_PAGES.map((p) => p.file).sort(), pages.sort(), 'one entry per public page');
  const settings = JSON.parse(readFileSync(path.join(repo, 'backend', 'config', 'settings.json'), 'utf8'));
  for (const page of SEO_PAGES) {
    const html = readFileSync(path.join(repo, 'frontend_demo', page.file), 'utf8');
    assert.equal((html.match(/<meta name="description"/g) || []).length, 1, `${page.file}: one description`);
    assert.ok(html.includes('<meta property="og:title"') && html.includes('<meta property="og:description"') && html.includes('<meta name="twitter:card"'), `${page.file}: share previews`);
    if (settings.publicBaseUrl) {
      assert.ok(html.includes(`<link rel="canonical" href="${settings.publicBaseUrl}frontend_demo/${page.file}">`), `${page.file}: canonical`);
      assert.ok(html.includes(`<meta property="og:image" content="${settings.publicBaseUrl}frontend_demo/img/${page.image}">`), `${page.file}: share image`);
    }
    assert.ok(existsSync(path.join(repo, 'frontend_demo', 'img', page.image)), `${page.file}: ${page.image} exists`);
    assert.equal(applySeo(html, page, settings.publicBaseUrl), html, `${page.file}: block is up to date (run npm run seo)`);
  }
});

test('the block escapes text, sits after the title and is rewritten, not repeated', () => {
  const page = { file: 'X.dc.html', image: 'a.jpg', description: 'Grants & "loans" <today>' };
  const html = '<head>\n<meta charset="utf-8">\n<title>Grants &amp; Funding · Funds.ae</title>\n<meta name="description" content="old">\n</head>';
  const once = applySeo(html, page, BASE);
  assert.ok(once.includes('<meta name="description" content="Grants &amp; &quot;loans&quot; &lt;today&gt;">') && !once.includes('content="old"'));
  assert.ok(once.includes('<meta property="og:title" content="Grants &amp; Funding · Funds.ae">') && once.indexOf('<!-- SEO') > once.indexOf('</title>'));
  assert.ok(once.includes(`<link rel="canonical" href="${BASE}frontend_demo/X.dc.html">`));
  assert.equal(applySeo(once, page, BASE), once, 'running again changes nothing');
  const moved = applySeo(once, page, 'https://new.example/');
  assert.ok(moved.includes('https://new.example/frontend_demo/X.dc.html') && !moved.includes(BASE) && moved.split('<!-- SEO').length === 2, 'a new base rewrites the block');
  const noBase = seoBlock(page, { title: 't', description: 'd', base: '' });
  assert.ok(!noBase.includes('canonical') && !noBase.includes('og:image') && noBase.includes('content="summary"'), 'no base: no absolute addresses');
  assert.equal(pageTitle('<title>A</title><script>"<title>B<\\u002Ftitle>"</script>'), 'A');
});

test('sitemap lists pages, stories and jobs; robots keeps crawlers out of code folders', () => {
  const xml = sitemapXml({ base: BASE, stories: [{ file: 's.html', lastmod: '2026-11-20T10:00:00Z' }], jobs: [{ file: 'j.html', lastmod: null }] });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  for (const p of SEO_PAGES) assert.ok(xml.includes(`<loc>${BASE}frontend_demo/${p.file}</loc>`), p.file);
  assert.ok(xml.includes(`<loc>${BASE}frontend_demo/news/s.html</loc>\n    <lastmod>2026-11-20</lastmod>`) && xml.includes(`<loc>${BASE}frontend_demo/jobs/j.html</loc>`));
  assert.ok(xml.includes('/News.dc.html<') && !/[A-Za-z]News\.dc\.html/.test(xml), 'forwarding pages are left out');
  const robots = robotsTxt('https://user.github.io/funds.ae/');
  assert.ok(robots.includes('Disallow: /funds.ae/backend/') && robots.includes('Disallow: /funds.ae/studio/') && robots.includes('Sitemap: https://user.github.io/funds.ae/sitemap.xml'));
  assert.ok(!robotsTxt('').includes('Sitemap:'));
});

test('writeSeo writes pages, sitemap and robots in a copy of the site', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'fundsae-seo-'));
  try {
    cpSync(path.join(repo, 'frontend_demo'), path.join(dir, 'frontend_demo'), { recursive: true, filter: (src) => !src.includes(`${path.sep}img${path.sep}`) });
    mkdirSync(path.join(dir, 'api', 'v1'), { recursive: true });
    cpSync(path.join(repo, 'api', 'v1', 'news.json'), path.join(dir, 'api', 'v1', 'news.json'));
    const result = writeSeo({ repoDir: dir, base: BASE });
    assert.equal(result.pages, SEO_PAGES.length);
    const xml = readFileSync(path.join(dir, 'sitemap.xml'), 'utf8');
    const stories = readdirSync(path.join(dir, 'frontend_demo', 'news')).filter((f) => f.endsWith('.html'));
    assert.equal(result.stories, stories.length);
    for (const f of stories) assert.ok(xml.includes(`${BASE}frontend_demo/news/${f}</loc>\n    <lastmod>`), `${f} with its date`);
    assert.ok(readFileSync(path.join(dir, 'frontend_demo', 'this.html'), 'utf8').includes(`<link rel="canonical" href="${BASE}frontend_demo/this.html">`));
    writeFileSync(path.join(dir, 'sitemap.xml'), '');
    assert.ok(readFileSync(path.join(dir, 'robots.txt'), 'utf8').includes(`Sitemap: ${BASE}sitemap.xml`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

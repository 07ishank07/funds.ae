// UAE Grants & Business Funding Directory: the page, its filter script, the connector's cards and the extended
// programme contract (category, organisation, provider type, stages, nationals only, all seven emirates).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent } from '../src/pipeline/content.js';
import { toGrants } from '../src/cms/mapping.js';
import { FUNDING_CATEGORIES, FUNDING_CATEGORY_LABELS, FUNDING_PLACES, FUNDING_PROVIDER_TYPES, FUNDING_STAGES } from '../src/contracts/models.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8').replace(/\r\n/g, '\n');
const page = read('frontend_demo', 'FundingDirectory.dc.html');
const script = read('js', 'fundsae-directory.js');
const connector = read('js', 'fundsae-connector.js');
const dirJs = connector.slice(connector.indexOf('/* UAE Grants & Business Funding Directory'), connector.indexOf('/* ------------------------------ Reusable banners'));
const NOW = new Date('2026-12-21T08:00:00Z');

const programme = (over = {}) => ({
  id: 'demo-sme-grant', provider: 'Demo SME Grant', kind: 'grant', place: 'dubai', types: ['sme-grants'],
  description: 'Grants towards growth projects for small businesses in Dubai.', ...over
});
const grantsOf = (programmes) => validateContent({ grants: { types: [], programmes } }, { now: NOW });

test('the directory page: hero, five group tiles, filters, results slot and its scripts', () => {
  assert.ok(page.includes('<h1 id="fd-title">UAE Grants &amp; Business Funding Directory</h1>'), 'title');
  assert.deepEqual([...page.matchAll(/data-fd-cat="([a-z-]+)"/g)].map((m) => m[1]), FUNDING_CATEGORIES, 'one tile per group, in order');
  for (const id of FUNDING_CATEGORIES) assert.ok(page.includes(`<strong>${FUNDING_CATEGORY_LABELS[id].replace(/&/g, '&amp;')}</strong>`), id);
  for (const name of ['q', 'place', 'stage', 'by', 'sort', 'open', 'all']) assert.ok(page.includes(`name="${name}"`), `filter ${name}`);
  for (const place of FUNDING_PLACES.filter((p) => p !== 'northern')) assert.ok(page.includes(`<option value="${place}">`), `emirate ${place}`);
  for (const by of FUNDING_PROVIDER_TYPES) assert.ok(page.includes(`<option value="${by}">`), `provider ${by}`);
  for (const stage of FUNDING_STAGES) assert.ok(page.includes(`<option value="${stage}">`), `stage ${stage}`);
  assert.ok(page.includes('data-fundsae-slot="funding-directory"') && page.includes('data-fd-count') && page.includes('data-fd-empty'), 'slot, count, empty note');
  assert.ok(page.includes('<script src="../js/fundsae-connector.js" defer></script>\n<script src="../js/fundsae-directory.js" defer></script>'), 'connector, then the filter script');
  assert.ok(page.includes('href="directory.css?v=1"') && page.includes('img/grants-hero-1440x320.webp') && page.includes('img/grants-hero-750x500.webp'), 'styles and the responsive hero');
  assert.ok(page.includes('<a href="GrantsFunding.dc.html" aria-current="page">Funding Opportunities</a>'), 'nav marks Funding Opportunities');
  assert.ok(page.includes('Information only, not financial advice.'), 'disclaimer');
});

test('built-in cards carry every attribute the filters read', () => {
  const cards = [...page.matchAll(/<article class="fd-card[^"]*" id="p-([a-z0-9-]+)"([^>]*)>/g)];
  assert.ok(cards.length >= 9, 'built-in cards');
  assert.equal(new Set(cards.map((c) => c[1])).size, cards.length, 'unique ids');
  for (const [, id, attrs] of cards) {
    for (const a of ['category', 'place', 'by', 'stages', 'nationals', 'rolling', 'deadline', 'checked', 'featured']) assert.ok(attrs.includes(` data-${a}="`), `${id}: data-${a}`);
    assert.ok(FUNDING_CATEGORIES.includes(attrs.match(/data-category="([^"]*)"/)[1]), `${id}: category`);
  }
  assert.equal(page.match(/Showing (\d+) of \d+ programmes/)[1], String(cards.length), 'count matches the cards');
});

test('the filter script: textContent only, address state, emirate includes UAE-wide, sorts', () => {
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(/.test(script), 'no HTML strings');
  assert.ok(script.includes("url.searchParams.set(k, state[k])") && script.includes('window.history.replaceState(null, \'\', url);'), 'filters kept in the address');
  assert.ok(script.includes("(state.place !== 'uae' && place === 'uae')") && script.includes("(NORTHERN[state.place] && place === 'northern')"), 'emirate also shows UAE-wide and Northern Emirates programmes');
  assert.ok(script.includes("attr(card, 'rolling') === 'true' || (attr(card, 'deadline') && attr(card, 'deadline') >= today())"), 'open now: rolling or a future deadline');
  assert.ok(script.includes("if (state.all && attr(card, 'nationals') === 'true') return false;"), 'open to non-nationals');
  for (const s of ["state.sort === 'az'", "state.sort === 'checked'", "state.sort === 'deadline'"]) assert.ok(script.includes(s), s);
  assert.ok(script.includes('el.tagName === \'SELECT\' && !Array.prototype.some.call(el.options'), 'unknown address values are dropped');
  assert.ok(script.includes('window.__fdRefresh = function'), 'refreshed after the connector replaces the cards');
});

test('the connector builds directory cards from validated programmes with textContent', () => {
  assert.ok(dirJs.length > 2000, 'directory block found');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(dirJs), 'no HTML strings');
  assert.ok(connector.includes('renderFundingDirectory(programmes);') && connector.includes("var programmes = api.items(grants.programmes, validProgramme, 'funding programmes');"), 'validated programmes only');
  assert.ok(dirJs.includes("if (api.setLink(site, p.url, { httpsOnly: true })) {"), 'official site over https only');
  assert.ok(dirJs.includes("art.id = 'p-' + p.id;"), 'card anchor for links from the home page');
  assert.ok(dirJs.includes('var built = picked.map(directoryCard);\n        grid.textContent = \'\';'), 'cards are built before the old ones are removed');
  assert.ok(connector.includes("(p.category === undefined || has(GRANT_CATEGORIES, p.category))") && connector.includes('function programmeCategory(p)'), 'category validated, else from the kind');
  assert.ok(connector.includes("hasSlot('funding-directory')"), 'content loads on the directory page');
});

test('programme contract: new fields validate, category falls back to the kind', () => {
  const ok = grantsOf([programme({ organisation: 'Demo Development Fund', category: 'innovation', providerType: 'government', stages: ['startup', 'sme'], nationalsOnly: true, place: 'ras-al-khaimah', kind: 'support' })]);
  assert.deepEqual(ok.errors, []);
  const p = ok.content.grants.programmes[0];
  assert.equal(p.organisation, 'Demo Development Fund');
  assert.equal(p.category, 'innovation');
  assert.equal(p.providerType, 'government');
  assert.deepEqual(p.stages, ['startup', 'sme']);
  assert.equal(p.nationalsOnly, true);
  assert.equal(p.place, 'ras-al-khaimah');

  const plain = grantsOf([programme({ kind: 'loan' })]).content.grants.programmes[0];
  assert.equal(plain.category, 'sme-finance', 'loan -> SME financing');
  assert.equal(plain.organisation, null);
  assert.equal(plain.providerType, null);
  assert.deepEqual(plain.stages, []);
  assert.equal(plain.nationalsOnly, false);

  for (const bad of [{ category: 'lottery' }, { providerType: 'person' }, { stages: ['retired'] }, { place: 'oman' }, { organisation: 'x' }]) {
    assert.ok(grantsOf([programme(bad)]).errors.length > 0, JSON.stringify(bad));
  }
});

test('Sanity mapping copies the new fields and leaves empty ones out', () => {
  const g = toGrants([], [{ id: 'a-b', provider: 'Demo', organisation: 'Org', category: 'investment', kind: 'equity', place: 'uae', providerType: 'investor', stages: ['scale-up'], nationalsOnly: true, types: ['venture'], description: 'x'.repeat(30) },
    { id: 'c-d', provider: 'Demo 2', kind: 'grant', place: 'fujairah', stages: [], nationalsOnly: false, types: ['sme-grants'], description: 'y'.repeat(30) }]);
  assert.deepEqual([g.programmes[0].organisation, g.programmes[0].category, g.programmes[0].providerType, g.programmes[0].stages, g.programmes[0].nationalsOnly], ['Org', 'investment', 'investor', ['scale-up'], true]);
  assert.ok(!('stages' in g.programmes[1]) && !('nationalsOnly' in g.programmes[1]) && !('organisation' in g.programmes[1]), 'empty fields left out');
});

test('every page footer links to the directory; Funding Opportunities and the home section point at it', () => {
  const pages = readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html'));
  for (const f of pages) {
    const html = read('frontend_demo', f);
    if (!html.includes('class="foot-nav"')) continue;
    assert.ok(html.includes('<a href="FundingDirectory.dc.html">Funding directory</a>'), f);
  }
  for (const f of ['story.html', 'job.html']) assert.ok(read('backend', 'templates', f).includes('<a href="../FundingDirectory.dc.html">Funding directory</a>'), f);
  const grants = read('frontend_demo', 'GrantsFunding.dc.html');
  assert.ok(grants.includes('<a class="gf-hero-btn" href="FundingDirectory.dc.html">') && grants.includes('<p class="gf-dir"><a href="FundingDirectory.dc.html">'), 'hero button and link under the cards');
  assert.ok(read('frontend_demo', 'this.html').includes('<a class="hm-more" href="FundingDirectory.dc.html">Open the directory →</a>'), 'home section');
});

test('the directory is in the SEO list and the sitemap; its text has Arabic', () => {
  assert.ok(read('backend', 'src', 'pipeline', 'seo.js').includes("{ file: 'FundingDirectory.dc.html', image: 'grants-hero.jpg'"), 'SEO list');
  assert.ok(read('sitemap.xml').includes('frontend_demo/FundingDirectory.dc.html'), 'sitemap');
  const i18n = read('i18n.js');
  for (const k of ['UAE Grants & Business Funding Directory', 'Government grants', 'Startup support', 'SME financing', 'Innovation programmes', 'Open to non-nationals', 'Clear filters', 'UAE nationals only', 'Funding directory']) {
    assert.ok(i18n.includes(`    '${k}': '`), `Arabic: ${k}`);
  }
});

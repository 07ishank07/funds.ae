// The contract between database, API and website, checked end to end:
//   1. every published api/v1 document has exactly the fields in src/contracts/models.js
//   2. every DB model field has a column in schema/schema.sql, and the JSON store holds no others
//   3. every data slot and form the website scripts use exists in the pages, and every form
//      field name is one the API accepts
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVERTISING_TIERS, DB_MODELS, DTO_FIELDS, ENVELOPE_FIELDS, HERO_BUTTON_TARGETS, SPONSOR_SLOTS, SUBMISSION_KINDS } from '../src/contracts/models.js';
import { SUBMISSION_SCHEMAS } from '../src/validation/submissions.js';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(backend, '..');
const tmp = mkdtempSync(path.join(tmpdir(), 'fundsae-contract-'));
const apiDir = path.join(tmp, 'api');
const api = (file) => JSON.parse(readFileSync(path.join(apiDir, file), 'utf8'));
const data = (file) => JSON.parse(readFileSync(path.join(tmp, 'data', 'demo', file), 'utf8'));
const sameKeys = (obj, fields, where) => assert.deepEqual(Object.keys(obj).sort(), [...fields].sort(), where);
// Old page addresses kept only to forward to the renamed page (no header, banner or connector).
const MOVED_PAGES = { 'Advertise.dc.html': 'PartnerWithUs.dc.html', 'Contact.dc.html': 'PartnerWithUs.dc.html#contact', 'BusinessFundingNews.dc.html': 'News.dc.html#grants-funding',
  'Careers.dc.html': 'this.html#jobs', 'PostJob.dc.html': 'this.html#jobs',
  'RealEstateNews.dc.html': 'News.dc.html#real-estate', 'FundsNews.dc.html': 'News.dc.html#funds-wealth', 'PrivateCapitalNews.dc.html': 'News.dc.html#private-capital',
  'WealthNews.dc.html': 'News.dc.html#wealth-management', 'MarketsNews.dc.html': 'News.dc.html#markets' };
const snake = (s) => s.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());

before(() => {
  const env = { ...process.env, FUNDSAE_MODE: 'demo', FUNDSAE_NEWS_STORE: 'file', FUNDSAE_ECONOMY_LIVE: '0', FUNDSAE_DATA_DIR: path.join(tmp, 'data'), FUNDSAE_API_DIR: apiDir, GITHUB_ACTIONS: '' };
  execFileSync(process.execPath, ['src/cli.js', 'all'], { cwd: backend, env, encoding: 'utf8' });
});
after(() => rmSync(tmp, { recursive: true, force: true }));

test('every API document carries the shared envelope', () => {
  const files = ['meta.json', 'news.json', 'jobs.json', 'employers.json', 'events.json', 'sponsors.json', 'content.json', 'economy.json', 'sources.json', 'taxonomy.json'];
  for (const f of files) {
    const doc = api(f);
    for (const key of ENVELOPE_FIELDS) assert.ok(key in doc, `${f} lacks ${key}`);
    assert.equal(doc.apiVersion, 1);
    assert.equal(doc.mode, 'demo');
  }
});

test('list items have exactly the contract fields, with null (never "") for missing values', () => {
  const check = (file, dto, extra) => {
    const doc = api(file);
    assert.equal(doc.count, doc.items.length, `${file} count`);
    assert.ok(doc.items.length > 0, `${file} has demo items`);
    for (const item of doc.items) {
      sameKeys(item, DTO_FIELDS[dto], `${file} item ${item.id}`);
      for (const [k, v] of Object.entries(item)) assert.notEqual(v, '', `${file} ${item.id}.${k} is ""`);
      if (extra) extra(item);
    }
  };
  check('news.json', 'story', (s) => {
    s.sources.forEach((src) => sameKeys(src, DTO_FIELDS.storySource, 'story source'));
    for (const tag of [...s.capitalTypes, ...s.assetClasses, ...s.geography, ...(s.transactionType ? [s.transactionType] : [])]) {
      sameKeys(tag, DTO_FIELDS.storyTag, `${s.id} tag`);
    }
    assert.match(s.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(typeof s.featured, 'boolean');
    assert.ok(s.liveAt && !Number.isNaN(Date.parse(s.liveAt)), 'when an approver put it on the site');
  });
  check('news/real-estate.json', 'story', (s) => assert.ok(s.assetClasses.length > 0, `${s.id} has an Asset Class`));
  check('jobs.json', 'job', (j) => assert.match(j.employerId, /^emp_[a-f0-9]{16}$/));
  check('employers.json', 'employer');
  assert.equal(api('employers.json').items.length, 20, 'the demo publishes 20 employers for the Careers Top Employers list');
  check('events.json', 'event', (e) => assert.match(e.startDate, /^\d{4}-\d{2}-\d{2}$/));
  check('sources.json', 'source');
});

test('sponsors.json has one list per page slot with the unified item fields', () => {
  const doc = api('sponsors.json');
  assert.deepEqual(Object.keys(doc.slots).sort(), [...SPONSOR_SLOTS].sort());
  for (const [slot, list] of Object.entries(doc.slots)) {
    for (const item of list) {
      sameKeys(item, DTO_FIELDS.sponsorItem, `${slot} ${item.id}`);
      assert.ok(item.url === null || item.url.startsWith('https://'), `${slot} ${item.id} url`);
    }
  }
});

test('content.json has the Sanity-managed slots and pages, with the contract fields (fuller checks in cms.test.js)', () => {
  const doc = api('content.json');
  assert.deepEqual(Object.keys(doc.slots).sort(), ['advertiseTiers', 'socialHighlights']);
  for (const item of doc.slots.socialHighlights) sameKeys(item, DTO_FIELDS.socialHighlight, item.id);
  for (const tier of doc.slots.advertiseTiers) sameKeys(tier, DTO_FIELDS.advertiseTier, tier.id);
  for (const [slug, page] of Object.entries(doc.pages)) sameKeys(page, DTO_FIELDS.page, slug);
  // The home page hero banner: null until one is published in Sanity, then the contract fields.
  assert.ok('hero' in doc, 'content.json carries hero');
  if (doc.hero !== null) sameKeys(doc.hero, DTO_FIELDS.hero, 'hero');
  // Grants & Funding (edited in Sanity): types with their programme counts, programmes; null keeps the built-in page.
  assert.ok('grants' in doc, 'content.json carries grants');
  if (doc.grants !== null) {
    assert.deepEqual(Object.keys(doc.grants).sort(), ['programmes', 'types']);
    for (const t of doc.grants.types) sameKeys(t, DTO_FIELDS.fundingType, `funding type ${t.id}`);
    for (const p of doc.grants.programmes) sameKeys(p, DTO_FIELDS.fundingProgramme, `programme ${p.id}`);
    for (const t of doc.grants.types) assert.equal(t.count, doc.grants.programmes.filter((p) => p.types.includes(t.id)).length, `${t.id} count`);
  }
  const grantsPage = readFileSync(path.join(repo, 'frontend_demo', 'GrantsFunding.dc.html'), 'utf8');
  assert.ok(grantsPage.includes('<div class="gf-type-grid" data-fundsae-slot="grants-types">') &&
    grantsPage.includes('data-fundsae-slot="grants-programmes"') && grantsPage.includes('window.__gfRefresh = function () { setCategory(cat, false); };'), 'Grants page slots and refresh');
  const grantsJs = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const grantsFn = grantsJs.slice(grantsJs.indexOf('function programmeCard('), grantsJs.indexOf('/* ------------------------------- Gulf Economy'));
  assert.ok(grantsFn.includes('textContent') && !/innerHTML/.test(grantsFn) && grantsFn.includes('{ httpsOnly: true }'), 'programme cards: textContent, https links');
  // Reusable banners (edited in Sanity): { careers, grants }, each null or the contract fields; null keeps the built-in ones.
  assert.ok('banners' in doc, 'content.json carries banners');
  if (doc.banners !== null) {
    assert.deepEqual(Object.keys(doc.banners).sort(), ['careers', 'grants']);
    for (const [placement, b] of Object.entries(doc.banners)) if (b !== null) sameKeys(b, DTO_FIELDS.banner, `banner ${placement}`);
  }
  // Site settings (edited in Sanity): the pinned Top UAE Story and the footer tagline; null keeps today's behaviour.
  assert.ok('homePage' in doc, 'content.json carries homePage');
  if (doc.homePage !== null) {
    sameKeys(doc.homePage, DTO_FIELDS.homePage, 'homePage');
    for (const s of doc.homePage.sections) sameKeys(s, DTO_FIELDS.homeSection, s.id);
  }
  assert.ok('settings' in doc, 'content.json carries settings');
  if (doc.settings !== null) sameKeys(doc.settings, DTO_FIELDS.siteSettings, 'settings');
  const settingsJs = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const settingsFn = settingsJs.slice(settingsJs.indexOf('function renderSettings('), settingsJs.indexOf('/* ------------------------------- Gulf Economy'));
  assert.ok(settingsFn.includes('el.textContent = tagline') && !/innerHTML/.test(settingsFn), 'footer tagline set with textContent');
  assert.ok(settingsJs.includes("return s.id === siteSettings.topUaeStoryId && regionOf(s) === 'News';"), 'the pin only takes a live UAE story');
  // Thought Leaders, Videos & Podcasts and the Partner with us copy (edited in Sanity): null keeps the built-in content.
  for (const [group, dto] of [['thoughtLeaders', 'thoughtLeader'], ['media', 'mediaItem']]) {
    assert.ok(group in doc, `content.json carries ${group}`);
    if (doc[group] !== null) for (const item of doc[group]) sameKeys(item, DTO_FIELDS[dto], `${group} ${item.id}`);
  }
  assert.ok('partnerPage' in doc, 'content.json carries partnerPage');
  if (doc.partnerPage !== null) sameKeys(doc.partnerPage, DTO_FIELDS.partnerPage, 'partnerPage');
  const cmsJs = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const cmsFn = cmsJs.slice(cmsJs.indexOf('function fillLines('), cmsJs.indexOf('function renderContent(')) +
    cmsJs.slice(cmsJs.indexOf('function hiringRow('), cmsJs.indexOf('/* ------------------------------------ main'));
  assert.ok(cmsFn.includes('textContent') && !/innerHTML/.test(cmsFn) && cmsFn.includes('api.setLink(a, r.url, { httpsOnly: true })'), "Partner copy and Who's Hiring: textContent, https links");
  assert.ok(cmsFn.includes("if (list === null || list === undefined) { if (state.mode === 'live') box.hidden = true; return; }"), "live mode hides Who's Hiring until roles are published");
  const mediaJs = readFileSync(path.join(repo, 'js', 'fundsae-media.js'), 'utf8');
  assert.ok(mediaJs.includes("api.get('content.json', 'content')") && mediaJs.includes('api.valid.mediaItem') && mediaJs.includes("'New videos and podcasts are coming soon.'") &&
    mediaJs.includes("u.protocol === 'https:'") && !/<iframe|innerHTML/.test(mediaJs), 'media: Sanity library, https links out, no embeds');
  for (const slot of ['partner-pitch', 'partner-readers', 'partner-benefits', 'partner-contacts', 'partner-subjects']) {
    assert.ok(readFileSync(path.join(repo, 'frontend_demo', 'PartnerWithUs.dc.html'), 'utf8').includes(`data-fundsae-slot="${slot}"`), `Partner page tags ${slot}`);
  }
  // The home page tags its hero as the slot the connector fills.
  const home = readFileSync(path.join(repo, 'frontend_demo', 'this.html'), 'utf8');
  assert.ok(home.includes('data-fundsae-slot="home-hero"'), 'home hero slot');
  assert.ok(readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8').includes("slots('home-hero')"), 'connector fills the hero');
});

test('meta.json advertises versions, capabilities and every endpoint that exists', () => {
  const meta = api('meta.json');
  assert.deepEqual(Object.keys(meta.versions).sort(), ['careers', 'content', 'economy', 'employers', 'events', 'jobs', 'news', 'sponsors']);
  assert.deepEqual(meta.capabilities, { submissions: false }, 'static hosting cannot take forms');
  const taxonomy = api('taxonomy.json');
  for (const t of taxonomy.topics) assert.ok(existsSync(path.join(apiDir, 'news', 'topics', `${t.id}.json`)), t.id);
  for (const s of taxonomy.sections) assert.ok(existsSync(path.join(apiDir, 'news', 'sections', `${s.id}.json`)), s.id);
  for (const c of taxonomy.categories) assert.ok(existsSync(path.join(apiDir, 'news', `${c.id}.json`)), c.id);
  for (const file of [meta.endpoints.jobs, meta.endpoints.employers, meta.endpoints.events, meta.endpoints.sponsors, meta.endpoints.content]) {
    assert.ok(existsSync(path.join(apiDir, file)), file);
  }
  const sectionIds = taxonomy.sections.map((s) => s.id);
  for (const id of ['residential-real-estate', 'commercial-real-estate', 'infrastructure', 'special-alternative-real-estate', 'ai-technology']) assert.ok(sectionIds.includes(id), `section ${id}`);
  const grants = api('news/sections/grants-funding.json');
  assert.ok(grants.items.length > 0);
  assert.ok(grants.items.every((s) => s.category === 'uae' && s.topics.includes('grants-funding')));
  assert.ok(existsSync(path.join(apiDir, meta.endpoints.realEstate)), 'the Real Estate Capital News archive');
  for (const id of ['residential-real-estate', 'commercial-real-estate', 'infrastructure', 'special-alternative-real-estate']) {
    const section = taxonomy.sections.find((s) => s.id === id);
    assert.ok(section.assetClasses.length > 0, `${id} is fed by Asset Classes`);
    for (const story of api(`news/sections/${id}.json`).items) assert.ok(story.assetClasses.some((a) => section.assetClasses.includes(a.id)), `${story.id} in ${id}`);
  }
});

test('taxonomy.json publishes both category systems, geographies and transaction types', () => {
  const taxonomy = api('taxonomy.json');
  assert.equal(taxonomy.capitalTypes.length, 14);
  assert.equal(taxonomy.assetClasses.length, 13);
  for (const c of taxonomy.capitalTypes) sameKeys(c, ['id', 'label', 'navLabel', 'showInNav', 'order', 'description'], c.id);
  for (const a of taxonomy.assetClasses) sameKeys(a, ['id', 'label', 'homeSection', 'order', 'description'], a.id);
  assert.deepEqual(taxonomy.capitalTypes.filter((c) => c.showInNav).map((c) => c.navLabel),
    ['Sovereign', 'Pension', 'Private Equity', 'REITs', 'Family Offices', 'Banks', 'Government', 'Endowments']);
  assert.ok(taxonomy.geographies.some((g) => g.id === 'uae' && g.label === 'UAE'));
  assert.ok(taxonomy.transactionTypes.some((t) => t.id === 'fund-close'));
});

test('schema.sql has a column for every model field', () => {
  const sql = readFileSync(path.join(backend, 'schema', 'schema.sql'), 'utf8');
  const tables = {};
  for (const m of sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\);/g)) {
    tables[m[1]] = new Set(m[2].split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((w) => /^[a-z][a-z0-9_]*$/.test(w)));
  }
  for (const [model, def] of Object.entries(DB_MODELS)) {
    assert.ok(tables[def.table], `schema.sql has no table ${def.table} for ${model}`);
    for (const field of def.fields) assert.ok(tables[def.table].has(snake(field)), `${def.table}.${snake(field)} missing (model ${model}.${field})`);
    for (const [field, column] of Object.entries(def.system || {})) assert.ok(tables[def.table].has(column), `${def.table}.${column} missing (Sanity field ${field})`);
  }
});

test('the JSON store holds no fields the schema does not know about', () => {
  const allowed = (model) => new Set([...DB_MODELS[model].fields, ...Object.keys(DB_MODELS[model].derived || {})]);
  const check = (records, model) => {
    const ok = allowed(model);
    for (const r of records) for (const k of Object.keys(r)) assert.ok(ok.has(k), `${model} record has unmapped field "${k}"`);
  };
  const queue = data('news-review.json');
  assert.ok(queue.docs.length, 'the demo review queue has stories');
  const reviewFields = new Set([...DB_MODELS.newsReviewItems.fields, ...Object.keys(DB_MODELS.newsReviewItems.system)]);
  for (const doc of queue.docs) for (const k of Object.keys(doc)) assert.ok(reviewFields.has(k), `review document has unmapped field "${k}"`);
  check(data('jobs-db.json').jobs, 'jobs');
});

test('economy.json: IMF figures with the IMF credit, exactly the contract fields', () => {
  const doc = api('economy.json');
  assert.equal(doc.count, doc.items.length);
  assert.ok(doc.items.length >= 4, 'economy.json has countries');
  for (const item of doc.items) sameKeys(item, DTO_FIELDS.economyItem, `economy ${item.id}`);
  sameKeys(doc.source, DTO_FIELDS.economySource, 'economy source');
  assert.equal(doc.source.name, 'International Monetary Fund');
  assert.equal(doc.source.url, 'https://www.imf.org/external/datamapper/datasets/WEO');
  assert.match(doc.notice, /^Source: International Monetary Fund, World Economic Outlook/);
  assert.deepEqual(doc.items.map((i) => i.code), ['AE', 'SA', 'QA', 'KW', 'OM', 'BH']);
  assert.ok(api('meta.json').versions.economy, 'meta.json versions economy.json');
});

test('home page: the IMF figures in GCC Economy are filled with textContent', () => {
  const home = readFileSync(path.join(repo, 'frontend_demo', 'this.html'), 'utf8');
  assert.ok(home.includes('<div class="hm-eco" data-fundsae-slot="economy">') && home.includes('data-econ-rows') && home.includes('<span>IMF projections for</span> <span data-econ-year>'), 'the boxes are the economy slot, headed by the year');
  assert.ok(home.includes('href="https://www.imf.org/external/datamapper/datasets/WEO"') && home.includes('Source: <a data-econ-source'), 'the figures credit and link the IMF');
  const econJs = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(econJs.includes("return (n < 0 ? '\\u2212' : '') + Math.abs(n).toFixed(1) + '%';"), 'one decimal, a minus sign: -15.6%, 3.6%');
  const render = econJs.slice(econJs.indexOf('function economyFigure('), econJs.indexOf('/* --------------------------- Home page: seven sections'));
  assert.ok(render.includes("economyFigure('Real GDP'") && render.includes("economyFigure('Consumer prices'") && render.includes("if (item.year !== doc.year)"), 'both figures, and the year when it differs');
  assert.ok(render.includes('api.valid.economyItem') && render.includes('textContent') && !/innerHTML/.test(render), 'economy boxes are built with textContent from validated items');
  assert.ok(econJs.includes("load('economy.json', 'economy')"), 'connector loads economy.json');
});

test('All News: one page with every news topic, in four groups of parallel columns', () => {
  const page = readFileSync(path.join(repo, 'frontend_demo', 'News.dc.html'), 'utf8').replace(/\r\n/g, '\n');
  const colRe = /<section class="ren-col" id="([a-z-]+)" aria-labelledby="ren-\1-title" data-fundsae-slot="news-column" data-fundsae-sections="([a-z,-]+)">\s*<h3 class="an-topic" id="ren-\1-title">([^<]+)<\/h3>/g;
  const groups = page.split('<section class="an-group" id="').slice(1).map((part) => [part.slice(0, part.indexOf('"')), [...part.matchAll(colRe)].map((m) => [m[1], m[2], m[3]])]);
  assert.deepEqual(groups, [
    ['funds-wealth', [['asset-managers', 'asset-managers', 'Asset Managers and Funds'], ['institutional-investors', 'institutional-investors', 'Institutional Investors'],
      ['family-offices', 'family-offices', 'Family Offices'], ['wealth-management', 'wealth-management', 'Wealth and Private Banking']]],
    ['private-capital', [['private-equity-ma', 'private-equity-ma', 'Private Equity and M&amp;A'], ['venture-capital', 'venture-capital', 'Venture Capital'], ['private-credit', 'private-credit', 'Private Credit'],
      ['hedge-funds', 'hedge-funds', 'Hedge Funds'], ['alternatives', 'alternatives,special-alternative-real-estate', 'Alternatives']]],
    ['real-estate', [['residential', 'residential-real-estate', 'Residential Real Estate'], ['commercial', 'commercial-real-estate', 'Commercial Real Estate'], ['infrastructure', 'infrastructure', 'Infrastructure']]],
    ['markets', [['gcc-economy', 'gcc-economy', 'Gulf Economy'], ['banking-markets', 'banking-markets', 'Banking and Capital Markets'],
      ['business-finance', 'business-finance', 'Business Finance'], ['grants-funding', 'grants-funding', 'Grants &amp; Funding']]]
  ], 'four groups in order; Alternatives carries special and alternative real estate too');
  // Every section of every pillar has a place here, and every section a column names is published.
  const cols = groups.flatMap((g) => g[1]);
  const ids = cols.flatMap((c) => c[1].split(','));
  const taxonomy = JSON.parse(readFileSync(path.join(backend, 'config', 'taxonomy.json'), 'utf8'));
  assert.deepEqual([...ids].sort(), taxonomy.pillars.flatMap((p) => p.sections).sort(), 'every pillar section, once');
  for (const id of ids) assert.ok(existsSync(path.join(apiDir, 'news', 'sections', `${id}.json`)), `${id} has a file`);
  assert.ok(page.includes('<h1>All News</h1>') && page.includes('<a href="News.dc.html" aria-current="page">All News</a>') && (page.match(/aria-current="page"/g) || []).length === 1, 'title and the current header link');
  // The heading tabs at the top: each heading opens its group (same words as the group's title), each tab its column.
  const tabs = [...page.matchAll(/<div class="an-row"><a class="an-group-link" href="#([a-z-]+)">([^<]+)<\/a>(.*?)<\/div>/g)].map((m) => [m[1], m[2], [...m[3].matchAll(/<a href="#([a-z-]+)">([^<]+)<\/a>/g)].map((a) => [a[1], a[2]])]);
  assert.deepEqual(tabs.map(([, title, list]) => [title, list.map((a) => a[1]).join(' · ')]), [
    ['Funds &amp; Investors', 'Asset Managers · Institutional Investors · Family Offices · Private Banking'],
    ['Investment Strategies', 'Private Equity · Venture Capital · Private Credit · Hedge Funds · Alternatives'],
    ['Real Estate', 'Residential · Commercial · Infrastructure'],
    ['Markets &amp; Economy', 'Gulf Economy · Banking · Business Finance · Grants &amp; Funding']
  ], 'headings and tabs');
  assert.deepEqual(tabs.map(([id, , list]) => [id, list.map((a) => a[0])]), groups.map(([id, list]) => [id, list.map((c) => c[0])]), 'one tab per column, in the same order');
  for (const [id, title] of tabs) assert.ok(page.includes(`<h2 id="an-${id}-title">${title}</h2>`), `${id}: the group carries the tab's heading`);
  assert.ok(page.includes("if (location.hash === '#alternative') location.replace('#infrastructure');"), 'the old Infrastructure & Alternatives address still opens a column');
  // Each column has its own More button (hidden until there is more to show); no page-wide Load more.
  assert.equal((page.match(/<button type="button" class="an-more" data-fundsae-column-more hidden>More [^<]+ news<\/button>\n {6}<\/section>/g) || []).length, cols.length, 'a More button per column');
  assert.ok(!page.includes('data-fundsae-news-more') && page.includes('src="../js/fundsae-connector.js"'), 'no Load more; the page loads the connector');
  // Old one-topic links to the feed page that had this address (News.dc.html?section=<box>) open the matching column.
  assert.ok(page.includes("new URLSearchParams(location.search).get('section')") && page.includes("location.replace('#' + col.id);"), '?section=<box> opens that column');
  // Each real estate column has its own photo behind the lead story: licensed, credited and light enough for the web.
  for (const [col, file] of [['residential', 're-residential.jpg'], ['commercial', 're-commercial.jpg'], ['infrastructure', 're-alternative.jpg']]) {
    assert.ok(new RegExp(`#${col} \\.ren-visual \\{ background: #[0-9A-F]{6} url\\('img/${file}'\\) center / cover no-repeat; \\}`).test(page), `${col} column shows ${file}`);
    assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', file)).size < 400 * 1024, `${file} under 400 KB`);
    assert.ok(readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8').includes(`| \`${file}\` |`), `${file} is credited`);
  }
  assert.ok(page.includes('.an-group + .an-group { content-visibility: auto;'), 'photos further down load only when the reader gets near them');
  for (const m of page.matchAll(/<section class="ren-col" id="([a-z-]+)"[\s\S]*?<\/section>/g)) assert.ok((m[0].match(/data-ren-demo>/g) || []).length >= 7 && m[0].includes('Dummy summary for the demo.'), `${m[1]}: demo rows, more than the five shown`);
  // The home sections link to their topic here.
  const home = readFileSync(path.join(repo, 'frontend_demo', 'this.html'), 'utf8');
  assert.ok(home.includes('<a class="hm-more" href="News.dc.html#real-estate">All real estate news'), 'home links to the real estate news');
  // The real estate photos (img/re/: the home section's column photos and stock pictures) are credited and light.
  const rePhotos = readdirSync(path.join(repo, 'frontend_demo', 'img', 're')).filter((f) => f.endsWith('.jpg'));
  assert.equal(rePhotos.length, 36, 'twelve photos per box');
  const reCredits = readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8');
  for (const f of rePhotos) {
    assert.ok(reCredits.includes(`| \`re/${f}\` |`), `${f} is credited`);
    assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 're', f)).size < 150 * 1024, `${f} under 150 KB`);
  }
  for (const photo of ['res-05-waterfront', 'com-08-warehousing', 'alt-03-ports', 'alt-02-student-housing']) assert.ok(home.includes(`img/re/${photo}.webp`), `home column photo ${photo}`);
  const connector = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const render = connector.slice(connector.indexOf('/* -------------------------------- News columns'), connector.indexOf('/* ------------------------------- Gulf Economy'));
  assert.ok(render.includes('api.valid.story') && render.includes('textContent') && !/innerHTML/.test(render), 'columns are built with textContent from validated stories');
  assert.ok(render.includes("state.mode !== 'live'"), 'demo headlines only outside live mode');
  assert.ok(!render.includes('COLUMN_STORIES') && !connector.includes('data-fundsae-news-more'), 'no page-wide Load more: every column has its own button');
  assert.ok(render.includes('var TOPIC_STORIES = 5;') && render.includes('var TOPIC_STORIES_PHONE = 3;') && render.includes('column.shown += TOPIC_STORIES;') &&
    render.includes('column.more.hidden = column.entries.length <= column.shown;') && render.includes('if (added) added.focus();'), 'All News: a column button adds five to its own column and hides when nothing is left');
  assert.ok(render.includes('if (!moved) target.scrollIntoView();') && connector.includes("keepNewsTarget(slots('news-column').map("), 'a link to one topic still lands on it after the stories load');
  assert.ok(render.includes("img.addEventListener('error', function () { img.remove(); });"), 'a story picture that fails leaves the column photo');
});

test('the website scripts and pages agree on data slots', () => {
  const connector = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const used = new Set([...connector.matchAll(/(?:slots|hasSlot)\('([a-z-]+)'\)/g)].map((m) => m[1]));
  for (const m of connector.matchAll(/var sponsorSlots = \[([^\]]+)\]/g)) for (const s of m[1].matchAll(/'([a-z-]+)'/g)) used.add(s[1]);
  const pages = readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html'))
    .map((f) => readFileSync(path.join(repo, 'frontend_demo', f), 'utf8')).join('\n');
  const declared = new Set([
    ...[...pages.matchAll(/data-fundsae-slot="([a-z-]+)"/g)].map((m) => m[1]),
    // this.html tags its runtime-built sections in script: tag(element, 'slot-name', ...)
    ...[...pages.matchAll(/\btag\([^;]*'([a-z-]+)'(?:, true)?\);/g)].map((m) => m[1]),
    // ...or sets the attribute on an element it builds (the home hero).
    ...[...pages.matchAll(/setAttribute\('data-fundsae-slot', '([a-z-]+)'\)/g)].map((m) => m[1]),
    // The Partners wall (Events, Videos & Podcasts) is built by its own script.
    ...[...readFileSync(path.join(repo, 'js', 'fundsae-partners.js'), 'utf8').matchAll(/setAttribute\('data-fundsae-slot', '([a-z-]+)'\)/g)].map((m) => m[1])
  ]);
  for (const slot of used) assert.ok(declared.has(slot), `connector uses slot "${slot}" that no page declares`);
  for (const slot of declared) assert.ok(used.has(slot), `page declares slot "${slot}" that the connector never fills`);
});

// Pages with neither the hero banner nor the Elite Founding Sponsor banner.
const NO_BANNER_PAGES = ['Events.dc.html', 'GrantsFunding.dc.html', 'PartnerWithUs.dc.html', 'PodcastEpisode.dc.html', 'News.dc.html', 'Videos.dc.html'];

test('Business Funding news is on All News only; the old page forwards there', () => {
  const taxonomy = JSON.parse(readFileSync(path.join(backend, 'config', 'taxonomy.json'), 'utf8'));
  const read = (f) => readFileSync(path.join(repo, 'frontend_demo', f), 'utf8');
  const grants = read('GrantsFunding.dc.html');
  assert.ok(!/funding-news|news-column|gf-news|Business funding news<|data-ren-demo/.test(grants), 'no news section on Funding Opportunities');
  for (const id of taxonomy.pillars.find((p) => p.id === 'business-funding').sections) assert.ok(read('News.dc.html').includes(`data-fundsae-slot="news-column" data-fundsae-sections="${id}"`), `${id} is on All News`);
  assert.ok(grants.includes('<span>On this page:</span> <a href="#funding-programmes">Find Funding</a> <a href="#funds-update">Funds Update</a></p>') && grants.includes('<section class="gf-types" id="funding-programmes"'), 'links at the top to the two parts of the page');
  const stub = read('BusinessFundingNews.dc.html');
  assert.ok(stub.includes("location.replace('News.dc.html#grants-funding');") && stub.includes('<meta name="robots" content="noindex">'), 'old page forwards');
});

test('Funding Opportunities shows Find Funding and Funds Update, the same fund table as the home page', () => {
  const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8').replace(/\r\n/g, '\n');
  const grants = read('frontend_demo', 'GrantsFunding.dc.html');
  const order = ['<p class="gf-jump">', '<h2 id="gf-types-title">Find Funding</h2>', 'data-fundsae-slot="grants-programmes"', 'href="FundingDirectory.dc.html">Browse the full directory', '<section class="gf-funds" id="funds-update"', '<section class="gf-cta"'].map((s) => grants.indexOf(s));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), 'Find Funding, then Funds Update');
  assert.ok(grants.includes('<h2 id="gf-funds-title">Funds Update</h2><a class="hm-more" href="News.dc.html#private-capital">All private capital news →</a>'), 'heading and news link');
  const block = (html) => { const s = html.indexOf('<div class="hm-fi" data-fundsae-slot="fund-tracker">'); return html.slice(s, html.indexOf('</section>', s)).replace(/<\/div>\s*$/, '').replace(/\s+/g, ' ').replace(/( <\/div>)+ ?$/, ''); };
  assert.ok(block(grants).includes('data-hm-tracker-more') && block(grants) === block(read('frontend_demo', 'this.html')), 'figures, tabs and sample rows equal the home page');
  for (const page of ['GrantsFunding.dc.html', 'this.html']) assert.ok(read('frontend_demo', page).includes('href="funds-update.css?v=1"'), `${page} loads the shared styles`);
  assert.ok(!read('frontend_demo', 'home.css').includes('.hm-fi-kpi') && read('js', 'fundsae-connector.js').includes("box.closest('.hm-sec, .gf-funds') || box"), 'one copy of the styles; live mode with no funds hides the whole section');
});

test('wording names the pillars; pages load Inter only', () => {
  const pages = [
    ...readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !MOVED_PAGES[f]).map((f) => ['frontend_demo', f]),
    ['backend', 'templates', 'story.html'], ['backend', 'templates', 'job.html']
  ];
  for (const parts of pages) {
    const html = readFileSync(path.join(repo, ...parts), 'utf8');
    const name = parts.join('/');
    assert.ok(!html.includes('infrastructure and market intelligence') && !/Newsreader:wght|IBM\+Plex\+Mono/.test(html), `${name}: new tagline, no unused fonts`);
    if (html.includes('fxb-tagline')) assert.ok(html.includes('Real estate, funds and private capital intelligence'), `${name}: tagline`);
  }
  const home = readFileSync(path.join(repo, 'frontend_demo', 'this.html'), 'utf8');
  assert.ok(home.includes('<title>Funds.ae: UAE real estate, funds and private capital news</title>') && !home.includes('top news, events and careers'), 'home title leads with the pillars');
  assert.ok(home.includes('Daily intelligence on real estate, funds, private capital, business funding, wealth and markets in Dubai and the Gulf.'), 'banner subtitle names the pillars');
  const about = JSON.parse(readFileSync(path.join(backend, 'config', 'content.json'), 'utf8')).pages.find((p) => p.slug === 'about');
  const aboutText = JSON.stringify(about);
  for (const pillar of ['Real Estate and Property', 'Funds and Asset Management', 'Private Capital and Investments', 'Business Funding and Finance', 'Wealth Management', 'Markets and Economy']) {
    assert.ok(aboutText.includes(pillar) && readFileSync(path.join(repo, 'frontend_demo', 'About.dc.html'), 'utf8').includes(pillar), `About names ${pillar}`);
  }
});

test('pillar columns show licensed photos, each used, credited and under 150 KB', () => {
  const dir = path.join(repo, 'frontend_demo', 'img', 'pillars');
  const photos = readdirSync(dir).filter((f) => f.endsWith('.jpg'));
  assert.equal(photos.length, 11, 'eleven pillar photos: every pillar column has one');
  const pages = readFileSync(path.join(repo, 'frontend_demo', 'News.dc.html'), 'utf8');
  const credits = readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8');
  for (const f of photos) {
    assert.ok(pages.includes(`url('img/pillars/${f}') center / cover no-repeat;`), `${f} is used`);
    assert.ok(credits.includes(`| \`pillars/${f}\` |`) && credits.includes('https://unsplash.com/license'), `${f} is credited`);
    assert.ok(statSync(path.join(dir, f)).size < 150 * 1024, `${f} under 150 KB`);
  }
});

test('the pages that had the Elite Founding Sponsor banner show the hero banner instead, and all link to the Events page', () => {
  const read = (f) => readFileSync(path.join(repo, 'frontend_demo', f), 'utf8');
  const pages = readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !MOVED_PAGES[f]);
  assert.ok(pages.includes('Events.dc.html'), 'Events and Expos has its own page');
  assert.ok(!existsSync(path.join(repo, 'frontend_demo', 'founding-banner.css')), 'founding-banner.css is gone');
  const connectorJs = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(!connectorJs.includes('sponsor-founding') && !connectorJs.includes('fx-founding'), 'the connector no longer fills a founding banner');
  const heroAt = (p) => [
    '<section class="fx-hero fx-hero--photo" aria-label="Funds.ae" data-fundsae-slot="home-hero">', '<p class="fx-hero-title">Capital. Markets. Opportunity.</p>',
    `<source media="(max-width: 760px)" srcset="${p}img/hero-750x500.webp" width="750" height="500">`, `<img src="${p}img/hero-1440x320.webp" alt="`, `href="${p}hero-banner.css?v=8"`
  ];
  const inner = ['About.dc.html', 'Privacy.dc.html', 'Terms.dc.html'];
  for (const file of pages) {
    const html = read(file);
    assert.ok(html.includes('fundsae-connector.js'), `${file} does not load the connector, so the banner would never update`);
    assert.ok(!/Platinum (Sponsors|Partner)/.test(html), `${file} still shows "Platinum" instead of "Elite"`);
    if (file !== 'this.html') assert.match(html, /<a href="Events\.dc\.html"( aria-current="page")?>Industry Events<\/a>/, `${file}: nav Industry Events link`);
    assert.ok(!html.includes('fx-founding') && !html.includes('founding-banner.css') && !html.includes('Your firm here'), `${file} has no Elite Founding Sponsor banner`);
    if (inner.includes(file)) for (const t of heroAt('')) assert.ok(html.includes(t), `${file}: hero lacks ${t}`);
    else if (file !== 'this.html') assert.ok(!html.includes('fx-hero') && !html.includes('hero-banner.css'), `${file} has no hero banner`);
  }
  for (const tpl of ['story.html', 'job.html']) {
    const html = readFileSync(path.join(backend, 'templates', tpl), 'utf8');
    for (const t of heroAt('../')) assert.ok(html.includes(t), `${tpl}: hero lacks ${t}`);
    assert.ok(!html.includes('fx-founding'), `${tpl} has no founding banner`);
  }
  for (const f of readdirSync(path.join(repo, 'frontend_demo', 'news')).filter((n) => n.endsWith('.html'))) {
    const html = readFileSync(path.join(repo, 'frontend_demo', 'news', f), 'utf8');
    assert.ok(html.includes('data-fundsae-slot="home-hero"') && !html.includes('fx-founding'), `news/${f}: hero, no founding banner`);
  }
  // The banner: a full-width responsive container, 4.5:1 up to 320 px high, and 3:2 up to 500 px on phones.
  const heroCss = readFileSync(path.join(repo, 'frontend_demo', 'hero-banner.css'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(heroCss.includes('.fx-hero--photo { display: flex; width: 100%; min-height: min(calc(100vw / 4.5), 320px); }') && !heroCss.includes('max-width: 1440px') &&
    heroCss.includes('@media (max-width: 760px) {\n  .fx-hero--photo { min-height: min(calc(100vw * 2 / 3), 500px); }'), 'banner sizes');
  // Funding Opportunities: its top banner takes the same shape.
  assert.ok(read('GrantsFunding.dc.html').includes('.gf-hero { position: relative; overflow: hidden; display: flex; align-items: center; min-height: min(calc(100vw / 4.5), 320px);') && read('GrantsFunding.dc.html').includes('min-height: min(calc(100vw * 2 / 3), 500px)'), 'Funding Opportunities banner');
  for (const f of ['grants-hero-1440x320.webp', 'grants-hero-750x500.webp']) assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', f)).size < 250 * 1024, `${f} under 250 KB`);
  const home = read('this.html');
  // Home: a hero banner (headline and an original illustration, no form or links) in place of the Elite Founding Sponsor banner.
  assert.ok(!home.includes('fx-founding') && !home.includes('Your firm here'), 'no Elite Founding Sponsor banner on the home page');
  // Built-in hero: the Photo style (full-bleed Dubai photo), with no buttons and no figures row.
  for (const s of ['>The future of capital</p>', '<h1 id="fx-hero-title" class="fx-hero-title">Capital. Markets. Opportunity.</h1>',
    '<img src="img/hero-1440x320.webp" alt="', '<section class="fx-hero fx-hero--photo" aria-labelledby="fx-hero-title" data-fundsae-slot="home-hero">',
    'href="hero-banner.css?v=8"']) {
    assert.ok(home.includes(s), `hero: ${s}`);
  }
  assert.ok(!home.includes('fx-hero-form') && !home.includes('fx-hero-links'), 'the hero has no form or link list');
  assert.ok(!home.includes('class="fx-hero-acts"') && !home.includes('class="fx-hero-btn') && !/Stories a year|Sources tracked/.test(home), 'the hero has no buttons or figures');
  for (const art of ['hero-skyline.svg', 'hero-skyline-warm.svg', 'hero-dubai.jpg']) assert.ok(existsSync(path.join(repo, 'frontend_demo', 'img', art)), `${art} is in the repository`);
  // The photo is a licensed stock photo (credited in img/CREDITS.md) and light enough for a banner.
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 'hero-dubai.jpg')).size < 600 * 1024, 'hero photo under 600 KB');
  assert.ok(readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8').includes('hero-dubai.jpg'), 'hero photo is credited');
  // The connector switches styles and only links a button (if the markup ever has one again) to a known site page.
  const heroScript = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(heroScript.includes("box.querySelector('.fx-hero-title')"), 'connector fills the h1 or h2 headline');
  assert.ok(heroScript.includes("box.classList.toggle('fx-hero--photo', style === 'photo')") && heroScript.includes("box.classList.toggle('fx-hero--minimal', style === 'minimal')"), 'connector applies the banner style');
  assert.ok(heroScript.includes("box.querySelector('.fx-hero-btn2'), hero.button2Label, hero.button2Href"), 'connector fills the second button');
  const heroPages = JSON.parse(heroScript.match(/var HERO_PAGES = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  assert.deepEqual(heroPages, Object.values(HERO_BUTTON_TARGETS), 'connector button pages = HERO_BUTTON_TARGETS');
  for (const p of heroPages) assert.ok(existsSync(path.join(repo, 'frontend_demo', p.split('#')[0])), `${p} exists`);
  // The connector (the home page news regions are checked in homePage.test.js).
  const connector = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(home.includes('<h2 id="platinum-sponsors-title">Spotlight</h2>') && home.includes("url('img/partners/"), 'Spotlight box with dummy pictures');
  assert.ok(!home.includes('gold-sponsors-title') && !home.includes("'sponsor-gold'"), 'home has no Gold Sponsors box');
  // Every Gold Partner in sponsors.json has its own dummy picture, and the page lists the same ids.
  const partnerIds = JSON.parse(readFileSync(path.join(backend, 'config', 'sponsors.json'), 'utf8')).platinum.map((p) => p.id);
  for (const id of partnerIds) {
    assert.ok(existsSync(path.join(repo, 'frontend_demo', 'img', 'partners', `${id}.png`)), `dummy picture for ${id}`);
    assert.ok(home.includes(`data-partner="${id}"`), `home lists ${id}`);
  }
  // The site menu is in the footer on every page, not in the header.
  // The site menu is in the footer on every page (the home page too), not in the header.
  for (const page of ['this', 'About', 'PartnerWithUs', 'Events', 'GrantsFunding', 'PodcastEpisode', 'Privacy', 'News', 'Terms', 'Videos', 'FundingDirectory']) {
    const html = read(page === 'this' ? 'this.html' : `${page}.dc.html`);
    assert.ok(!html.includes('aria-label="Sections"'), `${page} has no header menu`);
    const footNav = html.slice(html.indexOf('<nav class="foot-nav"'), html.indexOf('</nav>', html.indexOf('<nav class="foot-nav"')));
    // Footer: About, Contact us and the legal links only (the same on every page).
    for (const label of ['About', 'Contact us', 'Terms of Service', 'Privacy Policy']) assert.ok(footNav.includes(`>${label}</a>`), `${page} footer links to ${label}`);
    for (const label of ['Top news', 'Careers', 'Events', 'Partner with us']) assert.ok(!footNav.includes(`>${label}</a>`), `${page} footer has no ${label}`);
    // Header (option B): a date line, then one sticky row with the logo, the sections, the language slot, the
    // Partner with us button and the phone menu button. No search box and no share icons.
    assert.ok(html.includes('href="site-header.css?v=7"') && html.includes('src="../js/fundsae-header.js"'), `${page} uses the shared header`);
    assert.ok(html.includes('<div class="fxb-top">') && html.includes('<header class="fxb">') && html.includes('<nav class="fx-catbar fxb-nav" aria-label="News categories">'), `${page} has the option B header`);
    assert.ok(html.includes('data-fundsae-date') && html.includes('<span class="fxb-lang"></span>') && html.includes('aria-label="Open menu"'), `${page} header has the date, language slot and menu button`);
    assert.ok(/<a class="fxb-cta" href="PartnerWithUs\.dc\.html"( aria-current="page")?>Partner with us<\/a>/.test(html), `${page} header has the Partner with us button`);
    assert.ok(!/class="fxh"|fxh-search|Search news, funds and firms|Share on social media|class="masthead"/.test(html), `${page} has no old masthead, search box or share icons`);
    const catbar = html.slice(html.indexOf('<nav class="fx-catbar'), html.indexOf('</nav>', html.indexOf('<nav class="fx-catbar')));
    // No investor-type links and no News menu: All News, then the site's sections (Partner with us is the button).
    assert.ok(!catbar.includes('?category=') && !catbar.includes('?capital='), `${page} category bar has no investor-type links`);
    assert.ok(!catbar.includes('<details') && !catbar.includes('fx-news'), `${page} has no News menu`);
    const links = [...catbar.matchAll(/<a href="([^"]+)"[^>]*>([^<>]+)<\/a>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(links, [['News.dc.html', 'All News'], ['Videos.dc.html', 'Watch &amp; Learn'], ['GrantsFunding.dc.html', 'Funding Opportunities'], ['Events.dc.html', 'Industry Events']], `${page} header sections and order`);
  }
  const headerJs = readFileSync(path.join(repo, 'js', 'fundsae-header.js'), 'utf8');
  assert.ok(!/runSearch|Search news, funds and firms|fxh-search-panel/.test(headerJs) && headerJs.includes("header.fxb button[aria-label=\"Open menu\"]"), 'header script: menu only, no search');
  // The home page look on Watch & Learn (section headings) and Funding Opportunities (results line):
  // the 2px ink rule of the home section heading, no gold touch (siteStyle.test.js checks the rest).
  {
    const pageOf = (f) => readFileSync(path.join(repo, 'frontend_demo', f), 'utf8');
    assert.ok(!pageOf('Videos.dc.html').includes('.vp-head h2::after') && pageOf('Videos.dc.html').includes('border-top: 2px solid var(--ink); }'), 'Watch & Learn headings: the ink rule only');
    assert.ok(pageOf('GrantsFunding.dc.html').includes('.gf-results { position: relative; scroll-margin-top: 70px; margin-top: 32px; padding-top: 14px; border-top: 2px solid var(--ink); }') && !pageOf('GrantsFunding.dc.html').includes('.gf-results::before'), 'Funding Opportunities results under the ink rule');
  }
  // One bar in the header: All News | Watch & Learn, Funding Opportunities, Industry Events.
  {
    const tpl = (name) => readFileSync(path.join(backend, 'templates', name), 'utf8');
    for (const name of ['story.html', 'job.html']) {
      assert.ok(tpl(name).includes('<a href="../News.dc.html">All News</a>') && !tpl(name).includes('fx-news'), `${name} links to All News`);
    }
    const hdr = readFileSync(path.join(repo, 'js', 'fundsae-header.js'), 'utf8');
    assert.ok(hdr.includes("var MENU = [['All News', 'News.dc.html'], ['Watch & Learn', 'Videos.dc.html'], ['Funding Opportunities', 'GrantsFunding.dc.html'],") && !hdr.includes('fx-news'), 'phone menu: All News, then the sections');
    const css = readFileSync(path.join(repo, 'frontend_demo', 'site-header.css'), 'utf8');
    assert.ok(!css.includes('fx-news'), 'no News menu styles left');
  }
  // The Grants & Funding page has twelve types; the home page shows programme cards only, no type chips.
  const grantsPage = readFileSync(path.join(repo, 'frontend_demo', 'GrantsFunding.dc.html'), 'utf8');
  const pageTypes = [...grantsPage.matchAll(/data-gf-cat="([a-z-]+)" aria-pressed="false">[\s\S]*?<strong>([^<]+)<\/strong><span>[^<]+<\/span><small>([^<]+)<\/small>/g)]
    .map((m) => [m[1], m[2].replace(/&amp;/g, '&'), m[3]]);
  assert.equal(pageTypes.length, 12, 'twelve types on the Grants & Funding page');
  assert.ok(!home.includes('data-fund-type'), 'no grant type chips on the home page');
  assert.ok(readFileSync(path.join(repo, 'js', 'fundsae-header.js'), 'utf8').includes("['Funding Opportunities', 'GrantsFunding.dc.html']"), 'mobile menu links to Funding Opportunities');
  for (const tpl of ['story.html', 'job.html']) {
    assert.ok(readFileSync(path.join(backend, 'templates', tpl), 'utf8').includes('<a href="../GrantsFunding.dc.html">Funding Opportunities</a>'), `${tpl} header links to Funding Opportunities`);
  }
  assert.ok(!home.includes('fx-investorbar'), 'no separate investor row');
  assert.ok(!connector.includes('renderCatbar') && !connector.includes('fx-catbar'), 'the connector does not touch the category bar');
  assert.ok(!home.includes('Tech and Data Centre News') && !connector.includes('tiles-ai-technology'), 'home has no Tech and Data Centre box');
  assert.ok(existsSync(path.join(repo, 'frontend_demo', 'img', 'events', 'featured-event.png')), 'dummy event picture');
  assert.ok(!home.includes('Featured Partners') && !home.includes('>Featured Companies<'), 'the home page has no Featured Partners box (Who\'s Hiring took its place in GCC Economy)');
  assert.ok(connector.includes("var REGIONS = { uae: 'News', world: 'Global' };") && connector.includes("li.setAttribute('data-country', countriesOf(story).join(' '));"), 'connector regions, and every Latest News row gets its GCC countries');
  // (Business Funding was once a news tab; it is now a pillar, so only the old tab markup is checked.)
  assert.ok(!/'(UAE News|Global News)'/.test(home + connector) && !/data-news-region="Business Funding"|\['Business Funding', /.test(home), 'old tab names are gone');
  assert.ok(home.includes('<a href="Events.dc.html">Industry Events</a>') && home.includes('href="Events.dc.html">All events'), 'home links to the Events page');
  assert.ok(home.includes('<a href="PartnerWithUs.dc.html#contact">Contact us</a>') && home.includes('src="../js/fundsae-header.js"'), 'home footer and shared header script');
  assert.ok(read('Events.dc.html').includes('data-fundsae-slot="events"'), 'the Events page lists events');
  assert.ok(read('GrantsFunding.dc.html').includes('<p class="gf-hero-eb">Grants &amp; Funding <span class="hm-type hm-type--opp">Opportunities</span></p>'), 'Grants hero label without UAE');
  // The Exclusive Elite Sponsor box is gone from Events, the connector no longer fills it and the
  // Elite package no longer promises it.
  const events = read('Events.dc.html');
  // Industry Events has the home page look: the list under the 2px ink rule, the form in a thin box, a teal eyebrow.
  assert.ok(!events.includes('body { background: #071626; }') && events.includes('.events { padding: 12px 0 0; border-top: 2px solid var(--ink); }') && !events.includes('border-top: 2px solid var(--gold);') &&
    events.includes('<p class="eyebrow">Industry Events</p>') && events.includes('.ad-travel {'), 'Events uses the light brand look and keeps the travel advert');
  assert.ok(!/elite-sponsor|sponsor-elite-exclusive/.test(events), 'Events has no Exclusive Elite Sponsor box');
  assert.ok(!read('PartnerWithUs.dc.html').includes('Exclusive Elite Sponsor box') &&
    !readFileSync(path.join(backend, 'config', 'content.json'), 'utf8').includes('Exclusive Elite Sponsor box'), 'no package promises the box');
  // Events column 2: the travel advert (a premium airline / hotel style ad on a licensed photo, labelled sponsored and
  // opening the Partner with us packages), then the submit forms.
  assert.ok(/<aside>\s*<!--[^>]*-->\s*<a class="ad-travel" href="PartnerWithUs\.dc\.html#packages"[\s\S]*?<\/a>\s*<!-- Field names are the API contract/.test(events), 'Events: the travel advert, then the submit forms');
  assert.ok(events.includes('<span class="ad-label">Sponsored · demo</span>') && events.includes('<img src="img/ad-travel.jpg" alt=""') && !events.includes('fx-careers-banner') && !events.includes('careers-banner.css'), 'the advert is labelled and replaces the careers card');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 'ad-travel.jpg')).size < 200 * 1024 && readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8').includes('| `ad-travel.jpg` |'), 'advert photo is light and credited');
  const sponsorConnector = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(!sponsorConnector.includes("slots('sponsor-elite-exclusive')") && !sponsorConnector.includes("pick('eliteExclusive')"), 'connector no longer fills the box');
  // Partners: a dark logo wall (partners-wall.css, js/fundsae-partners.js), two rows of white logos gliding right to left,
  // above the footer on the Events & Expos and Videos & Podcasts pages. Still for reduced motion.
  const wall = readFileSync(path.join(repo, 'frontend_demo', 'partners-wall.css'), 'utf8');
  const wallJs = readFileSync(path.join(repo, 'js', 'fundsae-partners.js'), 'utf8');
  assert.ok(wall.includes('grid-template-rows: repeat(2, 76px)') && wall.includes('background: #0B2A30') && wall.includes('.partner .logo:not([style*="url("])'), 'partners logo wall');
  assert.ok(/@media \(prefers-reduced-motion: reduce\) \{\s*\.partners-viewport/.test(wall), 'the wall stands still for reduced motion');
  assert.ok(!/innerHTML/.test(wallJs) && wallJs.includes("list.setAttribute('data-fundsae-slot', 'sponsor-companies');") && wallJs.includes("copy.setAttribute('aria-hidden', 'true');"), 'the script builds the wall with textContent and keeps the loop copy hidden');
  for (const page of ['Events.dc.html', 'Videos.dc.html']) {
    const html = read(page);
    assert.ok(html.includes('<link rel="stylesheet" href="partners-wall.css?v=2">'), `${page} loads partners-wall.css`);
    assert.ok(html.indexOf('src="../js/fundsae-partners.js"') > 0 && html.indexOf('src="../js/fundsae-partners.js"') < html.indexOf('src="../js/fundsae-connector.js"'), `${page} builds the wall before the connector fills it`);
    assert.match(html, /<section class="partners"[^>]*>[\s\S]*?<\/section>\s*<footer class="site-footer">/, `${page}: the wall sits just above the footer`);
  }
  assert.ok(!read('this.html').includes('data-fundsae-partners'), 'the home page has no Partners strip (Featured Partners sits in Discover & Connect)');
  // Partner with us: one package card button per API tier (each opens Contact us), and the Exclusive Partner card is #elite-partner.
  const advertise = read('PartnerWithUs.dc.html');
  const cardTiers = [...advertise.matchAll(/data-fundsae-tier="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(cardTiers.sort(), ['exclusive', 'silver'], 'two packages: Gold Partner (silver) and Elite Partner (exclusive)');
  assert.match(advertise, /id="elite-partner"[\s\S]*data-fundsae-tier="exclusive"/);
  // Three package cards (Gold Partner, the recommended one; Elite Partner; Exclusive Partner) under a benefits pitch.
  assert.equal([...advertise.matchAll(/<div class="tier[ "]/g)].length, 2, 'two package cards');
  for (const name of ['Gold Partner', 'Elite Partner']) assert.ok(advertise.includes(`<h2>${name}</h2>`), name);
  assert.ok(!advertise.includes('<h2>Exclusive Partner</h2>'), 'Exclusive Partner is now part of Elite Partner');
  // The page shares the light brand look (white cards, original teal, gold touches); Contact us has no intro line.
  assert.ok(!advertise.includes('#071626') && advertise.includes('--gold: #C9A961;') && advertise.includes('.tier.featured .badge { background: var(--gold); color: var(--ink); }') &&
    advertise.includes('.section-head h2::after { content: ""; display: block; width: 34px; height: 2px;'), 'light brand look with gold touches');
  assert.ok(!advertise.includes('news tips, corrections, press') && advertise.includes('<h3 id="contact-title">Get in touch with Funds.ae</h3>'), 'Contact us has no intro line');
  // Every benefit is a dark heading over a short description; the lead-in line sits above the benefits.
  const cardOf = (name, tier) => advertise.slice(advertise.indexOf(`<h2>${name}</h2>`), advertise.indexOf(`data-fundsae-tier="${tier}"`));
  const benefit = (heading, detail) => `><span><strong>${heading}</strong><span class="detail">${detail}</span></span></li>`;
  const goldCard = cardOf('Gold Partner', 'silver');
  for (const [h, d] of [['Sponsored Posts', 'Two sponsored posts a month on the home page, rotating'], ['Videos and Podcasts', 'Two featured listings in Videos and Podcasts'],
    ['Events and Expos', 'Two featured listings a month in Industry Events'], ['Top Tweets (X posts)', 'One of your tweets in Top Tweets on the home page, rotating'],
    ['Featured Partner link', 'A link to your firm on the home page'], ['Partners logo scroll', 'Your logo in the scrolling Partners strip above the footer on four pages'], ['Top hiring companies', 'A listing on the Careers page'],
    ['Career Resources', 'A link to your firm on the Careers page'], ['Job posts', '10 job posts a month, 1 pinned in Top Jobs'], ['Logo on job postings', 'Your logo on every job you post on the Careers page']]) {
    assert.ok(goldCard.includes(benefit(h, d)), `Gold Partner: ${h}`);
  }
  // Elite Partner (the dark card, #elite-partner): Elite and Exclusive combined, no price shown.
  const eliteCard = cardOf('Elite Partner', 'exclusive');
  assert.ok(eliteCard.includes('<p class="tier-lead">Gold Partners invited to unlock additional opportunities:</p>') && eliteCard.includes('<div class="price" hidden>On request</div>'), 'Elite Partner lead-in, no price');
  assert.ok(advertise.includes('<span class="badge">Elite Partnership</span>'), 'Elite Partner badge');
  for (const [h, d] of [['Videos and Podcasts', '1 video pinned on the home page per month'], ['Thought Leaders and Influencers', 'A feature in Thought Leaders on the home page'],
    ['Spotlight logo on Home Page', 'Your logo in the high-visibility Spotlight box on the home page'], ['Executive interview', 'A video interview with one of your senior leaders in Watch &amp; Learn'],
    ['Job posts', '20 job posts a month, 2 pinned in Top Jobs'], ['Category exclusivity', 'The only partner in your category'], ['Home page banner', 'Your brand in the banner on the home page'],
    ['Industry event', 'Headline partner of a Funds.ae industry event, featured in Industry Events'], ['Business growth', 'A strategic business growth partnership'],
    ['Consulting', 'A consulting-based solution'], ['Monthly review', 'A meeting each month to review and adjust the approach']]) {
    assert.ok(eliteCard.includes(benefit(h, d)), `Elite Partner: ${h}`);
  }
  assert.equal(advertise.split('<small>/ month</small>').length - 1, 1, 'only Gold Partner shows a price, per month');
  assert.ok(advertise.includes('<div class="price">AED 9,000 <small>/ month</small></div>'), 'Gold Partner price');
  const tierJs = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(tierJs.includes("var lead = fillBenefits(features, tier.features);") && tierJs.includes("var cut = line.indexOf(': ');"), 'connector draws heading and description benefits');
  assert.ok(advertise.includes('<div class="tier featured">\n        <span class="badge">Recommended</span>\n        <h2>Gold Partner</h2>'.split('\n').join(advertise.includes('\r\n') ? '\r\n' : '\n')), 'Gold Partner is the recommended package');
  assert.ok(advertise.indexOf('id="pitch-title"') < advertise.indexOf('id="packages"'), 'pitch sits above the packages');
  // Why partner (Option B): the licensed Dubai photo banner with "Be seen." and the six benefits, between the pitch and the packages.
  const why = advertise.slice(advertise.indexOf('<section class="section why why-contact"'), advertise.indexOf('</section>', advertise.indexOf('<section class="section why why-contact"')));
  assert.ok(why.includes('<img class="why-img" src="img/partner-banner.jpg" alt="') && why.includes('<h2 id="why-title">Be seen.</h2>'), 'why-partner banner photo and headline');
  for (const b of ['Reach the decision-makers', 'A trusted setting', 'Seen every day', 'Focused on your market', 'Talent and events reach', 'Clear and accountable']) {
    assert.ok(why.includes(`<li>${b}</li>`), `benefit: ${b}`);
  }
  // The banner and Contact us are one block below the packages: benefits and contact details on the photo, the form beside them.
  assert.ok(advertise.indexOf('id="packages"') < advertise.indexOf('<section class="section why why-contact" id="contact" aria-labelledby="why-title">'), 'banner with Contact us below the packages');
  assert.ok(why.includes('<dl class="why-contacts" data-fundsae-slot="partner-contacts">') && why.includes('<div class="enquiry why-form">') && why.includes('<form method="post" data-fundsae-form="contact">'), 'contact details and form inside the banner');
  assert.equal(advertise.split('class="section why').length - 1, 1, 'one banner block');
  assert.ok(why.includes('<div><dt>Enquiries</dt><dd>hello@funds-ae-dummy.com</dd></div>') && !/press@|partnerships@|555 0198/.test(why), 'contact details: Enquiries and Office only');
  assert.ok(!/Benefits of partnering|class="benefit|Gulf capital reads/.test(advertise), 'the old benefits grid and the cut text are gone');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 'partner-banner.jpg')).size < 600 * 1024 && readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8').includes('partner-banner.jpg'), 'banner photo is light and credited');
  assert.ok(!advertise.includes('advertise-exclusive') && !connector.includes("'advertise-exclusive'"), 'no separate Elite Exclusive hero');
  // Cards are CMS-managed: placements, show-price, duration and CTA are drawn by the connector, and the enquiry
  // form's package list follows the published packages.
  for (const slot of ['class="placements"', 'class="features"', 'class="duration"', 'class="price"']) assert.ok(advertise.includes(slot), `card template has ${slot}`);
  assert.ok(!/\.tier:not\(\.exclusive\) \.price \{ display: none/.test(advertise), 'prices are shown or hidden by the showPrice field, not page CSS');
  assert.ok(connector.includes("price.hidden = !tier.showPrice") && connector.includes('tier.ctaUrl') && connector.includes("cta.setAttribute('href', '#contact');"), 'connector draws showPrice and the CTA (which opens Contact us)');
});

test('the Advertise page is now Partner with us: no link or label uses the old name, and the old address forwards', () => {
  const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8');
  const files = [
    ...readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !MOVED_PAGES[f]).map((f) => ['frontend_demo', f]),
    ...readdirSync(path.join(repo, 'frontend_demo', 'news')).filter((f) => f.endsWith('.html')).map((f) => ['frontend_demo', 'news', f]),
    ['backend', 'templates', 'story.html'], ['backend', 'templates', 'job.html'], ['js', 'fundsae-header.js'], ['js', 'fundsae-connector.js']
  ];
  for (const f of files) {
    const text = read(...f);
    assert.ok(!text.includes('Advertise.dc.html'), `${f.join('/')} links to the old Advertise page`);
    assert.ok(!/>Advertise</.test(text) && !text.includes("['Advertise',"), `${f.join('/')} still says Advertise`);
  }
  assert.ok(read('js', 'fundsae-header.js').includes("['Partner with us', 'PartnerWithUs.dc.html']"), 'header menu links to Partner with us');
  assert.ok(read('frontend_demo', 'PartnerWithUs.dc.html').includes('<title>Partner with us · Funds.ae</title>'), 'page title');
  for (const [old, now] of Object.entries(MOVED_PAGES)) {
    const stub = read('frontend_demo', old);
    assert.ok(stub.includes(`url=${now}"`) && stub.includes(`location.replace('${now}'`), `${old} forwards to ${now}`);
    assert.ok(stub.includes('name="robots" content="noindex"') && !stub.includes('<form'), `${old} is only a redirect`);
  }
  assert.ok(read('i18n.js').includes("'Partner with us': "), 'Arabic label for Partner with us');
});

test('Videos & Podcasts: a header link on every page and a video hub page of dummy videos', () => {
  const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8');
  const page = read('frontend_demo', 'Videos.dc.html');
  for (const f of [...readdirSync(path.join(repo, 'frontend_demo', 'news')).filter((n) => n.endsWith('.html')).map((n) => ['frontend_demo', 'news', n]),
    ['backend', 'templates', 'story.html'], ['backend', 'templates', 'job.html']]) {
    assert.ok(read(...f).includes('<a href="../Videos.dc.html">Watch &amp; Learn</a>'), `${f.join('/')} header links to Watch & Learn`);
  }
  assert.ok(read('js', 'fundsae-header.js').includes("['Watch & Learn', 'Videos.dc.html']"), 'mobile menu links to Watch & Learn');
  assert.ok(read('frontend_demo', 'this.html').includes('<a class="hm-more" href="Videos.dc.html">All videos &amp; podcasts'), 'home strip See all opens the page');
  assert.ok(page.includes('<title>Videos &amp; Podcasts · Funds.ae</title>') && page.includes('<a href="Videos.dc.html" aria-current="page">'), 'title and current link');
  // Tabs: All, Videos, Podcasts, Interviews, Events; js/fundsae-media.js draws the compact sections (no big banner).
  const tabs = [...page.matchAll(/<button type="button" data-vp-tab="([a-z]+)" aria-pressed="(?:true|false)">([^<]+)<\/button>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(tabs, [['all', 'All'], ['videos', 'Videos'], ['podcasts', 'Podcasts'], ['interviews', 'Interviews'], ['events', 'Events']], 'section tabs');
  assert.ok(page.includes('<div data-vp-library></div>') && page.includes('src="../js/fundsae-media.js"'), 'the library is drawn by the media script');
  assert.ok(!/vp-featured|vp-row|vp-card-big/.test(page), 'no oversized featured banner or scrolling rows');
  // The top of the page is a banner advert (example: a learning institute), labelled sponsored, with a hidden page title.
  assert.ok(page.includes('<h1 class="fxh-sr">Videos &amp; Podcasts</h1>') && !page.includes('class="vp-intro"') && !page.includes('Demo videos:'), 'no intro text, hidden page title');
  assert.ok(/<a class="ad-learning" href="PartnerWithUs\.dc\.html#packages"[\s\S]*?<span class="ad-label">Sponsored · demo<\/span>[\s\S]*?<\/a>\s*<nav class="vp-tabs"/.test(page), 'banner advert above the tabs');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 'ad-learning.jpg')).size < 300 * 1024 && read('frontend_demo', 'img', 'CREDITS.md').includes('| `ad-learning.jpg` |'), 'advert photo is light and credited');
  const vpMain = page.slice(page.indexOf('<main'), page.indexOf('</main>')).replace('<img src="img/ad-learning.jpg" alt="" width="1600" height="560">', '');
  assert.ok(!/<img|<video|<iframe|url\(/.test(vpMain), 'no other images, players or embeds (dummy thumbnails are CSS)');
  const media = read('js', 'fundsae-media.js');
  for (const [id, title, description] of [['videos', 'Videos', 'News clips, interviews and documentaries.'], ['podcasts', 'Podcasts', 'Audio episodes, each with its own episode page.'],
    ['interviews', 'Interviews', 'CEOs, investors, developers and fund managers.'], ['events', 'Events', 'Conferences, panel discussions and webinars.']]) {
    assert.ok(media.includes(`id: '${id}', kind: `) && media.includes(`title: '${title}', description: '${description}'`), `${title} section and description`);
  }
  assert.ok(!/innerHTML/.test(media) && media.includes("return 'PodcastEpisode.dc.html?ep=' + encodeURIComponent(item.id);"), 'textContent only; podcasts link to their episode page');
  // Each podcast episode has its own page (PodcastEpisode.dc.html?ep=<id>) with the site header and footer.
  const episode = read('frontend_demo', 'PodcastEpisode.dc.html');
  assert.ok(episode.includes('<article class="ep" data-vp-episode>') && episode.includes('src="../js/fundsae-media.js"') &&
    episode.includes('<a href="Videos.dc.html?section=podcasts">Podcasts</a>') && episode.includes('<a href="Videos.dc.html" aria-current="page">'), 'podcast episode page');
  for (const id of ['ep-14', 'ep-13', 'ep-12', 'ep-11', 'ep-10', 'ep-9']) assert.ok(media.includes(`'${id}': [`), `episode ${id} has its page text`);
  assert.ok(read('i18n.js').includes("'Watch & Learn': "), 'Arabic label');
});

test('Grants & Funding page: dummy funding, loan and grant opportunities, browsed by type of funding', () => {
  const page = readFileSync(path.join(repo, 'frontend_demo', 'GrantsFunding.dc.html'), 'utf8');
  const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
  assert.ok(page.includes('<title>Grants &amp; Funding · Funds.ae</title>') && page.includes('<a href="GrantsFunding.dc.html" aria-current="page">'), 'title and current header link');
  // The funding-type tiles are the only filter: no type chips, emirate select or search box.
  assert.ok(!/data-gf-type=|data-gf-emirate|data-gf-search|class="gf-chip/.test(page), 'no type chips, emirate filter or search box');
  assert.ok(main.includes('data-gf-results') && main.includes('data-gf-count') && main.includes('data-gf-empty'), 'results heading, count and empty message');
  const cards = [...main.matchAll(/<article class="gf-card[^"]*" data-type="(grant|loan|equity|trade)" data-emirate="(abu-dhabi|dubai|sharjah|northern|uae)" data-cats="([a-z -]+)">/g)];
  assert.ok(cards.length >= 12, 'at least 12 opportunity cards, each with a type and an emirate');
  assert.equal(cards.length, (main.match(/class="gf-card(?! gf-sponsored)/g) || []).length, 'every programme card is filterable (sponsored listings: fundingSponsors.test.js)');
  for (const type of ['grant', 'loan', 'equity', 'trade']) assert.ok(cards.some((m) => m[1] === type), `at least one ${type}`);
  assert.ok(main.includes('not financial advice'), 'disclaimer');
  // Each card: a "TYPE · EMIRATE" line, the company name, one sentence about the funding and a details link.
  const bodies = main.split(/<article class="gf-card(?! gf-sponsored)/).slice(1).map((c) => c.slice(0, c.indexOf('</article>')));
  for (const c of bodies) {
    assert.match(c, /<p class="gf-kicker">(Grant|Loan|Equity|Trade finance) · /, 'card type line');
    assert.match(c, /<h3>[^<]{3,}<\/h3>\s*<p class="gf-brief">[^<]{20,}<\/p>\s*<p class="gf-cats">[^<]+<\/p>\s*<a class="gf-link" href="#"/, 'company name, brief text, funding types, then the link');
  }
  assert.ok(!/<img|https?:\/\//.test(main), 'no images or external links in the page body');
  const script = page.slice(page.lastIndexOf('<script>'), page.lastIndexOf('</script>'));
  assert.ok(script.includes('count.textContent') && !/innerHTML|insertAdjacentHTML/.test(script), 'the filter script sets text only');
  // Hero (Option B): the licensed Dubai photo and the headline only, between the header bar and the page; the old
  // intro text and the subtitle are gone.
  const hero = page.slice(page.indexOf('<section class="gf-hero"'), page.indexOf('</section>', page.indexOf('<section class="gf-hero"')));
  assert.ok(hero.includes('<picture class="gf-hero-img"><source media="(max-width: 720px)" srcset="img/grants-hero-750x500.webp" width="750" height="500"><img src="img/grants-hero-1440x320.webp" alt="') && hero.includes('<h1 id="gf-hero-title">Capital for every stage of your business.</h1>'), 'hero photo and headline');
  assert.ok(page.indexOf('<nav class="fx-catbar"') < page.indexOf('<section class="gf-hero"') && page.indexOf('<section class="gf-hero"') < page.indexOf('<main'), 'hero sits under the header bar');
  assert.ok(!/Every type of UAE business funding|From first-time founders|class="gf-intro"/.test(page), 'no intro text or subtitle');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 'grants-hero.jpg')).size < 600 * 1024, 'hero photo under 600 KB');
  assert.ok(readFileSync(path.join(repo, 'frontend_demo', 'img', 'CREDITS.md'), 'utf8').includes('grants-hero.jpg'), 'hero photo is credited');
  // Browse by type of funding: 12 tiles, every card tagged with known types, every type used.
  const tiles = [...main.matchAll(/<button type="button" class="gf-type" data-gf-cat="([a-z-]+)" aria-pressed="false">/g)].map((m) => m[1]);
  assert.equal(tiles.length, 12, 'twelve funding-type tiles');
  for (const m of cards) for (const c of m[3].split(' ')) assert.ok(tiles.includes(c), `card type ${c} has a tile`);
  for (const id of tiles) assert.ok(cards.some((m) => m[3].split(' ').includes(id)), `tile ${id} lists at least one programme`);
  assert.ok(script.includes("get('category')") && script.includes('history.replaceState'), 'a type can be linked with ?category=');
});

test('every website form posts only field names the API accepts', () => {
  const pages = readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html'));
  const seen = new Set();
  for (const file of pages) {
    const html = readFileSync(path.join(repo, 'frontend_demo', file), 'utf8');
    for (const m of html.matchAll(/<form[^>]*data-fundsae-form="([a-z]+)"[^>]*>([\s\S]*?)<\/form>/g)) {
      const [, kind, body] = m;
      assert.ok(SUBMISSION_KINDS.includes(kind), `${file}: unknown form kind ${kind}`);
      seen.add(kind);
      const names = [...body.matchAll(/\bname="([A-Za-z]+)"/g)].map((n) => n[1]);
      const schemaFields = Object.keys(SUBMISSION_SCHEMAS[kind].fields);
      for (const n of names) assert.ok(schemaFields.includes(n), `${file} ${kind} form sends "${n}" which the API rejects`);
      const optional = kind === 'job'
        ? ['companyUrl', 'workMode', 'employmentType', 'seniority', 'department', 'regulator', 'salaryTo', 'contactRole']
        : ['message', 'endDate', 'url', 'employmentType'];
      const required = schemaFields.filter((f) => f !== 'website' && !optional.includes(f));
      for (const r of required) assert.ok(names.includes(r), `${file} ${kind} form lacks required field "${r}"`);
    }
  }
  // The home page's Subscribe box is a plain newsletter form, checked by the loop above.
  assert.deepEqual([...seen].sort(), ['contact', 'event', 'newsletter']); // partnership enquiries use Contact us (the advertise API stays for older clients)
});

test('the separate news pages are removed: each forwards to its topic on All News, and nothing links to them', () => {
  const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8');
  const OLD = ['RealEstateNews', 'FundsNews', 'PrivateCapitalNews', 'WealthNews', 'MarketsNews'];
  const all = read('frontend_demo', 'News.dc.html');
  for (const n of OLD) {
    const stub = read('frontend_demo', `${n}.dc.html`);
    assert.ok(!stub.includes('data-fundsae') && !stub.includes('<header') && stub.length < 2000, `${n} has no page left`);
    assert.ok(all.includes(`id="${MOVED_PAGES[`${n}.dc.html`].split('#')[1]}"`), `${n}: the place it forwards to exists`);
    // A link to one column (RealEstateNews.dc.html#commercial) keeps its column: the ids are the same on All News.
    assert.ok(stub.includes("if (/^#[a-z][a-z-]+$/.test(location.hash)) location.replace('News.dc.html' + location.hash);"), `${n} keeps the column`);
  }
  for (const gone of ['fundsae-news.js', 'fundsae-news-filter.js']) assert.ok(!existsSync(path.join(repo, 'js', gone)), `js/${gone} is removed`);
  // No page, story page, template or script links to the old pages any more.
  const files = [
    ...readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !MOVED_PAGES[f]).map((f) => ['frontend_demo', f]),
    ...readdirSync(path.join(repo, 'frontend_demo', 'news')).filter((f) => f.endsWith('.html')).map((f) => ['frontend_demo', 'news', f]),
    ['backend', 'templates', 'story.html'], ['backend', 'templates', 'job.html'], ['backend', 'src', 'pipeline', 'storyPages.js'],
    ['js', 'fundsae-connector.js'], ['js', 'fundsae-header.js'], ['i18n.js'], ['sitemap.xml'], ['backend', 'src', 'contracts', 'models.js'], ['backend', 'src', 'pipeline', 'seo.js'], ['studio', 'schemaTypes', 'rules.js']
  ];
  for (const f of files) assert.ok(!/(RealEstate|Funds|PrivateCapital|Wealth|Markets)News\.dc\.html/.test(read(...f)), `${f.join('/')} links to a removed news page`);
  // Every home headline names its publisher (storyMeta writes the source on each row).
  const connector = read('js', 'fundsae-connector.js');
  assert.ok(connector.includes("meta.appendChild(document.createTextNode(story.source + (age ? ' \\u00b7 ' + age : '')));"), 'each home headline carries its source');
});

test('the Finance Careers and Post a Job pages are removed: both forward to Jobs & Internships, and nothing links to them', () => {
  const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8');
  for (const f of ['Careers.dc.html', 'PostJob.dc.html']) {
    const stub = read('frontend_demo', f);
    assert.ok(stub.length < 1500 && !stub.includes('<header') && !stub.includes('fundsae-connector.js'), `${f} has no page left`);
  }
  assert.ok(read('frontend_demo', 'this.html').includes('<section class="hm-sec" id="jobs"'), 'the section they forward to');
  const files = [
    ...readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !MOVED_PAGES[f]).map((f) => ['frontend_demo', f]),
    ...readdirSync(path.join(repo, 'frontend_demo', 'news')).filter((f) => f.endsWith('.html')).map((f) => ['frontend_demo', 'news', f]),
    ['backend', 'templates', 'story.html'], ['backend', 'templates', 'job.html'], ['js', 'fundsae-header.js'], ['js', 'fundsae-connector.js'], ['sitemap.xml'],
    ['backend', 'src', 'contracts', 'models.js'], ['backend', 'src', 'pipeline', 'seo.js']
  ];
  for (const f of files) assert.ok(!/Careers\.dc\.html|PostJob\.dc\.html|>Finance Careers</.test(read(...f)), `${f.join('/')} still links to a removed page`);
  for (const css of ['careers-banner.css', 'grants-promo.css']) assert.ok(!existsSync(path.join(repo, 'frontend_demo', css)), `${css} is removed`);
  // A hero button set to "careers" in the Studio opens the home section.
  const connector = read('js', 'fundsae-connector.js');
  assert.ok(connector.includes("'Events.dc.html', 'this.html#jobs', 'PartnerWithUs.dc.html'];"), 'button target');
  assert.ok(!/jobs\.json|employers\.json|careers\.json|career-resources|banner-careers/.test(connector), 'the connector no longer fills the Careers page');
});

test('Contact us is part of Partner with us: the footer opens it, and the old page only forwards there', () => {
  const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8');
  const partner = read('frontend_demo', 'PartnerWithUs.dc.html');
  assert.ok(partner.includes('<section class="section why why-contact" id="contact" aria-labelledby="why-title">') && partner.includes('<form method="post" data-fundsae-form="contact">') &&
    partner.includes('<h3 class="why-contacts-title">Contact details</h3>') && partner.includes('src="../js/fundsae-forms.js"'), 'Partner with us has the contact form and details');
  // One form only: the separate sponsorship enquiry is gone and the package buttons open Contact us instead.
  assert.ok(!partner.includes('data-fundsae-form="advertise"') && !partner.includes('id="enquiry"') && !partner.includes('Talk to our partnerships team'), 'no separate sponsorship enquiry');
  assert.equal([...partner.matchAll(/href="#contact" data-fundsae-tier="/g)].length, 2, 'each package button opens Contact us');
  assert.ok(partner.indexOf('id="packages"') < partner.indexOf('id="contact"'), 'Contact us follows the packages');
  const forms = read('js', 'fundsae-forms.js');
  // Subject is a menu (Partnerships or General Enquiry until editors set their own in Sanity); a package button
  // chooses the first subject.
  assert.ok(partner.includes('<select id="ct-subject" name="subject" required data-fundsae-slot="partner-subjects">') && partner.includes('<option value="Partnerships">Partnerships</option>') && partner.includes('<option value="General Enquiry">General Enquiry</option>') &&
    forms.includes("var firstSubject = subject.querySelector('option:not([disabled])');") && forms.includes('if (!subject.value && firstSubject) subject.value = firstSubject.value;'), 'Subject menu');
  assert.ok(forms.includes(`document.querySelector('[data-fundsae-form="contact"]')`) && forms.includes("filled = (heading.textContent.trim() + ' enquiry').slice(0, 120);"), 'a package button fills the subject');
  const ids = [...partner.replace(/<!--[\s\S]*?-->/g, '').matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'no repeated ids on the page (two forms)');
  // No page, story/job page, template, menu or content links to the old page any more.
  const files = [
    ...readdirSync(path.join(repo, 'frontend_demo')).filter((f) => f.endsWith('.html') && !MOVED_PAGES[f]).map((f) => ['frontend_demo', f]),
    ...readdirSync(path.join(repo, 'frontend_demo', 'news')).filter((f) => f.endsWith('.html')).map((f) => ['frontend_demo', 'news', f]),
    ['backend', 'templates', 'story.html'], ['backend', 'templates', 'job.html'], ['js', 'fundsae-header.js'], ['backend', 'config', 'content.json']
  ];
  for (const f of files) assert.ok(!read(...f).includes('Contact.dc.html'), `${f.join('/')} links to the old Contact page`);
  assert.ok(read('frontend_demo', 'About.dc.html').includes('<a href="PartnerWithUs.dc.html#contact">Contact us</a>'), 'footer Contact us opens the section');
  assert.ok(!read('frontend_demo', 'About.dc.html').includes('<a href="#">Contact us'), "About's Get in touch button opens the section too");
});


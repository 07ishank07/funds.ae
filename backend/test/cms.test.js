// Sanity CMS integration: mapping, Portable Text sanitising, validation, the
// all-or-nothing pull against a local mock Sanity API, and that the Studio's
// rules (studio/schemaTypes/rules.js) match the rules the backend enforces.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const tmp = mkdtempSync(path.join(tmpdir(), 'fundsae-cms-'));
process.env.FUNDSAE_ALLOW_PRIVATE_URLS = '1';
process.env.FUNDSAE_API_DIR = path.join(tmp, 'api');
process.env.LOG_LEVEL = 'debug'; // so a leaked token would show up even in debug lines

const { pullFromSanity, GENERATED_NOTE } = await import('../src/cms/pull.js');
const { fingerprint } = await import('../src/cms/fingerprint.js');
const { mapSanityContent, portableTextToBlocks, toSponsorsConfig } = await import('../src/cms/mapping.js');
const { sanityConfigFromEnv, queryUrl, DEFAULT_API_VERSION } = await import('../src/cms/sanity.js');
const { CONTENT_LIMITS, safeHref, validateContent } = await import('../src/pipeline/content.js');
const { SLOT_RULES } = await import('../src/pipeline/sponsors.js');
const { validateEvents } = await import('../src/pipeline/events.js');
const { publishContent } = await import('../src/pipeline/publish.js');
const { ADVERTISE_PLACEMENTS, ADVERTISE_PLACEMENT_LABELS, ADVERTISING_TIERS, DTO_FIELDS, HERO_BUTTON_TARGETS, HERO_STYLES, ENVELOPE_FIELDS, PAGE_SLUGS, SPONSOR_SLOTS } = await import('../src/contracts/models.js');
const studio = await import('../../studio/schemaTypes/rules.js');

const NOW = new Date('2026-10-07T06:00:00Z');
const TOKEN = 'skTESTtoken0123456789abcdefSECRET';
const settings = { userAgent: 'FundsAeNewsBot/1.0 (test)' };
const sameKeys = (obj, fields, where) => assert.deepEqual(Object.keys(obj).sort(), [...fields].sort(), where);

const privacyBody = () => [
  { _type: 'block', style: 'h2', markDefs: [], children: [{ _type: 'span', text: '1. What we collect', marks: [] }] },
  {
    _type: 'block',
    style: 'normal',
    markDefs: [
      { _key: 'l1', _type: 'link', href: 'https://funds.ae/contact' },
      { _key: 'bad', _type: 'link', href: 'javascript:alert(1)' }
    ],
    children: [
      { _type: 'span', text: 'We collect your ', marks: [] },
      { _type: 'span', text: 'email', marks: ['strong'] },
      { _type: 'span', text: ' when you ', marks: [] },
      { _type: 'span', text: 'contact us', marks: ['l1'] },
      { _type: 'span', text: ' and ', marks: [] },
      { _type: 'span', text: 'click here', marks: ['bad'] },
      { _type: 'span', text: '.', marks: [] }
    ]
  },
  { _type: 'block', style: 'normal', listItem: 'bullet', markDefs: [], children: [{ _type: 'span', text: 'Morning brief', marks: ['em', 'underline'] }] },
  { _type: 'image', asset: { _ref: 'image-abc-200x200-png' } },
  { _type: 'block', style: 'blockquote', markDefs: [], children: [{ _type: 'span', text: '  Quote‮ with bidi  ', marks: [] }] }
];

/** A CONTENT_QUERY result as Sanity returns it. */
const fixture = () => ({
  sponsors: [
    {
      id: 'gulf-horizon', slot: 'founding', title: 'Gulf Horizon Capital', blurb: 'Private credit across the GCC.',
      label: 'left over from another slot', logoText: null, website: null, url: 'https://gulfhorizon.example/', colorFrom: '#137A72', colorTo: null,
      image: { url: 'https://cdn.sanity.io/images/ab12cd34/production/abc123-200x200.png', mimeType: 'image/png', size: 20480 }
    },
    { id: 'sandhaven-capital', slot: 'platinum', title: 'Sandhaven Capital', blurb: 'not used by platinum', url: null, colorFrom: '#0B2540', colorTo: '#1FA37C', image: null },
    {
      id: 'cv-guide', slot: 'careerResources', title: 'Write a finance CV', logoText: 'CV', url: 'https://careers.example/cv', colorFrom: '#356A78', colorTo: '#0B7A5E',
      image: { url: 'https://cdn.sanity.io/images/ab12cd34/production/def456-100x100.png', mimeType: 'image/png', size: 900 }
    }
  ],
  events: [
    { id: 'fund-forum', title: 'Fund Managers Forum', eventType: 'Finance week', startDate: '2026-10-20', endDate: '2026-10-22', city: 'Dubai', venue: null, url: 'https://forum.example/', organiser: 'Forum Co', featured: true }
  ],
  highlights: [
    { id: 'abu-dhabi-finance', accountName: 'Abu Dhabi Finance', handle: 'adfinance', text: 'Fund managers keep moving into ADGM this quarter.', url: 'https://x.com/adfinance/status/1234567890', initials: 'AF', color: '#607A5A' }
  ],
  tiers: [
    { tier: 'gold', name: 'Gold Partner', badge: 'Most popular', price: 'AED 9,500', priceNote: '/ month', features: ['A Gold Sponsors tile', 'One Videos and Podcasts placement'], featured: true },
    { tier: 'exclusive', name: 'Elite Exclusive Partner', badge: null, price: 'On request', priceNote: null, features: ['The founding banner on every page'], featured: false }
  ],
  pages: [{ slug: 'privacy', title: 'Privacy Policy', intro: null, updatedAt: '2026-10-01', body: privacyBody() }]
});

/* ------------------------------ mock Sanity API ------------------------------ */

let server;
let baseUrl;
let respond = () => ({ status: 200, body: { result: fixture() } });
const requests = [];
before(async () => {
  server = http.createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers });
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized', message: 'Session not found' }));
    }
    const { status, body } = respond(req);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

const env = { SANITY_PROJECT_ID: 'ab12cd34', SANITY_DATASET: 'production', SANITY_READ_TOKEN: TOKEN };
const fast = { baseUrl: undefined, retries: 0, retryBaseDelayMs: 1, timeoutMs: 2000 };

function freshConfigDir(name) {
  const dir = path.join(tmp, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'events.json'), JSON.stringify({ _help: ['keep me'], demoFixture: 'events/demo-events.json', events: [] }, null, 2));
  writeFileSync(path.join(dir, 'sponsors.json'), '{"founding": []}\n');
  return dir;
}

/** Runs fn while capturing everything written to stdout and stderr. */
async function captureOutput(fn) {
  const out = [];
  const original = { stdout: process.stdout.write, stderr: process.stderr.write };
  process.stdout.write = (chunk, ...rest) => { out.push(String(chunk)); return original.stdout.call(process.stdout, chunk, ...rest); };
  process.stderr.write = (chunk, ...rest) => { out.push(String(chunk)); return original.stderr.call(process.stderr, chunk, ...rest); };
  try {
    return { result: await fn(), output: out.join('') };
  } catch (err) {
    return { error: err, output: out.join('') };
  } finally {
    process.stdout.write = original.stdout;
    process.stderr.write = original.stderr;
  }
}

/* -------------------------------- configuration ------------------------------ */

test('Sanity settings come from the environment and are checked', () => {
  assert.deepEqual(sanityConfigFromEnv(env), { projectId: 'ab12cd34', dataset: 'production', apiVersion: DEFAULT_API_VERSION, token: TOKEN, writeToken: null });
  const importer = sanityConfigFromEnv({ SANITY_PROJECT_ID: 'ab12cd34', SANITY_WRITE_TOKEN: 'skWRITE' });
  assert.deepEqual([importer.token, importer.writeToken], ['skWRITE', 'skWRITE'], 'the importer reads with its write token');
  assert.equal(sanityConfigFromEnv({ ...env, SANITY_WRITE_TOKEN: 'skWRITE' }).token, TOKEN, 'reads prefer the read token');
  assert.equal(sanityConfigFromEnv({ SANITY_PROJECT_ID: 'ab12cd34' }).token, null, 'a public dataset needs no token');
  assert.throws(() => sanityConfigFromEnv({}), /SANITY_PROJECT_ID is not set/);
  assert.throws(() => sanityConfigFromEnv({ SANITY_PROJECT_ID: 'AB/../x' }), /SANITY_PROJECT_ID/);
  assert.throws(() => sanityConfigFromEnv({ SANITY_PROJECT_ID: 'ab12cd34', SANITY_DATASET: 'prod?x=1' }), /SANITY_DATASET/);
  assert.throws(() => sanityConfigFromEnv({ SANITY_PROJECT_ID: 'ab12cd34', SANITY_API_VERSION: 'latest' }), /SANITY_API_VERSION/);
  const url = new URL(queryUrl(sanityConfigFromEnv(env), '*[_type == "event"]'));
  assert.equal(url.origin, 'https://ab12cd34.api.sanity.io');
  assert.equal(url.pathname, `/v${DEFAULT_API_VERSION}/data/query/production`);
  assert.equal(url.searchParams.get('perspective'), 'published', 'drafts are never fetched');
});

/* ----------------------------------- mapping --------------------------------- */

test('sponsors map onto the sponsors.json slots, keeping only the fields each slot uses', () => {
  const { config, errors } = toSponsorsConfig(fixture().sponsors);
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(config), SPONSOR_SLOTS);
  assert.deepEqual(config.founding, [{
    id: 'gulf-horizon', enabled: true, url: 'https://gulfhorizon.example/', title: 'Gulf Horizon Capital',
    blurb: 'Private credit across the GCC.', image: 'https://cdn.sanity.io/images/ab12cd34/production/abc123-200x200.png'
  }], 'label and colours are not founding fields, so they are dropped');
  assert.ok(!('blurb' in config.platinum[0]), 'a value left in a hidden field never reaches the site');
  assert.ok(!('image' in config.careerResources[0]), 'career resources take no image');
});

test('sponsor images must be PNG, JPG or WebP up to 500 KB', () => {
  const doc = (image) => [{ id: 'x-co', slot: 'gold', title: 'X Co', image }];
  assert.match(toSponsorsConfig(doc({ url: 'https://cdn.sanity.io/a.svg', mimeType: 'image/svg+xml', size: 10 })).errors[0], /PNG, JPG or WebP/);
  assert.match(toSponsorsConfig(doc({ url: 'https://cdn.sanity.io/a.png', mimeType: 'image/png', size: 600 * 1024 })).errors[0], /600 KB; the limit is 500 KB/);
  assert.match(toSponsorsConfig([{ id: 'y-co', title: 'Y Co' }]).errors[0], /choose where it appears/);
});

test('Portable Text becomes safe blocks: known styles only, unsafe links dropped, hidden characters removed', () => {
  assert.deepEqual(portableTextToBlocks(privacyBody()), [
    { type: 'h2', list: null, spans: [{ text: '1. What we collect', bold: false, italic: false, href: null }] },
    {
      type: 'p', list: null, spans: [
        { text: 'We collect your ', bold: false, italic: false, href: null },
        { text: 'email', bold: true, italic: false, href: null },
        { text: ' when you ', bold: false, italic: false, href: null },
        { text: 'contact us', bold: false, italic: false, href: 'https://funds.ae/contact' },
        { text: ' and click here.', bold: false, italic: false, href: null }
      ]
    },
    { type: 'li', list: 'bullet', spans: [{ text: 'Morning brief', bold: false, italic: true, href: null }] },
    { type: 'p', list: null, spans: [{ text: 'Quote with bidi', bold: false, italic: false, href: null }] }
  ]);
  assert.deepEqual(portableTextToBlocks('not an array'), []);
});

test('links in page copy are https or a single mailto address', () => {
  assert.equal(safeHref('https://funds.ae/about'), 'https://funds.ae/about');
  assert.equal(safeHref('mailto:news@funds.ae'), 'mailto:news@funds.ae');
  for (const bad of ['javascript:alert(1)', 'http://funds.ae', 'data:text/html,x', 'mailto:not an address', 'https://user:pw@funds.ae', '//funds.ae', 42]) {
    assert.equal(safeHref(bad), null, String(bad));
  }
});

/* --------------------------------- validation -------------------------------- */

test('published content has exactly the contract fields, with null (never "") for missing values', () => {
  const mapped = mapSanityContent(fixture());
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(content.slots).sort(), ['advertiseTiers', 'socialHighlights']);
  for (const item of content.slots.socialHighlights) sameKeys(item, DTO_FIELDS.socialHighlight, item.id);
  for (const tier of content.slots.advertiseTiers) sameKeys(tier, DTO_FIELDS.advertiseTier, tier.id);
  assert.equal(content.slots.advertiseTiers[1].badge, null);
  const page = content.pages.privacy;
  sameKeys(page, DTO_FIELDS.page, 'page');
  for (const block of page.blocks) {
    sameKeys(block, DTO_FIELDS.pageBlock, 'block');
    for (const span of block.spans) sameKeys(span, DTO_FIELDS.pageSpan, 'span');
  }
  assert.equal(page.intro, null);

  const written = publishContent({ settings: { mode: 'live' }, now: NOW }, content);
  const doc = JSON.parse(readFileSync(path.join(tmp, 'api', 'content.json'), 'utf8'));
  for (const key of ENVELOPE_FIELDS) assert.ok(key in doc, `content.json lacks ${key}`);
  assert.deepEqual(doc.pages.privacy, page);
  assert.match(written.version, /^[a-f0-9]{12}$/);
  assert.deepEqual(written.counts, { socialHighlights: 1, advertiseTiers: 2, pages: 1 });
});

test('invalid content is explained in plain language', () => {
  const highlight = fixture().highlights[0];
  const tier = { id: 'gold', name: 'Gold', price: 'AED 1', features: ['One line'] };
  const page = { slug: 'terms', title: 'Terms', blocks: [{ type: 'p', list: null, spans: [{ text: 'Hi' }] }] };
  const errorsFor = (config) => validateContent(config, { now: NOW }).errors.join('\n');

  assert.match(errorsFor({ socialHighlights: [{ ...highlight, url: 'https://evil.example/status/1' }] }), /one post on x\.com/);
  assert.match(errorsFor({ socialHighlights: [{ ...highlight, handle: '@adfinance' }] }), /without the @/);
  assert.match(errorsFor({ socialHighlights: Array.from({ length: 6 }, (_, i) => ({ ...highlight, id: `account-${i}` })) }), /room for 5/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, id: 'Diamond Tier' }] }), /"id" Use lowercase letters, numbers and dashes only/);
  assert.match(errorsFor({ advertiseTiers: [tier, { ...tier }] }), /duplicate id/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, features: Array(13).fill('A line') }] }), /Give 0 to 12 lines/);
  // Packages: placements, show-price, CTA and the "something to offer" rule.
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, features: [] }] }), /at least one line, or switch on at least one placement/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, placements: [{ placement: 'banners', detail: 'A banner' }] }] }), /choose one of sponsoredPosts, videos, events, influencers, tweets/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, placements: [{ placement: 'videos', detail: 'One' }, { placement: 'videos', detail: 'Two' }] }] }), /videos is listed twice/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, placements: [{ placement: 'videos', detail: 'x' }] }] }), /description must be 2 to 120/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, ctaUrl: 'http://example.com' }] }), /"ctaUrl" Enter a link that starts with https/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, ctaLabel: 'x' }] }), /"ctaLabel" Enter at least 2 characters/);
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, showPrice: 'no' }] }), /"showPrice" Use true or false/);
  const added = validateContent({ advertiseTiers: [tier, {
    id: 'silver-plus', name: 'Silver Plus', price: 'AED 6,000', showPrice: false, duration: 'Minimum term: 3 months', features: [],
    placements: [{ placement: 'tweets', enabled: true, detail: 'Your posts in Top Tweets' }, { placement: 'videos', enabled: false, detail: 'Not included' }],
    ctaLabel: 'Book a call', ctaUrl: 'https://example.com/book'
  }] }, { now: NOW });
  assert.deepEqual(added.errors, [], 'an editor-defined package with placements only is valid');
  const plus = added.content.slots.advertiseTiers[1];
  sameKeys(plus, DTO_FIELDS.advertiseTier, 'new package');
  assert.equal(plus.id, 'silver-plus');
  assert.equal(plus.showPrice, false);
  assert.deepEqual(plus.placements, [{ type: 'tweets', label: 'Top Tweets (X posts)', detail: 'Your posts in Top Tweets' }], 'only placements switched on are published, with their label');
  assert.equal(plus.ctaUrl, 'https://example.com/book');
  assert.equal(added.content.slots.advertiseTiers[0].showPrice, true, 'show price defaults to on');
  assert.match(errorsFor({ advertiseTiers: [{ ...tier, colour: 'red' }] }), /"colour" Unknown field/);
  assert.match(errorsFor({ pages: [{ ...page, blocks: [{ type: 'p', list: null, spans: [{ text: 'x', href: 'javascript:alert(1)' }] }] }] }), /https:\/\/ or mailto:/);
  assert.match(errorsFor({ pages: [{ ...page, blocks: [{ type: 'li', list: null, spans: [{ text: 'x' }] }] }] }), /list "bullet" or "number"/);
  assert.match(errorsFor({ pages: [{ ...page, blocks: [{ type: 'p', list: null, spans: [{ text: 'x'.repeat(2001) }] }] }] }), /split it/);
  assert.match(errorsFor({ pages: [{ ...page, slug: 'careers' }] }), /"slug"/);
  assert.match(errorsFor({ widgets: [] }), /Unknown group "widgets"/);
  assert.deepEqual(validateContent({}, { now: NOW }).errors, [], 'an empty file is valid');
  assert.deepEqual(validateContent({ advertiseTiers: [{ ...tier, enabled: false, id: 'Diamond!' }] }, { now: NOW }).errors.length, 1, 'disabled items are still checked');
});

/* ------------------------------------ pull ----------------------------------- */

test('cms:pull writes all three config files from published Sanity content', async () => {
  const dir = freshConfigDir('pull-ok');
  requests.length = 0;
  const { result, output, error } = await captureOutput(() => pullFromSanity({ settings, now: NOW, env, configDir: dir, http: { ...fast, baseUrl } }));
  assert.ifError(error);
  assert.equal(result.ok, true, JSON.stringify(result.errors));

  assert.equal(requests.length, 1);
  const url = new URL(requests[0].url, baseUrl);
  assert.equal(url.pathname, `/v${DEFAULT_API_VERSION}/data/query/production`);
  assert.equal(url.searchParams.get('perspective'), 'published');
  assert.match(url.searchParams.get('query'), /_type == "sponsorItem" && enabled != false/);
  assert.match(url.searchParams.get('$today'), /^"\d{4}-\d{2}-\d{2}"$/, 'only campaigns running today are asked for');
  assert.equal(requests[0].headers.authorization, `Bearer ${TOKEN}`);
  assert.ok(!output.includes(TOKEN), 'the read token never appears in the logs');

  const read = (f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  const sponsors = read('sponsors.json');
  assert.equal(sponsors._generated, GENERATED_NOTE);
  assert.equal(sponsors.founding[0].title, 'Gulf Horizon Capital');
  const events = read('events.json');
  assert.deepEqual(events._help, ['keep me']);
  assert.equal(events.demoFixture, 'events/demo-events.json', 'demo mode keeps its fictional events');
  assert.deepEqual(events.events, [{ id: 'fund-forum', title: 'Fund Managers Forum', eventType: 'Finance week', startDate: '2026-10-20', endDate: '2026-10-22', city: 'Dubai', url: 'https://forum.example/', organiser: 'Forum Co', featured: true }]);
  const content = read('content.json');
  assert.equal(content.socialHighlights[0].handle, 'adfinance');
  assert.equal(content.advertiseTiers[0].id, 'gold');
  assert.equal(content.pages[0].slug, 'privacy');
  assert.equal(content.pages[0].blocks.length, 4);
  assert.deepEqual(result.counts.pages, ['privacy']);
  for (const f of ['sponsors.json', 'events.json', 'content.json']) assert.equal(read(f)._fingerprint, fingerprint(read(f)), `${f} is stamped with its fingerprint`);
});

test('cms:pull writes nothing when any item is invalid, so the site keeps its last good content', async () => {
  const dir = freshConfigDir('pull-invalid');
  const before = ['events.json', 'sponsors.json'].map((f) => readFileSync(path.join(dir, f), 'utf8'));
  respond = () => {
    const bad = fixture();
    bad.highlights[0].url = 'https://evil.example/post';
    bad.events[0].endDate = '2026-10-01';
    bad.sponsors.push(...Array.from({ length: 2 }, (_, i) => ({ id: `extra-${i}`, slot: 'founding', title: `Extra ${i}` })));
    return { status: 200, body: { result: bad } };
  };
  try {
    const result = await pullFromSanity({ settings, now: NOW, env, configDir: dir, http: { ...fast, baseUrl } });
    assert.equal(result.ok, false);
    const all = result.errors.join('\n');
    assert.match(all, /socialHighlights #1/);
    assert.match(all, /endDate/);
    assert.match(all, /founding: 3 items are enabled but the page has room for 1/);
    assert.deepEqual(['events.json', 'sponsors.json'].map((f) => readFileSync(path.join(dir, f), 'utf8')), before);
    assert.throws(() => readFileSync(path.join(dir, 'content.json')), /ENOENT/);
  } finally {
    respond = () => ({ status: 200, body: { result: fixture() } });
  }
});

test('a rejected token gives a clear message without echoing the token', async () => {
  const { error, output } = await captureOutput(() =>
    pullFromSanity({ settings, now: NOW, env: { ...env, SANITY_READ_TOKEN: `${TOKEN}-wrong` }, configDir: freshConfigDir('pull-401'), http: { ...fast, baseUrl } }));
  assert.match(error?.message || '', /refused the read token/);
  assert.ok(!error.message.includes(TOKEN) && !output.includes(TOKEN));
});

/* ------------------------------------ seed ------------------------------------ */

test('the seed import (npm run cms:seed) holds today\'s content and passes the backend checks once published', async () => {
  const { buildSeed } = await import('../scripts/cms-seed.mjs');
  const docs = buildSeed();
  const of = (type) => docs.filter((d) => d._type === type);
  assert.ok(docs.every((d) => /^[A-Za-z0-9_-]+$/.test(d._id)), 'ids without dots, so the documents are not private paths');
  assert.deepEqual(of('page').map((p) => p._id).sort(), ['page-about', 'page-privacy', 'page-terms'], 'the fixed page documents the Studio opens');
  assert.deepEqual(of('advertiseTier').map((t) => t.tier).sort(), ['exclusive', 'silver'], 'Gold Partner (silver) and Elite Partner (exclusive)');
  assert.ok(of('page').every((p) => !p.body.some((b) => b.children.some((c) => /Our team|Rania/.test(c.text)))), 'About keeps its team grid out of the copy');

  // What CONTENT_QUERY would return for these documents once published (images aside).
  const result = {
    sponsors: of('sponsorItem').map(({ _id, _type, id, position, enabled, image, ...rest }) => ({ id: id.current, ...rest, image: null })),
    events: of('event').map(({ _id, _type, id, ...rest }) => ({ id: id.current, ...rest })),
    highlights: [],
    tiers: of('advertiseTier').map(({ _id, _type, position, enabled, ...rest }) => rest),
    pages: of('page').map(({ _id, _type, ...rest }) => ({ updatedAt: null, intro: null, ...rest }))
  };
  const mapped = mapSanityContent(result);
  assert.deepEqual(mapped.errors, []);
  const { validateSponsors } = await import('../src/pipeline/sponsors.js');
  assert.deepEqual(validateSponsors(mapped.sponsors).errors, [], 'every seeded sponsor is valid and every slot is within its limit');
  const content = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(content.errors, []);
  assert.equal(content.content.slots.advertiseTiers.length, 2, 'Gold Partner and Elite Partner');
  // An Elite Partner (retired 'platinum') entry still enabled in Sanity is skipped, not an error.
  const withRetired = { ...mapped.content, advertiseTiers: [...mapped.content.advertiseTiers, { id: 'platinum', name: 'Elite Partner', price: 'AED 1', features: ['One line'] }] };
  const skipped = validateContent(withRetired, { now: NOW });
  assert.deepEqual(skipped.errors, []);
  assert.deepEqual(skipped.content.slots.advertiseTiers.map((t) => t.id), ['silver', 'exclusive']);
  const privacy = content.content.pages.privacy;
  assert.ok(privacy.blocks.some((b) => b.spans.some((s) => s.href === 'https://funds.ae/frontend_demo/PartnerWithUs.dc.html#contact')), 'relative links become https links on the site');
  assert.ok(privacy.blocks.some((b) => b.type === 'li' && b.list === 'bullet'));
});

/* ------------------------- Studio rules == backend rules ---------------------- */

test('the Studio enforces the same sponsor rules as the backend', () => {
  assert.deepEqual(Object.keys(studio.SPONSOR_SLOTS), SPONSOR_SLOTS);
  for (const slot of SPONSOR_SLOTS) {
    const { label, where, ...rules } = studio.SPONSOR_SLOTS[slot];
    assert.ok(label && where, `${slot} has a label and help text`);
    assert.deepEqual(rules, SLOT_RULES[slot], `studio/schemaTypes/rules.js ${slot} differs from SLOT_RULES`);
  }
});

test('the Studio enforces the same content limits as the backend', () => {
  assert.deepEqual(studio.HIGHLIGHT_LIMITS, CONTENT_LIMITS.highlights);
  assert.deepEqual(studio.TIER_LIMITS, CONTENT_LIMITS.tiers);
  assert.deepEqual(studio.PAGE_LIMITS, CONTENT_LIMITS.pages);
  assert.deepEqual(studio.HERO_LIMITS, CONTENT_LIMITS.hero);
  assert.deepEqual(studio.HERO_STYLES.map((s) => s.value), HERO_STYLES);
  assert.deepEqual(Object.fromEntries(Object.entries(studio.HERO_BUTTON_TARGETS).map(([k, v]) => [k, v.page])), HERO_BUTTON_TARGETS);
  assert.deepEqual(studio.PLACEMENT_TYPES, ADVERTISE_PLACEMENTS);
  assert.deepEqual(studio.PLACEMENT_LABELS, ADVERTISE_PLACEMENT_LABELS);
  assert.deepEqual(studio.PAGE_SLUGS, PAGE_SLUGS);
});

test('the Studio event limits match what the backend accepts', () => {
  const base = { id: 'limit-test', title: 'Limit test', eventType: 'Forum', startDate: '2026-11-01', city: 'Dubai' };
  const ok = (patch) => validateEvents([{ ...base, ...patch }], { now: NOW, demo: false }).errors.length === 0;
  for (const field of ['title', 'eventType', 'city', 'venue', 'organiser']) {
    const [min, max] = studio.EVENT_LIMITS[field];
    assert.ok(ok({ [field]: 'x'.repeat(max) }), `${field}: ${max} characters is allowed`);
    assert.ok(!ok({ [field]: 'x'.repeat(max + 1) }), `${field}: ${max + 1} characters is refused`);
    assert.ok(!ok({ [field]: 'x'.repeat(min - 1) }), `${field}: ${min - 1} characters is refused`);
  }
  const day = (offset) => new Date(Date.UTC(2026, 9, 7) + offset * 86_400_000).toISOString().slice(0, 10);
  const [minStart, maxStart] = studio.EVENT_LIMITS.startDateDays;
  assert.ok(ok({ startDate: day(maxStart) }) && !ok({ startDate: day(maxStart + 1) }), 'latest start date');
  assert.ok(ok({ startDate: day(minStart), endDate: null }) && !ok({ startDate: day(minStart - 1) }), 'earliest start date');
  const [, maxEnd] = studio.EVENT_LIMITS.endDateDays;
  assert.ok(ok({ startDate: day(maxStart), endDate: day(maxEnd) }) && !ok({ startDate: day(maxStart), endDate: day(maxEnd + 1) }), 'latest end date');
});

/* --------------------- news review queue: Studio == backend -------------------- */

const studioNews = await import('../../studio/schemaTypes/newsRules.js');
const studioWorkflow = await import('../../studio/schemaTypes/newsWorkflow.js');
const backendNews = await import('../src/news/rules.js');
const backendWorkflow = await import('../src/news/workflow.js');
const { LICENSE_STATUSES, CONFIG_DIR, readJson } = await import('../src/config.js');

test('the Studio and the backend use the same news review rules', () => {
  const shared = Object.keys(studioNews).filter((key) => key !== 'NEWS_APPROVER_IDS').sort();
  assert.deepEqual(Object.keys(backendNews).sort(), shared, 'same exports in studio/schemaTypes/newsRules.js and src/news/rules.js');
  for (const key of shared) assert.deepEqual(backendNews[key], studioNews[key], `${key} differs`);
  assert.deepEqual(backendNews.NEWS_LICENSE_STATUSES, LICENSE_STATUSES, 'licence statuses equal the source registry\'s');
  for (const status of backendNews.PUBLISHABLE_LICENSE_STATUSES) assert.ok(LICENSE_STATUSES.includes(status));
  for (const action of Object.values(backendNews.NEWS_ACTIONS)) {
    for (const status of [...action.from, action.to]) assert.ok(backendNews.NEWS_STATUSES.includes(status), `${action.label}: ${status}`);
  }
});

test('the Studio approver list equals settings.json news.review.approverIds', () => {
  const settingsFile = readJson(path.join(CONFIG_DIR, 'settings.json'));
  assert.deepEqual(studioNews.NEWS_APPROVER_IDS, settingsFile.news.review.approverIds);
});

/** Stories covering every field the approval hash and the publish checks look at. */
const newsDocs = () => {
  const base = {
    _id: 'queue.a_3f2a9c0d1e2b4a5f', articleId: 'a_3f2a9c0d1e2b4a5f', status: 'pending_review',
    headline: 'Mubadala backs Dubai build-to-rent fund', slug: { _type: 'slug', current: 'mubadala-backs-dubai-build-to-rent-fund-3f2a' },
    summary: 'Abu Dhabi\'s Mubadala is the anchor investor in a new Dubai build-to-rent fund, its first residential commitment in the emirate.',
    excerpt: 'Abu Dhabi\'s Mubadala anchors a new fund.', originalUrl: 'https://example.com/a', sourceName: 'Example Wire',
    capitalTypes: [{ _ref: 'capitalType-sovereign-wealth', _type: 'reference' }, { _ref: 'capitalType-institutional-investors', _type: 'reference' }],
    assetClasses: [{ _ref: 'assetClass-residential-multifamily', _type: 'reference' }],
    geography: ['uae', 'gcc'], transactionType: 'investment', featured: false,
    seo: { title: 'Mubadala backs Dubai build-to-rent fund', description: '' }, lastSeenAt: '2026-10-26T00:00:00Z'
  };
  return [
    base,
    { ...base, headline: '  Mubadala backs Dubai build-to-rent fund  ', capitalTypes: [...base.capitalTypes].reverse(), geography: ['gcc', 'uae'] },
    { ...base, headline: 'Short' },
    { ...base, summary: 'x'.repeat(281), excerpt: 'y'.repeat(281) },
    { ...base, slug: { current: 'Not A Slug' }, originalUrl: 'ftp://nope', sourceName: '' },
    { ...base, image: { asset: { _ref: 'image-abc-800x600-jpg' }, credit: '', rightsConfirmed: false } },
    { ...base, image: { asset: { _ref: 'image-abc-800x600-jpg' }, credit: 'Photo: Example Ltd', rightsConfirmed: true } },
    { ...base, duplicateOf: { _ref: 'queue.a_0000000000000000' }, publishedAt: '2026-10-26T10:00:00Z' },
    { ...base, publishedAt: '2026-10-26T10:00:00.000Z', featured: true, transactionType: null, headline: 'Ünïcödé ✓ headline — “quoted”' },
    {}
  ];
};

test('both copies of the news workflow give identical hashes, checks and slugs', () => {
  for (const doc of newsDocs()) {
    assert.equal(backendWorkflow.approvalHash(doc), studioWorkflow.approvalHash(doc), JSON.stringify(doc).slice(0, 80));
    assert.deepEqual(backendWorkflow.approvalFingerprint(doc), studioWorkflow.approvalFingerprint(doc));
    assert.equal(backendWorkflow.suggestSlug(doc), studioWorkflow.suggestSlug(doc));
    for (const sourceLicenseStatus of [...LICENSE_STATUSES, undefined]) {
      assert.deepEqual(backendWorkflow.publishBlockers(doc, { sourceLicenseStatus }), studioWorkflow.publishBlockers(doc, { sourceLicenseStatus }));
    }
  }
});

test('the approval hash follows the approved content and nothing else', () => {
  const [base, reordered, short] = newsDocs();
  const hash = backendWorkflow.approvalHash;
  assert.match(hash(base), /^[0-9a-f]{16}$/);
  assert.equal(hash(base), hash(reordered), 'spaces, reference order and geography order do not matter');
  assert.notEqual(hash(base), hash(short), 'a changed headline changes the hash');
  assert.equal(hash(base), hash({ ...base, lastSeenAt: '2026-11-01T00:00:00Z', excerpt: 'changed by the importer', status: 'published' }), 'importer and status fields do not');
  assert.equal(hash({ ...base, publishedAt: '2026-10-26T10:00:00Z' }), hash({ ...base, publishedAt: '2026-10-26T10:00:00.000Z' }), 'equal times in two spellings');
  for (const field of ['summary', 'summarySource', 'transactionType', 'featured', 'publishedAt']) {
    assert.notEqual(hash(base), hash({ ...base, [field]: field === 'featured' ? true : field === 'publishedAt' ? '2026-10-27T00:00:00Z' : 'changed' }), field);
  }
  assert.notEqual(hash(base), hash({ ...base, assetClasses: [] }), 'removing a category changes the hash');
});

test('publish checks: licence gate, lengths, links, images and duplicates', () => {
  const [base, , short, long, broken, noRights, withRights, duplicate] = newsDocs();
  const check = (doc, sourceLicenseStatus = 'wire') => backendWorkflow.publishBlockers(doc, { sourceLicenseStatus });
  assert.deepEqual(check(base), []);
  for (const status of ['public_sector', 'wire', 'terms_reviewed', 'permission_granted']) assert.deepEqual(check(base, status), [], status);
  for (const status of ['pending_review', 'blocked', null]) assert.match(check(base, status).join(' '), /licence status/, String(status));
  assert.match(check(short).join(' '), /headline must be 12-160/);
  assert.match(check(long).join(' '), /summary of 20-280/);
  assert.match(check(long).join(' '), /excerpt is longer than 280/);
  const brokenReasons = check(broken).join(' ');
  assert.match(brokenReasons, /slug/);
  assert.match(brokenReasons, /link to the original/);
  assert.match(brokenReasons, /source name/);
  assert.equal(check(noRights).length, 2, 'rights confirmation and credit');
  assert.deepEqual(check(withRights), []);
  assert.match(check(duplicate).join(' '), /duplicate/);
});

test('the Exclusive Elite Sponsor (Careers) comes from Sanity with its button text and link', async () => {
  const { validateSponsors } = await import('../src/pipeline/sponsors.js');
  const doc = {
    _id: 'elite-1', slot: 'eliteExclusive', id: 'harbourline-capital', title: 'Harbourline Capital', blurb: 'Hiring across credit and risk in DIFC.',
    label: 'See open roles', url: 'https://harbourline.example.com/careers', image: { url: 'https://cdn.sanity.io/images/p/d/abc-1600x900.png', mimeType: 'image/png', size: 120000 }
  };
  const { config, errors } = toSponsorsConfig([doc]);
  assert.deepEqual(errors, []);
  assert.deepEqual(config.eliteExclusive, [{ id: 'harbourline-capital', enabled: true, url: 'https://harbourline.example.com/careers', title: 'Harbourline Capital', blurb: 'Hiring across credit and risk in DIFC.', label: 'See open roles', image: 'https://cdn.sanity.io/images/p/d/abc-1600x900.png' }]);
  const checked = validateSponsors(config);
  assert.deepEqual(checked.errors, []);
  assert.equal(checked.slots.eliteExclusive[0].label, 'See open roles');
  assert.equal(checked.slots.eliteExclusive[0].sponsored, true, 'shown as sponsored');
  const tooMany = validateSponsors({ ...config, eliteExclusive: [config.eliteExclusive[0], { ...config.eliteExclusive[0], id: 'second' }] });
  assert.ok(tooMany.errors.some((e) => /eliteExclusive/.test(e)), 'one sponsor only');
  assert.ok(validateSponsors({ ...config, eliteExclusive: [{ ...config.eliteExclusive[0], label: 'x'.repeat(25) }] }).errors.length, 'button text up to 24 characters');
});

test('the home page hero banner comes from Sanity and is checked before it is published', async () => {
  const { toHero } = await import('../src/cms/mapping.js');
  const doc = {
    eyebrow: 'Real estate · Infrastructure · Private capital', title: 'Follow the money into Gulf real estate.', highlight: 'Gulf real estate',
    subtitle: 'Daily news on who is investing.', imageAlt: 'Dubai Marina at dusk',
    image: { url: 'https://cdn.sanity.io/images/p/d/abc-1600x1000.jpg', mimeType: 'image/jpeg', size: 900 * 1024 }
  };
  const errors = [];
  const hero = toHero(doc, errors);
  assert.deepEqual(errors, []);
  assert.equal(hero.image, 'https://cdn.sanity.io/images/p/d/abc-1600x1000.jpg');
  const ok = validateContent({ hero });
  assert.deepEqual(ok.errors, []);
  // Published before styles existed: no style, so it shows as Photo (the first style), with no buttons.
  assert.deepEqual(ok.content.hero, {
    eyebrow: doc.eyebrow, title: doc.title, highlight: 'Gulf real estate', subtitle: doc.subtitle, image: hero.image, imageAlt: 'Dubai Marina at dusk',
    style: 'photo', buttonLabel: null, buttonHref: null, button2Label: null, button2Href: null
  });
  // Style and both buttons come through from Sanity; each button opens a known site page only.
  const styled = toHero({ ...doc, style: 'minimal', buttonLabel: 'Read the news', buttonTarget: 'news', button2Label: 'Watch the videos', button2Target: 'videos' }, []);
  const out = validateContent({ hero: styled }).content.hero;
  assert.equal(out.style, 'minimal');
  assert.equal(out.buttonLabel, 'Read the news');
  assert.equal(out.buttonHref, 'News.dc.html');
  assert.equal(out.button2Label, 'Watch the videos');
  assert.equal(out.button2Href, 'Videos.dc.html');
  assert.equal(validateContent({ hero: { ...hero, style: 'classic' } }).content.hero.style, 'classic');
  assert.equal(validateContent({}).content.hero, null, 'none published: null, and the page keeps its own banner');
  // Refused, so the previous content.json stays live.
  const refused = (extra) => validateContent({ hero: { ...hero, ...extra } }).errors;
  assert.ok(refused({ highlight: 'Abu Dhabi' }).some((e) => /highlight/.test(e)), 'the gold word must be in the headline');
  assert.ok(refused({ imageAlt: undefined }).some((e) => /imageAlt/.test(e)), 'an image needs a description');
  assert.ok(refused({ title: 'x'.repeat(81) }).length, 'headline length');
  assert.ok(refused({ image: 'http://example.com/a.jpg' }).length, 'https images only');
  assert.ok(refused({ style: 'neon' }).some((e) => /style/.test(e)), 'known styles only');
  assert.ok(refused({ buttonLabel: 'Go', buttonTarget: 'https://evil.example' }).some((e) => /buttonTarget/.test(e)), 'the button opens a listed site page only');
  assert.ok(refused({ buttonLabel: 'Read the news' }).some((e) => /buttonLabel/.test(e)), 'button text needs a page');
  assert.ok(refused({ buttonTarget: 'news' }).some((e) => /buttonLabel/.test(e)), 'a page needs button text');
  assert.ok(refused({ buttonLabel: 'x'.repeat(31), buttonTarget: 'news' }).some((e) => /buttonLabel/.test(e)), 'button text length');
  assert.ok(refused({ button2Label: 'Go', button2Target: 'javascript:alert(1)' }).some((e) => /button2Target/.test(e)), 'the second button opens a listed site page only');
  assert.ok(refused({ button2Label: 'Watch' }).some((e) => /button2Label/.test(e)), 'second button text needs a page');
  assert.ok(refused({ button2Target: 'videos' }).some((e) => /button2Label/.test(e)), 'a second page needs button text');
  const big = []; toHero({ ...doc, image: { ...doc.image, size: 2 * 1024 * 1024 } }, big);
  assert.match(big[0], /limit is 1536 KB/);
  const svg = []; toHero({ ...doc, image: { ...doc.image, mimeType: 'image/svg+xml' } }, svg);
  assert.match(svg[0], /PNG, JPG or WebP/);
  assert.equal(toHero(null), undefined);
});

/* ------------------------------ Grants & Funding ------------------------------ */

test('the Studio enforces the same Grants & Funding rules as the backend', async () => {
  const models = await import('../src/contracts/models.js');
  assert.deepEqual(studio.GRANTS_LIMITS, CONTENT_LIMITS.grants);
  assert.deepEqual(studio.FUNDING_TYPES.map((t) => t.value), models.FUNDING_TYPE_IDS);
  assert.deepEqual(studio.FUNDING_KINDS.map((t) => t.value), models.FUNDING_KINDS);
  assert.deepEqual(studio.FUNDING_PLACES.map((t) => t.value), models.FUNDING_PLACES);
  assert.deepEqual(Object.fromEntries(studio.FUNDING_KINDS.map((t) => [t.value, t.title])), models.FUNDING_KIND_LABELS);
  assert.deepEqual(Object.fromEntries(studio.FUNDING_PLACES.map((t) => [t.value, t.title])), models.FUNDING_PLACE_LABELS);
  for (const [list, ids, labels] of [['FUNDING_CATEGORIES', 'FUNDING_CATEGORIES', 'FUNDING_CATEGORY_LABELS'], ['FUNDING_PROVIDER_TYPES', 'FUNDING_PROVIDER_TYPES', 'FUNDING_PROVIDER_TYPE_LABELS'], ['FUNDING_STAGES', 'FUNDING_STAGES', 'FUNDING_STAGE_LABELS']]) {
    assert.deepEqual(studio[list].map((t) => t.value), models[ids], list);
    assert.deepEqual(Object.fromEntries(studio[list].map((t) => [t.value, t.title])), models[labels], list + ' labels');
  }
  assert.deepEqual(studio.FUNDING_CATEGORY_BY_KIND, models.FUNDING_CATEGORY_BY_KIND, 'category from kind');
  assert.deepEqual(Object.keys(models.FUNDING_CATEGORY_BY_KIND).sort(), [...models.FUNDING_KINDS].sort(), 'every kind has a category');
});

test('Grants & Funding from Sanity: published types and programmes become content.json grants', () => {
  const result = {
    sponsors: [], events: [], highlights: [], tiers: [], pages: [], hero: null,
    fundingTypes: [
      { id: 'sme-grants', title: 'SME Grants', description: 'Grants for established businesses', position: 10 },
      { id: 'export', title: 'Export & Trade Finance', description: 'Export credit and trade finance', position: 20 }
    ],
    fundingProgrammes: [
      { id: 'crescent-fund', provider: 'Crescent Fund', kind: 'grant', place: 'uae', types: ['sme-grants', 'export'], description: 'Grants of up to AED 500,000 for growth projects.', url: 'https://crescent.example/apply', featured: true, position: 10 },
      { id: 'falcon-trade', provider: 'Falcon Trade', kind: 'trade', place: 'dubai', types: ['export'], description: 'Trade finance lines for exporters in Dubai.', url: null, featured: false, position: 20 }
    ]
  };
  const mapped = mapSanityContent(result);
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(content.grants.types.map((t) => [t.id, t.count]), [['sme-grants', 1], ['export', 2]], 'counts follow the programmes');
  for (const t of content.grants.types) sameKeys(t, DTO_FIELDS.fundingType, t.id);
  for (const p of content.grants.programmes) sameKeys(p, DTO_FIELDS.fundingProgramme, p.id);
  assert.equal(content.grants.programmes[1].url, null, 'no link: shown as coming soon');
  // Nothing published in Sanity: no grants group, so the page keeps its built-in content.
  assert.equal(mapSanityContent({ ...result, fundingTypes: [], fundingProgrammes: [] }).content.grants, undefined);
});

test('invalid Grants & Funding content is refused in plain language', () => {
  const good = { id: 'crescent-fund', provider: 'Crescent Fund', kind: 'grant', place: 'uae', types: ['sme-grants'], description: 'Grants of up to AED 500,000 for growth projects.' };
  const type = { id: 'sme-grants', title: 'SME Grants', description: 'Grants for established businesses' };
  const refused = (p, t = type) => validateContent({ grants: { types: [t], programmes: [{ ...good, ...p }] } }, { now: NOW }).errors;
  assert.deepEqual(refused({}), []);
  assert.ok(refused({ url: 'http://insecure.example' }).some((e) => /url/.test(e)), 'https links only');
  assert.ok(refused({ url: 'javascript:alert(1)' }).some((e) => /url/.test(e)), 'no script links');
  assert.ok(refused({ kind: 'gift' }).some((e) => /kind/.test(e)), 'known kinds only');
  assert.ok(refused({ place: 'paris' }).some((e) => /place/.test(e)), 'UAE places only');
  assert.ok(refused({ types: [] }).some((e) => /types/.test(e)), 'at least one type');
  assert.ok(refused({ types: ['sme-grants', 'export', 'rd', 'green'] }).some((e) => /types/.test(e)), 'at most three types');
  assert.ok(refused({ types: ['crypto'] }).some((e) => /types/.test(e)), 'known types only');
  assert.ok(refused({ description: 'Too short' }).some((e) => /description/.test(e)), 'description length');
  assert.ok(refused({}, { ...type, id: 'my-new-tile' }).some((e) => /grants.types/.test(e)), 'tiles keep their fixed ids (icons)');
  assert.ok(refused({ contactName: 'A Person' }).some((e) => /contactName/.test(e)), 'no extra fields (such as personal details) are accepted');
  // A hidden type: its programmes stay, but are no longer counted or labelled with it.
  const out = validateContent({ grants: { types: [{ ...type, enabled: false }], programmes: [good] } }, { now: NOW }).content.grants;
  assert.deepEqual(out.types, []);
  assert.deepEqual(out.programmes[0].types, []);
});

test('Grants & Funding documents hold public content only (privacy)', () => {
  const schema = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..', '..', 'studio', 'schemaTypes', 'grants.js'), 'utf8');
  const fieldNames = [...schema.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
  for (const personal of ['email', 'phone', 'mobile', 'contactName', 'firstName', 'lastName', 'personName', 'whatsapp']) {
    assert.ok(!fieldNames.includes(personal), `no ${personal} field`);
  }
  assert.ok(schema.includes('readable by anyone') && schema.includes('no personal details'), 'editors are told the content is public');
  const query = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..', 'src', 'cms', 'queries.js'), 'utf8');
  assert.ok(/fundingProgramme" && enabled != false && \$\{published\}/.test(query) && /fundingType" && enabled != false && \$\{published\}/.test(query), 'only published, shown documents are pulled');
});

/* ------------------- Grant programme details and the GCC Fund Tracker ------------------- */

test('grant programmes carry optional amount, who can apply, deadline (or open all year) and last checked', () => {
  const type = { id: 'sme-grants', title: 'SME Grants', description: 'Grants for established businesses' };
  const base = { id: 'crescent-fund', provider: 'Crescent Fund', kind: 'grant', place: 'uae', types: ['sme-grants'], description: 'Grants of up to AED 500,000 for growth projects.' };
  const run = (p) => validateContent({ grants: { types: [type], programmes: [{ ...base, ...p }] } }, { now: NOW });
  const full = run({ amount: 'AED 50,000 to 500,000', eligibility: 'UAE SMEs trading 2+ years', deadline: '2027-01-31', lastChecked: '2026-10-01' });
  assert.deepEqual(full.errors, []);
  const card = full.content.grants.programmes[0];
  sameKeys(card, DTO_FIELDS.fundingProgramme, card.id);
  assert.deepEqual([card.amount, card.eligibility, card.deadline, card.rolling, card.lastChecked], ['AED 50,000 to 500,000', 'UAE SMEs trading 2+ years', '2027-01-31', false, '2026-10-01']);
  const bare = run({}).content.grants.programmes[0];
  assert.deepEqual([bare.amount, bare.eligibility, bare.deadline, bare.rolling, bare.lastChecked], [null, null, null, false, null], 'all optional');
  assert.ok(run({ amount: 'x'.repeat(61) }).errors.some((e) => /amount/.test(e)), 'amount up to 60 characters');
  assert.ok(run({ eligibility: 'x'.repeat(121) }).errors.some((e) => /eligibility/.test(e)), 'who can apply up to 120 characters');
  assert.ok(run({ deadline: '31/01/2027' }).errors.some((e) => /deadline/.test(e)), 'dates as YYYY-MM-DD');
  assert.ok(run({ deadline: '2027-01-31', rolling: true }).errors.some((e) => /deadline/.test(e)), 'a deadline or open all year, not both');
  assert.ok(run({ lastChecked: '2027-06-01' }).errors.some((e) => /lastChecked/.test(e)), 'last checked cannot be in the future');
  // From Sanity: the new fields are copied; empty ones are left out.
  const mapped = mapSanityContent({ fundingTypes: [type], fundingProgrammes: [{ ...base, amount: 'Up to AED 2m', rolling: true, lastChecked: '2026-10-01', eligibility: null }] });
  assert.deepEqual(mapped.content.grants.programmes[0], { ...base, amount: 'Up to AED 2m', rolling: true, lastChecked: '2026-10-01', featured: false });
});

test('the Studio enforces the same GCC Fund Tracker rules as the backend', async () => {
  const models = await import('../src/contracts/models.js');
  assert.deepEqual(studio.FUND_TRACKER_LIMITS, CONTENT_LIMITS.fundTracker);
  assert.deepEqual(studio.FUND_STRATEGIES.map((t) => t.value), models.FUND_STRATEGIES);
  assert.deepEqual(Object.fromEntries(studio.FUND_STRATEGIES.map((t) => [t.value, t.title])), models.FUND_STRATEGY_LABELS);
  assert.deepEqual(studio.FUND_STATUSES.map((t) => t.value), models.FUND_STATUSES);
  assert.deepEqual(Object.fromEntries(studio.FUND_STATUSES.map((t) => [t.value, t.title])), models.FUND_STATUS_LABELS);
  assert.deepEqual(studio.FUND_CURRENCIES.map((t) => t.value), models.FUND_CURRENCIES);
});

test('GCC Fund Tracker from Sanity: published funds become content.json fundTracker, newest first, each with its source', () => {
  const fund = (over) => ({ id: 'falcon-credit-ii', name: 'Falcon Ridge Credit Fund II', manager: 'Falcon Ridge Capital', strategy: 'private-credit', currency: 'USD', target: 750, raised: 750, status: 'final-close', announcedAt: '2026-09-30', sourceName: 'PR Newswire', sourceUrl: 'https://www.prnewswire.com/news/falcon-ridge', ...over });
  const mapped = mapSanityContent({ fundTracker: [fund(), fund({ id: 'dune-iii', name: 'Dune Ventures III', manager: 'Dune Ventures', strategy: 'venture-capital', target: 150, raised: null, status: 'raising', announcedAt: '2026-10-02' })] });
  assert.deepEqual(mapped.errors, []);
  assert.equal(mapped.content.fundTracker[1].raised, undefined, 'not announced: left out');
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(content.fundTracker.map((f) => f.id), ['dune-iii', 'falcon-credit-ii'], 'newest announcement first');
  for (const f of content.fundTracker) sameKeys(f, DTO_FIELDS.trackedFund, f.id);
  assert.deepEqual([content.fundTracker[0].raised, content.fundTracker[0].statusLabel, content.fundTracker[1].strategyLabel], [null, 'Raising', 'Private credit']);
  // Nothing published: no group, so the home page keeps its sample rows (demo) or hides the box (live).
  assert.equal(mapSanityContent({ fundTracker: [] }).content.fundTracker, undefined);
  assert.equal(validateContent({}, { now: NOW }).content.fundTracker, null);
  // Refused in plain language.
  const refused = (over) => validateContent({ fundTracker: [fund(over)] }, { now: NOW }).errors;
  assert.ok(refused({ sourceUrl: undefined }).some((e) => /sourceUrl/.test(e)), 'every row links to its announcement');
  assert.ok(refused({ sourceUrl: 'http://insecure.example/a' }).some((e) => /sourceUrl/.test(e)), 'https only');
  assert.ok(refused({ status: 'closed' }).some((e) => /status/.test(e)), 'known statuses only');
  assert.ok(refused({ strategy: 'crypto' }).some((e) => /strategy/.test(e)), 'known strategies only');
  assert.ok(refused({ currency: 'BTC' }).some((e) => /currency/.test(e)), 'known currencies only');
  assert.ok(refused({ target: 0 }).some((e) => /target/.test(e)), 'a target of at least 1 million');
  assert.ok(refused({ target: 1.5 }).some((e) => /target/.test(e)), 'whole millions');
  assert.ok(refused({ raised: null }).some((e) => /raised/.test(e)), 'a final close states the amount closed');
  assert.ok(refused({ announcedAt: '2027-06-01' }).some((e) => /announcedAt/.test(e)), 'no future announcements');
  assert.ok(refused({ managerEmail: 'a@b.ae' }).some((e) => /managerEmail/.test(e)), 'no extra fields (such as personal details) are accepted');
  const hidden = validateContent({ fundTracker: [fund({ enabled: false })] }, { now: NOW });
  assert.deepEqual([hidden.errors, hidden.content.fundTracker], [[], []], 'a hidden fund never reaches the site');
});

test('GCC Fund Tracker documents hold public facts only (privacy), and only published, shown ones are pulled', () => {
  const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const schema = readFileSync(path.join(here, '..', '..', 'studio', 'schemaTypes', 'trackedFund.js'), 'utf8');
  const fieldNames = [...schema.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
  for (const personal of ['email', 'phone', 'mobile', 'contactName', 'firstName', 'lastName', 'personName', 'whatsapp']) {
    assert.ok(!fieldNames.includes(personal), `no ${personal} field`);
  }
  assert.ok(schema.includes('readable by anyone') && schema.includes('no personal details'), 'editors are told the content is public');
  const query = readFileSync(path.join(here, '..', 'src', 'cms', 'queries.js'), 'utf8');
  assert.ok(/trackedFund" && enabled != false && status != "withdrawn" && \$\{published\}/.test(query), 'only published, shown, not withdrawn documents are pulled');
});

/* -------------------------------- Who's Hiring -------------------------------- */

test("Who's Hiring from Sanity: roles in order, each linking to the employer over https; firms only", () => {
  const role = (over) => ({ id: 'falcon-vp-credit', role: 'Vice President, Private Credit', city: 'Abu Dhabi', employer: 'Falcon Ridge Capital', url: 'https://careers.example.com/vp-credit', position: 2, ...over });
  const mapped = mapSanityContent({ whosHiring: [role(), role({ id: 'dune-associate', role: 'Investment Associate', city: 'Dubai', employer: 'Dune Ventures', initials: 'DV', color: '#0B3D5C', endDate: '2026-12-31', position: 1 })] });
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(content.whosHiring.map((r) => r.id), ['dune-associate', 'falcon-vp-credit'], 'lowest order first');
  for (const r of content.whosHiring) sameKeys(r, DTO_FIELDS.hiringRole, r.id);
  assert.deepEqual([content.whosHiring[1].initials, content.whosHiring[1].color, content.whosHiring[1].endDate, content.whosHiring[0].initials], ['FR', null, null, 'DV'], 'initials from the employer when none are given');
  assert.deepEqual(content.whosHiring.map((r) => r.level), ['experienced', 'experienced'], 'a role with no kind is a job');
  const early = validateContent(mapSanityContent({ whosHiring: [role({ level: 'internship' }), role({ id: 'x-grad', level: 'graduate' })] }).content, { now: NOW });
  assert.deepEqual([early.errors, early.content.whosHiring.map((r) => r.level)], [[], ['internship', 'graduate']], 'graduate roles and internships keep their kind');
  assert.ok(validateContent({ whosHiring: [role({ level: 'senior' })] }, { now: NOW }).errors.some((e) => /level/.test(e)), 'known kinds only');
  const bad = validateContent({ whosHiring: [role({ url: 'http://careers.example.com/x' }), role({ id: 'x2', role: 'X' }), role({ id: 'x3', endDate: '31/12/2026' })] }, { now: NOW });
  assert.equal(bad.errors.length, 3, 'https link, a real role and a YYYY-MM-DD date');
  assert.equal(mapSanityContent({ whosHiring: [] }).content.whosHiring, undefined, 'nothing published: the home page keeps its demo roles');
  const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const schema = readFileSync(path.join(here, '..', '..', 'studio', 'schemaTypes', 'hiringRole.js'), 'utf8');
  const fieldNames = [...schema.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
  for (const personal of ['email', 'phone', 'contactName', 'firstName', 'lastName', 'personName', 'recruiter']) assert.ok(!fieldNames.includes(personal), `no ${personal} field`);
  assert.ok(schema.includes('readable by anyone') && schema.includes('never copied from job boards or job feeds'), 'editors are told it is public and typed by hand');
  const query = readFileSync(path.join(here, '..', 'src', 'cms', 'queries.js'), 'utf8');
  assert.ok(/hiringRole" && enabled != false && \$\{published\}/.test(query), 'only published, shown roles are pulled');
  assert.ok(readFileSync(path.join(here, '..', '..', 'studio', 'structure.js'), 'utf8').includes("S.listItem().id('whos-hiring').title('Jobs')"), 'listed in the Studio');
});

/* ----------------------------------- Banners ----------------------------------- */

test('the Studio enforces the same banner rules as the backend', async () => {
  const models = await import('../src/contracts/models.js');
  assert.deepEqual(studio.BANNER_LIMITS, CONTENT_LIMITS.banners);
  assert.deepEqual(studio.BANNER_PLACEMENTS.map((p) => p.value), models.BANNER_PLACEMENTS);
  assert.deepEqual(Object.fromEntries(Object.entries(studio.BANNER_TARGETS).map(([k, v]) => [k, v.page])), models.BANNER_TARGETS);
});

test('banners from Sanity: checked, then published by placement with a site page for the button', () => {
  const doc = {
    placement: 'careers', eyebrow: 'Finance Careers', title: 'Your next move in finance', text: 'Roles across private markets.',
    buttonLabel: 'View finance jobs', buttonTarget: 'careers', imageAlt: 'An office', credit: 'Photo: A. Photographer, Unsplash Licence',
    startDate: '2026-12-01', endDate: '2026-12-31', image: { url: 'https://cdn.sanity.io/images/p/d/banner.jpg', mimeType: 'image/jpeg', size: 200000 }
  };
  const base = { sponsors: [], events: [], highlights: [], tiers: [], pages: [], hero: null };
  const mapped = mapSanityContent({ ...base, banners: [doc] });
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  sameKeys(content.banners.careers, DTO_FIELDS.banner, 'careers banner');
  assert.equal(content.banners.careers.buttonHref, 'Jobs.dc.html', 'the Jobs page');
  assert.equal(content.banners.grants, null, 'no grants banner: the built-in card shows');
  assert.ok(mapSanityContent({ ...base, banners: [{ ...doc, image: { ...doc.image, mimeType: 'image/svg+xml' } }] }).errors.some((e) => /PNG, JPG or WebP/.test(e)), 'no SVG photos');
  assert.ok(mapSanityContent({ ...base, banners: [{ ...doc, image: { ...doc.image, size: 3000000 } }] }).errors.some((e) => /limit/.test(e)), 'photo size limit');
  assert.equal(mapSanityContent(base).content.banners, undefined, 'none published: no banners group');
});

test('invalid banners are refused in plain language', () => {
  const good = { placement: 'grants', eyebrow: 'Grants & Funding', title: 'Capital for every stage of your business.' };
  const refused = (b) => validateContent({ banners: [{ ...good, ...b }] }, { now: NOW }).errors;
  assert.deepEqual(refused({}), []);
  assert.ok(refused({ image: 'https://cdn.sanity.io/x.jpg', imageAlt: 'City' }).some((e) => /credit/.test(e)), 'a photo needs its credit and licence');
  assert.ok(refused({ image: 'https://cdn.sanity.io/x.jpg', credit: 'Photo: A, Unsplash' }).some((e) => /imageAlt/.test(e)), 'a photo needs a description');
  assert.ok(refused({ image: 'http://insecure.example/x.jpg', imageAlt: 'x', credit: 'Photo: A' }).some((e) => /image/.test(e)), 'https photos only');
  assert.ok(refused({ buttonLabel: 'Go' }).some((e) => /buttonLabel/.test(e)), 'button text needs a page');
  assert.ok(refused({ buttonLabel: 'Go there', buttonTarget: 'https://evil.example' }).some((e) => /buttonTarget/.test(e)), 'site pages only');
  assert.ok(refused({ startDate: '2026-12-10', endDate: '2026-12-01' }).some((e) => /endDate/.test(e)), 'end after start');
  assert.ok(refused({ placement: 'popup' }).some((e) => /placement/.test(e)), 'known placements only');
  assert.ok(refused({ contactEmail: 'someone@gmail.com' }).some((e) => /contactEmail/.test(e)), 'no extra fields (such as personal details)');
  assert.ok(validateContent({ banners: [good, good] }, { now: NOW }).errors.some((e) => /duplicate placement/.test(e)), 'one banner per placement');
});

test('banner documents hold public content only (privacy)', () => {
  const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const schema = readFileSync(path.join(dir, '..', '..', 'studio', 'schemaTypes', 'banner.js'), 'utf8');
  const fieldNames = [...schema.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
  for (const personal of ['email', 'phone', 'mobile', 'contactName', 'firstName', 'lastName', 'personName', 'whatsapp']) {
    assert.ok(!fieldNames.includes(personal), `no ${personal} field`);
  }
  assert.ok(schema.includes('readable by anyone') && schema.includes('no personal details'), 'editors are told the content is public');
  const query = readFileSync(path.join(dir, '..', 'src', 'cms', 'queries.js'), 'utf8');
  assert.ok(/"banner" && enabled != false && \$\{published\}/.test(query), 'only published, shown banners are pulled');
});

/* -------------------------------- Site settings -------------------------------- */

test('site settings: Studio limits match, mapping and checks', () => {
  assert.deepEqual(studio.SETTINGS_LIMITS, CONTENT_LIMITS.settings);
  const base = { sponsors: [], events: [], highlights: [], tiers: [], pages: [], hero: null };
  const mapped = mapSanityContent({ ...base, settings: { topUaeStoryId: 'st_9ee4ab12', footerTagline: 'Discover. Connect. Grow.' } });
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  sameKeys(content.settings, DTO_FIELDS.siteSettings, 'settings');
  assert.equal(content.settings.topUaeStoryId, 'st_9ee4ab12');
  assert.equal(mapSanityContent({ ...base, settings: { topUaeStoryId: null, footerTagline: null } }).content.settings, undefined, 'nothing set: no settings group');
  const refused = (s) => validateContent({ settings: s }, { now: NOW }).errors;
  assert.ok(refused({ topUaeStoryId: '<script>' }).some((e) => /topUaeStoryId/.test(e)), 'story ids only');
  assert.ok(refused({ footerTagline: 'x'.repeat(61) }).some((e) => /footerTagline/.test(e)), 'tagline length');
  assert.ok(refused({ contactEmail: 'someone@gmail.com' }).some((e) => /contactEmail/.test(e)), 'no extra fields (such as personal details)');
});

test('home page layout from Sanity: headings, order and hidden sections, every section exactly once', async () => {
  const { HOME_SECTIONS } = await import('../src/contracts/models.js');
  assert.deepEqual(studio.HOME_PAGE_LIMITS, CONTENT_LIMITS.homePage);
  // The document a new "Home page layout" starts with, as the query returns it.
  const sections = (change = {}) => studio.HOME_SECTIONS.map((s) => ({ id: s.value, show: true, title: s.title, titleAr: null, intro: s.intro, introAr: null, linkText: s.link, linkTextAr: null, ...change[s.value] }));
  const doc = (over) => ({ topUaeStoryId: null, sections: sections(), ...over });
  const check = (homePage) => {
    const mapped = mapSanityContent({ homePage });
    assert.deepEqual(mapped.errors, []);
    return validateContent(mapped.content, { now: NOW });
  };
  const start = check(doc());
  assert.deepEqual(start.errors, [], 'the starting layout is accepted as it is');
  sameKeys(start.content.homePage, DTO_FIELDS.homePage, 'homePage');
  assert.deepEqual(start.content.homePage.sections.map((s) => s.id), Object.keys(HOME_SECTIONS), 'the built-in order');
  for (const s of start.content.homePage.sections) sameKeys(s, DTO_FIELDS.homeSection, s.id);
  // Renamed, reordered and hidden.
  const changed = check(doc({ sections: sections({ 'top-news': { title: 'Headlines' },  funds: { title: 'Fund Watch', titleAr: 'متابعة الصناديق' }, watch: { show: false }, economy: { intro: 'Not shown' } }).reverse() }));
  assert.deepEqual(changed.errors, []);
  const by = Object.fromEntries(changed.content.homePage.sections.map((s) => [s.id, s]));
  assert.deepEqual(changed.content.homePage.sections.map((s) => s.id), Object.keys(HOME_SECTIONS).reverse(), 'the editor\'s order');
  assert.deepEqual([by['top-news'].title, by.funds.title, by.funds.titleAr, by.funds.intro, by.watch.show, by.events.show], ['Headlines', 'Fund Watch', 'متابعة الصناديق', null, false, true]);
  assert.deepEqual(by.grants.intro, studio.HOME_SECTIONS[0].intro);
  assert.equal(by.economy.intro, null, 'no text where the section has no place for it');
  // Refused in plain language.
  const refused = (list) => check(doc({ sections: list })).errors.join('\n');
  assert.match(refused(sections().slice(1)), /missing grants\. Every section must be listed/);
  assert.match(refused([...sections(), sections()[0]]), /duplicate id/);
  assert.match(refused([...sections(), { ...sections()[0], id: 'careers' }]), /"id"/);
  assert.match(refused(sections({ jobs: { title: 'x'.repeat(61) } })), /"title"/);
  assert.match(refused(sections({ jobs: { title: null } })), /"title"/);
  assert.ok(validateContent({ homePage: { sections: sections(), email: 'a@b.ae' } }, { now: NOW }).errors.some((e) => /email/.test(e)), 'no extra fields');
  assert.equal(validateContent({}, { now: NOW }).content.homePage, null, 'nothing published: the built-in page');
  assert.equal(mapSanityContent({ homePage: null }).content.homePage, undefined);
});

test('the pinned story: chosen in the home page layout, or still in its old place', () => {
  const pin = (homePage, settings) => mapSanityContent({ homePage, settings }).content.settings?.topUaeStoryId;
  assert.equal(pin({ topUaeStoryId: 'st_new', sections: [] }, { topUaeStoryId: 'st_old' }), 'st_new');
  assert.equal(pin({ topUaeStoryId: null, sections: [] }, { topUaeStoryId: 'st_old' }), 'st_old');
  assert.equal(pin(null, { topUaeStoryId: 'st_old' }), 'st_old');
  assert.equal(pin({ topUaeStoryId: 'st_new', sections: [] }, null), 'st_new', 'no site settings needed');
  const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const schema = readFileSync(path.join(here, '..', '..', 'studio', 'schemaTypes', 'homePage.js'), 'utf8');
  assert.ok(schema.includes('weak: true') && schema.includes('no personal details'), 'the pin never blocks a story; public content');
  assert.ok(readFileSync(path.join(here, '..', '..', 'studio', 'schemaTypes', 'siteSettings.js'), 'utf8').includes('hidden: ({value}) => !value'), 'the old field shows only while it holds a story');
});

test('the publish webhook covers everything the site takes from Sanity', async () => {
  const { CONTENT_QUERY, REGISTRY_QUERY } = await import('../src/cms/queries.js');
  const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const guide = readFileSync(path.join(here, '..', '..', 'docs', 'SANITY-CMS-GUIDE.md'), 'utf8');
  const filters = [...guide.matchAll(/_type in \[([^\]]+)\]/g)].map((m) => [...m[1].matchAll(/"([A-Za-z]+)"/g)].map((t) => t[1]));
  assert.equal(filters.length, 2, 'the filter is given in two places');
  assert.deepEqual(filters[0], filters[1], 'and is the same in both');
  // Fixed documents are asked for by id, which equals their type.
  const read = [...(CONTENT_QUERY + REGISTRY_QUERY).matchAll(/\*\[_(?:type|id) == "([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.ok(read.length > 15 && read.includes('hiringRole') && read.includes('homePage'));
  for (const type of read) assert.ok(filters[0].includes(type), `publishing a ${type} must start a publish run: add it to the webhook filter`);
});

test('site settings hold public content only (privacy)', () => {
  const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const schema = readFileSync(path.join(dir, '..', '..', 'studio', 'schemaTypes', 'siteSettings.js'), 'utf8');
  const fieldNames = [...schema.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
  assert.deepEqual(fieldNames.filter((n) => n !== 'siteSettings'), ['topUaeStory', 'footerTagline'], 'only the pin and the tagline');
  assert.ok(schema.includes('weak: true'), 'the pin never blocks archiving or deleting a story');
  const query = readFileSync(path.join(dir, '..', 'src', 'cms', 'queries.js'), 'utf8');
  assert.ok(query.includes('"topUaeStoryId": topUaeStory->storyId, footerTagline'), 'only the story id and the tagline are pulled (no story content)');
});


/* ------------------- Thought Leaders, Videos & Podcasts, Partner page ------------------- */

const contentBase = { sponsors: [], events: [], highlights: [], tiers: [], pages: [], hero: null };
const testDir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));

test('the Studio enforces the same Thought Leaders, media and Partner page limits as the backend', async () => {
  const models = await import('../src/contracts/models.js');
  assert.deepEqual(studio.LEADER_LIMITS, CONTENT_LIMITS.leaders);
  assert.deepEqual(studio.HIRING_LIMITS, CONTENT_LIMITS.hiring);
  assert.deepEqual(studio.HIRING_LEVELS.map((l) => l.value), models.HIRING_LEVELS);
  assert.deepEqual(studio.MEDIA_LIMITS, CONTENT_LIMITS.media);
  assert.deepEqual(studio.MEDIA_KINDS.map((k) => k.value), models.MEDIA_KINDS);
  assert.deepEqual(studio.PARTNER_PAGE_LIMITS, CONTENT_LIMITS.partnerPage);
});

test('Thought Leaders from Sanity: ordered, the first is the Top voice, a photo only with consent', () => {
  const photo = { url: 'https://cdn.sanity.io/images/p/d/dina.jpg', mimeType: 'image/jpeg', size: 90000 };
  const docs = [
    { id: 'rashid-k', name: 'Rashid Khoury', role: 'Private markets analyst', sponsored: true, position: 20 },
    { id: 'dina-k', name: 'Dina Karam', role: 'Real estate funds analyst', url: 'https://www.linkedin.com/in/example', photo, photoAlt: 'Dina Karam on stage', photoConsent: true, position: 10 }
  ];
  const mapped = mapSanityContent({ ...contentBase, thoughtLeaders: docs });
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  for (const p of content.thoughtLeaders) sameKeys(p, DTO_FIELDS.thoughtLeader, p.id);
  assert.deepEqual(content.thoughtLeaders.map((p) => p.id), ['dina-k', 'rashid-k'], 'by order: the first is the Top voice');
  assert.equal(content.thoughtLeaders[0].photo, photo.url);
  assert.equal(content.thoughtLeaders[1].initials, 'RK', 'initials from the name when none are set');
  assert.equal(content.thoughtLeaders[1].sponsored, true);
  // No consent: the pull refuses the photo, so it never reaches the site.
  const noConsent = mapSanityContent({ ...contentBase, thoughtLeaders: [{ ...docs[1], photoConsent: false }] });
  assert.ok(noConsent.errors.some((e) => /agreed to be listed/.test(e)), 'consent is required for a photo');
  assert.ok(mapSanityContent({ ...contentBase, thoughtLeaders: [{ ...docs[1], photo: { ...photo, mimeType: 'image/svg+xml' } }] }).errors.some((e) => /PNG, JPG or WebP/.test(e)), 'no SVG photos');
  assert.ok(mapSanityContent({ ...contentBase, thoughtLeaders: [{ ...docs[1], photo: { ...photo, size: 900000 } }] }).errors.some((e) => /500 KB/.test(e)), 'photo size limit');
  assert.equal(mapSanityContent(contentBase).content.thoughtLeaders, undefined, 'none published: no group, the site keeps its built-in box');
  const refused = (p) => validateContent({ thoughtLeaders: [{ id: 'a-person', name: 'A Person', role: 'Analyst', ...p }] }, { now: NOW }).errors;
  assert.deepEqual(refused({}), []);
  assert.ok(refused({ url: 'http://insecure.example' }).some((e) => /url/.test(e)), 'https links only');
  assert.ok(refused({ email: 'someone@gmail.com' }).some((e) => /email/.test(e)), 'no extra fields (such as personal details)');
  const many = Array.from({ length: 16 }, (_, i) => ({ id: `p-${i}`, name: `Person ${i}`, role: 'Analyst' }));
  assert.ok(validateContent({ thoughtLeaders: many }, { now: NOW }).errors.some((e) => /room for 15/.test(e)), 'at most 15');
});

test('Videos & Podcasts from Sanity: newest first, https links out, "coming soon" without a link', () => {
  const docs = [
    { id: 'ep-20', kind: 'podcast', series: 'The Funds.ae Podcast', title: 'Episode 20 · Private credit in 2027', date: '2026-12-10', duration: '41 min', summary: 'Who is lending and on what terms.', topics: ['Bank retreat', 'Pricing risk'], url: 'https://open.spotify.com/episode/abc', thumb: 5 },
    { id: 'ceo-talk', kind: 'interview', series: 'CEO Conversations', title: 'Building a platform from DIFC', date: '2026-12-12', duration: '27:45', label: 'CEO', sponsored: true, pillar: 'real-estate', thumb: 2 },
    { id: 'keynote', kind: 'event', series: 'On Stage', title: 'The next decade of Gulf capital', date: '2026-12-01', duration: '28:30' }
  ];
  const mapped = mapSanityContent({ ...contentBase, media: docs });
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  for (const m of content.media) sameKeys(m, DTO_FIELDS.mediaItem, m.id);
  assert.deepEqual(content.media.map((m) => m.id), ['ceo-talk', 'ep-20', 'keynote'], 'newest first');
  assert.equal(content.media[2].url, null, 'no link: coming soon');
  assert.equal(content.media[2].thumb, 1, 'default card colour');
  assert.deepEqual(content.media[2].topics, []);
  assert.equal(mapSanityContent(contentBase).content.media, undefined, 'none published: no group');
  // An optional picture for Top Videos: checked for type and size, else null.
  assert.equal(content.media[0].image, null, 'no picture: null');
  const pictured = (image) => mapSanityContent({ ...contentBase, media: [{ ...docs[0], image }] });
  const cdn = 'https://cdn.sanity.io/images/p/d/a-1200x675.webp';
  assert.equal(validateContent(pictured({ url: cdn, mimeType: 'image/webp', size: 90000 }).content, { now: NOW }).content.media[0].image, cdn);
  assert.ok(pictured({ url: cdn, mimeType: 'image/gif', size: 90000 }).errors.some((e) => /PNG, JPG or WebP/.test(e)), 'picture types');
  assert.ok(pictured({ url: cdn, mimeType: 'image/webp', size: 900000 }).errors.some((e) => /500 KB/.test(e)), 'picture size');
  const refused = (m) => validateContent({ media: [{ ...docs[0], ...m }] }, { now: NOW }).errors;
  assert.deepEqual(refused({}), []);
  assert.ok(refused({ url: 'http://insecure.example/x' }).some((e) => /url/.test(e)), 'https links only');
  assert.ok(refused({ url: 'javascript:alert(1)' }).some((e) => /url/.test(e)), 'no script links');
  assert.ok(refused({ kind: 'livestream' }).some((e) => /kind/.test(e)), 'known kinds only');
  assert.ok(refused({ thumb: 9 }).some((e) => /thumb/.test(e)), 'seven card colours');
  assert.ok(refused({ topics: Array(9).fill('A topic line') }).some((e) => /topics/.test(e)), 'at most eight topics');
  assert.ok(refused({ embed: '<iframe>' }).some((e) => /embed/.test(e)), 'no embeds or other extra fields');
});

test('Partner with us copy from Sanity: checked, a role mailbox, the highlight inside the headline', () => {
  const doc = {
    headline: 'Put your firm in front of the region\'s capital, every day.', highlight: 'region\'s capital',
    readers: ['GPs and fund managers', 'Family offices'], benefits: ['Reach the decision-makers'],
    enquiriesEmail: 'partners@funds.ae', officeName: 'Funds.ae Media Ltd', officeAddress: 'DIFC, Dubai, UAE', subjects: ['Partnerships', 'General Enquiry']
  };
  const mapped = mapSanityContent({ ...contentBase, partnerPage: doc });
  assert.deepEqual(mapped.errors, []);
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  sameKeys(content.partnerPage, DTO_FIELDS.partnerPage, 'partnerPage');
  assert.equal(mapSanityContent(contentBase).content.partnerPage, undefined, 'nothing published: built-in copy');
  const refused = (p) => validateContent({ partnerPage: { ...doc, ...p } }, { now: NOW }).errors;
  assert.ok(refused({ highlight: 'not in it' }).some((e) => /highlight/.test(e)), 'the highlight is part of the headline');
  assert.ok(refused({ enquiriesEmail: 'not an email' }).some((e) => /enquiriesEmail/.test(e)), 'a real address');
  assert.ok(refused({ subjects: [] }).some((e) => /subjects/.test(e)), 'at least one subject');
  assert.ok(refused({ subjects: Array.from({ length: 7 }, (_, i) => `Subject ${i}`) }).some((e) => /subjects/.test(e)), 'at most six subjects');
  assert.ok(refused({ subjects: ['Partnerships', 'Partnerships'] }).some((e) => /subjects/.test(e)), 'each subject once');
  assert.ok(refused({ phone: '+971 50 000 0000' }).some((e) => /phone/.test(e)), 'no extra fields (such as personal details)');
});

test('the seed holds today\'s Partner with us copy, and it passes the backend checks', async () => {
  const { buildSeed } = await import('../scripts/cms-seed.mjs');
  const seeded = buildSeed().find((d) => d._id === 'partnerPage');
  assert.equal(seeded._type, 'partnerPage');
  const { _id, _type, ...doc } = seeded;
  const { errors, content } = validateContent(mapSanityContent({ ...contentBase, partnerPage: doc }).content, { now: NOW });
  assert.deepEqual(errors, []);
  assert.deepEqual(content.partnerPage.subjects, ['Partnerships', 'General Enquiry'], 'the Subject menu as today');
  assert.equal(content.partnerPage.highlight, 'region\'s capital');
  assert.equal(content.partnerPage.readers.length, 8);
});

test('Thought Leaders, media and Partner page documents: public content, published only, consent before photos', () => {
  const read = (...p) => readFileSync(path.join(testDir, '..', ...p), 'utf8');
  for (const file of ['thoughtLeader.js', 'mediaItem.js', 'partnerPage.js']) {
    const schema = read('..', 'studio', 'schemaTypes', file);
    const fieldNames = [...schema.matchAll(/name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
    for (const personal of ['email', 'phone', 'mobile', 'contactName', 'firstName', 'lastName', 'whatsapp']) assert.ok(!fieldNames.includes(personal), `${file}: no ${personal} field`);
    assert.ok(/readable by anyone/.test(schema), `${file}: editors are told the content is public`);
  }
  assert.ok(read('..', 'studio', 'schemaTypes', 'thoughtLeader.js').includes("context.document?.photoConsent !== true"), 'the Studio refuses a photo without consent');
  assert.ok(read('..', 'studio', 'schemaTypes', 'partnerPage.js').includes('never a personal address'), 'a role mailbox');
  const query = read('src', 'cms', 'queries.js');
  assert.ok(/"thoughtLeader" && enabled != false && \$\{published\}/.test(query) && /"mediaItem" && enabled != false && \$\{published\}/.test(query) && query.includes('*[_id == "partnerPage"][0]'), 'only published, shown documents are pulled');
});

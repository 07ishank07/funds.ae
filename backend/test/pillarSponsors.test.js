// Pillar sponsorship and pillar labels: one Pillar partner per pillar, an optional pillar on Sponsored Posts, Videos
// and Podcasts and Events, carried from Sanity to the API and shown on the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..', '..');
const { validateSponsors } = await import('../src/pipeline/sponsors.js');
const { validateEvents } = await import('../src/pipeline/events.js');
const { toSponsorsConfig, toEventsList } = await import('../src/cms/mapping.js');
const { CONTENT_QUERY } = await import('../src/cms/queries.js');

const partner = (id, pillar, extra = {}) => ({ id, title: `Partner ${id}`, url: 'https://partner.example', ...(pillar ? { pillar } : {}), ...extra });

test('Pillar partners: a pillar is required, must be known, and each pillar has one partner', () => {
  const ok = validateSponsors({ pillarPartners: [partner('a', 'real-estate'), partner('b', 'funds')] });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.slots.pillarPartners.map((p) => [p.id, p.pillar, p.sponsored]), [['a', 'real-estate', true], ['b', 'funds', true]]);
  assert.ok(validateSponsors({ pillarPartners: [partner('a')] }).errors.some((e) => e.includes('"pillar" is required')));
  assert.ok(validateSponsors({ pillarPartners: [partner('a', 'crypto')] }).errors.some((e) => e.includes('"pillar" must be one of')));
  assert.ok(validateSponsors({ pillarPartners: [partner('a', 'wealth'), partner('b', 'wealth')] }).errors.some((e) => e.includes('already has a partner')));
});

test('Sponsored Posts and Videos take an optional pillar; other slots refuse it', () => {
  const r = validateSponsors({
    sponsoredPosts: [{ id: 'p1', title: 'Post', pillar: 'funds' }, { id: 'p2', title: 'Post two' }],
    sponsoredMedia: [{ id: 'm1', title: 'Video', pillar: 'markets' }]
  });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.slots.sponsoredPosts.map((p) => p.pillar), ['funds', null]);
  assert.equal(r.slots.sponsoredMedia[0].pillar, 'markets');
  assert.equal(r.slots.platinum.length, 0);
  assert.ok(validateSponsors({ platinum: [{ id: 'x', title: 'Spot', pillar: 'funds' }] }).errors.some((e) => e.includes('"pillar" is not used in this slot')));
  assert.ok(validateSponsors({ sponsoredPosts: [{ id: 'p', title: 'Post', pillar: 'nope' }] }).errors.some((e) => e.includes('"pillar" must be one of')));
});

test('Events take an optional pillar from the list', () => {
  const now = new Date('2026-11-01T00:00:00Z');
  const base = { id: 'ev', title: 'Wealth forum', eventType: 'Forum', startDate: '2026-12-01', city: 'Dubai' };
  assert.equal(validateEvents([{ ...base, pillar: 'wealth' }], { now, demo: false }).errors.length, 0);
  assert.equal(validateEvents([base], { now, demo: false }).errors.length, 0);
  assert.ok(validateEvents([{ ...base, pillar: 'crypto' }], { now, demo: false }).errors.length > 0);
});

test('Sanity mapping and query carry the pillar', () => {
  const { config, errors } = toSponsorsConfig([
    { id: 'rp', slot: 'pillarPartners', title: 'Partner', pillar: 'real-estate' },
    { id: 'sp', slot: 'sponsoredPosts', title: 'Post', pillar: 'funds' },
    { id: 'pl', slot: 'platinum', title: 'Spot', pillar: 'funds' }
  ]);
  assert.deepEqual(errors, []);
  assert.equal(config.pillarPartners[0].pillar, 'real-estate');
  assert.equal(config.sponsoredPosts[0].pillar, 'funds');
  assert.equal(config.platinum[0].pillar, undefined, 'slots without pillars drop it');
  assert.equal(toEventsList([{ id: 'e', title: 'T', eventType: 'Forum', startDate: '2026-12-01', city: 'Dubai', pillar: 'markets' }])[0].pillar, 'markets');
  assert.ok(/resourceType, pillar,/.test(CONTENT_QUERY) && /organiser, featured, pillar/.test(CONTENT_QUERY));
});

test('the site shows the partner line of every pillar on All News and labels sponsored items and events', () => {
  const page = (f) => readFileSync(path.join(repo, 'frontend_demo', f), 'utf8');
  const lines = ['real-estate', 'funds', 'wealth', 'private-capital'].map((id) => ['News.dc.html', id]);
  for (const [file, id] of lines) {
    assert.ok(page(file).includes(`<p class="fx-pillar-partner" data-fundsae-slot="pillar-partner" data-pillar="${id}"><span>Pillar partner</span> <a href="PartnerWithUs.dc.html#elite-partner">`), `${file}: ${id} partner line`);
  }
  // Markets and Business Funding invite nobody: an empty, hidden line that a sold partner fills.
  for (const id of ['markets', 'business-funding']) assert.ok(page('News.dc.html').includes(`<p class="fx-pillar-partner" data-fundsae-slot="pillar-partner" data-pillar="${id}" hidden></p>`), `${id}: no invitation`);
  assert.ok(!/Become the (Markets and Economy|Business Funding and Finance) news partner/.test(page('News.dc.html')), 'their invitations are gone');
  const js = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  assert.ok(js.includes('line.hidden = false;'), 'a sold partner shows its line');
  const partnerCode = js.slice(js.indexOf("slots('pillar-partner')"), js.indexOf("slots('sponsor-companies')"));
  assert.ok(partnerCode.includes("item.pillar === line.getAttribute('data-pillar')") && partnerCode.includes('sponsorLink(a, partner);') && !partnerCode.includes('innerHTML'), 'partner from the sponsor data, sponsored link, textContent only');
  assert.ok(js.includes("'sponsor-companies', 'pillar-partner', 'grants-sponsor'];"), 'pillar pages load the sponsor data');
  assert.ok(js.includes('pillarTag(li, a, item.pillar);') && js.includes('pillarTag(li, name || type, ev.pillar);'), 'labels on posts and events');
  const partnerPage = page('PartnerWithUs.dc.html');
  assert.ok(partnerPage.includes('<strong>Pillar partnership</strong><span class="detail">Your logo as the partner of one news pillar (Real Estate, the flagship, is priced highest)</span>'), 'Elite Partner offers it');
  const content = JSON.parse(readFileSync(path.join(repo, 'backend', 'config', 'content.json'), 'utf8'));
  assert.ok(content.advertiseTiers.find((t) => t.id === 'exclusive').features.some((f) => f.startsWith('Pillar partnership: ')));
  const events = JSON.parse(readFileSync(path.join(repo, 'api', 'v1', 'events.json'), 'utf8'));
  assert.ok(events.items.some((e) => e.pillar === 'wealth'), 'demo events carry pillars');
});

test('Sponsored Posts: the sponsor name (label) is kept, up to 40 characters, and drawn above the headline', () => {
  const r = validateSponsors({ sponsoredPosts: [{ id: 'p1', label: 'Zoho', title: 'App Spotlight', blurb: 'Two-way SMS in your CRM.' }, { id: 'p2', title: 'No name' }] });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.slots.sponsoredPosts.map((p) => p.label), ['Zoho', null]);
  assert.ok(validateSponsors({ sponsoredPosts: [{ id: 'p', label: 'x'.repeat(41), title: 'Post' }] }).errors.length > 0, 'a name over 40 characters is refused');
  const home = readFileSync(path.join(repo, 'frontend_demo', 'this.html'), 'utf8');
  const js = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const fill = js.slice(js.indexOf("slots('sponsor-posts')"), js.indexOf("slots('pillar-partner')"));
  assert.ok(home.includes('<li class="fx-sp"><p class="fx-sp-sponsor">') && home.includes('<span class="fx-sp-logo" aria-hidden="true">') &&
    home.includes('<a class="fx-sp-title" href="#">') && home.includes('<span class="fx-sp-blurb"> \u2014 '), 'each post: sponsor name, logo, headline, " — message"');
  const css = readFileSync(path.join(repo, 'frontend_demo', 'home.css'), 'utf8');
  assert.ok(!/\.hm-sp-list[^{]*\{ display: none/.test(css) && !home.includes('data-hm-sp-more') &&
    js.includes('var SPONSORED_POSTS_SHOWN = 8;') && fill.includes("pick('sponsoredPosts').slice(0, SPONSORED_POSTS_SHOWN)"), 'all posts show, up to eight, with no See all button');
  assert.ok(fill.includes("sponsor.textContent = item.label ? item.label + ':' : '';") && fill.includes('sponsor.hidden = !item.label;') &&
    fill.includes("blurb.hidden = !item.blurb;") && fill.includes('sponsorLink(a, item);') && !/innerHTML/.test(fill), 'filled with textContent, sponsored links, empty parts hidden');
});

test('Spotlight: sponsored cards with the sponsor name (label), a large headline and "Sponsored", like a sponsored post card', () => {
  const r = validateSponsors({ platinum: [{ id: 's1', label: 'Malaysia Airlines', title: 'Book now, pay later' }, { id: 's2', title: 'No name' }] });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.slots.platinum.map((p) => p.label), ['Malaysia Airlines', null]);
  assert.ok(validateSponsors({ platinum: [{ id: 'p', label: 'x'.repeat(41), title: 'Spot' }] }).errors.length > 0, 'a name over 40 characters is refused');
  assert.ok(validateSponsors({ platinum: [{ id: 'p', title: 'x'.repeat(61) }] }).errors.length > 0, 'a headline over 60 characters is refused');
  const home = readFileSync(path.join(repo, 'frontend_demo', 'this.html'), 'utf8');
  const cards = [...home.matchAll(/<a href="#" class="fx-platinum-tile" aria-label="Sponsored: [^"]+"><span class="fx-platinum-img" aria-hidden="true" data-partner="[a-z-]+" style="[^"]+"><\/span><span class="fx-platinum-body"><span class="fx-platinum-sponsor">[^<]+<\/span><span class="fx-platinum-name">[^<]+<\/span><span class="fx-platinum-tag">Sponsored<\/span><\/span><\/a>/g)];
  assert.equal(cards.length, 5, 'five cards: picture, then sponsor name, headline and "Sponsored"');
  const css = readFileSync(path.join(repo, 'frontend_demo', 'home.css'), 'utf8');
  assert.ok(css.includes('.fx-platinum-tile { display: flex; flex-direction: column; overflow: hidden; border-radius: 4px; background: #0B2540;') &&
    css.includes('.fx-platinum-list { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));'), 'dark panels, five across under the news');
  const js = readFileSync(path.join(repo, 'js', 'fundsae-connector.js'), 'utf8');
  const fill = js.slice(js.indexOf("slots('sponsor-platinum')"), js.indexOf("slots('sponsor-posts')"));
  assert.ok(fill.includes("sponsor.textContent = item.label || '';") && fill.includes('sponsor.hidden = !item.label;') &&
    fill.includes('name.textContent = item.title;') && fill.includes('sponsorLink(a, item);') && !/innerHTML/.test(fill), 'filled with textContent; no name, no name line');
});

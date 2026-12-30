// Sponsor spots on Find Funding (GrantsFunding.dc.html): the five areas, their rules, the path from Sanity to
// the API, and the page: always labelled, never counted as programmes, hidden in live mode without a sponsor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8').replace(/\r\n/g, '\n');
const { SLOT_RULES, validateSponsors } = await import('../src/pipeline/sponsors.js');
const { toSponsorsConfig } = await import('../src/cms/mapping.js');
const { CONTENT_QUERY } = await import('../src/cms/queries.js');
const { FUNDING_TYPE_IDS, SPONSOR_SLOTS } = await import('../src/contracts/models.js');
const studio = await import('../../studio/schemaTypes/rules.js');
const campaigns = await import('../../studio/schemaTypes/campaignRules.js');

const AREAS = ['grantsSponsor', 'fundingTopicSponsors', 'fundingListings', 'fundingAdvisers', 'fundsUpdateSponsor'];
const firm = (id, extra = {}) => ({ id, title: `Firm ${id}`, url: 'https://firm.example', ...extra });
const refused = (config, words) => assert.ok(validateSponsors(config).errors.some((e) => e.includes(words)), words);

test('the five areas are paid, have fixed room and need their main words', () => {
  assert.deepEqual(AREAS.map((a) => [a, SLOT_RULES[a].maxItems, SLOT_RULES[a].sponsored]),
    [['grantsSponsor', 1, true], ['fundingTopicSponsors', 12, true], ['fundingListings', 2, true], ['fundingAdvisers', 3, true], ['fundsUpdateSponsor', 1, true]]);
  assert.ok(AREAS.every((a) => SPONSOR_SLOTS.includes(a)));
  assert.equal(SLOT_RULES.fundingTopicSponsors.maxItems, FUNDING_TYPE_IDS.length, 'one for each type of funding');
  refused({ grantsSponsor: [firm('a'), firm('b')] }, 'has room for 1');
  refused({ fundingListings: [firm('a')] }, '"blurb" is required');
  refused({ fundingAdvisers: [firm('a', { blurb: 'x'.repeat(81) })] }, 'the limit is 80');
  for (const url of ['http://firm.example', 'javascript:alert(1)']) refused({ fundsUpdateSponsor: [firm('a', { url })] }, 'link must start with https://');
});

test('a topic sponsor needs a known type of funding, one firm for each; a listing may have one; other areas refuse it', () => {
  const ok = validateSponsors({
    fundingTopicSponsors: [firm('a', { topic: 'sme-loans' }), firm('b', { topic: 'export' })],
    fundingListings: [firm('c', { blurb: 'Loans.', topic: 'green' }), firm('d', { blurb: 'Loans.' })]
  });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.slots.fundingTopicSponsors.map((s) => [s.topic, s.sponsored]), [['sme-loans', true], ['export', true]]);
  assert.deepEqual(ok.slots.fundingListings.map((s) => s.topic), ['green', null]);
  refused({ fundingTopicSponsors: [firm('a')] }, '"topic" is required');
  refused({ fundingTopicSponsors: [firm('a', { topic: 'crypto' })] }, '"topic" must be one of');
  refused({ fundingTopicSponsors: [firm('a', { topic: 'rd' }), firm('b', { topic: 'rd' })] }, 'already has a sponsor');
  refused({ grantsSponsor: [firm('a', { topic: 'rd' })] }, '"topic" is not used in this slot');
});

test('Sanity carries the topic, and the Studio stops a second sponsor for a type', () => {
  const { config, errors } = toSponsorsConfig([
    { id: 't', slot: 'fundingTopicSponsors', title: 'Firm', topic: 'islamic' },
    { id: 'p', slot: 'grantsSponsor', title: 'Bank', topic: 'islamic' }
  ]);
  assert.deepEqual(errors, []);
  assert.equal(config.fundingTopicSponsors[0].topic, 'islamic');
  assert.equal(config.grantsSponsor[0].topic, undefined, 'areas without a topic drop it');
  assert.ok(CONTENT_QUERY.includes('resourceType, pillar, topic,'));
  assert.deepEqual(studio.FUNDING_TYPES.map((t) => t.value), FUNDING_TYPE_IDS);
  assert.ok(read('studio', 'schemaTypes', 'sponsorItem.js').includes('roomProblem(doc, await sameSlot(doc, context))'), 'a clash is blocked (campaigns.test.js has the rules)');
  for (const a of AREAS) assert.ok(campaigns.BOOKABLE_SLOTS.includes(a), `${a} can be booked (Places and availability)`);
});

test('the page: every spot is labelled, examples are marked (demo), and sponsors are never counted as programmes', () => {
  const page = read('frontend_demo', 'GrantsFunding.dc.html');
  const names = [...page.matchAll(/Example [A-Z][A-Za-z ]+/g)].map((m) => page.slice(m.index, m.index + m[0].length + 6));
  assert.ok(names.filter((n) => !n.startsWith('Example sponsor')).length >= 9 && names.every((n) => n.includes('(demo)')), names.join(' | '));
  for (const [slot, label] of [['grants-sponsor', 'Grants &amp; Funding sponsor'], ['funding-topic-sponsors', 'Sponsored by'], ['funding-advisers', '>Sponsored<'], ['funds-update-sponsor', 'Funds Update sponsor']]) {
    const at = page.indexOf(`data-fundsae-slot="${slot}"`);
    assert.ok(at > 0 && page.slice(at, at + 700).includes(label), `${slot} is labelled`);
  }
  const listings = page.match(/<article class="gf-card gf-sponsored"[\s\S]*?<\/article>/g);
  assert.ok(listings.length === 2 && listings.every((l) => l.includes('data-gf-sponsored') && l.includes('<span class="gf-sp-tag">Sponsored</span>')));
  assert.ok(page.includes("querySelectorAll('.gf-card:not([data-gf-sponsored])')"), 'the count reads programmes only');
  assert.ok(page.includes('Showing 15 of 15 opportunities') && (page.match(/<article class="gf-card/g) || []).length === 17);
});

test('the script: text only, paid links, and no examples in live mode', () => {
  const js = read('js', 'fundsae-connector.js');
  const code = js.slice(js.indexOf('var LISTING_AFTER'), js.indexOf('function renderGrants('));
  assert.ok(code.includes('textContent') && !/innerHTML/.test(code) && !/\.href\s*=/.test(code), 'text only; links go through sponsorLink');
  assert.equal((code.match(/sponsorLink\(/g) || []).length, 3);
  assert.ok(js.includes("if (state.mode === 'live') { renderFundingSponsors(function () { return []; }); renderAdverts(function () { return []; }); }"), 'live mode clears the examples first');
  const i18n = read('i18n.js');
  for (const s of ['Sponsored', 'Sponsored by', 'Grants & Funding sponsor', 'Funds Update sponsor', 'Get help with your application', 'Visit website', 'Contact']) assert.ok(i18n.includes(`'${s}': '`), `Arabic: ${s}`);
});

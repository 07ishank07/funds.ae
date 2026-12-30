// Sponsor campaigns: what their dates mean, which bookings clash, what the website is given, and that nothing private leaves
// Sanity. The rules are studio/schemaTypes/campaignRules.js; the publishing side is src/cms/ and src/pipeline/sponsors.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as rules from '../../studio/schemaTypes/campaignRules.js';
import { SPONSOR_SLOTS } from '../../studio/schemaTypes/rules.js';
import { newId, withMoreOptions } from '../../studio/schemaTypes/simple.js';
import { failureReasons, publishState } from '../../studio/components/publishStatus.js';
import { CONTENT_QUERY } from '../src/cms/queries.js';
import { mapSanityContent, toSponsorsConfig } from '../src/cms/mapping.js';
import { uaeToday } from '../src/cms/pull.js';
import { validateSponsors } from '../src/pipeline/sponsors.js';
import { validateContent } from '../src/pipeline/content.js';
import { DTO_FIELDS, HOME_COUNTS, HOME_SECTIONS, PAGE_BANNER_PLACEMENTS } from '../src/contracts/models.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8');
const TODAY = '2027-01-15';
const booked = (id, startDate, endDate, more = {}) => ({ _id: id, title: `Firm ${id}`, slot: 'grantsSponsor', sponsor: true, startDate, endDate, ...more });

test('a campaign is scheduled, live, ending soon or ended by its dates, both days included', () => {
  const at = (startDate, endDate, more) => rules.campaignStatus(booked('a', startDate, endDate, more), TODAY);
  assert.equal(at('2027-01-16', '2027-03-31').id, 'scheduled');
  assert.equal(at('2027-01-15', '2027-03-31').id, 'live', 'live on its first day');
  assert.equal(at('2027-01-01', '2027-02-15').id, 'live', '31 days left');
  assert.deepEqual([at('2027-01-01', '2027-02-14').id, at('2027-01-01', '2027-02-14').label], ['ending', 'Ends in 30 days']);
  assert.deepEqual([at('2027-01-01', '2027-01-22').tone, at('2027-01-01', '2027-01-23').tone], ['critical', 'caution'], 'the last seven days stand out');
  assert.equal(at('2027-01-01', TODAY).label, 'Last day today');
  assert.equal(at('2027-01-01', '2027-01-14').id, 'ended');
  assert.equal(at(undefined, undefined).label, 'Live, no end date');
  assert.equal(at('2027-01-01', '2027-03-31', { enabled: false }).id, 'off');
  assert.equal(at(undefined, undefined, { sponsor: undefined }).id, 'example', 'no sponsor linked');
  assert.equal(at(undefined, undefined, { slot: 'platinum' }).id, 'retired');
});

test('the day changes at midnight in the UAE, in the Studio and when publishing', () => {
  for (const day of [uaeToday, rules.uaeToday]) {
    assert.equal(day(new Date('2027-01-31T19:59:59Z')), '2027-01-31');
    assert.equal(day(new Date('2027-01-31T20:00:00Z')), '2027-02-01');
  }
});

test('an exclusive place takes one campaign at a time; the message names the other one and its dates', () => {
  const others = [booked('a', '2027-01-01', '2027-03-31')];
  const problem = (doc) => rules.roomProblem(doc, others);
  assert.equal(problem(booked('b', '2027-04-01', '2027-06-30')), null, 'the day after is free');
  assert.match(problem(booked('b', '2027-03-31', '2027-06-30')), /already booked on those dates: Firm a \(1 Jan 2027 to 31 Mar 2027\)\. It is free again from 1 Apr 2027\./, 'the same day clashes');
  assert.match(problem(booked('b', undefined, undefined)), /already booked/, 'no dates means always');
  assert.match(problem(booked('b', '2026-01-01', '2028-01-01')), /already booked/, 'around it');
  assert.equal(problem(booked('b', '2026-10-01', '2026-12-31')), null, 'before it');
  assert.equal(problem(booked('a', '2027-02-01', '2027-05-01')), null, 'never clashes with itself');
  assert.equal(problem({ ...booked('a', '2027-02-01', '2027-05-01'), _id: 'drafts.a' }), null, 'nor with its own published copy');
  assert.match(rules.roomProblem(booked('b', '2027-02-01'), [booked('a', '2027-01-01')]), /Give the other one an end date first/);
  assert.equal(rules.roomProblem(booked('b'), [booked('a', undefined, undefined, { enabled: false })]), null, 'switched off leaves its place');
  assert.equal(rules.roomProblem(booked('b'), [booked('a', undefined, undefined, { sponsor: false })]), null, 'an example gives way');
});

test('topics and news pillars have one sponsor each; shared places count the busiest day', () => {
  const topic = (id, value, from, to) => booked(id, from, to, { slot: 'fundingTopicSponsors', topic: value });
  assert.equal(rules.roomProblem(topic('b', 'rd'), [topic('a', 'green')]), null);
  assert.match(rules.roomProblem(topic('b', 'rd'), [topic('a', 'rd')]), /already booked/);
  const partner = (id, pillar) => booked(id, undefined, undefined, { slot: 'pillarPartners', pillar });
  assert.match(rules.roomProblem(partner('b', 'funds'), [partner('a', 'funds')]), /already booked/);
  // Three places for application help: two that never overlap leave room beside a third.
  const help = (id, from, to) => booked(id, from, to, { slot: 'fundingAdvisers' });
  const three = [help('a', '2027-01-01', '2027-01-31'), help('b', '2027-02-01', '2027-02-28'), help('c')];
  assert.equal(rules.checkRoom(help('d', '2027-01-01', '2027-02-28'), three).taken, 2);
  assert.equal(rules.roomProblem(help('d', '2027-01-01', '2027-02-28'), three), null);
  assert.match(rules.roomProblem(help('e', '2027-02-10', '2027-02-20'), [...three, help('d', '2027-01-01', '2027-02-28')]), /All 3 places are already booked/);
});

test('places and availability: retired places are never offered, a full one says when it frees up', () => {
  assert.deepEqual([...rules.BOOKABLE_SLOTS, ...rules.RETIRED_SLOTS].sort(), Object.keys(SPONSOR_SLOTS).sort());
  for (const slot of rules.BOOKABLE_SLOTS) assert.ok(!/not shown/i.test(SPONSOR_SLOTS[slot].label + SPONSOR_SLOTS[slot].where), slot);
  for (const slot of rules.RETIRED_SLOTS) assert.match(SPONSOR_SLOTS[slot].where, /Not shown/, slot);
  const use = rules.placeUse('grantsSponsor', [booked('a', '2027-01-01', '2027-03-31'), booked('b', '2027-04-01'), booked('c', undefined, undefined, { sponsor: false })], TODAY);
  assert.deepEqual(use, { room: 1, taken: 1, free: 0, examples: 1, upcoming: 1, freeFrom: '2027-04-01' });
});

test('Renew: the next period, as long as the last, never in the past; End now keeps the record', () => {
  const next = (startDate, endDate) => rules.renewedDates({ startDate, endDate }, TODAY);
  assert.deepEqual(next('2027-01-01', '2027-03-31'), { startDate: '2027-04-01', endDate: '2027-06-30' }, 'three whole months');
  assert.deepEqual(next('2027-01-01', '2027-01-31'), { startDate: '2027-02-01', endDate: '2027-02-28' }, 'a month stays a month');
  assert.deepEqual(next('2027-01-10', '2027-01-19'), { startDate: '2027-01-20', endDate: '2027-01-29' }, 'ten days');
  assert.deepEqual(next('2026-10-01', '2026-10-31'), { startDate: TODAY, endDate: '2027-02-14' }, 'ended long ago: from today');
  assert.deepEqual(next(undefined, '2027-01-31'), { startDate: '2027-02-01' });
  assert.deepEqual(rules.endedNow({ startDate: '2027-01-01' }, TODAY), { endDate: '2027-01-14' });
  assert.deepEqual(rules.endedNow({}, TODAY), { endDate: '2027-01-14' });
  assert.deepEqual(rules.endedNow({ startDate: TODAY }, TODAY), { enabled: false }, 'an end before the start is never written');
  assert.deepEqual(rules.endedNow({ startDate: '2027-02-01' }, TODAY), { enabled: false });
});

test('only what a campaign shows leaves the private sponsor record', () => {
  const asked = [...CONTENT_QUERY.matchAll(/sponsor->([a-zA-Z]+)/g)].map((m) => m[1]);
  assert.deepEqual(asked.sort(), ['logo', 'website']);
  assert.ok(!/_type == "sponsor"/.test(CONTENT_QUERY), 'sponsor records are never listed');
  const schema = read('studio', 'schemaTypes', 'sponsor.js');
  const fields = [...schema.matchAll(/defineField\(\{\s*name: '([a-zA-Z]+)'/g)].map((m) => m[1]);
  const hidden = fields.filter((f) => !['logo', 'website'].includes(f));
  assert.ok(['name', 'contact', 'email', 'phone', 'agreements', 'price', 'payment', 'notes'].every((f) => hidden.includes(f)));
  for (const f of ['contact', 'email', 'phone', 'agreements', 'price', 'payment', 'notes']) assert.ok(!DTO_FIELDS.sponsorItem.includes(f), f);
  // A record can only be saved under a private id, and only "Add a sponsor" makes one.
  assert.ok(schema.includes("rule.custom((doc) =>\n      !doc || new RegExp(`^(drafts\\\\.)?${SPONSOR_ID_PATH}\\\\.`).test(doc._id) ? true"), 'refused under a public id');
  assert.ok(read('studio', 'structure.js').includes("type: 'sponsor', path: SPONSOR_ID_PATH") && /NO_CREATE_TYPES = new Set\([^)]*'sponsor'/.test(read('studio', 'sanity.config.js')));
  // Whatever Sanity answers, nothing beyond the known fields reaches the config or the API.
  const leaky = { id: 'x', slot: 'grantsSponsor', title: 'Firm', booked: true, contact: 'Someone', price: 5000, notes: 'secret', sponsorUrl: 'https://firm.example/', endDate: '2027-03-31' };
  const { config, errors } = toSponsorsConfig([leaky]);
  assert.deepEqual(errors, []);
  assert.deepEqual(config.grantsSponsor, [{ id: 'x', enabled: true, url: 'https://firm.example/', endDate: '2027-03-31', title: 'Firm' }]);
  const { slots } = validateSponsors(config);
  assert.deepEqual(Object.keys(slots.grantsSponsor[0]).sort(), [...DTO_FIELDS.sponsorItem].sort());
  assert.deepEqual([slots.grantsSponsor[0].endDate, slots.grantsSponsor[0].sponsored], ['2027-03-31', true]);
  assert.match(validateSponsors({ grantsSponsor: [{ id: 'x', title: 'Firm', price: 5 }] }).errors[0], /"price" is not used/);
  assert.match(validateSponsors({ grantsSponsor: [{ id: 'x', title: 'Firm', endDate: 'soon' }] }).errors[0], /must be a date/);
  for (const f of readdirSync(path.join(repo, 'api', 'v1')).filter((n) => n.endsWith('.json'))) assert.ok(!/"(agreements|sponsorLogo|sponsorUrl|booked)"/.test(read('api', 'v1', f)), f);
});

test('a booked campaign takes an example\'s place; its sponsor\'s logo fills in, but never as a photo advert', () => {
  const logo = { url: 'https://cdn.sanity.io/images/p/d/logo.png', mimeType: 'image/png', size: 1000 };
  const example = (id, slot, more) => ({ id, slot, title: id, booked: false, ...more });
  const map = (docs) => toSponsorsConfig(docs).config;
  assert.deepEqual(map([example('ex', 'grantsSponsor'), { ...example('real', 'grantsSponsor'), booked: true, sponsorLogo: logo }]).grantsSponsor.map((i) => [i.id, i.image]), [['real', logo.url]]);
  assert.deepEqual(map([example('e1', 'fundingAdvisers'), example('e2', 'fundingAdvisers'), example('e3', 'fundingAdvisers'), { ...example('real', 'fundingAdvisers'), booked: true }]).fundingAdvisers.map((i) => i.id), ['real', 'e1', 'e2']);
  assert.deepEqual(map([example('e1', 'fundingTopicSponsors', { topic: 'rd' }), example('e2', 'fundingTopicSponsors', { topic: 'green' }), { ...example('real', 'fundingTopicSponsors', { topic: 'rd' }), booked: true }]).fundingTopicSponsors.map((i) => i.id), ['real', 'e2']);
  assert.equal(map([{ ...example('ad', 'watchBanner'), booked: true, sponsorLogo: logo }]).watchBanner[0].image, undefined);
  assert.deepEqual(map([example('b', 'sponsoredPosts'), example('a', 'sponsoredPosts')]).sponsoredPosts.map((i) => i.id), ['b', 'a'], 'examples alone keep their order');
});

test('campaigns start and end by the UAE day: the query on the first day, the website after the last', () => {
  assert.ok(CONTENT_QUERY.includes('(!defined(startDate) || startDate <= $today) && (!defined(endDate) || endDate >= $today)'));
  const apiJs = read('js', 'fundsae-api.js');
  const code = apiJs.slice(apiJs.indexOf('  function sponsors(doc, slot)'), apiJs.indexOf('  /* -------------------------------- DOM helpers'));
  const sponsors = new Function('dubaiToday', 'items', 'valid', `${code}; return sponsors;`)(() => TODAY, (list, check) => (list || []).filter(check), { sponsorItem: () => true });
  const doc = { slots: { grantsSponsor: [{ id: 'gone', endDate: '2027-01-14' }, { id: 'last-day', endDate: TODAY }, { id: 'always', endDate: null }, { id: 'old-file' }] } };
  assert.deepEqual(sponsors(doc, 'grantsSponsor').map((i) => i.id), ['last-day', 'always', 'old-file']);
  assert.deepEqual(sponsors({}, 'grantsSponsor'), []);
  const connector = read('js', 'fundsae-connector.js');
  assert.ok(connector.includes('var pick = function (name) { return api.sponsors(doc, name); };') && read('js', 'fundsae-media.js').includes("api.sponsors(doc, 'sponsoredMedia')"), 'every place uses it');
  // The daily run reads the Studio too, and a problem there does not stop the news.
  const yml = read('.github', 'workflows', 'publish-content.yml');
  const pull = yml.slice(yml.indexOf('- name: Pull published content'), yml.indexOf('run: npm run cms:pull'));
  assert.ok(!pull.includes("github.event_name != 'schedule'") && pull.includes("continue-on-error: ${{ github.event_name == 'schedule' }}"));
  assert.ok(yml.includes("if: always() && steps.pull.outcome == 'failure'"), 'and the run is still marked red');
});

test('the two photo adverts: booked campaigns are labelled Sponsored, and live mode shows no example', () => {
  const connector = read('js', 'fundsae-connector.js');
  const code = connector.slice(connector.indexOf('  function renderAdverts('), connector.indexOf('  /* ------------------------- editorial content'));
  assert.ok(code.includes("part('label', 'Sponsored');") && code.includes('sponsorLink(a, item)') && !/innerHTML/.test(code));
  assert.ok(code.includes("if (item || state.mode === 'live') (a.closest('[data-vp-ad]') || a).hidden = !item;"));
  assert.ok(read('frontend_demo', 'Events.dc.html').includes('data-fundsae-slot="events-banner"') && read('frontend_demo', 'Videos.dc.html').includes('data-fundsae-slot="watch-banner"'));
});

test('page banners: the Studio starts from the page as built, and the words are checked', async () => {
  const studio = await import('../../studio/schemaTypes/rules.js');
  const FILES = { news: 'News.dc.html', jobs: 'Jobs.dc.html', watch: 'Videos.dc.html' };
  assert.deepEqual(Object.keys(studio.PAGE_BANNERS), PAGE_BANNER_PLACEMENTS);
  for (const [placement, b] of Object.entries(studio.PAGE_BANNERS)) {
    const page = read('frontend_demo', FILES[placement]);
    const box = page.slice(page.indexOf(`data-fundsae-slot="page-banner" data-fundsae-banner="${placement}"`), page.indexOf('<main'));
    assert.ok(box.includes(`<h1 id="page-title">${b.title}</h1>`) && box.includes(`<p class="fx-hero-sub">${b.text}</p>`) && box.includes(`>${b.buttonLabel}</a>`) && box.includes(`src="img/${b.photo}"`), placement);
  }
  const good = { placement: 'news', title: 'Our own headline', titleAr: 'عنوان من عندنا', buttonLabel: 'See the news' };
  const { errors, content } = validateContent(mapSanityContent({ banners: [{ ...good, image: null }] }).content);
  assert.deepEqual(errors, []);
  assert.deepEqual([content.banners.news.title, content.banners.news.titleAr, content.banners.news.buttonLabel, content.banners.news.buttonHref, content.banners.jobs], ['Our own headline', 'عنوان من عندنا', 'See the news', null, null]);
  assert.match(validateContent({ banners: [{ ...good, image: 'https://cdn.sanity.io/x.jpg', imageAlt: 'A tower' }] }).errors[0], /credit/);
  assert.match(validateContent({ banners: [{ ...good, placement: 'careers' }] }).errors[0], /eyebrow/, 'the older banners keep their rules');
  const connector = read('js', 'fundsae-connector.js');
  const code = connector.slice(connector.indexOf('  var pageBanner = null;'), connector.indexOf('  var homeReaderMoved = false;'));
  assert.ok(code.length > 500 && !/innerHTML|\.href/.test(code), 'text only; the button keeps what it does');
});

test('"How many to show": the same choices everywhere, only in sections that have one', async () => {
  const { HOME_PAGE_LIMITS, HOME_SECTIONS: studio } = await import('../../studio/schemaTypes/rules.js');
  assert.deepEqual(HOME_PAGE_LIMITS.counts, HOME_COUNTS);
  const layout = (counts) => ({ homePage: { sections: studio.map((s) => ({ id: s.value, title: s.title, ...(counts[s.value] ? { count: counts[s.value] } : {}) })) } });
  const { errors, content } = validateContent(layout({ grants: 9, jobs: 6 }));
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.fromEntries(content.homePage.sections.map((s) => [s.id, s.count])), { ...Object.fromEntries(Object.keys(HOME_SECTIONS).map((id) => [id, null])), grants: 9, jobs: 6 });
  assert.match(validateContent(layout({ grants: 7 })).errors[0], /must be one of 3, 6, 9, 12/);
  assert.match(validateContent(layout({ watch: 6 })).errors[0], /in a section that has a choice/);
  const connector = read('js', 'fundsae-connector.js');
  assert.ok(connector.includes('var HOME_COUNTS = [3, 6, 9, 12];'));
  const counted = Object.fromEntries([...connector.match(/var COUNTED = \{([^}]+)\}/)[1].matchAll(/(\w+): '([a-z-]+)'/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.keys(counted).sort(), Object.keys(HOME_SECTIONS).filter((id) => HOME_SECTIONS[id].count).sort());
  for (const s of studio.filter((x) => x.count && ['funds', 'jobs'].includes(x.value))) assert.ok(read('frontend_demo', 'this.html').includes(`data-fundsae-slot="${counted[s.value]}" data-fundsae-limit="${s.count}"`), `${s.value}: today's number`);
});

test('forms: a new id fills itself in, and rarely used fields wait in "More options"', () => {
  assert.match(newId('job'), /^job-[0-9a-f]{8}$/);
  assert.notEqual(newId('job'), newId('job'));
  const type = withMoreOptions({ name: 't', fields: [{ name: 'id' }, { name: 'title' }, { name: 'position' }] }, ['position', 'id'], { idPrefix: 'job' });
  assert.deepEqual(type.fields.map((f) => [f.name, f.fieldset]), [['title', undefined], ['position', 'more'], ['id', 'more']]);
  assert.match(type.fields[2].initialValue().current, /^job-/);
  assert.equal(type.fieldsets[0].options.collapsed, true);
  assert.throws(() => withMoreOptions({ name: 't', fields: [] }, ['gone']), /no field gone/);
});

test('Start here: whether the last publish reached the site, and why not', () => {
  const run = (event, conclusion, status = 'completed') => ({ event, conclusion, status, updated_at: 'x', jobs_url: 'y' });
  const state = (...runs) => publishState(runs).state;
  assert.equal(state(run('repository_dispatch', 'success')), 'ok');
  assert.equal(state(run('schedule', 'success'), run('repository_dispatch', 'failure')), 'failed', 'a daily run with no work proves nothing');
  assert.equal(state(run('schedule', 'success'), run('schedule', 'failure'), run('repository_dispatch', 'success')), 'failed');
  assert.equal(state(run('schedule', 'success'), run('schedule', 'success'), run('schedule', 'failure'), run('repository_dispatch', 'success')), 'ok', 'a full day without a failure');
  assert.equal(state(run('repository_dispatch', null, 'in_progress'), run('repository_dispatch', 'failure')), 'running');
  assert.equal(state(), 'unknown');
  assert.deepEqual(failureReasons([
    { annotation_level: 'failure', message: 'Process completed with exit code 1.' },
    { annotation_level: 'warning', message: 'Node is old' },
    { annotation_level: 'failure', message: 'cms.invalid what=content detail="events #1 (x): \\"endDate\\" is before the start."' },
    { annotation_level: 'failure', message: 'News was not published.' }
  ]), ['events #1 (x): "endDate" is before the start.', 'News was not published.']);
});

test('the menu: Start here first, each list in one place, everything retired in the Archive', () => {
  const structure = read('studio', 'structure.js');
  const menu = structure.slice(structure.indexOf('export const structure'), structure.indexOf('export const pageTemplates'));
  const top = [...menu.matchAll(/^ {6}(?:group\(S, '[a-z]+', '([^']+)'|S\.listItem\(\)\.id\('[a-z]+'\)\.title\('([^']+)'\))/gm)].map((m) => m[1] || m[2]);
  assert.deepEqual(top, ['Start here', 'Home page', 'News', 'Funding programmes', 'Funds', 'Jobs & internships', 'Videos & podcasts', 'Events', 'Sponsors & campaigns', 'Website settings', 'Archive (not on the site)']);
  for (const list of ['programmes(S)', 'fundingTypes(S)', 'funds(S)', 'fundQueue(S)', 'jobRoles(S)', 'earlyRoles(S)', 'videos(S)', 'events(S)', 'newsQueue(S)', 'careers(S, context)']) {
    assert.equal(menu.split(`${list}`).length - 1, 1, `${list} once`);
  }
  // Every button of Start here opens something.
  const start = read('studio', 'components', 'StartHere.jsx');
  const targets = structure.slice(structure.indexOf('const START_TARGETS'), structure.indexOf('/** A menu group'));
  const wanted = new Set([...start.matchAll(/\[\['([a-z-]+)'/g), ...start.matchAll(/, \['([a-z-]+)', '/g)].map((m) => m[1]));
  for (const id of [...wanted, 'programmes-check']) assert.ok(new RegExp(`(^|[\\s'])${id}'?[:,]`, 'm').test(targets), `${id} opens a list`);
  for (const id of ['campaigns-ending', 'campaigns-starting']) assert.ok(start.includes(`'${id}'`) && structure.includes(`'${id}': [`));
});

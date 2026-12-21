// The home page (frontend_demo/this.html): plain HTML like every other page, the shared header and the slim hero
// strip, then seven sections (03 is GCC Fund Intelligence: figures, fund table, activity), filled by js/fundsae-connector.js with
// textContent only. Styles in frontend_demo/site.css (shared) and home.css (home layout). WebP photos, loaded lazily below the fold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8').replace(/\r\n/g, '\n'); // Windows checkouts use CRLF
const home = read('frontend_demo', 'this.html');
// The shared look (site.css) and the home layout (home.css), in the order the page loads them.
const css = read('frontend_demo', 'site.css') + read('frontend_demo', 'home.css');
const connector = read('js', 'fundsae-connector.js');
const homeJs = connector.slice(connector.indexOf('/* --------------------------- Home page: seven sections'), connector.indexOf('/* ------------------------------------ main'));

const SECTIONS = [
  ['top-news', '01', 'Top News'],
  ['real-estate', '02', 'Real Estate &amp; Infrastructure'],
  ['funds', '03', 'GCC Fund Intelligence'],
  ['grants', '04', 'Business Grants &amp; Funding Resources'],
  ['markets', '05', 'GCC Economy'],
  ['discover', '06', 'Discover &amp; Connect'],
  ['watch', '07', 'Watch &amp; Learn']
];

/** The markup of one section, from its opening tag to the next section. */
function section(id) {
  const start = home.lastIndexOf('<section class="hm-sec', home.indexOf(`id="${id}"`));
  const end = home.indexOf('<section class="hm-sec', start + 10);
  return home.slice(start, end === -1 ? home.indexOf('</main>') : end);
}

test('the home page is plain HTML with a mobile viewport and its markup in the file', () => {
  assert.ok(!home.includes('__bundler') && !home.includes('text/x-dc') && !home.includes('data-dc-tpl'), 'no bundle or design-tool runtime');
  assert.ok(home.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), 'mobile viewport');
  assert.ok(home.includes('<main class="hm">') && home.includes('<footer class="site-footer"'), 'page markup is in the file');
  assert.ok(!home.includes('innerHTML') && !home.includes('<style'), 'no markup built from strings, styles in home.css');
  assert.ok(home.includes('href="site-header.css?v=6"') && home.includes('href="hero-banner.css?v=6"') && home.includes('<link rel="stylesheet" href="site.css?v=3">\n<link rel="stylesheet" href="home.css?v=9">'), 'shared header, hero, site and home styles');
  assert.ok(home.includes('family=Inter:wght@400;500;600;700;800&display=swap') && !/@font-face|font\/woff2/.test(home + css), 'Inter from the font link, no embedded fonts');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'this.html')).size < 300 * 1024, 'home page file under 300 KB');
  const scripts = [...home.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ['../i18n.js', '../js/fundsae-api.js', '../js/fundsae-media.js', '../js/fundsae-connector.js', '../js/fundsae-forms.js', '../js/fundsae-header.js'], 'site scripts, the API first');
});

test('the hero banner stays under the header, as a slim strip; no content-type strip', () => {
  const cssHero = read('frontend_demo', 'hero-banner.css').replace(/\r\n/g, '\n');
  const slim = cssHero.slice(cssHero.indexOf('/* Slim strip'));
  assert.ok(slim.includes('.fx-hero--photo, .fx-hero--photo .fx-hero-inner { min-height: 0; }') && slim.includes('font-size: clamp(1.6rem, 2.4vw, 2.15rem)'), 'slim strip rules');
  const headerAt = home.indexOf('<header class="fxb">');
  const heroAt = home.indexOf('<section class="fx-hero fx-hero--photo" aria-labelledby="fx-hero-title" data-fundsae-slot="home-hero">');
  assert.ok(headerAt > 0 && heroAt > headerAt && heroAt < home.indexOf('<main class="hm">'), 'hero between the header and the sections');
  assert.ok(home.includes('<h1 id="fx-hero-title" class="fx-hero-title">Capital. Markets. Opportunity.</h1>'), 'the hero headline is the page h1');
  assert.ok(!/What happened|What it means|What you can act on/.test(home) && !home.includes('hm-types'), 'no News / Intelligence / Opportunities strip under the header');
});

test('seven sections in order, with no labels, numbers or intro lines', () => {
  const order = SECTIONS.map(([id]) => home.indexOf(`id="${id}"`));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), 'sections in order');
  for (const [id, no, title] of SECTIONS) {
    const html = section(id);
    assert.ok(html.includes(`<div class="hm-head"><h2 id="hm-${no}-title">${title}</h2><`), `${id}: heading, with no number or intro line`);
  }
  assert.ok(!home.includes('hm-type'), 'no News / Intelligence / Opportunities labels on the sections');
});

test('every section has its data hooks, and the connector fills each one', () => {
  const slotsOn = (id) => [...section(id).matchAll(/data-fundsae-slot="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(slotsOn('top-news'), ['home-editors-pick', 'home-top-stories', 'home-latest', 'sponsor-posts']);
  assert.deepEqual(slotsOn('real-estate'), ['home-re', 'home-re', 'home-re', 'home-re', 'sponsor-platinum']);
  assert.deepEqual(slotsOn('funds'), ['fund-tracker', 'fund-activity', 'home-funds']);
  assert.deepEqual(slotsOn('grants'), ['grants-directory']);
  assert.deepEqual(slotsOn('markets'), ['economy', 'home-markets', 'sponsor-companies']);
  assert.deepEqual(slotsOn('discover'), ['home-events', 'whos-hiring']);
  assert.ok(section('watch').includes('data-vp-strip hidden') && section('watch').includes('data-vp-strip-row'), 'Watch & Learn is the media strip');
  // Real estate columns read their own sections; Infrastructure and Alternative are separate now.
  assert.deepEqual([...home.matchAll(/data-fundsae-slot="home-re" data-fundsae-sections="([a-z-]+)">\s*<h3>([^<]+)<\/h3>/g)].map((m) => [m[1], m[2]]), [
    ['residential-real-estate', 'Residential'], ['commercial-real-estate', 'Commercial'], ['infrastructure', 'Infrastructure'], ['special-alternative-real-estate', 'Alternative Assets']
  ]);
  const sections = new Set(JSON.parse(read('api', 'v1', 'taxonomy.json')).sections.map((s) => s.id));
  for (const m of home.matchAll(/data-fundsae-sections="([a-z,-]+)"/g)) for (const id of m[1].split(',')) assert.ok(sections.has(id), `section ${id} exists`);
  for (const slot of ['home-editors-pick', 'home-top-stories', 'home-latest', 'home-re', 'home-funds', 'fund-tracker', 'fund-activity', 'grants-directory', 'home-markets', 'home-events', 'whos-hiring']) {
    assert.ok(connector.includes(`slots('${slot}')`), `connector fills ${slot}`);
  }
});

test('the old home boxes are gone: Top Tweets, Careers and Grants banners, Partners strip, Beyond Real Estate', () => {
  for (const gone of ['tweets-title', 'social-highlights', 'fx-careers-banner', 'gf-promo', 'data-fundsae-partners', 'fx-pillars', 'Beyond Real Estate', 'fx-founding', 'UAE Stories', 'thought-leaders', 'home-voice', 'Industry Voices', 'market-figures', 'Investment data']) {
    assert.ok(!home.includes(gone), `no ${gone}`);
  }
  for (const fn of ['function renderNews(', 'function renderTiles(', 'function renderPillarTiles(', 'function renderGccEconomy(', 'function renderHighlights(', 'function renderThoughtLeaders(', 'function renderHomeVoice(', "slots('events-feature')", "slots('market-figures')"]) {
    assert.ok(!connector.includes(fn), `connector no longer has ${fn}`);
  }
});

test('01: the editors pick, five top stories, filtered latest news; paid places are marked', () => {
  // Editor's selection: the pin (UAE stories only), else the first featured story, else the newest.
  assert.ok(homeJs.includes("return s.id === siteSettings.topUaeStoryId && regionOf(s) === 'News';") &&
    homeJs.includes('return pinned || stories.filter(function (s) { return s.featured; })[0] || stories[0] || null;'), 'pick order');
  assert.ok(connector.includes('if (homeNews.stories) renderHomeNews(homeNews.stories);'), 'the pin, arriving with content.json, redraws the pick');
  assert.ok(homeJs.includes('var HOME_TOP_STORIES = 5;') && homeJs.includes('var HOME_LATEST_STEP = 6;'), 'five top stories, then six latest at a time');
  // Latest news: country tabs, no search box and no region or topic chips; each row carries its countries.
  const latest = section('top-news');
  assert.deepEqual([...latest.matchAll(/data-hm-country="([A-Z]*)"/g)].map((m) => m[1]), ['', 'AE', 'SA', 'QA', 'KW', 'BH', 'OM']);
  assert.ok(latest.includes('<div class="hm-tabs" role="group" aria-label="Filter the headlines by country">'), 'tabs');
  assert.ok(!latest.includes('data-hm-search') && !latest.includes('data-hm-region') && !latest.includes('data-hm-topic') && !homeJs.includes('data-hm-search'), 'no search box or chips');
  assert.ok(homeJs.includes("li.setAttribute('data-country', countriesOf(story).join(' '));"), 'rows carry their countries');
  for (const c of ['AE', 'SA', 'QA', 'KW', 'BH', 'OM']) assert.ok(latest.includes(`<li data-country="${c}">`), `a sample row for ${c}`);
  const countriesOf = new Function(`${homeJs.slice(homeJs.indexOf('var HOME_COUNTRY_WORDS'), homeJs.indexOf('/** Latest news: the country tabs'))}; return countriesOf;`)();
  assert.deepEqual(countriesOf({ headline: 'Falcon Ridge closes fund', geography: [{ id: 'uae' }] }), ['AE']);
  assert.deepEqual(countriesOf({ headline: 'Riyadh developer and Doha fund agree deal', summary: 'The Kuwaiti and Omani partners join.' }), ['SA', 'QA', 'KW', 'OM']);
  assert.deepEqual(countriesOf({ headline: 'Manama fintech raises $12m', geography: [{ id: 'gcc' }] }), ['BH']);
  assert.deepEqual(countriesOf({ headline: 'London property fund raises $400m', geography: [{ id: 'uk' }] }), []);
  assert.ok(read('i18n.js').includes("'No stories from this country yet. Check back soon.':") && css.includes('.hm-tab[aria-pressed="true"]'), 'Arabic and styles');
  // Every headline names its publisher; the source links come from the API's URL checks.
  assert.ok(homeJs.includes("meta.appendChild(document.createTextNode(story.source + (age ? ' \\u00b7 ' + age : '')));"), 'source on every row');
  assert.ok(homeJs.includes('api.setLink(a, story.url);') && homeJs.includes("a.href = 'news/' + story.slug + '.html';"), 'a story page, else the original article');
  // Paid places: every Sponsored Post (eight at most) down the column beside the news, and five Spotlight cards, both marked.
  assert.equal((latest.match(/<span class="hm-paid">Paid placement<\/span>/g) || []).length, 1, 'Sponsored Posts say Paid placement');
  assert.ok(section('real-estate').includes('<span class="hm-paid">Paid placement</span>'), 'so does Spotlight');
  assert.ok(!/class="hm-no"/.test(home) && !css.includes('.hm-no {') && !css.includes('.hm-head p {'), 'no section numbers or intro lines');
  const re = section('real-estate');
  assert.ok(!latest.includes('class="hm-spot"') && re.indexOf('class="hm-spot"') > re.lastIndexOf('class="hm-re-col"'), 'Spotlight runs under Real Estate & Infrastructure, above Funds & Private Capital');
  // The newsletter form posts the API's field names (contract.test.js checks them against the schema).
  assert.ok(latest.includes('<form method="post" data-fundsae-form="newsletter">') && latest.includes('name="email" required maxlength="254"') &&
    latest.includes('<input type="hidden" name="placement" value="home">') && latest.includes('name="website" tabindex="-1"'), 'Subscribe is a real form');
});

test('03 GCC Fund Intelligence: figures, country tabs, a full-width fund table, then activity and private capital news', () => {
  const funds = section('funds');
  assert.ok(funds.includes('<p class="hm-fi-lead">Fund launches, closes and capital targets across the GCC, from public announcements.</p>'), 'lead line');
  // Figures: five, each filled by the connector; the sample label shows in demo mode only.
  for (const k of ['tracked', 'raising', 'launched', 'target', 'raised', 'since', 'left']) assert.ok(funds.includes(`data-hm-kpi="${k}"`), `figure ${k}`);
  assert.ok(funds.includes('data-hm-fi-sample>Sample figures</span>') && funds.includes('<details class="hm-fi-how"><summary>How we count</summary>'), 'sample label and how we count');
  // Country tabs, the table columns and the sample rows (ten shown, the rest behind All N funds).
  assert.deepEqual([...funds.matchAll(/data-hm-country="([A-Z]*)"/g)].map((m) => m[1]), ['', 'AE', 'SA', 'QA', 'KW', 'BH', 'OM']);
  assert.ok(funds.includes('<th scope="col">Fund and manager</th><th scope="col">Country</th><th scope="col">Asset class</th><th scope="col" class="hm-num">Target</th><th scope="col">Raised</th><th scope="col">Status</th><th scope="col">Launched</th><th scope="col">Updated</th>'), 'columns');
  const rows = [...funds.matchAll(/<tr data-country="([A-Z]{2})"( hidden)?>/g)];
  assert.equal(rows.length, 16);
  assert.deepEqual(rows.map((m) => !!m[2]), rows.map((m, i) => i >= 10), 'ten rows shown');
  assert.ok(funds.includes('<b data-hm-kpi="tracked">16</b>') && funds.includes('<span>All</span> <span class="hm-fi-n">16</span>'), 'sample figures agree with the sample rows');
  for (const [c, n] of [['AE', 5], ['SA', 3], ['QA', 3], ['KW', 2], ['BH', 2], ['OM', 1]]) assert.equal(rows.filter((m) => m[1] === c).length, n, `${c} rows`);
  // Under the table: six activity steps and four headlines; no capital chips any more.
  assert.equal((funds.slice(funds.indexOf('data-hm-fi-activity>'), funds.indexOf('</ul>', funds.indexOf('data-hm-fi-activity>'))).match(/<li>/g) || []).length, 6);
  assert.equal((funds.slice(funds.indexOf('data-hm-funds-list>'), funds.indexOf('</ul>', funds.indexOf('data-hm-funds-list>'))).match(/<li>/g) || []).length, 4);
  assert.ok(!funds.includes('data-hm-capital') && !homeJs.includes('data-hm-capital') && homeJs.includes('var HOME_FUNDS_SHOWN = 4;'), 'four headlines, no chips');
  // Styles.
  assert.ok(css.includes('.hm-fi-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));') && css.includes('.hm-fi-tab[aria-pressed="true"] { border-bottom-color: var(--accent);'), 'figures and tabs');
  assert.ok(css.includes('.hm-fi-row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);') && css.includes('.hm-fi-act[hidden] + .hm-fu { grid-column: 1 / -1; }'), 'activity and news share a row; news alone takes it');
  for (const st of ['launched', 'raising', 'first-close', 'interim-close', 'final-close']) assert.ok(css.includes(`.hm-st--${st} {`), `status ${st} styled`);
  // The connector: live mode with no funds hides the tracker and activity; every link is https; figures from 15 funds.
  assert.equal(homeJs.split("if (funds === null) { if (state.mode === 'live') box.hidden = true;").length, 3, 'tracker and activity hidden in live mode with no funds');
  assert.ok(homeJs.includes('api.setLink(a, f.sourceUrl, { httpsOnly: true })') && homeJs.includes('api.setLink(a, m.sourceUrl || f.sourceUrl, { httpsOnly: true })'), 'funds and steps link to their sources over https');
  assert.ok(homeJs.includes('var FUND_SHOWN = 10;') && homeJs.includes('var FUND_FIGURES_FROM = 15;') && homeJs.includes('var FUND_ACTIVITY = 6;'), 'limits');
  assert.ok(homeJs.includes('var USD_PEGS = { USD: 1, AED: 3.6725, SAR: 3.75, QAR: 3.64, BHD: 0.376, OMR: 0.3845 };'), 'fixed pegs; KWD stays out');
  assert.ok(connector.includes("slots('fund-tracker').forEach(function (box) { bindFundTracker(box); applyFundFilter(box); });"), 'tabs work on the sample rows too');
  // The pure helpers.
  const pick = (from, to) => homeJs.slice(homeJs.indexOf(from), homeJs.indexOf(to));
  const lib = new Function('api', `var FUND_STATUS_IDS = ['launched', 'raising', 'first-close', 'interim-close', 'final-close'];
    ${pick('function fundAmount(', 'function fundDate(')}${pick('function fundActivityText(', 'function fundActivity(')}
    return { fundAmount: fundAmount, fundSteps: fundSteps, fundLaunched: fundLaunched, fundUpdated: fundUpdated, fundActivityText: fundActivityText };`)({ lang: () => 'en' });
  assert.equal(lib.fundAmount(750, 'USD'), '$750m');
  assert.equal(lib.fundAmount(1200, 'AED'), 'AED 1.2bn');
  const fund = { name: 'Falcon Ridge Credit Fund II', currency: 'USD', target: 750, raised: 750, status: 'final-close', announcedAt: '2026-12-14',
    history: [{ date: '2026-12-14', status: 'final-close', raised: 750 }, { date: '2026-06-01', status: 'launched', raised: null }, { date: '2026-10-01', status: 'interim-close', raised: 300 }] };
  assert.deepEqual(lib.fundSteps(fund).map((m) => m.date), ['2026-06-01', '2026-10-01', '2026-12-14'], 'oldest first');
  assert.deepEqual([lib.fundLaunched(fund), lib.fundUpdated(fund)], ['2026-06-01', '2026-12-14']);
  assert.deepEqual(lib.fundSteps({ ...fund, history: [] }), [{ date: '2026-12-14', status: 'final-close', raised: 750 }], 'a fund with no history is one step');
  const [launch, interim, final] = lib.fundSteps(fund);
  assert.equal(lib.fundActivityText(fund, launch, null), 'launched with a target of $750m.');
  assert.equal(lib.fundActivityText(fund, interim, { raised: 120 }), 'held an interim close at $300m, up from $120m.');
  assert.equal(lib.fundActivityText(fund, final, interim), 'held its final close at $750m, on target.');
  assert.equal(lib.fundActivityText({ ...fund, target: 600 }, final, interim), 'held its final close at $750m, above its $600m target.');
  assert.equal(lib.fundActivityText(fund, { date: '2026-12-01', status: 'raising', raised: null }, null), 'is raising, with a target of $750m.');
  // Arabic.
  const i18n = read('i18n.js');
  for (const k of ['GCC Fund Intelligence', 'Fundraising activity', 'Private capital news', 'Funds tracked', 'Not disclosed', 'Saudi Arabia']) assert.ok(i18n.includes(`    '${k}': '`), `Arabic for ${k}`);
});

test('05 GCC Economy: the IMF table, markets headlines and Featured Partners (no investment figures)', () => {
  const markets = section('markets');
  assert.ok(markets.includes('<h2 id="hm-05-title">GCC Economy</h2>'), 'renamed');
  assert.ok(markets.includes('<div class="hm-mk-partners">') && markets.includes('<p class="hm-ey" id="professional-services-title">Featured Partners <span class="hm-paid">Sponsored</span></p>') &&
    markets.includes('href="PartnerWithUs.dc.html">Become a featured partner →'), 'Featured Partners, marked as paid');
  assert.ok(!markets.includes('hm-kpi') && !section('discover').includes('sponsor-companies'), 'no figures here, no partners in Discover');
  assert.ok(css.includes('.hm-mk { display: grid; grid-template-columns: 450px minmax(0, 1fr) 300px;'), 'three columns');
  assert.ok(css.includes('.hm-mk-partners { grid-column: 1 / -1; }'), 'partners take a full row on smaller screens');
});

test("06 Discover & Connect: a wider band with eight Industry Events and Who's Hiring (twenty roles, each opening the employer's own site)", () => {
  const discover = section('discover');
  assert.ok(home.includes('<section class="hm-sec hm-sec--band" id="discover"') && discover.includes('<div class="hm-in hm-in--wide">'), 'wider band');
  assert.ok(css.includes('.hm-in--wide { max-width: 1448px; }'), 'band styles');
  assert.ok(!discover.includes('Finance Careers') && !discover.includes('top-jobs') && !css.includes('.hm-jobs'), 'no Finance Careers box');
  assert.ok(css.includes('.hm-dc { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 48px; }'), 'events and hiring share the width');
  // Industry Events: eight demo cards in two columns, filters kept.
  const events = [...discover.matchAll(/<li><span class="hm-ev-date"><b>[0-9-]+<\/b>[A-Z][a-z]{2}<\/span><div><a href="Events.dc.html">([^<]+)<\/a><span class="hm-meta">[^<]+<\/span><span class="hm-ev-tag">[^<]+<\/span><\/div><\/li>/g)];
  assert.equal(events.length, 8, 'eight demo events');
  for (const [, title] of events) assert.ok(title.endsWith(' (demo)'), `${title} is marked demo`);
  assert.ok(['city', 'month', 'pillar'].every((k) => discover.includes(`data-hm-ev="${k}"`)), 'Location, Date and Industry filters');
  assert.ok(css.includes('.hm-events { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));'), 'two columns of event cards');
  assert.ok(homeJs.includes('var HOME_EVENTS = 8;') && homeJs.includes("tag.textContent = PILLAR_SHORT[ev.pillar] || ev.eventType;") && homeJs.includes("meta.textContent = [ev.city, ev.venue].filter(Boolean).join(' \\u00b7 ');"), 'eight events, with venue and industry');
  assert.ok(discover.includes('href="Events.dc.html#submit-event">List your event →'), 'events can be sent in');
  // Who's Hiring: twenty demo roles, two lists of ten read down each column.
  const rows = [...discover.matchAll(/<li><span class="hm-wh-logo" style="background:#[0-9A-F]{6}" aria-hidden="true">[A-Z]{2}<\/span><a href="#"><span class="hm-wh-role">[^<]+<\/span><span class="hm-wh-out" aria-hidden="true">↗<\/span><span class="hm-wh-firm">([^<]+) <span class="hm-wh-city">· [^<]+<\/span><\/span><\/a><\/li>/g)];
  assert.equal(rows.length, 20, 'twenty demo roles');
  for (const [, employer] of rows) assert.ok(employer.endsWith(' (demo)'), `${employer} is marked demo`);
  assert.ok(discover.includes('<h3 id="whos-hiring-title">Who’s Hiring in Private Capital?</h3><a class="hm-more" href="Careers.dc.html">All jobs →</a>') && discover.includes('Each role opens on the employer’s own site.') && discover.includes('href="PostJob.dc.html">Post a job →'), 'heading, note, jobs links');
  assert.ok(css.includes('.hm-wh-list { columns: 2; column-gap: 28px;') && css.includes('break-inside: avoid;'), 'two lists, read down each column');
  const phone = css.slice(css.indexOf('@media (max-width: 560px)'));
  assert.ok(phone.includes('.hm-events li:nth-child(n+5), .hm-wh-list li:nth-child(n+11) { display: none; }') && phone.includes('.hm-wh-list { columns: 1; }'), 'phones: four events and ten roles');
  const fn = homeJs.slice(homeJs.indexOf('var WHOS_HIRING_SHOWN'), homeJs.length);
  assert.ok(fn.includes('var WHOS_HIRING_SHOWN = 20;') && fn.includes("api.items(list, api.valid.hiringRole, \"Who's Hiring\")"), 'twenty validated roles');
  assert.ok(fn.includes('return !r.endDate || r.endDate >= today;'), 'a role leaves after its end date');
  assert.ok(fn.includes('if (!api.setLink(a, r.url, { httpsOnly: true })) return null;'), 'https links to the employer, in a new tab');
  assert.ok(read('i18n.js').includes("'Who’s Hiring in Private Capital?': ") && read('i18n.js').includes("'List your event →': ") && read('i18n.js').includes("'GCC Economy': "), 'Arabic text');
});

test('04: five programme cards with the details editors fill in, and no type chips', () => {
  const grants = section('grants');
  assert.ok(!grants.includes('data-fund-type') && !grants.includes('Funding: money for your business') && !grants.includes('Each programme is checked'), 'no type chips or note');
  assert.equal((grants.match(/<article class="hm-card">/g) || []).length, 5, 'five demo cards');
  assert.ok(homeJs.includes('var HOME_PROGRAMMES = 5;') && !connector.includes('grants-types-home'), 'five programmes, featured first');
  assert.ok(css.includes('.hm-dir { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));'), 'five across');
  assert.ok(homeJs.includes("row('Deadline', p.rolling === true ? 'Open all year' : grantDate(p.deadline));") && homeJs.includes("'\\u2713 Checked ' + when"), 'deadline or Open all year, and when we checked');
  assert.ok(homeJs.includes('if (api.setLink(apply, p.url, { httpsOnly: true })) {'), 'Apply opens the provider over https');
  assert.ok(homeJs.includes("if (!picked.length) { if (state.mode === 'live') box.hidden = true; return; }"), 'live mode hides the directory without programmes');
});

test('home fillers build with textContent and validated data only', () => {
  assert.ok(homeJs.length > 5000, 'home block found');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(homeJs), 'no HTML strings');
  for (const check of ['api.valid.story', 'api.valid.event', 'api.valid.hiringRole', 'validTrackedFund']) assert.ok(homeJs.includes(check), `validated: ${check}`);
  assert.ok(homeJs.includes('if (state.newsLive) box.hidden = true;'), 'live news hides an empty real estate column');
  assert.ok(css.includes('.hm-re { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));'), 'the other columns close up');
  // Watch & Learn cards say whose they are.
  const media = read('js', 'fundsae-media.js');
  assert.ok(media.includes("sponsored ? 'Sponsored' : 'Funds.ae original'") && media.includes('node.appendChild(stripBadge(true));'), 'original or sponsored badge');
});

test('home page photos are WebP, light, and lazy below the hero', () => {
  const photos = [...home.matchAll(/img\/([\w/-]+\.(?:webp|jpg|jpeg|png))/g)].map((m) => m[1])
    .filter((f) => !f.startsWith('partners/')); // Spotlight dummy pictures are small PNGs
  const shown = photos.filter((f) => !home.includes(`og:image" content="https://07ishank07.github.io/funds.ae/frontend_demo/img/${f}`));
  assert.ok(shown.length >= 6, 'photos found');
  for (const f of shown) {
    assert.ok(f.endsWith('.webp'), `${f} is WebP`);
    const file = path.join(repo, 'frontend_demo', 'img', f);
    assert.ok(existsSync(file) && statSync(file).size < 100 * 1024, `${f} exists and is under 100 KB`);
  }
  const re = readdirSync(path.join(repo, 'frontend_demo', 'img', 're'));
  for (const f of re.filter((n) => n.endsWith('.jpg'))) {
    const webp = f.replace(/\.jpg$/, '.webp');
    assert.ok(re.includes(webp) && statSync(path.join(repo, 'frontend_demo', 'img', 're', webp)).size < 50 * 1024, `re/${webp} exists and is under 50 KB`);
  }
  // Stock photos the Editor's selection may use (by topic or pillar) exist.
  for (const m of homeJs.matchAll(/'(img\/[\w/-]+\.(?:webp|jpg))'/g)) assert.ok(existsSync(path.join(repo, 'frontend_demo', m[1])), `${m[1]} exists`);
  const imgs = [...home.matchAll(/<img [^>]*>/g)].map((m) => m[0]).filter((t) => !t.includes('hero-dubai'));
  for (const tag of imgs) assert.ok(tag.includes('loading="lazy"'), `lazy: ${tag.slice(0, 80)}`);
  // Spotlight pictures are backgrounds: held until the row is near the window.
  assert.ok(css.includes('.fx-lazy-bg, .fx-lazy-bg * { background-image: none !important; }') && home.includes("document.querySelectorAll('main.hm .hm-spot')") &&
    home.includes("{ rootMargin: '100% 0px' }") && home.includes("entry.target.classList.remove('fx-lazy-bg');"), 'Spotlight pictures load about one screen ahead');
  assert.ok(connector.includes("var HERO_ART = { photo: 'img/hero-dubai.webp',"), 'connector default hero photo is WebP');
});

test('phones: sections stack and wide tables scroll inside their box', () => {
  assert.ok(css.includes('@media (max-width: 980px)') && css.includes('@media (max-width: 560px)'), 'breakpoints');
  assert.ok(css.includes('.hm-scroll { overflow-x: auto; }') && section('funds').includes('<div class="hm-scroll">'), 'the tracker table scrolls in its box');
  const phone = css.slice(css.indexOf('@media (max-width: 560px)'));
  assert.ok(phone.includes('.hm-re, .hm-dc { grid-template-columns: minmax(0, 1fr); }'), 'one column on phones');
});

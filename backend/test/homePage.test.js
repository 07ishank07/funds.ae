// The home page (frontend_demo/this.html): plain HTML like every other page, the shared header and the slim hero
// strip, then seven sections (04 is Funds & Private Capital News: figures, fund table, Spotlight), filled by js/fundsae-connector.js with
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
  ['grants', '03', 'Business Grants &amp; Funding'],
  ['funds', '04', 'Funds &amp; Private Capital News'],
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
  assert.ok(home.includes('href="site-header.css?v=6"') && home.includes('href="hero-banner.css?v=8"') && home.includes('<link rel="stylesheet" href="site.css?v=3">\n<link rel="stylesheet" href="home.css?v=12">'), 'shared header, hero, site and home styles');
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
  assert.deepEqual(slotsOn('real-estate'), ['home-re', 'home-re', 'home-re', 'home-re']);
  assert.deepEqual(slotsOn('funds'), ['fund-tracker', 'sponsor-platinum']);
  assert.deepEqual(slotsOn('grants'), ['grants-directory']);
  assert.deepEqual(slotsOn('markets'), ['economy', 'whos-hiring']);
  assert.deepEqual(slotsOn('discover'), ['home-events']);
  assert.ok(section('watch').includes('data-vp-strip hidden') && section('watch').includes('data-vp-strip-row'), 'Watch & Learn is the media strip');
  // Real estate columns read their own sections; Infrastructure and Alternative are separate now.
  assert.deepEqual([...home.matchAll(/data-fundsae-slot="home-re" data-fundsae-sections="([a-z-]+)">\s*<h3>([^<]+)<\/h3>/g)].map((m) => [m[1], m[2]]), [
    ['residential-real-estate', 'Residential'], ['commercial-real-estate', 'Commercial'], ['infrastructure', 'Infrastructure'], ['special-alternative-real-estate', 'Alternative Assets']
  ]);
  const sections = new Set(JSON.parse(read('api', 'v1', 'taxonomy.json')).sections.map((s) => s.id));
  for (const m of home.matchAll(/data-fundsae-sections="([a-z,-]+)"/g)) for (const id of m[1].split(',')) assert.ok(sections.has(id), `section ${id} exists`);
  for (const slot of ['home-editors-pick', 'home-top-stories', 'home-latest', 'home-re', 'fund-tracker', 'grants-directory', 'home-events', 'whos-hiring']) {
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
  // Paid places: Sponsored Posts carry the Paid placement label; each Spotlight card says Sponsored, with no label on the heading.
  assert.equal((latest.match(/<span class="hm-paid">Paid placement<\/span>/g) || []).length, 1, 'Sponsored Posts say Paid placement');
  const spot = section('funds').slice(section('funds').indexOf('class="hm-spot"'));
  assert.ok(spot.includes('<div class="hm-rail-head"><h3 id="platinum-sponsors-title">Spotlight</h3></div>') && !spot.includes('Paid placement'), 'Spotlight has no Paid placement label');
  assert.equal((spot.match(/<span class="fx-platinum-tag">Sponsored<\/span>/g) || []).length, 5, 'every Spotlight card says Sponsored');
  assert.ok(!/class="hm-no"/.test(home) && !css.includes('.hm-no {') && !css.includes('.hm-head p {'), 'no section numbers or intro lines');
  const fi = section('funds');
  assert.ok(!latest.includes('class="hm-spot"') && !section('real-estate').includes('class="hm-spot"') && fi.indexOf('class="hm-spot"') > fi.indexOf('data-hm-tracker-more'), 'Spotlight ends Funds & Private Capital News, under the fund table');
  // The newsletter form posts the API's field names (contract.test.js checks them against the schema).
  assert.ok(latest.includes('<form method="post" data-fundsae-form="newsletter">') && latest.includes('name="email" required maxlength="254"') &&
    latest.includes('<input type="hidden" name="placement" value="home">') && latest.includes('name="website" tabindex="-1"'), 'Subscribe is a real form');
});

test('04 Funds & Private Capital News: figures, country tabs and a full-width fund table, then Spotlight', () => {
  const funds = section('funds');
  assert.ok(funds.includes('<a class="hm-more" href="PrivateCapitalNews.dc.html">All private capital news →</a>') && !home.includes('GCC Fund Intelligence'), 'renamed, and linked to the news page');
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
  assert.ok(!funds.includes('data-fundsae-slot="fund-activity"') && !funds.includes('data-fundsae-slot="home-funds"') && !funds.includes('hm-fi-row'), 'no fundraising activity or private capital news under the table');
  assert.ok(!homeJs.includes('function renderHomeFunds(') && !homeJs.includes('function activityRow(') && !homeJs.includes("slots('fund-activity')") && !css.includes('.hm-fi-row'), 'their code and styles are gone');
  // Styles.
  assert.ok(css.includes('.hm-fi-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));') && css.includes('.hm-fi-tab[aria-pressed="true"] { border-bottom-color: var(--accent);'), 'figures and tabs');
  for (const st of ['launched', 'raising', 'first-close', 'interim-close', 'final-close']) assert.ok(css.includes(`.hm-st--${st} {`), `status ${st} styled`);
  // The connector: live mode with no funds hides the figures and table (Spotlight stays); every link is https; figures from 15 funds.
  assert.ok(homeJs.includes("if (state.mode === 'live') box.hidden = true; else applyFundFilter(box);") && homeJs.includes('if (lead) lead.hidden = box.hidden;') && !homeJs.includes('section.hidden = box.hidden'), 'live mode with no funds hides the figures and table, and keeps Spotlight');
  assert.ok(homeJs.includes('api.setLink(a, f.sourceUrl, { httpsOnly: true })'), 'funds link to their sources over https');
  assert.ok(homeJs.includes('var FUND_SHOWN = 10;') && homeJs.includes('var FUND_FIGURES_FROM = 15;'), 'limits');
  assert.ok(homeJs.includes('var USD_PEGS = { USD: 1, AED: 3.6725, SAR: 3.75, QAR: 3.64, BHD: 0.376, OMR: 0.3845 };'), 'fixed pegs; KWD stays out');
  assert.ok(connector.includes("slots('fund-tracker').forEach(function (box) { bindFundTracker(box); applyFundFilter(box); });"), 'tabs work on the sample rows too');
  // The pure helpers.
  const pick = (from, to) => homeJs.slice(homeJs.indexOf(from), homeJs.indexOf(to));
  const lib = new Function('api', `var FUND_STATUS_IDS = ['launched', 'raising', 'first-close', 'interim-close', 'final-close'];
    ${pick('function fundAmount(', 'function fundDate(')}
    return { fundAmount: fundAmount, fundSteps: fundSteps, fundLaunched: fundLaunched, fundUpdated: fundUpdated };`)({ lang: () => 'en' });
  assert.equal(lib.fundAmount(750, 'USD'), '$750m');
  assert.equal(lib.fundAmount(1200, 'AED'), 'AED 1.2bn');
  const fund = { name: 'Falcon Ridge Credit Fund II', currency: 'USD', target: 750, raised: 750, status: 'final-close', announcedAt: '2026-12-14',
    history: [{ date: '2026-12-14', status: 'final-close', raised: 750 }, { date: '2026-06-01', status: 'launched', raised: null }, { date: '2026-10-01', status: 'interim-close', raised: 300 }] };
  assert.deepEqual(lib.fundSteps(fund).map((m) => m.date), ['2026-06-01', '2026-10-01', '2026-12-14'], 'oldest first');
  assert.deepEqual([lib.fundLaunched(fund), lib.fundUpdated(fund)], ['2026-06-01', '2026-12-14']);
  assert.deepEqual(lib.fundSteps({ ...fund, history: [] }), [{ date: '2026-12-14', status: 'final-close', raised: 750 }], 'a fund with no history is one step');
  // Arabic.
  const i18n = read('i18n.js');
  for (const k of ['Funds & Private Capital News', 'All private capital news →', 'Funds tracked', 'Not disclosed', 'Saudi Arabia']) assert.ok(i18n.includes(`    '${k}': '`), `Arabic for ${k}`);
});

test("05 GCC Economy: the IMF table and Who's Hiring; no markets headlines or Featured Partners", () => {
  const markets = section('markets');
  assert.ok(markets.includes('<h2 id="hm-05-title">GCC Economy</h2>'), 'renamed');
  assert.ok(!markets.includes('Markets &amp; regulation') && !markets.includes('home-markets') && !markets.includes('Featured Partners') && !markets.includes('sponsor-companies'), 'no markets headlines or Featured Partners');
  assert.ok(markets.indexOf('data-fundsae-slot="economy"') < markets.indexOf('data-fundsae-slot="whos-hiring"'), 'the table, then Who\'s Hiring');
  assert.ok(!homeJs.includes('renderHomeMarkets') && !css.includes('hm-mk-partners') && !css.includes('.hm-partners'), 'their code and styles are gone');
  assert.ok(css.includes('.hm-mk { display: grid; grid-template-columns: 450px minmax(0, 1fr); gap: 48px;'), 'two columns');
});

test("06 Discover & Connect: eight Industry Events across the section; Who's Hiring (twenty roles, each opening the employer's own site) sits in GCC Economy", () => {
  const discover = section('discover');
  const hiring = section('markets');
  assert.ok(home.includes('<section class="hm-sec" id="discover"') && discover.includes('<div class="hm-in">') && !home.includes('hm-in--wide') && !css.includes('.hm-in--wide'), 'the same width as the other sections');
  assert.ok(!discover.includes('Finance Careers') && !discover.includes('top-jobs') && !css.includes('.hm-jobs'), 'no Finance Careers box');
  assert.ok(discover.includes('<div class="hm-dc hm-dc--events">') && !discover.includes('whos-hiring') && css.includes('.hm-dc--events .hm-events { grid-template-columns: repeat(4, minmax(0, 1fr)); }'), 'events alone, four cards a row');
  // Industry Events: eight demo cards, filters kept.
  const events = [...discover.matchAll(/<li><span class="hm-ev-date"><b>[0-9-]+<\/b>[A-Z][a-z]{2}<\/span><div><a href="Events.dc.html">([^<]+)<\/a><span class="hm-meta">[^<]+<\/span><span class="hm-ev-tag">[^<]+<\/span><\/div><\/li>/g)];
  assert.equal(events.length, 8, 'eight demo events');
  for (const [, title] of events) assert.ok(title.endsWith(' (demo)'), `${title} is marked demo`);
  assert.ok(['city', 'month', 'pillar'].every((k) => discover.includes(`data-hm-ev="${k}"`)), 'Location, Date and Industry filters');
  assert.ok(homeJs.includes('var HOME_EVENTS = 8;') && homeJs.includes("tag.textContent = PILLAR_SHORT[ev.pillar] || ev.eventType;") && homeJs.includes("meta.textContent = [ev.city, ev.venue].filter(Boolean).join(' \\u00b7 ');"), 'eight events, with venue and industry');
  assert.ok(discover.includes('href="Events.dc.html#submit-event">List your event →'), 'events can be sent in');
  // Who's Hiring: twenty demo roles, two lists of ten read down each column.
  const rows = [...hiring.matchAll(/<li><span class="hm-wh-logo" style="background:#[0-9A-F]{6}" aria-hidden="true">[A-Z]{2}<\/span><a href="#"><span class="hm-wh-role">[^<]+<\/span><span class="hm-wh-out" aria-hidden="true">↗<\/span><span class="hm-wh-firm">([^<]+) <span class="hm-wh-city">· [^<]+<\/span><\/span><\/a><\/li>/g)];
  assert.equal(rows.length, 20, 'twenty demo roles');
  for (const [, employer] of rows) assert.ok(employer.endsWith(' (demo)'), `${employer} is marked demo`);
  assert.ok(hiring.includes('<h3 id="whos-hiring-title">Who’s Hiring in Private Capital?</h3><a class="hm-more" href="Careers.dc.html">All jobs →</a>') && hiring.includes('Each role opens on the employer’s own site.') && hiring.includes('href="PostJob.dc.html">Post a job →'), 'heading, note, jobs links');
  assert.ok(css.includes('.hm-wh-list { columns: 2; column-gap: 28px;') && css.includes('break-inside: avoid;'), 'two lists, read down each column');
  const phone = css.slice(css.indexOf('@media (max-width: 560px)'));
  assert.ok(phone.includes('.hm-events li:nth-child(n+5), .hm-wh-list li:nth-child(n+11) { display: none; }') && phone.includes('.hm-wh-list { columns: 1; }'), 'phones: four events and ten roles');
  const fn = homeJs.slice(homeJs.indexOf('var WHOS_HIRING_SHOWN'), homeJs.length);
  assert.ok(fn.includes('var WHOS_HIRING_SHOWN = 20;') && fn.includes("api.items(list, api.valid.hiringRole, \"Who's Hiring\")"), 'twenty validated roles');
  assert.ok(fn.includes('return !r.endDate || r.endDate >= today;'), 'a role leaves after its end date');
  assert.ok(fn.includes('if (!api.setLink(a, r.url, { httpsOnly: true })) return null;'), 'https links to the employer, in a new tab');
  assert.ok(read('i18n.js').includes("'Who’s Hiring in Private Capital?': ") && read('i18n.js').includes("'List your event →': ") && read('i18n.js').includes("'GCC Economy': "), 'Arabic text');
});

test('03 Business Grants & Funding: a lead line, tabs by kind with counts, six cards with the featured one large', () => {
  const grants = section('grants');
  assert.ok(grants.includes('<p class="hm-gx-lead">Grants, loans, investment and trade finance for UAE businesses'), 'lead line');
  assert.deepEqual([...grants.matchAll(/data-hm-kind="([a-z]*)"/g)].map((m) => m[1]), ['', 'grant', 'loan', 'equity', 'trade', 'support'], 'tabs: All and the five kinds');
  assert.ok(grants.includes('data-hm-kind="support" aria-pressed="false" hidden>'), 'Support waits for a support programme');
  assert.ok(grants.includes('<a class="hm-more" href="FundingDirectory.dc.html">Open the directory →</a>') && !grants.includes('GrantsFunding.dc.html#funding-programmes'), 'links go to the directory');
  assert.equal((grants.match(/class="hm-gx-more" href="FundingDirectory\.dc\.html#p-[a-z0-9-]+"/g) || []).length, 6, 'View details opens the card in the directory');
  assert.ok(homeJs.includes("more.href = 'FundingDirectory.dc.html#p-' + p.id;"), 'published cards link to their directory entry');
  assert.ok(!grants.includes('gx-find') && !grants.includes('gx-stats') && !/<select/.test(grants), 'no finder bar or figures');
  assert.equal((grants.match(/<article class="hm-gx-card/g) || []).length, 6, 'six built-in cards');
  assert.equal((grants.match(/hm-gx-card--feat/g) || []).length, 1, 'one large featured card');
  assert.ok(grants.includes('href="PartnerWithUs.dc.html">List your programme</a>') && grants.includes('href="FundingDirectory.dc.html"><span>See all</span> <span data-hm-gx-all>15</span> <span>programmes →</span>'), 'list your programme, see all');
  assert.ok(css.includes('.hm-gx-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));') && css.includes('.hm-gx-card--feat { grid-column: span 2; grid-row: span 2;'), 'three columns, the featured card two by two');
  assert.ok(!css.includes('.hm-dir') && !css.includes('.hm-card ') && !homeJs.includes("'\\u2713 Checked '"), 'the old five-across cards are gone');
  assert.ok(homeJs.includes('var HOME_PROGRAMMES = 6;') && homeJs.includes('picked.forEach(function (p, i) { grid.appendChild(homeProgrammeCard(p, homeGrants.titles, i === 0 && p.featured)); });'), 'six, featured first and large');
  assert.ok(homeJs.includes('if (api.setLink(apply, p.url, { httpsOnly: true })) {'), 'Apply opens the provider over https');
  assert.ok(homeJs.includes("if (!programmes.length) { if (state.mode === 'live') box.hidden = true; return; }"), 'live mode hides the cards without programmes');
  // The built-in cards are the published programmes in the order the connector shows them.
  const content = JSON.parse(readFileSync(path.join(repo, 'backend', 'config', 'content.json'), 'utf8')).grants.programmes;
  const order = content.filter((p) => p.featured).concat(content.filter((p) => !p.featured)).slice(0, 6).map((p) => p.provider);
  assert.deepEqual([...grants.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1].replace(/&amp;/g, '&')), order, 'built-in cards match the published programmes');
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
  const imgs = [...home.matchAll(/<img [^>]*>/g)].map((m) => m[0]).filter((t) => !t.includes('img/hero-1440x320.webp'));
  for (const tag of imgs) assert.ok(tag.includes('loading="lazy"'), `lazy: ${tag.slice(0, 80)}`);
  // Spotlight pictures are backgrounds: held until the row is near the window.
  assert.ok(css.includes('.fx-lazy-bg, .fx-lazy-bg * { background-image: none !important; }') && home.includes("document.querySelectorAll('main.hm .hm-spot')") &&
    home.includes("{ rootMargin: '100% 0px' }") && home.includes("entry.target.classList.remove('fx-lazy-bg');"), 'Spotlight pictures load about one screen ahead');
  assert.ok(connector.includes("var HERO_ART = { photo: 'hero-1440x320.webp',"), 'connector default hero photo is WebP');
  // The hero pictures: 1440 × 320 and, on phones, 750 × 500, WebP, under 250 KB.
  for (const f of ['hero-1440x320.webp', 'hero-750x500.webp']) assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', f)).size < 250 * 1024, `${f} under 250 KB`);
});

test('phones: sections stack and wide tables scroll inside their box', () => {
  assert.ok(css.includes('@media (max-width: 980px)') && css.includes('@media (max-width: 560px)'), 'breakpoints');
  assert.ok(css.includes('.hm-scroll { overflow-x: auto; }') && section('funds').includes('<div class="hm-scroll">'), 'the tracker table scrolls in its box');
  const phone = css.slice(css.indexOf('@media (max-width: 560px)'));
  assert.ok(phone.includes('.hm-re, .hm-dc { grid-template-columns: minmax(0, 1fr); }'), 'one column on phones');
});

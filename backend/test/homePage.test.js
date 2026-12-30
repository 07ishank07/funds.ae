// The home page (frontend_demo/this.html), led by funding: plain HTML like every other page, the shared header and a photo
// banner, then eight sections filled by js/fundsae-connector.js (Top Videos by js/fundsae-media.js) with textContent only.
// Styles in frontend_demo/site.css (shared), page-banner.css (photo banner) and home.css (home, Jobs, Watch & Learn).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8').replace(/\r\n/g, '\n'); // Windows checkouts use CRLF
const home = read('frontend_demo', 'this.html');
// The shared look, the banner and the home layout, in the order the page loads them.
// Pages with the shorter banner: file, photo, where the button goes.
const PAGE_BANNERS = [['News.dc.html', 'news', '#topics'], ['Jobs.dc.html', 'jobs', '#jobs'], ['Videos.dc.html', 'watch', '#library']];
const bannerOf = (html) => html.slice(html.indexOf('<section class="hm-hero hm-hero--page"'), html.indexOf('</section>', html.indexOf('<section class="hm-hero hm-hero--page"')));
const css = read('frontend_demo', 'site.css') + read('frontend_demo', 'page-banner.css') + read('frontend_demo', 'home.css');
const connector = read('js', 'fundsae-connector.js');
const homeJs = connector.slice(connector.indexOf('/* --------------------------- Home page: its sections'), connector.indexOf('/* ------------------------------------ main'));

const SECTIONS = [
  ['grants', 'Funding programmes'],
  ['browse', 'Browse by type'],
  ['top-news', 'Fund News'],
  ['funds', 'Funds Update'],
  ['economy', 'Gulf economy'],
  ['jobs', 'Jobs &amp; Internships'],
  ['watch', 'Top Videos'],
  ['events', 'Events']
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
  assert.ok(home.includes('<link rel="stylesheet" href="site-header.css?v=8">\n<link rel="stylesheet" href="site.css?v=3">\n<link rel="stylesheet" href="page-banner.css?v=1">\n<link rel="stylesheet" href="home.css?v=21">') && !home.includes('href="hero-banner.css') && !home.includes('href="funds-update.css'), 'shared header, site and home styles only');
  assert.ok(home.includes('family=Inter:wght@400;500;600;700;800&display=swap') && !/@font-face|font\/woff2/.test(home + css), 'Inter from the font link, no embedded fonts');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'this.html')).size < 300 * 1024, 'home page file under 300 KB');
  const scripts = [...home.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ['../i18n.js', '../js/fundsae-api.js', '../js/fundsae-media.js', '../js/fundsae-connector.js', '../js/fundsae-forms.js', '../js/fundsae-header.js'], 'site scripts, the API first');
});

/** A tiny stand-in for the page's DOM, enough to run the connector's own card builders. */
class El {
  constructor(tag) { Object.assign(this, { tag, kids: [], attrs: {}, hidden: false, className: '', own: '' }); }
  get textContent() { return this.own + this.kids.map((k) => k.textContent).join(''); }
  set textContent(v) { this.own = String(v); this.kids = []; }
  appendChild(k) { this.kids.push(k); return k; }
  append(...kids) { kids.forEach((k) => this.appendChild(typeof k === 'string' ? { textContent: k } : k)); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  closest() { return this; }
  all(cls) { return this.kids.flatMap((k) => (k.all ? [...((k.className || '').split(' ').includes(cls) || k.tag === cls ? [k] : []), ...k.all(cls)] : [])); }
}
const httpsUrl = (v) => (typeof v === 'string' && v.startsWith('https://') ? v : null);
/** The programme cards as the connector builds them, in the given site mode; ticks: which banner lines then show. */
function grantsLib(mode) {
  const grid = new El('div');
  const ticks = ['links', 'checked'].map((name) => Object.assign(new El('li'), { hidden: true, attrs: { 'data-hm-tick': name } }));
  const code = connector.slice(connector.indexOf('  var HOME_PROGRAMMES = 6;'), connector.indexOf('  /** Browse by type: the words'));
  const setLink = (a, url) => (httpsUrl(url) ? ((a.href = url), true) : false);
  const lib = new Function('shownIn', 'state', 'api', 'document', 'slots', 'newEl', 'truncate', 'directoryDate', 'sponsorLink', 'GRANT_KINDS', 'GRANT_PLACES', `${code}; return { homeGrants, renderHomeProgrammes, drawHomeGrants };`)(
    (box, usual) => box.shown || usual, { mode }, { setLink, httpUrl: httpsUrl }, { createTextNode: (t) => ({ textContent: t }), querySelectorAll: () => ticks }, (name) => (name === 'grants-directory' ? [grid] : []),
    (tag, cls, text) => Object.assign(new El(tag), { className: cls || '', own: text || '' }), (t) => t, (d) => d || '', (a, item) => setLink(a, item.url), { grant: 'Grant' }, { uae: 'UAE-wide' });
  const shown = () => ticks.filter((t) => !t.hidden).map((t) => t.attrs['data-hm-tick']);
  return { ...lib, grid, shown };
}
const programme = (id, more = {}) => ({ id, provider: id, kind: 'grant', place: 'uae', description: 'About it.', featured: false, ...more });

test('the banner sits under the header: photo, headline, one button, and only promises that are true', () => {
  const heroAt = home.indexOf('<section class="hm-hero" aria-labelledby="fx-hero-title" data-fundsae-slot="home-hero" data-hm-hero>');
  assert.ok(heroAt > home.indexOf('<header class="fxb">') && heroAt < home.indexOf('<main class="hm">'), 'between the header and the sections');
  const hero = home.slice(heroAt, home.indexOf('</section>', heroAt));
  assert.ok(hero.includes('<h1 id="fx-hero-title" class="fx-hero-title">Find funding for your UAE business</h1>'), 'the headline is the page h1');
  assert.ok(hero.includes('<a class="fx-hero-btn" href="#grants"><span>See funding programmes</span></a>') && !hero.includes('<input'), 'one button, no search box');
  assert.ok(hero.includes('<li>Free to use</li><li data-hm-tick="links" hidden>') && hero.includes('<li data-hm-tick="checked" hidden>'), 'the other two lines wait for the programmes');
  for (const f of ['home-hero-1400x880.webp', 'home-hero-1035x880.webp']) {
    assert.ok(hero.includes(`img/${f}`) && statSync(path.join(repo, 'frontend_demo', 'img', f)).size < 250 * 1024, `${f} under 250 KB`);
    assert.ok(read('frontend_demo', 'img', 'CREDITS.md').includes(f), `${f} is credited`);
  }
  const fill = connector.slice(connector.indexOf('function renderHomeHero('), connector.indexOf('function renderHero('));
  assert.ok(fill.includes("cdn\\.sanity\\.io") && fill.includes("'?w=1400&h=880&fit=crop&fm=webp&q=80'") && fill.includes('btn.hidden = false'), 'a Sanity photo is cut to size; without a button in Sanity the built-in one stays');
});

test('eight sections in order, funding first, each with a plain heading', () => {
  assert.deepEqual([...home.matchAll(/<section class="hm-sec[^"]*" id="([a-z-]+)"/g)].map((m) => m[1]), SECTIONS.map(([id]) => id));
  for (const [id, title] of SECTIONS) assert.match(section(id), new RegExp(`<h2 id="[a-z-]+">${title}</h2>`), `${id}: heading`);
  assert.ok(!/class="hm-no"|Paid placement/.test(home), 'no section numbers, no Paid placement text');
});

test('every section has its data hooks, and the connector fills each one', () => {
  const slotsOn = (id) => [...section(id).matchAll(/data-fundsae-slot="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(slotsOn('grants'), ['grants-directory']);
  assert.deepEqual(slotsOn('browse'), ['funding-types']);
  assert.deepEqual(slotsOn('economy'), ['economy']);
  assert.deepEqual(slotsOn('top-news'), ['home-editors-pick', 'home-top-stories', 'home-latest', 'sponsor-posts']);
  assert.deepEqual(slotsOn('funds'), ['fund-list']);
  assert.deepEqual(slotsOn('jobs'), ['whos-hiring', 'graduate-roles']);
  assert.deepEqual(slotsOn('events'), ['home-events']);
  assert.ok(section('watch').includes('data-vp-top hidden') && section('watch').includes('data-vp-top-row'), 'Top Videos is filled by the media script');
  for (const slot of [...home.matchAll(/data-fundsae-slot="([a-z-]+)"/g)].map((m) => m[1])) assert.ok(connector.includes(`slots('${slot}')`), `connector fills ${slot}`);
});

test('the Studio starts from the page as built: same sections, order, headings, lines and link texts', async () => {
  const studio = await import('../../studio/schemaTypes/rules.js');
  const { HOME_SECTIONS } = await import('../src/contracts/models.js');
  const built = [...home.matchAll(/<section class="hm-sec[^"]*" id="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(built, studio.HOME_SECTIONS.map((s) => s.value), 'every section on the page can be managed');
  assert.deepEqual(Object.keys(HOME_SECTIONS), studio.HOME_SECTIONS.map((s) => s.value));
  const plain = (s) => s.replace(/&amp;/g, '&');
  for (const s of studio.HOME_SECTIONS) {
    const html = section(s.value);
    assert.equal(plain(html.match(/<h2[^>]*>([^<]+)<\/h2>/)[1]), s.title, `${s.value}: heading`);
    const intro = html.match(/<p class="hm-lead">([^<]+)<\/p>/);
    assert.equal(intro ? plain(intro[1]) : null, s.intro, `${s.value}: line under the heading`);
    const link = html.match(/<div class="hm-head">.*?<a class="hm-more" href="[^"]+">([^<]+) →<\/a><\/div>\n/);
    assert.equal(link ? plain(link[1]) : null, s.link, `${s.value}: link text`);
    assert.deepEqual(HOME_SECTIONS[s.value], { intro: s.intro !== null, link: s.link !== null, count: 'count' in s }, `${s.value}: what it has a place for`);
  }
});

test('the layout and hero forms open filled in, not empty', () => {
  // Sections cannot be added by hand in the Studio, so an empty form could never be published.
  const config = read('studio', 'sanity.config.js');
  const structure = read('studio', 'structure.js');
  assert.ok(config.includes("const START_FILLED = new Set(['homePage', 'homeHero'])") && config.includes('START_FILLED.has(t.schemaType)'), 'their templates are kept');
  for (const type of ['homePage', 'homeHero']) assert.ok(structure.includes(`documentId('${type}').initialValueTemplate('${type}')`), `${type}: opened with its template`);
});

test('the layout from Sanity renames, orders and hides sections, and a hidden one stays hidden', () => {
  const code = connector.slice(connector.indexOf('Home page layout ---'), connector.indexOf('Gulf Economy ---'));
  assert.ok(code.length > 1000 && !/innerHTML|insertAdjacentHTML|outerHTML/.test(code), 'textContent only');
  assert.ok(connector.includes('renderHomeLayout(doc.homePage);') && connector.includes('writeHomeLayout();\n    writePageBanner();\n    writeHomeEvents();\n    if (fundList)'), 'applied with the content, rewritten when the language changes');
  assert.ok(code.includes("el.setAttribute('data-hm-off', '')") && css.includes('.hm-sec[data-hm-off] { display: none; }'), 'its own marker: other scripts clear "hidden" as they fill sections');
  for (const file of [connector.replace(code, ''), read('js', 'fundsae-media.js')]) assert.ok(!file.includes('data-hm-off'), 'nothing else touches the marker');
  assert.ok(code.includes('keeping the built-in layout'), 'a layout that does not match the page is ignored');
});

test('the old home boxes are gone: Spotlight, Real Estate & Infrastructure, Top Tweets, Careers and Grants banners, Partners strip', () => {
  for (const gone of ['tweets-title', 'social-highlights', 'fx-careers-banner', 'gf-promo', 'data-fundsae-partners', 'fx-pillars', 'Beyond Real Estate', 'fx-founding', 'UAE Stories', 'thought-leaders', 'home-voice', 'Industry Voices', 'market-figures', 'Investment data', 'Discover &amp; Connect', 'Watch &amp; Learn</h2>', 'data-vp-strip', 'home-re', 'GCC Economy', 'Top News', 'hm-gx', 'hm-fi', 'fx-platinum', 'Spotlight', 'hm-spot', 'sponsor-platinum']) {
    assert.ok(!home.includes(gone), `no ${gone}`);
  }
  for (const fn of ['function renderNews(', 'function renderTiles(', 'function renderPillarTiles(', 'function renderGccEconomy(', 'function renderHighlights(', 'function renderThoughtLeaders(', 'function renderHomeVoice(', "slots('events-feature')", "slots('market-figures')", 'function renderHomeRealEstate(', "slots('home-re')", 'function renderSpotlight(', "slots('sponsor-platinum')"]) {
    assert.ok(!connector.includes(fn), `connector no longer has ${fn}`);
  }
});

test('Fund News: the editors pick, four top stories, latest by country; paid places are marked', () => {
  // Editor's selection: the pin (UAE stories only), else the first featured story, else the newest.
  assert.ok(homeJs.includes("return s.id === siteSettings.topUaeStoryId && regionOf(s) === 'News';") &&
    homeJs.includes('return pinned || stories.filter(function (s) { return s.featured; })[0] || stories[0] || null;'), 'pick order');
  assert.ok(connector.includes('if (homeNews.stories) renderHomeNews(homeNews.stories);'), 'the pin, arriving with content.json, redraws the pick');
  assert.ok(homeJs.includes('var HOME_TOP_STORIES = 4;') && homeJs.includes('var HOME_LATEST_STEP = 6;'), 'four top stories, then six latest at a time');
  // Latest news: country tabs, no search box and no region or topic chips; each row carries its countries.
  const latest = section('top-news');
  assert.deepEqual([...latest.matchAll(/data-hm-country="([A-Z]*)"/g)].map((m) => m[1]), ['', 'AE', 'SA', 'QA', 'KW', 'BH', 'OM']);
  assert.ok(latest.includes('<div class="hm-tabs" role="group" aria-label="Filter the headlines by country">'), 'tabs');
  assert.ok(!latest.includes('data-hm-search') && !latest.includes('data-hm-region') && !latest.includes('data-hm-topic') && !homeJs.includes('data-hm-search'), 'no search box or chips');
  assert.ok(homeJs.includes("li.setAttribute('data-country', countriesOf(story).join(' '));"), 'rows carry their countries');
  for (const c of ['AE', 'SA', 'QA', 'KW', 'BH', 'OM']) assert.ok(latest.includes(`<li data-country="${c}">`), `a sample row for ${c}`);
  const countriesOf = new Function(`${homeJs.slice(homeJs.indexOf('var HOME_COUNTRY_WORDS'), homeJs.indexOf('/** Latest by country: the buttons'))}; return countriesOf;`)();
  assert.deepEqual(countriesOf({ headline: 'Falcon Ridge closes fund', geography: [{ id: 'uae' }] }), ['AE']);
  assert.deepEqual(countriesOf({ headline: 'Riyadh developer and Doha fund agree deal', summary: 'The Kuwaiti and Omani partners join.' }), ['SA', 'QA', 'KW', 'OM']);
  assert.deepEqual(countriesOf({ headline: 'Manama fintech raises $12m', geography: [{ id: 'gcc' }] }), ['BH']);
  assert.deepEqual(countriesOf({ headline: 'London property fund raises $400m', geography: [{ id: 'uk' }] }), []);
  assert.ok(read('i18n.js').includes("'No stories from this country yet. Check back soon.':") && css.includes('.hm-tab[aria-pressed="true"]'), 'Arabic and styles');
  // Every headline names its publisher; the source links come from the API's URL checks.
  assert.ok(homeJs.includes("meta.appendChild(document.createTextNode(story.source + (age ? ' \\u00b7 ' + age : '')));"), 'source on every row');
  assert.ok(homeJs.includes('api.setLink(a, story.url);') && homeJs.includes("a.href = 'news/' + story.slug + '.html';"), 'a story page, else the original article');
  // Paid places are named as sponsored.
  assert.ok(latest.includes('<h3 id="sponsored-title">Sponsored Posts</h3>'), 'Sponsored Posts');
  assert.equal((latest.match(/<li class="fx-sp">/g) || []).length, 4, 'four sample posts');
  // The newsletter form posts the API's field names (contract.test.js checks them against the schema).
  assert.ok(latest.includes('<form method="post" data-fundsae-form="newsletter">') && latest.includes('name="email" required maxlength="254"') &&
    latest.includes('<input type="hidden" name="placement" value="home">') && latest.includes('name="website" tabindex="-1"'), 'Subscribe is a real form');
});

test('story pictures: the publisher\'s only when the API gives one, else our own, matched and never twice', () => {
  const pictures = homeJs.slice(homeJs.indexOf('var HOME_PHOTOS'), homeJs.indexOf('var HOME_TOP_STORIES'));
  const pick = new Function('has', `${pictures}; ${homeJs.slice(homeJs.indexOf('function libraryPhoto('), homeJs.indexOf('/** The publisher'))}; return { libraryPhoto, HOME_PHOTOS, HOME_ANY_PHOTO };`)((o, k) => Object.hasOwn(o, k));
  const used = [];
  assert.equal(pick.libraryPhoto({ assetClasses: [{ id: 'data-centres' }], pillar: 'funds' }, used), 're/alt-01-data-centres', 'the asset class decides first');
  for (let i = 0; i < 4; i += 1) pick.libraryPhoto({ topic: 'private-credit', pillar: 'private-capital' }, used);
  assert.equal(new Set(used).size, 5, 'five stories, five pictures');
  const shown = homeJs.slice(homeJs.indexOf('function storyPicture('), homeJs.indexOf('function renderHomePick('));
  assert.ok(shown.includes('api.imageUrl(story.imageUrl)') && shown.includes('img.onerror') && shown.includes("img.referrerPolicy = 'no-referrer'"), 'a publisher picture that does not load gives way to ours');
  for (const name of new Set([...Object.values(pick.HOME_PHOTOS).flat(), ...pick.HOME_ANY_PHOTO])) {
    for (const f of [`${name}.jpg`, name === 're-commercial' ? 're-commercial-card.webp' : `${name}.webp`]) assert.ok(existsSync(path.join(repo, 'frontend_demo', 'img', f)), `${f} exists`);
  }
});

test('Funds Update: six sample funds, marked as samples, with the full table on Find Funding', () => {
  const funds = section('funds');
  const managers = [...funds.matchAll(/<span class="hm-mgr">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.equal(managers.length, 6);
  for (const m of managers) assert.ok(m.endsWith(' (demo)'), `${m} is marked demo`);
  assert.ok(funds.includes('data-hm-sample>Sample funds</span>') && funds.includes('href="GrantsFunding.dc.html#funds-update">All funds →</a>') && funds.includes('data-fundsae-limit="6"'), 'sample label, link and limit');
  const fill = homeJs.slice(homeJs.indexOf('function renderFundList('), homeJs.indexOf('function renderFundTracker('));
  assert.ok(fill.includes("if (state.mode === 'live') section.hidden = true; return;") && fill.includes('section.hidden = !funds.length;') && fill.includes('sample.hidden = true;'), 'live mode with no funds hides it; real funds drop the sample label');
  assert.ok(fill.includes('api.setLink(a, f.sourceUrl, { httpsOnly: true })'), 'funds link to their announcements over https');
});

test('Find Funding keeps the figures, country tabs and full fund table', () => {
  const page = read('frontend_demo', 'GrantsFunding.dc.html');
  const funds = page.slice(page.indexOf('id="funds-update"'), page.indexOf('<section class="gf-cta"'));
  const styles = read('frontend_demo', 'funds-update.css');
  for (const k of ['tracked', 'raising', 'launched', 'target', 'raised', 'since', 'left']) assert.ok(funds.includes(`data-hm-kpi="${k}"`), `figure ${k}`);
  assert.ok(funds.includes('data-hm-fi-sample>Sample figures</span>') && funds.includes('<details class="hm-fi-how"><summary>How we count</summary>'), 'sample label and how we count');
  assert.deepEqual([...funds.matchAll(/data-hm-country="([A-Z]*)"/g)].map((m) => m[1]), ['', 'AE', 'SA', 'QA', 'KW', 'BH', 'OM']);
  const rows = [...funds.matchAll(/<tr data-country="([A-Z]{2})"( hidden)?>/g)];
  assert.equal(rows.length, 16);
  assert.deepEqual(rows.map((m) => !!m[2]), rows.map((m, i) => i >= 10), 'ten rows shown');
  assert.ok(funds.includes('<b data-hm-kpi="tracked">16</b>') && funds.includes('<span>All</span> <span class="hm-fi-n">16</span>'), 'sample figures agree with the sample rows');
  for (const st of ['launched', 'raising', 'first-close', 'interim-close', 'final-close']) assert.ok(styles.includes(`.hm-st--${st} {`), `status ${st} styled`);
  assert.ok(homeJs.includes("if (state.mode === 'live') section.hidden = true; else applyFundFilter(box);"), 'live mode with no funds hides the section');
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
});

test('the career band is gone, with its counts', () => {
  for (const text of [home, css, connector, read('js', 'fundsae-media.js')]) assert.ok(!text.includes('hm-band') && !text.includes('data-hm-count="'), 'no band');
  assert.ok(!home.includes('Grow your career in private capital'), 'no band heading');
});

test("Jobs: twelve roles and six graduate roles on the home page, every role on the Jobs page, each opening the employer's own site", () => {
  const page = read('frontend_demo', 'Jobs.dc.html');
  const row = (tail) => new RegExp('<li><span class="hm-wh-logo" style="background:#[0-9A-F]{6}" aria-hidden="true">[A-Z]{2}</span><a href="https://example\\.com/" target="_blank" rel="noopener noreferrer"><span class="hm-wh-role">[^<]+</span><span class="hm-wh-out" aria-hidden="true">↗</span><span class="hm-wh-firm">([^<]+)(?: <span class="hm-wh-city">· [^<]+</span></span>|</span><span class="hm-wh-meta"><span class="hm-wh-city">[^·<]+</span>(?:<span class="hm-wh-closes" data-hm-closes-in="\\d+" hidden></span>)?</span>)</a>' + tail + '</li>', 'g');
  const count = (html) => {
    const at = html.indexOf('data-fundsae-slot="graduate-roles"');
    const rows = [...html.slice(0, at).matchAll(row(''))];
    const early = [...html.slice(at).matchAll(row('<span class="hm-wh-kind(?: hm-wh-kind--grad)?">(Internship|Graduate)</span>'))];
    for (const [, employer] of [...rows, ...early]) assert.ok(employer.endsWith(' (demo)'), `${employer} is marked demo`);
    assert.equal((html.match(/data-hm-sample>Sample roles<\/span>/g) || []).length, 2, 'both lists say Sample roles');
    return [rows.length, early.length];
  };
  const jobs = section('jobs');
  assert.deepEqual(count(jobs), [12, 6]);
  assert.deepEqual(count(page), [20, 10], 'the Jobs page lists every sample role');
  assert.ok(jobs.includes('hm-wh--cards') && jobs.includes('hm-wh--panel') && jobs.includes('href="Jobs.dc.html#graduates">See all graduate roles</a>') && page.includes('id="graduates"') && !page.includes('hm-wh--cards'), 'home: job cards, and a panel for graduate roles');
  assert.ok(jobs.includes('data-fundsae-slot="whos-hiring" data-fundsae-limit="12"') && jobs.includes('data-fundsae-slot="graduate-roles" data-fundsae-limit="6"') && !page.includes('data-fundsae-limit'), 'only the home page is limited');
  assert.ok(jobs.includes('<a class="hm-more" href="Jobs.dc.html">All jobs →</a>') && page.includes('<a href="Jobs.dc.html" aria-current="page">Jobs</a>'), 'All jobs opens the page; the header marks it');
  assert.ok(page.includes('<h1 id="page-title">Jobs and internships in Gulf finance</h1>') && page.includes('data-hm-no-roles hidden>No open roles right now.'), 'heading, and a line for when no role is open');
  assert.ok(!/Post a job|<form/i.test(jobs + page.slice(page.indexOf('<main'))), 'no Post a Job form');
  const phone = css.slice(css.indexOf('@media (max-width: 560px)'));
  assert.ok(phone.includes('.hm-wh:not(.is-all) .hm-showall { display: block; }') && homeJs.includes("box.classList.add('is-all')"), 'phones start with fewer and a Show more button');
  assert.ok(homeJs.includes('var HIRING_SHOWN_MAX = 60;') && homeJs.includes("api.items(list, api.valid.hiringRole, \"Who's Hiring\")"), 'validated roles');
  assert.ok(homeJs.includes('(!r.endDate || r.endDate >= today)'), 'a role leaves after its end date');
  assert.ok(homeJs.includes('if (!api.setLink(a, r.url, { httpsOnly: true })) return null;'), 'https links to the employer, in a new tab');
});

test('Top Videos: five cards, our own item large, paid ones labelled Sponsored', () => {
  const media = read('js', 'fundsae-media.js');
  const top = media.slice(media.indexOf('Home page: Top Videos'), media.lastIndexOf('function draw()'));
  assert.ok(top.includes('var TOP_ITEMS = 5;') && top.includes('var TOP_SPONSORED = 4;'), 'five cards, at most four paid');
  assert.ok(top.includes("v.paid ? 'Sponsored' : 'Funds.ae original'"), 'every card says which it is');
  assert.ok(top.includes('{ sponsored: true, httpsOnly: true }') && top.includes('api.imageUrl(v.image)') && top.includes("img.loading = 'lazy';") && !/innerHTML/.test(top), 'https links and pictures, lazy, textContent');
  const credits = read('frontend_demo', 'img', 'CREDITS.md');
  const photos = [...top.matchAll(/'img\/videos\/([a-z]+\.webp)'/g)].map((m) => m[1]);
  assert.equal(photos.length, 5);
  for (const f of photos) {
    assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', 'videos', f)).size < 100 * 1024, `${f} under 100 KB`);
    assert.ok(credits.includes(f), `${f} is credited`);
  }
});

test('Events: the next major event, one list of five and a small calendar, with no filters', () => {
  const events = section('events');
  const titles = [...events.matchAll(/<a class="hm-ev" href="Events\.dc\.html">.*?<strong>([^<]+)<\/strong>/g)].map((m) => m[1]);
  assert.equal(titles.length, 5, 'five sample events');
  for (const title of [...titles, events.match(/data-hm-ev-title>([^<]+)</)[1]]) assert.ok(title.endsWith(' (demo)'), `${title} is marked demo`);
  assert.ok(events.includes('data-hm-ev-cal hidden>') && events.includes('data-hm-ev-save hidden>'), 'the calendar and Add to calendar wait for the script');
  assert.ok(css.includes('  .hm-cal { display: none; }'), 'no calendar on small screens');
  assert.ok(!events.includes('<select') && !events.includes('data-hm-city'), 'no city tabs, no Date or Industry menus');
  assert.ok(events.includes('href="Events.dc.html#submit-event">List your event →'), 'events can be sent in');
  const fill = homeJs.slice(homeJs.indexOf('/* Events: the next major event'), homeJs.indexOf('/* 05 Jobs'));
  assert.ok(fill.length > 2000 && !/innerHTML|insertAdjacentHTML/.test(fill) && fill.includes('api.setLink(a, ev.url, { httpsOnly: true })'), 'textContent and https links only');
});

/** The connector's own event functions, run in the given language. */
function eventLib(lang = 'en') {
  const code = homeJs.slice(homeJs.indexOf('var HOME_EVENTS_LISTED'), homeJs.indexOf('function saveEvent'));
  return new Function('api', 'homeWords', `${code}; return { eventWhen, planHomeEvents, calendarDays, eventCalendarFile };`)({ lang: () => lang }, (en, ar) => (lang === 'ar' ? ar : en));
}
const ev = (id, startDate, endDate = null, more = {}) => ({ id, title: id, eventType: 'Forum', city: 'Dubai', venue: null, organiser: null, url: null, featured: false, startDate, endDate, ...more });

test('Events: which event leads and which are listed', () => {
  const { planHomeEvents } = eventLib();
  const list = [ev('late', '2026-12-28', '2027-01-06'), ev('a', '2027-01-04'), ev('b', '2027-01-11', null, { featured: true }), ev('c', '2027-03-01'), ev('d', '2027-04-01'), ev('e', '2027-05-01'), ev('f', '2027-06-01')];
  const plan = planHomeEvents(list);
  assert.equal(plan.lead.id, 'b', 'the first coming event marked Featured');
  assert.deepEqual(plan.next.map((e) => e.id), ['late', 'a', 'c', 'd', 'e'], 'the next five, in date order');
  assert.equal(planHomeEvents([ev('x', '2027-01-04'), ev('y', '2027-01-05')]).lead.id, 'x', 'otherwise the next event');
  assert.deepEqual(planHomeEvents([]), { lead: null, next: [] });
});

test('Events: dates read correctly on one day, over days and across months and years', () => {
  const { eventWhen } = eventLib();
  assert.deepEqual(eventWhen(ev('a', '2027-01-25')), { day: '25 Jan', week: 'Mon' });
  assert.deepEqual(eventWhen(ev('a', '2027-01-11', '2027-01-15')), { day: '11–15 Jan', week: 'Mon–Fri' });
  assert.equal(eventWhen(ev('a', '2027-01-11', '2027-01-15'), true).day, '11–15 January 2027');
  assert.equal(eventWhen(ev('a', '2027-01-25'), true).day, '25 January 2027');
  assert.deepEqual(eventWhen(ev('a', '2026-12-28', '2027-01-01')), { day: '28 Dec – 1 Jan', week: 'Mon–Fri' });
  assert.equal(eventWhen(ev('a', '2026-12-28', '2027-01-01'), true).day, '28 December 2026 – 1 January 2027');
  assert.equal(eventWhen(ev('a', '2027-01-28', '2027-02-02'), true).day, '28 January – 2 February 2027');
  assert.match(eventLib('ar').eventWhen(ev('a', '2027-01-11', '2027-01-15'), true).day, /11–15 [؀-ۿ]+/, 'Arabic months');
});

test('Events: the calendar starts on Monday and marks every day of an event', () => {
  const { calendarDays } = eventLib();
  const days = calendarDays('2027-01', [ev('a', '2026-12-30', '2027-01-01'), ev('b', '2027-01-31')]);
  assert.equal(days.length, 35);
  assert.equal(days[0].date, '2026-12-28');
  assert.deepEqual(days.filter((d) => d.events.length).map((d) => d.date), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-31']);
  assert.equal(days.filter((d) => !d.out).length, 31);
  assert.equal(calendarDays('2027-02', []).length, 28, 'February 2027 fits four weeks exactly');
});

test('Events: the calendar file is valid and safe', () => {
  const { eventCalendarFile } = eventLib();
  const file = eventCalendarFile(ev('forum', '2027-01-28', '2027-01-31', { title: 'Funds, Credit; and\nCapital ' + 'منتدى '.repeat(20), venue: 'Hall 1', organiser: 'Demo Co', url: 'https://example.com/e' }), new Date('2026-12-30T09:00:00.123Z'));
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && file.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  assert.ok(file.includes('DTSTAMP:20261230T090000Z\r\n') && file.includes('DTSTART;VALUE=DATE:20270128\r\nDTEND;VALUE=DATE:20270201\r\n'), 'all-day dates, the end is the day after');
  assert.ok(file.includes('SUMMARY:Funds\\, Credit\\; and Capital') && file.includes('LOCATION:Hall 1\\, Dubai\r\n') && file.includes('URL:https://example.com/e\r\n'), 'escaped, one line per field');
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, 'at most 75 bytes a line');
  assert.ok(!eventCalendarFile(ev('x', '2027-01-28', null, { url: 'javascript:alert(1)' }), new Date()).includes('URL:'), 'https links only');
});

test('a job card: the city and the closing date on their own line; the Jobs page keeps its rows', () => {
  const code = connector.slice(connector.indexOf('  function writeCloses('), connector.indexOf('  /** Phones show part of each list'));
  assert.ok(!/innerHTML/.test(code), 'text only');
  const make = (tag) => Object.assign(new El(tag), { className: '', own: '' });
  const row = new Function('document', 'api', 'initials', 'EARLY_LABEL', `${code}; return hiringRow;`)(
    { createElement: make }, { setLink: (a, url) => Boolean(httpsUrl(url)), hex: () => null, dubaiToday: () => '2026-12-30' }, () => 'EC', { graduate: 'Graduate' });
  const role = { role: 'Analyst', employer: 'Employer Co', city: 'Dubai', url: 'https://employer.example/1', endDate: '2027-01-05', level: 'experienced' };
  const words = (li, cls) => li.all(cls).map((e) => e.textContent).join('|');
  assert.deepEqual([words(row(role, true), 'hm-wh-city'), words(row(role, true), 'hm-wh-closes')], ['Dubai', 'Closes 5 Jan']);
  assert.equal(words(row({ ...role, endDate: null }, true), 'hm-wh-closes'), '', 'no closing date: nothing');
  assert.deepEqual([words(row(role, false), 'hm-wh-city'), words(row(role, false), 'hm-wh-closes')], ['· Dubai', '']);
  assert.equal(row({ ...role, url: 'http://employer.example/1' }, true), null, 'https links only');
});

test('every line on the home page and the Jobs page has Arabic', () => {
  const i18n = read('i18n.js');
  const keys = new Set([...i18n.matchAll(/^ {4}'((?:[^'\\]|\\.)*)':/gm)].map((m) => m[1].replace(/\\'/g, "'")));
  // Names and headlines (samples, stories, sponsors) stay as written; the sections below are the page's own words.
  const own = (html) => html.replace(/<!--[^]*?-->|<svg[^]*?<\/svg>/g, '')
    .replace(/<(ul|ol|tbody) [^>]*(?:hm-feed|hm-wh-list|hm-sp-list|home-top-stories|data-hm-fund-rows|data-hm-ev-list)[^]*?<\/\1>/g, '')
    .replace(/<ol>[^]*?<\/ol>|<div class="hm-fp-grid"[^]*?(?=<\/section>)|<h3 class="hm-pick-title">[^]*?<\/h3>|<p class="hm-pick-sum">[^]*?<\/p>|<span class="hm-pick-src">[^]*?<\/span>|<strong class="hm-spot-title">[^]*?<\/strong>|<[a-z0-9]+ [^>]*data-hm-ev-(?:title|date|place|about)>[^<]*(?=<)|<a data-econ-source[^]*?<\/a>/g, '')
    .replace(/<[^>]+>/g, '\n').replace(/&amp;/g, '&').split('\n').map((x) => x.trim()).filter((x) => /[A-Za-z]{3}/.test(x) && !/ \(demo\)$/.test(x) && x !== 'Leave this empty');
  const jobs = read('frontend_demo', 'Jobs.dc.html');
  const lines = [...own(home.slice(home.indexOf('<section class="hm-hero"'), home.indexOf('</main>'))), ...own(jobs.slice(jobs.indexOf('<main'), jobs.indexOf('</main>'))), ...PAGE_BANNERS.flatMap(([f]) => own(bannerOf(read('frontend_demo', f)))), 'Business funding and fund news for the UAE and Gulf', 'Jobs', 'Find Funding'];
  assert.ok(lines.length > 60, 'lines found');
  for (const line of [...lines, 'Sample', 'Sponsored', 'Official page', 'View details', 'Advertisement', 'Visit website ↗', 'Visit event page', 'Add to calendar', 'See all events', 'Growth', 'Inflation', 'Graduate', 'Internship', 'Closes', 'Video', 'Podcast', 'Interview', 'Event']) assert.ok(keys.has(line), `Arabic for "${line}"`);
});

test('Funding programmes: six cards, featured first, and samples say Sample', () => {
  const grants = section('grants');
  const cards = [...grants.matchAll(/<article class="hm-fp">[^]*?<\/article>/g)].map((m) => m[0]);
  assert.equal(cards.length, 6, 'six built-in cards');
  for (const card of cards) assert.ok(card.includes('<span class="hm-tag">Sample</span>') && /href="FundingDirectory\.dc\.html#p-[a-z0-9-]+">View details/.test(card), 'each is a labelled sample opening its directory entry');
  // The built-in cards are the published programmes in the order the connector shows them.
  const content = JSON.parse(read('backend', 'config', 'content.json')).grants.programmes;
  const order = content.filter((p) => p.featured).concat(content.filter((p) => !p.featured)).slice(0, 6).map((p) => p.provider);
  assert.deepEqual(cards.map((c) => c.match(/<h3>([^<]+)<\/h3>/)[1].replace(/&amp;/g, '&')), order, 'they match the published programmes');
  // As drawn by the connector.
  const demo = grantsLib('demo');
  demo.renderHomeProgrammes([...'abcdefg'].map((id) => programme(id)).concat(programme('star', { featured: true, url: 'https://example.ae/', amount: 'AED 50,000', eligibility: 'SMEs', lastChecked: '1 Dec 2026' })));
  assert.deepEqual(demo.grid.kids.map((c) => c.all('h3')[0].textContent), ['star', 'a', 'b', 'c', 'd', 'e'], 'featured first, six in all');
  assert.deepEqual(demo.grid.kids.map((c) => c.all('hm-tag').length), [0, 1, 1, 1, 1, 1], 'only programmes without an official link say Sample');
  const [star, plain] = demo.grid.kids;
  assert.ok(/AED 50,000/.test(star.textContent) && /Last checked: 1 Dec 2026/.test(star.textContent) && /Official page/.test(star.textContent), 'details, date and official link');
  assert.ok(/View details/.test(plain.textContent) && !/Last checked/.test(plain.textContent) && /About it\./.test(plain.textContent), 'nothing claimed that is not there');
  const live = grantsLib('live');
  live.renderHomeProgrammes([programme('a')]);
  assert.equal(live.grid.kids[0].all('hm-tag').length, 0, 'no Sample label in live mode');
});

test('a sponsored listing takes the third card and is labelled', () => {
  const lib = grantsLib('live');
  lib.homeGrants.listing = { title: 'Paid Co', label: null, blurb: 'Hello', url: 'https://paid.example/' };
  lib.renderHomeProgrammes([...'abcdefg'].map((id) => programme(id)));
  assert.deepEqual(lib.grid.kids.map((c) => c.all('h3')[0].textContent), ['a', 'b', 'Paid Co', 'c', 'd', 'e'], 'six cards in all');
  assert.equal(lib.grid.kids[2].all('hm-tag--gold')[0].textContent, 'Sponsored');
  assert.equal(lib.grid.kids[2].textContent, 'AdvertisementSponsoredPaid CoHelloVisit website \u2197', 'said once');
  assert.ok(lib.grid.kids[2].className.includes('hm-fp--paid'));
});

test('the banner promises only what is true of every published programme', () => {
  const shown = (list) => { const lib = grantsLib('live'); lib.renderHomeProgrammes(list); return lib.shown(); };
  const full = { url: 'https://example.ae/', lastChecked: '1 Dec 2026' };
  assert.deepEqual(shown([programme('a', full), programme('b', full)]), ['links', 'checked']);
  assert.deepEqual(shown([programme('a', full), programme('b', { url: 'https://example.ae/' })]), ['links'], 'one unchecked programme');
  assert.deepEqual(shown([programme('a', full), programme('b', { lastChecked: '1 Dec 2026' })]), ['checked'], 'one without an official link');
  assert.deepEqual(shown([]), []);
});

test('Browse by type: six tiles opening Find Funding on that type', () => {
  const tiles = [...section('browse').matchAll(/<li data-hm-type="([a-z-]+)"><a href="GrantsFunding\.dc\.html\?category=([a-z-]+)"><strong>([^<]+)<\/strong>/g)];
  assert.equal(tiles.length, 6);
  const types = JSON.parse(read('backend', 'config', 'content.json')).grants.types;
  for (const [, id, param, title] of tiles) {
    assert.equal(id, param);
    assert.equal(types.find((t) => t.id === id)?.title, title, `${id} is a published type`);
  }
  assert.ok(connector.includes("newEl('span', '', 'Sponsored by')"), 'a topic sponsor is named as a sponsor');
});

test('home fillers build with textContent and validated data only', () => {
  assert.ok(homeJs.length > 5000, 'home block found');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(homeJs), 'no HTML strings');
  for (const check of ['api.valid.story', 'api.valid.event', 'api.valid.hiringRole', 'validTrackedFund']) assert.ok(homeJs.includes(check), `validated: ${check}`);
});

test('home page photos are light, and lazy below the banner', () => {
  const imgs = [...home.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
  assert.equal(imgs.length, 7, 'the banner, the large story, four top stories and the graduate panel');
  for (const tag of imgs) {
    const src = tag.match(/src="([^"]+)"/)[1];
    if (!src.includes('home-hero')) assert.ok(tag.includes('loading="lazy"'), `lazy: ${src}`);
    assert.ok(statSync(path.join(repo, 'frontend_demo', src)).size < 250 * 1024, `${src} under 250 KB`);
  }
  const re = readdirSync(path.join(repo, 'frontend_demo', 'img', 're'));
  for (const f of re.filter((n) => n.endsWith('.jpg'))) {
    const webp = f.replace(/\.jpg$/, '.webp');
    assert.ok(re.includes(webp) && statSync(path.join(repo, 'frontend_demo', 'img', 're', webp)).size < 50 * 1024, `re/${webp} exists and is under 50 KB`);
  }
  // The other pages keep the slim banner and its two pictures.
  assert.ok(connector.includes("var HERO_ART = { photo: 'hero-1440x320.webp',"), 'default banner photo');
  for (const f of ['hero-1440x320.webp', 'hero-750x500.webp']) assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', f)).size < 250 * 1024, `${f} under 250 KB`);
});

test('phones and tablets: the layout narrows in steps', () => {
  for (const w of [1000, 900, 700, 560]) assert.ok(css.includes(`@media (max-width: ${w}px)`), `${w}px`);
});

test('All News, Jobs and Watch & Learn open with the home banner in a shorter size', () => {
  for (const [file, photo, target] of PAGE_BANNERS) {
    const page = read('frontend_demo', file);
    const banner = bannerOf(page);
    assert.ok(page.includes('href="page-banner.css?v=1"'), `${file} loads the banner styles`);
    assert.equal((page.match(/<h1/g) || []).length, 1, `${file} has one h1`);
    assert.ok(/<h1 id="page-title">[^<]{10,60}<\/h1>/.test(banner) && /<p class="fx-hero-sub">[^<]{20,120}<\/p>/.test(banner), `${file}: headline and one line`);
    assert.ok(banner.includes(`<a class="fx-hero-btn" href="${target}"`) && page.includes(`id="${target.slice(1)}"`), `${file}: the button opens the content`);
    assert.ok(page.indexOf('<main') > page.indexOf(banner), `${file}: banner above the content`);
    for (const size of ['1200x531', '900x556']) {
      const [w, h] = size.split('x');
      assert.ok(banner.includes(`img/${photo}-hero-${size}.webp" ${size === '1200x531' ? 'alt="" ' : ''}width="${w}" height="${h}"`), `${file}: ${size} photo`);
      assert.ok(statSync(path.join(repo, 'frontend_demo', 'img', `${photo}-hero-${size}.webp`)).size < 250 * 1024, `${photo} ${size} is light`);
    }
    assert.ok(read('frontend_demo', 'img', 'CREDITS.md').includes(`\`${photo}-hero-*.webp\``), `${photo} photo credited`);
  }
  // The banner styles have one home, and a page with nothing to open hides its button.
  assert.ok(!read('frontend_demo', 'home.css').includes('.hm-hero') && css.includes('.hm-hero--page .hm-hero-in {'), 'styles only in page-banner.css');
  assert.ok(read('js', 'fundsae-connector.js').includes('if (see) see.hidden = none;') && read('js', 'fundsae-media.js').includes('if (watch) watch.hidden = !library.length;'), 'no roles or no videos: no button');
});

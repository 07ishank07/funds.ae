// The home page (frontend_demo/this.html): plain HTML like every other page, the shared header and the slim hero
// strip, then seven sections labelled News, Intelligence or Opportunities, filled by js/fundsae-connector.js with
// textContent only. Styles in frontend_demo/site.css (shared) and home.css (home layout). WebP photos, loaded lazily below the fold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8');
const home = read('frontend_demo', 'this.html');
// The shared look (site.css) and the home layout (home.css), in the order the page loads them.
const css = read('frontend_demo', 'site.css') + read('frontend_demo', 'home.css');
const connector = read('js', 'fundsae-connector.js');
const homeJs = connector.slice(connector.indexOf('/* --------------------------- Home page: seven sections'), connector.indexOf('/* ------------------------------------ main'));

const SECTIONS = [
  ['top-news', '01', 'Top News &amp; Latest News', ['news']],
  ['real-estate', '02', 'Real Estate &amp; Infrastructure', ['news']],
  ['funds', '03', 'Funds &amp; Private Capital', ['news', 'intel']],
  ['grants', '04', 'Business Grants &amp; Funding Resources', ['opp']],
  ['markets', '05', 'GCC Economy &amp; Market Intelligence', ['intel']],
  ['discover', '06', 'Discover &amp; Connect', ['opp']],
  ['watch', '07', 'Watch &amp; Learn', []]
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
  assert.ok(home.includes('href="site-header.css?v=3"') && home.includes('href="hero-banner.css?v=4"') && home.includes('<link rel="stylesheet" href="site.css?v=1">\n<link rel="stylesheet" href="home.css?v=2">'), 'shared header, hero, site and home styles');
  assert.ok(home.includes('family=Jost:wght@400;500;600&display=swap') && !/@font-face|font\/woff2/.test(home + css), 'Jost from the font link, no embedded fonts');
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

test('seven sections in order, labelled News, Intelligence or Opportunities; no numbers or intro lines', () => {
  const order = SECTIONS.map(([id]) => home.indexOf(`id="${id}"`));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), 'sections in order');
  for (const [id, no, title, labels] of SECTIONS) {
    const html = section(id);
    assert.ok(html.includes(`<div class="hm-head"><h2 id="hm-${no}-title">${title}</h2><`), `${id}: heading, with no number or intro line`);
    const found = [...html.matchAll(/<span class="hm-type hm-type--([a-z]+)">/g)].map((m) => m[1]);
    assert.deepEqual(found, labels, `${id}: labels`);
  }
  for (const [type, word] of [['news', 'News'], ['intel', 'Intelligence'], ['opp', 'Opportunities']]) {
    assert.ok(home.includes(`<span class="hm-type hm-type--${type}">${word}</span>`) && css.includes(`.hm-type--${type} {`), `${word} label styled`);
  }
});

test('every section has its data hooks, and the connector fills each one', () => {
  const slotsOn = (id) => [...section(id).matchAll(/data-fundsae-slot="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(slotsOn('top-news'), ['home-editors-pick', 'home-top-stories', 'home-latest', 'sponsor-posts', 'sponsor-platinum']);
  assert.deepEqual(slotsOn('real-estate'), ['home-re', 'home-re', 'home-re', 'home-re']);
  assert.deepEqual(slotsOn('funds'), ['home-funds', 'fund-tracker']);
  assert.deepEqual(slotsOn('grants'), ['grants-types-home', 'grants-directory']);
  assert.deepEqual(slotsOn('markets'), ['economy', 'home-markets', 'market-figures']);
  assert.deepEqual(slotsOn('discover'), ['top-jobs', 'home-events', 'sponsor-companies', 'home-voice']);
  assert.ok(section('watch').includes('data-vp-strip hidden') && section('watch').includes('data-vp-strip-row'), 'Watch & Learn is the media strip');
  // Real estate columns read their own sections; Infrastructure and Alternative are separate now.
  assert.deepEqual([...home.matchAll(/data-fundsae-slot="home-re" data-fundsae-sections="([a-z-]+)">\s*<h3>([^<]+)<\/h3>/g)].map((m) => [m[1], m[2]]), [
    ['residential-real-estate', 'Residential'], ['commercial-real-estate', 'Commercial'], ['infrastructure', 'Infrastructure'], ['special-alternative-real-estate', 'Alternative Assets']
  ]);
  const sections = new Set(JSON.parse(read('api', 'v1', 'taxonomy.json')).sections.map((s) => s.id));
  for (const m of home.matchAll(/data-fundsae-sections="([a-z,-]+)"/g)) for (const id of m[1].split(',')) assert.ok(sections.has(id), `section ${id} exists`);
  for (const slot of ['home-editors-pick', 'home-top-stories', 'home-latest', 'home-re', 'home-funds', 'fund-tracker', 'market-figures', 'grants-directory', 'home-markets', 'home-events', 'home-voice']) {
    assert.ok(connector.includes(`slots('${slot}')`), `connector fills ${slot}`);
  }
  assert.ok(home.includes('data-fundsae-slot="top-jobs" data-fundsae-limit="3"') && connector.includes("var limit = parseInt(ul.getAttribute('data-fundsae-limit'), 10);"), 'three Top Jobs on the home page');
});

test('the old home boxes are gone: Top Tweets, Careers and Grants banners, Partners strip, Beyond Real Estate', () => {
  for (const gone of ['tweets-title', 'social-highlights', 'fx-careers-banner', 'gf-promo', 'data-fundsae-partners', 'fx-pillars', 'Beyond Real Estate', 'fx-founding', 'UAE Stories', 'thought-leaders']) {
    assert.ok(!home.includes(gone), `no ${gone}`);
  }
  for (const fn of ['function renderNews(', 'function renderTiles(', 'function renderPillarTiles(', 'function renderGccEconomy(', 'function renderHighlights(', 'function renderThoughtLeaders(', "slots('events-feature')"]) {
    assert.ok(!connector.includes(fn), `connector no longer has ${fn}`);
  }
});

test('01: the editors pick, five top stories, filtered latest news; paid places are marked', () => {
  // Editor's selection: the pin (UAE stories only), else the first featured story, else the newest.
  assert.ok(homeJs.includes("return s.id === siteSettings.topUaeStoryId && regionOf(s) === 'News';") &&
    homeJs.includes('return pinned || stories.filter(function (s) { return s.featured; })[0] || stories[0] || null;'), 'pick order');
  assert.ok(connector.includes('if (homeNews.stories) renderHomeNews(homeNews.stories);'), 'the pin, arriving with content.json, redraws the pick');
  assert.ok(homeJs.includes('var HOME_TOP_STORIES = 5;') && homeJs.includes('var HOME_LATEST_STEP = 6;'), 'five top stories, then six latest at a time');
  // Region and topic chips; the topic chips are the pillars (Funds & Private Capital includes Wealth).
  const latest = section('top-news');
  assert.deepEqual([...latest.matchAll(/data-hm-region="([A-Za-z]*)"/g)].map((m) => m[1]), ['', 'News', 'GCC', 'Global']);
  assert.deepEqual([...latest.matchAll(/data-hm-topic="([a-z-]+)"/g)].map((m) => m[1]), ['real-estate', 'funds', 'business-funding', 'markets']);
  assert.ok(homeJs.includes("funds: ['funds', 'private-capital', 'wealth']") && homeJs.includes("li.setAttribute('data-region', regionOf(story));"), 'rows carry their region and topic');
  assert.ok(latest.includes('<input type="search" maxlength="100"') && homeJs.includes('.slice(0, 100)'), 'search box, 100 characters at most');
  // Every headline names its publisher; the source links come from the API's URL checks.
  assert.ok(homeJs.includes("meta.appendChild(document.createTextNode(story.source + (age ? ' \\u00b7 ' + age : '')));"), 'source on every row');
  assert.ok(homeJs.includes('api.setLink(a, story.url);') && homeJs.includes("a.href = 'news/' + story.slug + '.html';"), 'a story page, else the original article');
  // Paid places: every Sponsored Post (eight at most) down the column beside the news, and five Spotlight cards, both marked.
  assert.equal((latest.match(/<span class="hm-paid">Paid placement<\/span>/g) || []).length, 2, 'both paid boxes say Paid placement');
  assert.ok(!/class="hm-no"/.test(home) && !css.includes('.hm-no {') && !css.includes('.hm-head p {'), 'no section numbers or intro lines');
  assert.ok(latest.indexOf('class="hm-spot"') > latest.indexOf('</aside>'), 'Spotlight runs under the news, five across');
  // The newsletter form posts the API's field names (contract.test.js checks them against the schema).
  assert.ok(latest.includes('<form method="post" data-fundsae-form="newsletter">') && latest.includes('name="email" required maxlength="254"') &&
    latest.includes('<input type="hidden" name="placement" value="home">') && latest.includes('name="website" tabindex="-1"'), 'Subscribe is a real form');
});

test('03 and 05: the GCC Fund Tracker table and the figures worked out from it', () => {
  assert.ok(homeJs.includes("if (funds === null) { if (state.mode === 'live') box.hidden = true; return; }"), 'live mode hides the tracker until funds are published');
  assert.ok(homeJs.includes('api.setLink(a, f.sourceUrl, { httpsOnly: true })'), 'each fund links to its announcement over https');
  assert.ok(homeJs.includes('var USD_PEGS = { USD: 1, AED: 3.6725, SAR: 3.75, QAR: 3.64 };'), 'dollar total uses the Gulf pegs only');
  assert.ok(homeJs.includes("var FUND_STATUS_IDS = ['launched', 'raising', 'first-close', 'final-close'];") && homeJs.includes('hm-st--'), 'status pills');
  for (const s of ['launched', 'raising', 'first-close', 'final-close']) assert.ok(css.includes(`.hm-st--${s} {`), `status ${s} styled`);
  // fundAmount: 750 USD -> $750m; 1200 AED -> AED 1.2bn.
  const fn = homeJs.slice(homeJs.indexOf('function fundAmount('), homeJs.indexOf('function fundRow('));
  const fundAmount = new Function(`${fn}; return fundAmount;`)();
  assert.equal(fundAmount(750, 'USD'), '$750m');
  assert.equal(fundAmount(1200, 'AED'), 'AED 1.2bn');
  const markets = section('markets');
  assert.ok(markets.includes('data-hm-kpi="raised"') && markets.includes('data-hm-kpi="closes"') && markets.includes('data-hm-kpi="raising"'), 'three figures');
});

test('04: grant chips in two groups and programme cards with the details editors fill in', () => {
  const grants = section('grants');
  const group = (title) => {
    const at = grants.indexOf(`<h3>${title}`);
    return [...grants.slice(at, grants.indexOf('</div>', at)).matchAll(/data-fund-type="([a-z-]+)"/g)].map((m) => m[1]);
  };
  assert.deepEqual(group('Funding: money for your business'), ['sme-grants', 'startup', 'venture', 'sme-loans', 'export', 'green', 'islamic']);
  assert.deepEqual(group('Support: help other than direct funding'), ['rd', 'technology', 'manufacturing', 'emirati', 'free-zone']);
  assert.ok(homeJs.includes("row('Deadline', p.rolling === true ? 'Open all year' : grantDate(p.deadline));") && homeJs.includes("'\\u2713 Checked ' + when"), 'deadline or Open all year, and when we checked');
  assert.ok(homeJs.includes('if (api.setLink(apply, p.url, { httpsOnly: true })) {'), 'Apply opens the provider over https');
  assert.ok(homeJs.includes("if (!picked.length) { if (state.mode === 'live') box.hidden = true; return; }"), 'live mode hides the directory without programmes');
});

test('home fillers build with textContent and validated data only', () => {
  assert.ok(homeJs.length > 5000, 'home block found');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(homeJs), 'no HTML strings');
  for (const check of ['api.valid.story', 'api.valid.event', 'api.valid.thoughtLeader', 'validTrackedFund']) assert.ok(homeJs.includes(check), `validated: ${check}`);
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

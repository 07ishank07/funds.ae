// Every page has the home page's look: frontend_demo/site.css holds the colours, the white page, the section heading
// and its News / Intelligence / Opportunities label, chips, links, the paid label and the footer. Pages keep their
// own layout in their inline <style>, loaded after site.css, and no longer repeat the shared parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8').replace(/\r\n/g, '\n');
const site = read('frontend_demo', 'site.css');

const PAGES = ['RealEstateNews', 'FundsNews', 'PrivateCapitalNews', 'WealthNews', 'MarketsNews', 'GrantsFunding', 'Events', 'Careers',
  'Videos', 'PodcastEpisode', 'PartnerWithUs', 'PostJob', 'About', 'Privacy', 'Terms'].map((p) => [`${p}.dc.html`, read('frontend_demo', `${p}.dc.html`)]);
const TEMPLATES = ['story.html', 'job.html'].map((t) => [`templates/${t}`, read('backend', 'templates', t)]);
const inlineStyle = (html) => html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

test('site.css holds the shared look: colours, a white page, the heading, labels, chips and the footer', () => {
  assert.ok(site.includes('body { min-height: 100vh; display: flex; flex-direction: column;') && site.includes('background: #FFFFFF; color: var(--ink);'), 'white page');
  for (const token of ['--ink: #0B2540;', '--accent: #0B7A5E;', '--line: #DCE4EC;', '--wash: #F6F8FB;', '--gold: #C9A961;', '--news: #0B7A5E;', '--intel: #6A4FA3;', '--opp: #0B7A5E;']) {
    assert.ok(site.includes(token), `token ${token}`);
  }
  assert.ok(site.includes('.hm-in { max-width: 1288px;') && site.includes('.foot-inner { max-width: 1288px;'), 'the home page width');
  assert.ok(site.includes('.hm-head { display: flex;') && site.includes(".hm-head h2::before { content: ''; flex: none; width: 14px; height: 14px; border-radius: 3px; background: var(--accent); }") && site.includes('.hm-title { padding-top: 14px; border-top: 2px solid var(--ink); }'), 'section and page headings');
  for (const cls of ['.hm-type--news', '.hm-type--intel', '.hm-type--opp', '.hm-paid {', '.hm-paid--dark', '.hm-chip {', '.hm-more {', '.site-footer {']) assert.ok(site.includes(cls), `${cls} styled`);
  assert.ok(site.includes('.fx-hp { position: absolute !important; left: 0 !important;') && !site.includes('-10000px'), 'spam trap clipped, never off-screen');
});

test('every page and story/job template links site.css once, after the header styles, and drops the copies', () => {
  for (const [name, html] of [...PAGES, ...TEMPLATES]) {
    const pre = name.startsWith('templates/') ? '../' : '';
    const link = `<link rel="stylesheet" href="${pre}site.css?v=3">`;
    assert.equal(html.split('site.css?v=').length, 2, `${name} links site.css once`);
    const at = html.indexOf(link);
    assert.ok(at > html.indexOf(`href="${pre}site-header.css?v=6"`) && at < html.indexOf('<style>'), `${name}: after site-header.css, before the page styles`);
    const css = inlineStyle(html);
    assert.ok(!/\n {2}:root \{/.test(css), `${name}: no repeated tokens`);
    assert.ok(!css.includes('.foot-inner {') && !css.includes('.foot-brand {'), `${name}: no repeated footer`);
    assert.ok(!css.includes('html:not([lang="ar"]) body *:not(svg)'), `${name}: font rule comes from site.css`);
    assert.ok(!/body \{[^}]*background/.test(css), `${name}: white page from site.css`);
    assert.ok(!css.includes('-10000px'), `${name}: no off-screen elements`);
  }
  const home = read('frontend_demo', 'this.html');
  assert.ok(home.includes('<link rel="stylesheet" href="site.css?v=3">\n<link rel="stylesheet" href="home.css?v=13">'), 'the home page loads site.css then home.css');
  assert.ok(!read('frontend_demo', 'home.css').includes(':root {'), 'home.css has no copy of the tokens');
});

test('page titles sit under the home heading rule, with the home topic labels', () => {
  const page = (n) => PAGES.find(([name]) => name === n)[1];
  for (const n of ['RealEstateNews', 'FundsNews', 'PrivateCapitalNews', 'WealthNews', 'MarketsNews']) {
    assert.match(page(`${n}.dc.html`), /<div class="ren-intro hm-title">\n {4}<div>\n {6}<div class="hm-title-row"><h1>[^<]+<\/h1><span class="hm-type hm-type--news">News<\/span><\/div>/, `${n}: title and News label`);
    assert.ok(page(`${n}.dc.html`).includes('main.ren-page { max-width: 1288px;'), `${n}: the home page width`);
  }
  assert.ok(page('Events.dc.html').includes('<div class="intro hm-title">') && page('Events.dc.html').includes('<span class="hm-type hm-type--opp">Opportunities</span>'), 'Events: title and Opportunities label');
  assert.ok(page('GrantsFunding.dc.html').includes('<span class="hm-type hm-type--opp">Opportunities</span>'), 'Grants: Opportunities label');
  for (const n of ['About', 'Privacy', 'Terms']) assert.ok(page(`${n}.dc.html`).includes('.intro { padding-top: 14px; border-top: 2px solid var(--ink); }'), `${n}: title under the ink rule`);
  assert.ok(page('PostJob.dc.html').includes('.pj-intro { padding-top: 14px; border-top: 2px solid var(--ink); border-bottom: 0; }'), 'Post a Job: title under the ink rule');
});

test('filters are home chips, and paid places carry the home paid label', () => {
  const page = (n) => PAGES.find(([name]) => name === n)[1];
  for (const n of ['Videos.dc.html', 'PodcastEpisode.dc.html']) {
    assert.ok(page(n).includes('.vp-tabs button[aria-pressed="true"] { border-color: var(--ink); background: var(--ink); color: #FFFFFF; }') && page(n).includes('border-radius: 999px;'), `${n}: tabs are chips`);
  }
  assert.ok(page('GrantsFunding.dc.html').includes('.gf-type[aria-pressed="true"] { border-color: var(--ink);'), 'Grants: the chosen type in ink');
  for (const n of ['Events.dc.html', 'Videos.dc.html']) {
    assert.ok(/\.ad-label \{ position: absolute; z-index: 2; top: (14|16)px; (left|right): (14|16)px; padding: 1px 6px; border: 1px solid rgba\(231, 207, 169, 0\.7\);/.test(page(n)), `${n}: advert labelled like a paid place`);
  }
  assert.ok(page('Careers.dc.html').includes('<span class="hm-paid hm-paid--dark" aria-hidden="true">Sponsored</span>'), 'Careers Partners wall: Sponsored');
  const partners = read('js', 'fundsae-partners.js');
  assert.ok(partners.includes("var paid = el('span', 'hm-paid hm-paid--dark', 'Sponsored');") && partners.includes("paid.setAttribute('aria-hidden', 'true');"), 'Partners wall on other pages: Sponsored');
  assert.ok(site.includes('.fx-pillar-partner > span { padding: 1px 6px; border: 1px solid #E7CFA9;'), 'Pillar partner label is the paid pill');
  for (const [name, html] of PAGES) assert.ok(!inlineStyle(html).includes('#C9A961; transform: none;'), `${name}: no gold heading lines`);
});

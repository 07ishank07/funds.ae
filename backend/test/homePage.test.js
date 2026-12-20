// The home page is plain HTML like every other page: no self-unpacking bundle, a mobile viewport, its markup in the
// file (so search engines and link previews see it), a slim hero strip, WebP photos and photos further down that load
// only when the reader scrolls near them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8');
const home = read('frontend_demo', 'this.html');

test('the home page is plain HTML with a mobile viewport and its markup in the file', () => {
  assert.ok(!home.includes('__bundler') && !home.includes('text/x-dc') && !home.includes('data-dc-tpl'), 'no bundle or design-tool runtime');
  assert.ok(home.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), 'mobile viewport');
  assert.ok(home.includes('<main class="wrap"') && home.includes('<footer'), 'page markup is in the file, not unpacked by a script');
  assert.ok(home.includes('family=Jost:wght@400;500;600&display=swap') && !/@font-face|font\/woff2/.test(home), 'Jost from the font link, no embedded fonts');
  assert.ok(statSync(path.join(repo, 'frontend_demo', 'this.html')).size < 300 * 1024, 'home page file under 300 KB');
});

test('the hero is a slim strip on every style and screen', () => {
  const css = read('frontend_demo', 'hero-banner.css').replace(/\r\n/g, '\n');
  const slim = css.slice(css.indexOf('/* Slim strip'));
  assert.ok(slim.length > 100, 'slim strip rules come last');
  assert.ok(slim.includes('.fx-hero--photo, .fx-hero--photo .fx-hero-inner { min-height: 0; }'), 'no tall minimum height');
  assert.ok(slim.includes('font-size: clamp(1.6rem, 2.4vw, 2.15rem)'), 'smaller headline');
  assert.ok(/@media \(max-width: 640px\) \{\n {2}\.fx-hero \.fx-hero-sub, \.fx-hero--minimal \.fx-hero-sub \{ display: none; \}/.test(slim), 'phones drop the subtitle');
  assert.ok(home.includes("heroStyle.href = 'hero-banner.css?v=4';"), 'cache version bumped');
});

test('home page photos are WebP, light, and each has its credited original', () => {
  const photos = [...home.matchAll(/img\/([\w/-]+\.(?:webp|jpg|jpeg|png))/g)].map((m) => m[1])
    .filter((f) => !f.startsWith('partners/')); // partner logos are small PNGs
  // The SEO block's og:image stays a JPEG (share previews); every photo the page shows is WebP.
  const shown = photos.filter((f) => !home.includes(`og:image" content="https://07ishank07.github.io/funds.ae/frontend_demo/img/${f}`));
  assert.ok(shown.length >= 8, 'photos found');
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
  assert.ok(home.includes(`url('img/re/" + photos[i] + ".webp')`), 'tiles use the WebP photos');
  assert.ok(read('js', 'fundsae-connector.js').includes("var HERO_ART = { photo: 'img/hero-dubai.webp',"), 'connector default hero photo is WebP');
  assert.ok(read('frontend_demo', 'img', 'CREDITS.md').includes('WebP copies'), 'credits explain the WebP copies');
});

test('background photos further down load only when the reader scrolls near them', () => {
  const start = home.indexOf('(function () {');
  const holdAt = home.indexOf("document.documentElement.classList.add('fx-hold-bg');");
  assert.ok(start > 0 && holdAt > start && holdAt - start < 800, 'photos are held from the start of the page script');
  assert.ok(home.includes("setTimeout(() => document.documentElement.classList.remove('fx-hold-bg'), 0);"), 'the hold never stays on');
  const lazy = home.slice(home.indexOf('// Photos further down the page load only'), home.indexOf('// Language switch (English / Arabic)'));
  assert.ok(lazy.includes("'.fx-lazy-bg, .fx-lazy-bg * { background-image: none !important; }'"), 'held sections show no background photo');
  assert.ok(lazy.includes('new IntersectionObserver(') && lazy.includes("rootMargin: '100% 0px'") && lazy.includes("classList.remove('fx-lazy-bg')"), 'released about one screen ahead');
  assert.ok(lazy.includes("held.forEach((section) => section.classList.remove('fx-lazy-bg'));"), 'browsers without IntersectionObserver show every photo');
  const imgs = [...home.matchAll(/<img [^>]*>/g)].map((m) => m[0]).filter((t) => !t.includes('fx-hero-art') && !t.includes('hero-dubai'));
  for (const tag of imgs) assert.ok(tag.includes('loading="lazy"'), `lazy: ${tag.slice(0, 80)}`);
});

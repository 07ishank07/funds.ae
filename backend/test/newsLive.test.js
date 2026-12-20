// News can go live on its own: with the Sanity review queue (settings news.review.store "sanity") news uses the real
// sources, the real queue and only the named approvers, while the rest of the site may stay in demo mode. The website
// learns this from meta.json newsLive and stops padding news boxes with demo stories. News ingest runs on the queue
// setting alone and clears stale queue stories after each fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...f) => readFileSync(path.join(repo, ...f), 'utf8');

async function loadWith(env) {
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; process.env[k] = env[k]; }
  try {
    const { loadAll } = await import('../src/config.js');
    return loadAll();
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test('news-only live: the Sanity queue gives news the real sources while the site stays in demo mode', async () => {
  const sources = JSON.parse(read('backend', 'config', 'sources.news.json'));
  const live = await loadWith({ FUNDSAE_MODE: 'demo', FUNDSAE_NEWS_STORE: 'sanity' });
  assert.equal(live.demo, true, 'the site stays in demo mode');
  assert.equal(live.newsDemo, false, 'news is live');
  assert.deepEqual(live.allNewsSources.map((s) => s.id), sources.sources.map((s) => s.id), 'the real sources, not the demo ones');
  if (!live.settings.news.review.approverIds.length) {
    assert.ok(live.warnings.some((w) => w.includes('approverIds is empty')), 'warns that nobody can publish yet');
  }
  const demo = await loadWith({ FUNDSAE_MODE: 'demo', FUNDSAE_NEWS_STORE: 'file' });
  assert.equal(demo.newsDemo, true, 'the file queue keeps the demo news');
  assert.deepEqual(demo.allNewsSources.map((s) => s.id), (sources.demoSources || []).map((s) => s.id));
});

test('the news commands follow the news switch: real queue, real fetching, no demo approver', () => {
  const cli = read('backend', 'src', 'cli.js');
  assert.ok(cli.includes('createNewsReviewRepository({ ...cfg, demo: cfg.newsDemo }, store)'), 'the queue');
  assert.ok(cli.includes('await runNews({ ...ctx, demo: cfg.newsDemo })'), 'fetching (no fixtures, link checks on)');
  assert.ok(cli.includes('ctx = { ...ctx, demo: ctx.newsDemo ?? ctx.demo };'), 'publishing: the demo approver counts only for demo news');
  assert.ok(cli.includes('if (cfg.newsDemo) run.steps.demoDecisions'), 'demo decisions only for demo news');
});

test('meta.json says whether news is live', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'fundsae-newslive-'));
  try {
    // A fresh process: the API folder is fixed when the config module loads.
    const meta = (mode, store) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
      const { publishMeta } = await import(${JSON.stringify(new URL('../src/pipeline/publish.js', import.meta.url).href)});
      const { readFileSync } = await import('node:fs');
      publishMeta({ settings: { mode: '${mode}', news: { review: { store: '${store}' } }, submissions: {} }, now: new Date('2026-12-19T00:00:00Z'), taxonomy: { categories: [] } });
      process.stdout.write(readFileSync(${JSON.stringify(path.join(dir, 'meta.json'))}, 'utf8'));`], { env: { ...process.env, FUNDSAE_API_DIR: dir }, encoding: 'utf8' }));
    const sanity = meta('demo', 'sanity');
    assert.deepEqual([sanity.newsLive, sanity.mode], [true, 'demo']);
    assert.equal(meta('demo', 'file').newsLive, false);
    assert.equal(meta('live', 'file').newsLive, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the website uses newsLive for news boxes and the site mode for everything else', () => {
  const js = read('js', 'fundsae-connector.js');
  assert.ok(js.includes("state.newsLive = state.mode === 'live' || meta.newsLive === true;"));
  for (const line of [
    "if (!story) { if (state.newsLive) box.hidden = true; return; }",
    'if (!stories.length && !state.newsLive) return;',
    "if (!stories.length) { if (state.newsLive) list.closest('.hm-ts').hidden = true; return; }",
    "if (!stories.length) { if (state.newsLive) box.hidden = true; return; }",
    'if (!state.newsLive) built.slice(stories.length - 1).forEach(function (li) { list.appendChild(li); });',
    'if (!state.newsLive) {\n      var demo = columnDemoEntries(box);'
  ]) assert.ok(js.replace(/\r\n/g, '\n').includes(line), line);
  // Home sections 01, 02, 03 and 05 are news: with news live they never fall back to built-in stories.
  assert.equal((js.match(/if \(!stories\.length && !state\.newsLive\) return;/g) || []).length, 3, 'latest news, funds and markets keep the built-in rows only before news is live');
  assert.ok(js.includes("var live = opts.live !== undefined ? opts.live : state.mode === 'live';"), 'other lists follow the site mode');
  assert.ok(js.includes("if (state.mode === 'demo' && jobs.length) {"), 'jobs keep following the site mode');
});

test('News ingest runs on the queue setting alone and clears stale stories after each fetch', () => {
  const yml = read('.github', 'workflows', 'news-ingest.yml');
  assert.ok(!/outputs\.mode/.test(yml), 'no longer needs the whole site in live mode');
  assert.ok(yml.includes("if: steps.when.outputs.go == 'true' && steps.settings.outputs.store == 'sanity'\n        env:\n          SANITY_PROJECT_ID") || yml.replace(/\r\n/g, '\n').includes("if: steps.when.outputs.go == 'true' && steps.settings.outputs.store == 'sanity'\n        env:"));
  const prune = yml.replace(/\r\n/g, '\n').split('- name: Clear stale stories out of the review queue')[1];
  assert.ok(prune && prune.includes('SANITY_WRITE_TOKEN: ${{ secrets.SANITY_WRITE_TOKEN }}') && prune.includes('run: npm run news:prune'), 'prune step with the write token');
  assert.ok(yml.indexOf('run: npm run ingest:news') < yml.indexOf('run: npm run news:prune'), 'prune runs after the fetch');
});

test('a refused news publish never blocks saving the rest of the content, and still turns the run red', () => {
  const yml = read('.github', 'workflows', 'publish-content.yml').replace(/\r\n/g, '\n');
  const news = yml.split('- name: Publish approved news')[1].split('- name:')[0];
  assert.ok(news.includes('id: news') && news.includes('continue-on-error: true'), 'news failure does not stop the job');
  assert.ok(yml.indexOf('- name: Publish approved news') < yml.indexOf('- name: Save to the repository'), 'content is saved after the news step');
  const report = yml.split('- name: Report refused news')[1];
  assert.ok(report && report.includes("if: steps.news.outcome == 'failure'") && report.includes('exit 1'), 'the run still fails, so an alert opens');
});

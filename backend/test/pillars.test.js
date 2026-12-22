// The six news pillars: how a story gets its one pillar, the taxonomy rules, the approval fingerprint (old
// approvals keep theirs), the Studio field, and the published files (every story carries its pillar).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..', '..');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const { NEWS_PILLARS, NEWS_PILLAR_LABELS, NEWS_APPROVAL_HASH_FIELDS } = await import('../src/news/rules.js');
const { pillarOf, resolvePillars, resolveSections } = await import('../src/pipeline/publish.js');
const { validateTaxonomy } = await import('../src/config.js');
const { buildClassifier, classifyArticle } = await import('../src/lib/classify.js');
const backendWorkflow = await import('../src/news/workflow.js');
const studioWorkflow = await import('../../studio/schemaTypes/newsWorkflow.js');

const taxonomy = readJson(path.join(repo, 'backend', 'config', 'taxonomy.json'));
const newsTaxonomy = readJson(path.join(repo, 'backend', 'config', 'news-taxonomy.json'));
const pillars = resolvePillars(taxonomy, resolveSections(taxonomy, newsTaxonomy));

test('six pillars in order, Real Estate first, each with a label', () => {
  assert.deepEqual(NEWS_PILLARS, ['real-estate', 'funds', 'private-capital', 'business-funding', 'wealth', 'markets']);
  for (const id of NEWS_PILLARS) assert.ok(NEWS_PILLAR_LABELS[id], id);
  assert.deepEqual(pillars.map((p) => p.id), NEWS_PILLARS, 'taxonomy.json lists the pillars in the same order');
  assert.deepEqual(validateTaxonomy(taxonomy), [], 'the shipped taxonomy is valid');
});

test('a story gets one pillar: editor choice, then real estate Asset Class, then main topic, then other topics', () => {
  const realEstateAsset = pillars[0].assetClasses[0];
  assert.ok(realEstateAsset, 'a real estate home box takes at least one Asset Class');
  assert.equal(pillarOf({ pillar: 'wealth', topic: 'private-equity', assetClasses: [realEstateAsset] }, pillars), 'wealth', 'editor choice wins');
  assert.equal(pillarOf({ topic: 'private-equity', topics: ['private-equity'], assetClasses: [realEstateAsset] }, pillars), 'real-estate', 'Real Estate wins ties');
  assert.equal(pillarOf({ topic: 'venture-capital', topics: ['venture-capital', 'family-offices'] }, pillars), 'private-capital', 'main topic');
  assert.equal(pillarOf({ topic: 'people', topics: ['people', 'family-offices'] }, pillars), 'wealth', 'then other topics');
  assert.equal(pillarOf({ topic: 'gcc-economy', topics: [] }, pillars), 'markets');
  assert.equal(pillarOf({ topic: 'people', topics: ['people'] }, pillars), null, 'no pillar claims it');
  assert.equal(pillarOf({ pillar: 'not-a-pillar', topic: 'banks' }, pillars), 'markets', 'an unknown editor value is ignored');
});

test('Hedge Funds and Alternatives are separate sections with their own topics', () => {
  const byId = Object.fromEntries(taxonomy.sections.map((s) => [s.id, s.topics]));
  assert.deepEqual([byId['hedge-funds'], byId.alternatives], [['hedge-funds-alternatives'], ['alternatives', 'secondaries']]);
  const classifier = buildClassifier(taxonomy);
  const topicsOf = (title) => classifyArticle(classifier, { title }, null, { news: { uaeThreshold: 3 } }).topics;
  assert.ok(topicsOf('Hedge fund opens a DIFC office').includes('hedge-funds-alternatives') && !topicsOf('Hedge fund opens a DIFC office').includes('alternatives'));
  assert.ok(topicsOf('Pension scheme lifts its alternative investments').includes('alternatives') && !topicsOf('Pension scheme lifts its alternative investments').includes('hedge-funds-alternatives'));
});

test('taxonomy check: pillar order, known topics and sections, one pillar per topic', () => {
  const copy = () => JSON.parse(JSON.stringify(taxonomy));
  const swapped = copy();
  [swapped.pillars[0], swapped.pillars[1]] = [swapped.pillars[1], swapped.pillars[0]];
  assert.ok(validateTaxonomy(swapped).some((e) => e.includes('in that order')));
  const twice = copy();
  twice.pillars[1].topics.push('reits');
  assert.ok(validateTaxonomy(twice).some((e) => e.includes('topic "reits" is already in pillar "real-estate"')));
  const unknown = copy();
  unknown.pillars[2].sections.push('no-such-section');
  unknown.pillars[2].topics.push('no-such-topic');
  const errors = validateTaxonomy(unknown);
  assert.ok(errors.some((e) => e.includes('unknown section "no-such-section"')) && errors.some((e) => e.includes('unknown topic "no-such-topic"')));
});

test('the approval fingerprint adds the pillar only when set; Studio and backend agree', () => {
  const doc = { headline: 'Fund closes', summary: 'A fund closed.', slug: { current: 'fund-closes' }, publishedAt: '2026-11-01T00:00:00Z' };
  const print = backendWorkflow.approvalFingerprint(doc);
  assert.deepEqual(Object.keys(print), NEWS_APPROVAL_HASH_FIELDS, 'a story without a pillar keeps its pre-pillar fingerprint');
  const withPillar = { ...doc, pillar: 'funds' };
  assert.equal(backendWorkflow.approvalFingerprint(withPillar).pillar, 'funds');
  assert.notEqual(backendWorkflow.approvalHash(withPillar), backendWorkflow.approvalHash(doc), 'setting a pillar after approval needs approval again');
  for (const d of [doc, withPillar, { ...doc, pillar: 'markets' }]) {
    assert.equal(backendWorkflow.approvalHash(d), studioWorkflow.approvalHash(d));
  }
});

test('Studio: an optional Pillar choice on each story, from the shared list', () => {
  const schema = readFileSync(path.join(repo, 'studio', 'schemaTypes', 'newsArticle.js'), 'utf8');
  assert.ok(schema.includes("name: 'pillar',") && schema.includes('NEWS_PILLARS.map((value) => ({value, title: NEWS_PILLAR_LABELS[value]}))'), 'pillar field');
  assert.ok(!/name: 'pillar',[\s\S]{0,400}rule\.required\(\)/.test(schema), 'the pillar is optional');
  const importer = readFileSync(path.join(repo, 'backend', 'src', 'news', 'importerMutations.js'), 'utf8');
  assert.ok(!importer.includes('pillar'), 'the importer never writes the editor-owned pillar');
});

test('published news: every story carries its pillar, and every pillar section has a file', () => {
  const apiDir = path.join(repo, 'api', 'v1');
  const news = readJson(path.join(apiDir, 'news.json'));
  for (const s of news.items) {
    assert.ok(s.pillar === null || NEWS_PILLARS.includes(s.pillar), s.id);
    assert.equal(s.pillarLabel, s.pillar ? NEWS_PILLAR_LABELS[s.pillar] : null, s.id);
  }
  const published = readJson(path.join(apiDir, 'taxonomy.json'));
  assert.deepEqual(published.pillars.map((p) => p.id), NEWS_PILLARS);
  for (const p of published.pillars) {
    for (const id of p.sections) assert.ok(existsSync(path.join(apiDir, 'news', 'sections', `${id}.json`)), `${p.id}: ${id}`);
  }
});

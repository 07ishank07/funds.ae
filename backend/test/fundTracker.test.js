// The Fund tracker queue: Claude proposes from fund news, code checks, an approver applies (CLAUDE.md, Architecture).
// Nothing here calls the Anthropic API: the extractor gets a stand-in client.

import { test, before, after } from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const tmp = mkdtempSync(path.join(tmpdir(), 'fundsae-funds-'));
process.env.FUNDSAE_ALLOW_PRIVATE_URLS = '1';
process.env.FUNDSAE_API_DIR = path.join(tmp, 'api');

const { buildCandidate, cleanExtraction, fundCandidateId, fundConflicts, isFundStory, matchFund, normaliseFundName } = await import('../src/funds/candidates.js');
const rules = await import('../src/funds/rules.js');
const { createFundExtractor, fundAiEnabled, fundPrompt, FUND_SCHEMA, FUND_SYSTEM } = await import('../src/ai/fundExtract.js');
const { assertImporterMutation, fundCandidateMutation, fundPruneMatches, fundPruneMutation, fundPruneParams, FUND_PRUNE_QUERY } = await import('../src/news/importerMutations.js');
const { createFileNewsReview } = await import('../src/repositories/newsReview.js');
const { JsonStore } = await import('../src/store/jsonStore.js');
const { mapSanityContent } = await import('../src/cms/mapping.js');
const { validateContent } = await import('../src/pipeline/content.js');
const { applyNewsSettings, loadAll, withNewsDefaults } = await import('../src/config.js');
const { runNews } = await import('../src/pipeline/news.js');
const models = await import('../src/contracts/models.js');
const studio = await import('../../studio/schemaTypes/rules.js');
const workflow = await import('../../studio/schemaTypes/fundWorkflow.js');

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
const repo = path.join(here, '..', '..');
const read = (...p) => readFileSync(path.join(repo, ...p), 'utf8');
const NOW = new Date('2026-12-15T06:00:00Z');

const STORY = {
  storyId: 's_1',
  originalHeadline: 'Falcon Ridge closes second private credit fund at $750m',
  originalUrl: 'https://www.prnewswire.com/news/falcon-ridge-credit-ii',
  excerpt: 'Dubai-based Falcon Ridge Capital has held the final close of Falcon Ridge Credit Fund II at $750 million, above its $600 million target.',
  sourceId: 'pr-newswire',
  sourceName: 'PR Newswire',
  sourcePublishedAt: '2026-12-14T08:00:00Z',
  transactionType: 'fund-close'
};
const storyIn = { headline: STORY.originalHeadline, excerpt: STORY.excerpt };
const ANSWER = {
  result: 'new_fund',
  matchedFundId: null,
  fund: { name: 'Falcon Ridge Credit Fund II', manager: 'Falcon Ridge Capital', country: 'AE', strategy: 'private-credit', themes: [], currency: 'USD', target: 600, raised: 750, status: 'final-close', announcedAt: '2026-12-14' },
  evidence: [
    { field: 'status', quote: 'has held the final close of Falcon Ridge Credit Fund II' },
    { field: 'raised', quote: 'at $750 million' },
    { field: 'target', quote: 'above its $600 million target' }
  ],
  note: null
};
const TRACKED = { _id: 'fund-falcon-ridge-credit-fund-ii', id: 'falcon-ridge-credit-fund-ii', name: 'Falcon Ridge Credit Fund II', manager: 'Falcon Ridge Capital', currency: 'USD', target: 600, raised: 300, status: 'first-close' };

/* ------------------------------ Shared lists ------------------------------ */

test('the Studio and the backend share the fund lists and the queue rules', () => {
  const values = (list) => list.map((o) => o.value);
  assert.deepEqual(values(studio.FUND_STATUSES), models.FUND_STATUSES);
  assert.deepEqual(values(studio.FUND_CURRENCIES), models.FUND_CURRENCIES);
  assert.deepEqual(values(studio.FUND_COUNTRIES), models.FUND_COUNTRIES);
  assert.deepEqual(Object.fromEntries(studio.FUND_COUNTRIES.map((o) => [o.value, o.title])), models.FUND_COUNTRY_LABELS);
  assert.deepEqual(values(studio.FUND_THEMES), models.FUND_THEMES);
  assert.deepEqual(values(studio.FUND_CANDIDATE_STATUSES), rules.FUND_CANDIDATE_STATUSES);
  assert.deepEqual(values(studio.FUND_CANDIDATE_RESULTS), rules.FUND_CANDIDATE_RESULTS);
  assert.deepEqual(studio.FUND_EVIDENCE_FIELDS, rules.FUND_EVIDENCE_FIELDS);
  assert.deepEqual(studio.FUND_CANDIDATE_LIMITS, rules.FUND_CANDIDATE_LIMITS);
  assert.ok(!models.FUND_PUBLIC_STATUSES.includes('withdrawn') && models.FUND_STATUSES.includes('withdrawn'), 'withdrawn is kept in Sanity, never public');
  // The prompt's lists come from the same constants.
  assert.deepEqual(FUND_SCHEMA.properties.fund.properties.status.anyOf[0].enum, models.FUND_STATUSES);
  assert.deepEqual(FUND_SCHEMA.properties.fund.properties.currency.anyOf[0].enum, models.FUND_CURRENCIES);
});

/* ------------------------------ Finding fund stories ------------------------------ */

test('only stories from cleared sources that report a fund event are read', () => {
  assert.ok(isFundStory(STORY, 'wire'), 'fund close from a wire');
  assert.ok(!isFundStory(STORY, 'pending_review'), 'licence not cleared');
  assert.ok(!isFundStory(STORY, undefined), 'unknown source');
  assert.ok(isFundStory({ originalHeadline: 'Gulf manager launches $200m climate fund' }, 'public_sector'), 'headline says so');
  assert.ok(!isFundStory({ originalHeadline: 'Dubai fintech raises $45m Series B', transactionType: 'investment' }, 'wire'), 'a company round is not a fund event');
  assert.ok(!isFundStory({ originalHeadline: 'Mutual fund returns slip in November', transactionType: 'other' }, 'wire'), 'no fund event word');
});

/* ------------------------------ Matching and conflicts ------------------------------ */

test('fund names match however the vintage and legal form are written', () => {
  const same = ['Falcon Ridge Credit Fund II', 'Falcon Ridge Credit Fund 2, L.P.', 'Second Falcon Ridge Credit Fund', 'Falcon Ridge Credit Fund 2nd Ltd'];
  for (const name of same) assert.equal(normaliseFundName(name), normaliseFundName(same[0]), name);
  assert.notEqual(normaliseFundName('Falcon Ridge Credit Fund III'), normaliseFundName(same[0]));
  const funds = [TRACKED, { _id: 'fund-dune-iii', id: 'dune-iii', name: 'Dune Ventures III', manager: 'Dune Ventures' }];
  assert.equal(matchFund({ name: 'Falcon Ridge Credit Fund 2', manager: 'Falcon Ridge Capital Ltd' }, funds).exact, TRACKED, 'exact');
  assert.equal(matchFund({ name: 'Falcon Ridge Credit Opportunities Fund II', manager: 'Falcon Ridge Capital' }, funds).near, TRACKED, 'similar name, same manager');
  assert.deepEqual(matchFund({ name: 'Crescent Peak Secondaries', manager: 'Crescent Peak' }, funds), { exact: null, near: null }, 'no match');
});

test('conflicts: more than 5% apart, another currency, or an earlier status; the Studio applies the same rule', () => {
  const cases = [
    [{ target: 600, raised: 310, status: 'final-close', currency: 'USD' }, []],
    [{ target: 700 }, [{ field: 'target', tracker: '600', thisItem: '700' }]],
    [{ raised: 316 }, [{ field: 'raised', tracker: '300', thisItem: '316' }]],
    [{ currency: 'AED' }, [{ field: 'currency', tracker: 'USD', thisItem: 'AED' }]],
    [{ status: 'launched' }, [{ field: 'status', tracker: 'first-close', thisItem: 'launched' }]],
    [{ status: 'withdrawn' }, []]
  ];
  for (const [proposed, expected] of cases) {
    assert.deepEqual(fundConflicts(proposed, TRACKED), expected, JSON.stringify(proposed));
    assert.deepEqual(workflow.fundConflicts(proposed, TRACKED), expected, `Studio: ${JSON.stringify(proposed)}`);
  }
  assert.deepEqual(fundConflicts({ target: 1 }, null), []);
});

/* ------------------------------ Checking Claude's answer ------------------------------ */

test('every figure must quote the story; anything else is cleared', () => {
  const ok = cleanExtraction(ANSWER, storyIn);
  assert.deepEqual([ok.fund.target, ok.fund.raised, ok.fund.status], [600, 750, 'final-close']);
  // A quote the story does not contain, or no quote at all: the figure goes.
  const made = cleanExtraction({ ...ANSWER, evidence: [{ field: 'raised', quote: 'raised $800 million' }, { field: 'status', quote: 'held the final close' }] }, storyIn);
  assert.deepEqual([made.fund.target, made.fund.raised, made.fund.status], [null, null, 'final-close']);
  // Values outside the lists are dropped; amounts must be whole millions within the limits.
  const odd = cleanExtraction({ ...ANSWER, fund: { ...ANSWER.fund, country: 'US', strategy: 'crypto', currency: 'JPY', themes: ['climate', 'ai'], target: 600.5 } }, storyIn);
  assert.deepEqual([odd.fund.country, odd.fund.strategy, odd.fund.currency, odd.fund.themes, odd.fund.target], [null, null, null, ['climate'], null]);
  // Quotes survive curly quotes, dashes and case.
  const curly = cleanExtraction({ ...ANSWER, evidence: [{ field: 'target', quote: 'ABOVE its $600 million target' }] }, storyIn);
  assert.equal(curly.fund.target, 600);
  assert.equal(cleanExtraction({ ...ANSWER, result: 'not_a_fund_event' }, storyIn), null);
  assert.equal(cleanExtraction({ ...ANSWER, fund: { ...ANSWER.fund, manager: null } }, storyIn), null, 'no manager, nothing to track');
  assert.ok(cleanExtraction({ ...ANSWER, note: 'x'.repeat(500) }, storyIn).note.length <= rules.FUND_CANDIDATE_LIMITS.note[1]);
});

test('a proposal: a private pending document, matched and checked by code', () => {
  const extraction = cleanExtraction(ANSWER, storyIn);
  const fresh = buildCandidate({ story: STORY, extraction, funds: [], open: [], licenseStatus: 'wire', model: 'claude-opus-5-5', now: NOW });
  assert.ok(rules.isFundCandidateId(fresh._id) && fresh._id === fundCandidateId(STORY.originalUrl, 'Falcon Ridge Credit Fund 2'), 'stable private id');
  assert.deepEqual([fresh.status, fresh.result, fresh.checked, fresh.matchedFund], ['pending_review', 'new_fund', false, undefined]);
  assert.ok(fresh.story.excerpt.length <= 280 && fresh.story.licenseStatus === 'wire' && fresh.story.sourceUrl === STORY.originalUrl);
  assertImporterMutation(fundCandidateMutation(fresh));
  // Claude said new, but code knows the fund: the editor confirms the match; the conflict is shown.
  const known = buildCandidate({ story: STORY, extraction, funds: [TRACKED], open: [], licenseStatus: 'wire', model: 'm', now: NOW });
  assert.equal(known.result, 'possible_match');
  assert.equal(known.matchedFund._ref, TRACKED._id);
  assert.deepEqual(known.conflicts.map((c) => c.field), ['raised']);
  // Both agree: an update.
  const update = buildCandidate({ story: STORY, extraction: { ...extraction, result: 'update', matchedFundId: TRACKED.id }, funds: [TRACKED], open: [], licenseStatus: 'wire', model: 'm', now: NOW });
  assert.equal(update.result, 'update');
  // A second open proposal about the same fund is pointed out.
  const twice = buildCandidate({ story: STORY, extraction, funds: [], open: [fresh], licenseStatus: 'wire', model: 'm', now: NOW });
  assert.match(twice.note, /Another pending proposal/);
});

/* ------------------------------ What the importer may write ------------------------------ */

test('the importer may create pending proposals and prune old ones, nothing else', () => {
  const doc = buildCandidate({ story: STORY, extraction: cleanExtraction(ANSWER, storyIn), funds: [], open: [], licenseStatus: 'wire', model: 'm', now: NOW });
  const refused = (mutation, why) => assert.throws(() => assertImporterMutation(mutation), /Refused importer mutation/, why);
  refused({ createIfNotExists: { ...doc, _id: 'fund-falcon' } }, 'public id');
  refused({ createIfNotExists: { ...doc, status: 'applied' } }, 'decided');
  refused({ createIfNotExists: { ...doc, checked: true } }, 'only editors tick checked');
  refused({ createIfNotExists: { ...doc, decidedBy: 'x' } }, 'Studio fields');
  refused({ createIfNotExists: { ...doc, story: { ...doc.story, excerpt: 'x'.repeat(281) } } }, 'long excerpt');
  refused({ createIfNotExists: { _id: 'fund-x', _type: 'trackedFund', name: 'X' } }, 'never a tracked fund');
  refused({ createOrReplace: { _id: 'fund-x', _type: 'trackedFund' } }, 'never a tracked fund');
  refused({ patch: { id: doc._id, set: { status: 'applied' } } }, 'never patches a proposal');
  refused({ delete: { query: FUND_PRUNE_QUERY, params: { pendingBefore: 'x' } } }, 'prune needs both dates');
  assertImporterMutation(fundPruneMutation({ now: NOW, pendingTtlDays: 30 }));
  const params = fundPruneParams({ now: NOW, pendingTtlDays: 30 });
  const old = '2026-08-01T00:00:00Z';
  assert.ok(fundPruneMatches({ ...doc, extractedAt: old }, params), 'stale pending');
  assert.ok(!fundPruneMatches(doc, params), 'fresh pending');
  assert.ok(fundPruneMatches({ ...doc, status: 'dismissed', decidedAt: old }, params), 'decided long ago');
  assert.ok(!fundPruneMatches({ ...doc, status: 'applied', decidedAt: '2026-12-01T00:00:00Z' }, params), 'decided recently');
  assert.ok(!fundPruneMatches({ _id: 'fund-x', _type: 'trackedFund', status: 'pending_review', extractedAt: old }, params), 'never a tracked fund');
});

test('the file queue stores proposals, reports the open ones and prunes them by the same rule', async () => {
  const review = createFileNewsReview(new JsonStore(path.join(tmp, 'queue')));
  const doc = buildCandidate({ story: STORY, extraction: cleanExtraction(ANSWER, storyIn), funds: [], open: [], licenseStatus: 'wire', model: 'm', now: NOW });
  assert.deepEqual(await review.commit([fundCandidateMutation(doc), fundCandidateMutation(doc)]), { created: 1, patched: 0, deleted: 0 }, 'never twice');
  assert.deepEqual((await review.loadFundContext()).open.map((d) => d._id), [doc._id]);
  assert.deepEqual(await review.loadRecent(new Date(0)), [], 'proposals are not news stories');
  const later = new Date('2027-02-01T00:00:00Z');
  assert.equal((await review.commit([fundPruneMutation({ now: later, pendingTtlDays: 30 })])).deleted, 1);
});

/* ------------------------------ The extractor ------------------------------ */

const fakeClient = (reply) => {
  const calls = [];
  return {
    calls,
    beta: { messages: { create: async (req) => { calls.push(req); return typeof reply === 'function' ? reply(req) : reply; } } }
  };
};
const answer = (obj) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(obj) }] });
const settingsWith = (fundExtract) => {
  const settings = { news: { maxAgeDays: 21, excerptMaxChars: 280, fundExtract } };
  applyNewsSettings(settings);
  return settings;
};

test('the extractor reads the headline and excerpt only, with the schema, and handles every failure', async () => {
  assert.equal(fundAiEnabled(settingsWith({ enabled: true }), { ANTHROPIC_API_KEY: '' }), false, 'needs a key');
  assert.equal(fundAiEnabled(settingsWith({}), { ANTHROPIC_API_KEY: 'k' }), false, 'off by default');
  assert.throws(() => settingsWith({ maxPerRun: 0 }), /news\.fundExtract\.maxPerRun/);
  const client = fakeClient(answer(ANSWER));
  const x = await createFundExtractor({ settings: settingsWith({ enabled: true, maxPerRun: 2 }), client, env: {} });
  const story = { storyId: 's_1', ...storyIn, sourceName: 'PR Newswire', publishedAt: '2026-12-14T08:00:00Z' };
  const got = await x.extract(story, [TRACKED]);
  assert.equal(got.fund.raised, 750);
  const req = client.calls[0];
  assert.equal(req.model, 'claude-opus-5-5');
  assert.deepEqual(req.output_config, { effort: 'low', format: { type: 'json_schema', schema: FUND_SCHEMA } });
  assert.deepEqual([req.betas, req.fallbacks], [['server-side-fallback-2026-07-01'], 'default'], 'refusal fallback on');
  assert.equal(req.system, FUND_SYSTEM);
  const prompt = req.messages[0].content;
  assert.ok(prompt.includes(storyIn.excerpt) && prompt.includes(`${TRACKED.id}: ${TRACKED.name} (${TRACKED.manager})`));
  assert.ok(!prompt.includes('300') && !prompt.includes('first-close'), 'the tracker figures are not shown to Claude');
  assert.ok(/Name firms only/.test(FUND_SYSTEM) && /Use only the headline and the excerpt/.test(FUND_SYSTEM));
  await x.extract(story, []);
  assert.equal(await x.extract(story, []), null, 'maxPerRun');
  assert.equal(client.calls.length, 2);

  const cases = [
    [{ stop_reason: 'refusal', stop_details: { category: 'cyber' }, content: [] }, 'refused'],
    [{ stop_reason: 'end_turn', content: [{ type: 'text', text: '{oops' }] }, 'failed'],
    [answer({ ...ANSWER, result: 'not_a_fund_event' }), 'notFundEvents']
  ];
  for (const [reply, stat] of cases) {
    const y = await createFundExtractor({ settings: settingsWith({ enabled: true }), client: fakeClient(reply), env: {} });
    assert.equal(await y.extract(story, []), null, stat);
    assert.equal(y.stats[stat], 1, stat);
  }
  const bad = await createFundExtractor({ settings: settingsWith({ enabled: true }), client: fakeClient(() => { throw Object.assign(new Error('no'), { status: 401 }); }), env: {} });
  await bad.extract(story, []);
  assert.equal(await bad.extract(story, []), null);
  assert.equal(bad.stats.requested, 1, 'a bad key stops the run');
  assert.ok(fundPrompt(story, []).includes('(none yet)'));
});

let server;
let origin;
before(async () => {
  server = http.createServer((req, res) => {
    const items = {
      '/fund-wire.xml': [
        { title: STORY.originalHeadline, link: 'https://wire.example.com/falcon-ridge-credit-ii', excerpt: STORY.excerpt },
        { title: 'Aldar sells Abu Dhabi office tower to a European pension fund', link: 'https://wire.example.com/aldar-office', excerpt: 'Aldar sold an office tower in Abu Dhabi.' }
      ],
      '/fund-uncleared.xml': [{ title: 'Crescent Peak launches $300m secondaries fund', link: 'https://blog.example.com/crescent-peak', excerpt: 'Crescent Peak has launched a $300 million secondaries fund.' }]
    }[req.url] || [];
    res.writeHead(200, { 'content-type': 'application/rss+xml' });
    res.end(`<?xml version="1.0"?><rss version="2.0"><channel><title>F</title>${items.map((i) =>
      `<item><title>${i.title}</title><link>${i.link}</link><guid>${i.link}</guid><pubDate>${new Date('2026-12-14T08:00:00Z').toUTCString()}</pubDate><description>${i.excerpt}</description></item>`).join('')}</channel></rss>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server?.close();
  rmSync(tmp, { recursive: true, force: true });
});

test('a news run turns fund stories from cleared sources into pending proposals, and nothing else', async () => {
  const base = loadAll();
  const source = (id, extra) => withNewsDefaults({
    id, name: `Source ${id}`, homepage: 'https://example.com', type: 'rss', url: `${origin}/${id}.xml`, enabled: true,
    region: 'uae', focus: 'private-markets', priority: 2, tier: 'L2', licenseStatus: 'wire', ...extra
  });
  const sources = [source('fund-wire'), source('fund-uncleared', { licenseStatus: 'pending_review' })];
  const settings = structuredClone(base.settings);
  settings.mode = 'live';
  settings.http = { ...settings.http, retries: 0, retryBaseDelayMs: 1 };
  settings.news.checkLinks = false;
  const seen = [];
  const extractor = {
    model: 'stand-in',
    stats: { requested: 0 },
    async extract(story, funds) {
      seen.push({ story, funds });
      this.stats.requested += 1;
      return cleanExtraction(ANSWER, story);
    }
  };
  const repo = createFileNewsReview(new JsonStore(path.join(tmp, 'run-queue')));
  const sent = [];
  const review = { ...repo, commit: (m) => { sent.push(...m); return repo.commit(m); } };
  let health = { sources: {} };
  const run = () => runNews({
    settings, demo: false, now: new Date('2026-12-15T06:00:00Z'), taxonomy: base.taxonomy, newsTaxonomy: base.newsTaxonomy,
    newsSources: sources, allNewsSources: sources, review, fundExtractor: extractor,
    newsHealth: { load: () => health, save: (st) => { health = st; } }
  });
  const result = await run();
  assert.deepEqual(seen.map((x) => x.story.headline), [STORY.originalHeadline], 'only the fund story from the cleared source');
  assert.deepEqual(Object.keys(seen[0].story).sort(), ['excerpt', 'headline', 'publishedAt', 'sourceName', 'storyId'], 'headline and excerpt, never the article');
  const { open } = await repo.loadFundContext();
  assert.equal(open.length, 1);
  assert.deepEqual([open[0].status, open[0].result, open[0].fund.raised, open[0].story.licenseStatus], ['pending_review', 'new_fund', 750, 'wire']);
  assert.equal(result.stats.fundAi.queued, 1);
  for (const m of sent) assert.doesNotThrow(() => assertImporterMutation(m));
  assert.ok(sent.some((m) => m.delete?.query === FUND_PRUNE_QUERY), 'old proposals are pruned');
  // The next run finds the same stories already queued: no second reading, no second proposal.
  await run();
  assert.equal(seen.length, 1);
  assert.equal((await repo.loadFundContext()).open.length, 1);
});

test('the news run hands fund stories to the extractor and queues the proposals', () => {
  const news = read('backend', 'src', 'pipeline', 'news.js');
  assert.ok(news.includes('const wanted = creates.filter((doc) => isFundStory(doc, licenseOf.get(doc.sourceId)))'), 'cleared fund stories only');
  assert.ok(news.includes('...fundCandidates.map(fundCandidateMutation),'), 'written with the run, through the guard');
  assert.ok(news.includes('const roomForFunds = Math.max(0, stopCreatesAt - documents - creates.length);'), 'within the document budget');
  const cli = read('backend', 'src', 'cli.js');
  assert.ok(cli.includes('if (fundAiEnabled(cfg.settings)) {') && cli.includes('ctx.fundExtractor = await createFundExtractor({ settings: cfg.settings });'));
  const settings = JSON.parse(read('backend', 'config', 'settings.json'));
  assert.equal(typeof settings.news.fundExtract.enabled, 'boolean', 'the owner switches it on or off');
});

/* ------------------------------ Apply and dismiss (Studio) ------------------------------ */

const APPROVER = { userId: 'pwJH9nZmx', userName: 'Editor', approverIds: ['pwJH9nZmx'], now: NOW };
const proposal = (over = {}) => ({
  ...buildCandidate({ story: STORY, extraction: cleanExtraction(ANSWER, storyIn), funds: [], open: [], licenseStatus: 'wire', model: 'm', now: NOW }),
  ...over
});

test('Add to tracker creates the fund with its first milestone; only approvers, cleared sources and complete figures', () => {
  const plan = workflow.planApply(proposal(), { ...APPROVER, licenseStatus: 'wire', fundCount: 3 });
  assert.ok(plan.ok, plan.reasons?.join(' '));
  const doc = plan.create;
  assert.equal(doc._id, 'fund-falcon-ridge-credit-fund-ii');
  assert.ok(!doc._id.includes('.'), 'public, like every tracked fund');
  assert.deepEqual([doc.id.current, doc.target, doc.raised, doc.status, doc.country, doc.sourceUrl], ['falcon-ridge-credit-fund-ii', 600, 750, 'final-close', 'AE', STORY.originalUrl]);
  assert.deepEqual(doc.history.map((m) => [m.date, m.status, m.raised]), [['2026-12-14', 'final-close', 750]]);
  assert.deepEqual(plan.candidate.set.status, 'applied');
  assert.equal(plan.candidate.set.appliedFundId, doc._id);

  const blocked = (over, ctx, pattern) => {
    const r = workflow.planApply(proposal(over), { ...APPROVER, licenseStatus: 'wire', ...ctx });
    assert.ok(!r.ok && r.reasons.some((x) => pattern.test(x)), `${pattern}: ${r.reasons?.join(' ')}`);
  };
  blocked({}, { userId: 'someone' }, /Only approvers/);
  blocked({}, { licenseStatus: 'pending_review' }, /licence is not cleared/);
  blocked({ status: 'dismissed' }, {}, /already decided/);
  blocked({ fund: { ...proposal().fund, target: undefined } }, {}, /needs its target/);
  blocked({ evidence: [] }, {}, /tick "I checked this against the announcement"/);
  blocked({}, { slugTaken: true }, /already has the id/);
  blocked({}, { fundCount: 100 }, /100 funds at most/);
  // Ticked: an editor's own figure is accepted.
  assert.ok(workflow.planApply(proposal({ evidence: [], checked: true }), { ...APPROVER, licenseStatus: 'wire' }).ok);
});

test('Apply update adds a milestone, keeps the earlier ones and changes the row only for a newer announcement', () => {
  const fund = { ...TRACKED, _rev: 'r1', announcedAt: '2026-10-01', sourceName: 'Gulf Wire', sourceUrl: 'https://www.gulfwire.example/falcon-first-close' };
  const ref = { _type: 'reference', _ref: fund._id, _weak: true };
  // A hand-typed fund has no history: its row becomes the first milestone. The raised figure is a conflict to check.
  const needsCheck = workflow.planApply(proposal({ matchedFund: ref }), { ...APPROVER, licenseStatus: 'wire', fund });
  assert.ok(!needsCheck.ok && needsCheck.reasons.some((r) => /raised: the tracker says 300, this story 750/.test(r)));
  const plan = workflow.planApply(proposal({ matchedFund: ref, checked: true }), { ...APPROVER, licenseStatus: 'wire', fund });
  assert.ok(plan.ok, plan.reasons?.join(' '));
  assert.equal(plan.patch.id, fund._id);
  assert.equal(plan.patch.ifRevisionId, 'r1', 'nobody else changed it meanwhile');
  assert.deepEqual(plan.patch.set.history.map((m) => [m.date, m.status, m.raised]), [['2026-10-01', 'first-close', 300], ['2026-12-14', 'final-close', 750]]);
  assert.deepEqual([plan.patch.set.status, plan.patch.set.raised, plan.patch.set.announcedAt, plan.patch.set.sourceUrl], ['final-close', 750, '2026-12-14', STORY.originalUrl]);
  // An older announcement only joins the history.
  const newer = { ...fund, announcedAt: '2027-01-05', history: plan.patch.set.history };
  const old = workflow.planApply(proposal({ matchedFund: ref, checked: true, story: { ...proposal().story, sourceUrl: 'https://www.prnewswire.com/news/older' } }), { ...APPROVER, licenseStatus: 'wire', fund: newer });
  assert.ok(old.ok);
  assert.ok(old.patch.set.history.length === 3 && !['status', 'raised', 'announcedAt', 'sourceUrl'].some((k) => k in old.patch.set), 'the row keeps its newer figures');
  // The same announcement twice, a draft open on the fund, or the fund gone: refused.
  const again = workflow.planApply(proposal({ matchedFund: ref, checked: true }), { ...APPROVER, licenseStatus: 'wire', fund: { ...fund, history: plan.patch.set.history } });
  assert.ok(!again.ok && again.reasons.some((r) => /already in the fund's history/.test(r)));
  assert.ok(!workflow.planApply(proposal({ matchedFund: ref, checked: true }), { ...APPROVER, licenseStatus: 'wire', fund, fundHasDraft: true }).ok);
  assert.ok(!workflow.planApply(proposal({ matchedFund: ref, checked: true }), { ...APPROVER, licenseStatus: 'wire', fund: null }).ok);
  // Withdrawn: the row says so, and the website leaves it out.
  const gone = workflow.planApply(proposal({ matchedFund: ref, checked: true, fund: { ...proposal().fund, status: 'withdrawn', raised: undefined, target: undefined } }), { ...APPROVER, licenseStatus: 'wire', fund });
  assert.ok(gone.ok, gone.reasons?.join(' '));
  assert.equal(gone.patch.set.status, 'withdrawn');
});

test('Dismiss records who and why; only approvers', () => {
  const plan = workflow.planDismiss(proposal(), { ...APPROVER, reason: 'A company round, not a fund.' });
  assert.deepEqual([plan.ok, plan.candidate.set.status, plan.candidate.set.dismissReason, plan.candidate.set.decidedBy], [true, 'dismissed', 'A company round, not a fund.', 'pwJH9nZmx']);
  assert.ok(!workflow.planDismiss(proposal(), { ...APPROVER, userId: 'x' }).ok);
  assert.ok(!workflow.planDismiss(proposal(), { ...APPROVER, reason: 'x'.repeat(201) }).ok);
});

test('the Studio wires the queue: its type, actions, menu and no create button', () => {
  const config = read('studio', 'sanity.config.js');
  assert.ok(config.includes("import {fundWorkflowActions} from './actions/fundActions.jsx'") && config.includes("if (schemaType === 'fundCandidate') {"));
  assert.ok(/NO_CREATE_TYPES = new Set\(\['newsArticle', 'fundCandidate',/.test(config), 'proposals come from the importer only');
  assert.ok(read('studio', 'schemaTypes', 'index.js').includes('  fundCandidate,'));
  assert.ok(read('studio', 'structure.js').includes("S.listItem().id('fund-queue').title('Fund tracker queue')"));
  const actions = read('studio', 'actions', 'fundActions.jsx');
  assert.ok(actions.includes('planApply(a.doc, {...a.ctx, ...(await applyContext(a.client, a.doc))})') && actions.includes('disabled: a.busy || !a.isApprover'));
  assert.ok(actions.includes("await signal(a.client, 'fund-apply')"), 'the site republishes after an Apply');
  const candidate = read('studio', 'schemaTypes', 'fundCandidate.js');
  assert.ok(!/name: '(email|phone|personName|contactName)'/.test(candidate), 'firms only');
});

/* ------------------------------ The website ------------------------------ */

test('the API carries country, themes and history, and never a withdrawn fund', () => {
  const fund = (over) => ({
    id: 'falcon-ridge-credit-fund-ii', name: 'Falcon Ridge Credit Fund II', manager: 'Falcon Ridge Capital', strategy: 'private-credit', currency: 'USD',
    target: 600, raised: 750, status: 'final-close', announcedAt: '2026-12-14', sourceName: 'PR Newswire', sourceUrl: STORY.originalUrl, country: 'AE', themes: ['climate'],
    history: [
      { date: '2026-12-14', status: 'final-close', raised: 750, sourceName: 'PR Newswire', sourceUrl: STORY.originalUrl },
      { date: '2026-10-01', status: 'first-close', raised: 300, target: 600, sourceName: 'Gulf Wire', sourceUrl: 'https://www.gulfwire.example/a' }
    ],
    ...over
  });
  const mapped = mapSanityContent({ fundTracker: [fund()] });
  const { errors, content } = validateContent(mapped.content, { now: NOW });
  assert.deepEqual(errors, []);
  const f = content.fundTracker[0];
  assert.deepEqual([f.country, f.themes], ['AE', ['climate']]);
  assert.deepEqual(f.history, [{ date: '2026-10-01', status: 'first-close', raised: 300 }, { date: '2026-12-14', status: 'final-close', raised: 750 }], 'oldest first; sources stay in Sanity');
  assert.deepEqual(Object.keys(f).sort(), [...models.DTO_FIELDS.trackedFund].sort());
  const plain = validateContent(mapSanityContent({ fundTracker: [fund({ country: undefined, themes: undefined, history: undefined, status: 'interim-close' })] }).content, { now: NOW });
  assert.deepEqual([plain.errors, plain.content.fundTracker[0].country, plain.content.fundTracker[0].history, plain.content.fundTracker[0].statusLabel], [[], null, [], 'Interim close']);
  // A withdrawn fund in a hand-made file is refused (the Sanity query already leaves them out).
  const gone = validateContent(mapSanityContent({ fundTracker: [fund({ status: 'withdrawn' })] }).content, { now: NOW });
  assert.equal(gone.content.fundTracker?.length || 0, 0);
  assert.ok(gone.errors.some((e) => /status/.test(e)));
  assert.ok(read('backend', 'src', 'cms', 'queries.js').includes('status != "withdrawn"'));
});

test('the home figures count only new money in each step, interim closes included, and the Bahraini and Omani pegs', () => {
  const connector = read('js', 'fundsae-connector.js');
  const fn = connector.slice(connector.indexOf('  var FUND_STATUS_IDS = '), connector.indexOf('  /** 750 USD -> "$750m"'));
  const lib = new Function(`${fn.replace(/function validTrackedFund[\s\S]*?\n  }\n/, '')}; return { fundRaisedSince, fundClosesSince, USD_PEGS, FUND_STATUS_IDS };`)();
  const since = Date.parse('2026-11-01');
  const both = { announcedAt: '2026-12-14', status: 'final-close', raised: 750, history: [{ date: '2026-10-01', status: 'first-close', raised: 300 }, { date: '2026-12-14', status: 'final-close', raised: 750 }] };
  assert.equal(lib.fundRaisedSince(both, since), 450, 'only the money added at the final close');
  assert.equal(lib.fundRaisedSince(both, Date.parse('2026-09-01')), 750, 'both steps, counted once');
  assert.equal(lib.fundClosesSince(both, since), 1);
  const noHistory = { announcedAt: '2026-12-01', status: 'interim-close', raised: 200 };
  assert.deepEqual([lib.fundRaisedSince(noHistory, since), lib.fundClosesSince(noHistory, since)], [200, 1], 'a row without history counts as one step');
  assert.equal(lib.fundRaisedSince({ announcedAt: '2026-08-01', status: 'raising', raised: 90 }, since), 0, 'outside the window');
  assert.deepEqual([lib.USD_PEGS.BHD, lib.USD_PEGS.OMR, lib.USD_PEGS.KWD], [0.376, 0.3845, undefined]);
  assert.ok(lib.FUND_STATUS_IDS.includes('interim-close') && !lib.FUND_STATUS_IDS.includes('withdrawn'));
  assert.ok(read('frontend_demo', 'home.css').includes('.hm-st--interim-close {') && read('i18n.js').includes("'Interim close': 'إغلاق مرحلي'"));
});

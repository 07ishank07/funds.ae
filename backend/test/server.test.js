// The optional server: read API, website hosting, forms and admin, including the
// security behaviour (validation, origins, limits, headers, path traversal).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../src/server/index.js';
import { dubaiToday } from '../src/server/handlers/read.js';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(path.join(tmpdir(), 'fundsae-server-'));
const apiDir = path.join(tmp, 'api');
const ADMIN = 'a'.repeat(40);
const servers = [];
let base;
let dataDir;

async function start(env, name) {
  const dir = path.join(tmp, name);
  const server = createServer({ apiDir, dataDir: dir, env });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  return { url: `http://127.0.0.1:${server.address().port}`, dir };
}

before(async () => {
  const env = { ...process.env, FUNDSAE_MODE: 'demo', FUNDSAE_NEWS_STORE: 'file', FUNDSAE_ECONOMY_LIVE: '0', FUNDSAE_DATA_DIR: path.join(tmp, 'data'), FUNDSAE_API_DIR: apiDir, GITHUB_ACTIONS: '' };
  execFileSync(process.execPath, ['src/cli.js', 'all'], { cwd: backend, env, encoding: 'utf8' });
  const main = await start({ ALLOWED_ORIGINS: 'https://funds.example', ADMIN_API_TOKEN: ADMIN, WRITE_RATE_LIMIT_PER_MIN: '1000', WRITE_RATE_LIMIT_PER_HOUR: '1000' }, 'main');
  base = main.url;
  dataDir = main.dir;
});
after(() => {
  servers.forEach((s) => s.close());
  rmSync(tmp, { recursive: true, force: true });
});

const get = (p, init) => fetch(base + p, { redirect: 'manual', ...init });
const json = async (p, init) => {
  const res = await get(p, init);
  return { res, body: await res.json() };
};
const post = (kind, body, headers = {}, url = base) => fetch(`${url}/api/v1/submissions/${kind}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body)
});
const contact = { name: 'Aisha Rahman', email: 'aisha@example.ae', subject: 'Hello', message: 'A message long enough to pass.' };
const stored = (kind, dir = dataDir) => {
  const file = path.join(dir, 'submissions', `${kind}.jsonl`);
  return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

/* ----------------------------------- reads ---------------------------------- */

test('news filters, paging and validation', async () => {
  const uae = await json('/api/v1/news?category=uae&limit=3');
  assert.equal(uae.res.status, 200);
  assert.equal(uae.body.limit, 3);
  assert.ok(uae.body.items.length <= 3 && uae.body.items.every((s) => s.category === 'uae'));
  assert.ok(uae.body.total >= uae.body.items.length);

  const grants = await json('/api/v1/news?section=grants-funding');
  assert.ok(grants.body.items.length > 0 && grants.body.items.every((s) => s.category === 'uae'));

  for (const bad of ['category=mars', 'topic=nope', 'section=nope', 'limit=0', 'limit=101', 'offset=-1', `q=${'x'.repeat(101)}`, 'foo=1']) {
    const r = await json(`/api/v1/news?${bad}`);
    assert.equal(r.res.status, 400, bad);
    assert.equal(r.body.error.code, 'bad_request');
  }
  // Capital Type, Asset Class and Geography: any of several in one filter, all filters together.
  const all = (await json('/api/v1/news?limit=100')).body.items;
  const has = (s, field, ids) => s[field].some((t) => ids.includes(t.id));
  const capital = (await json('/api/v1/news?capital=private-credit,private-equity&limit=100')).body.items;
  assert.deepEqual(capital.map((s) => s.id), all.filter((s) => has(s, 'capitalTypes', ['private-credit', 'private-equity'])).map((s) => s.id));
  assert.ok(capital.length >= 2);
  const both = (await json('/api/v1/news?capital=infrastructure-funds&asset=data-centres,infrastructure-energy&limit=100')).body.items;
  assert.ok(both.length >= 1);
  assert.ok(both.every((s) => has(s, 'capitalTypes', ['infrastructure-funds']) && has(s, 'assetClasses', ['data-centres', 'infrastructure-energy'])));
  const europe = (await json('/api/v1/news?geo=europe&limit=100')).body.items;
  assert.ok(europe.length >= 1 && europe.every((s) => has(s, 'geography', ['europe'])));
  const residential = (await json('/api/v1/news?section=residential-real-estate')).body.items;
  assert.ok(residential.length >= 1 && residential.every((s) => s.assetClasses.length), 'home boxes follow Asset Classes');
  for (const bad of ['capital=martians', 'asset=office,moon', 'geo=atlantis', `capital=${Array(21).fill('reits').join(',')}`]) {
    assert.equal((await get(`/api/v1/news?${bad}`)).status, 400, bad);
  }

  const id = uae.body.items[0].id;
  assert.equal((await json(`/api/v1/news/${id}`)).body.id, id);
  assert.equal((await get('/api/v1/news/not-an-id')).status, 400);
  assert.equal((await get('/api/v1/news/s_00000000000000')).status, 404);
});

test('jobs by employer, events by status, and the static file names', async () => {
  const all = (await json('/api/v1/jobs?limit=100')).body.items;
  const employerId = all[0].employerId;
  const mine = (await json(`/api/v1/jobs?employer=${employerId}`)).body.items;
  assert.ok(mine.length >= 1 && mine.every((j) => j.employerId === employerId));
  assert.equal((await get('/api/v1/jobs?employer=emp_zzz')).status, 400);

  const today = dubaiToday();
  const upcoming = (await json('/api/v1/events?status=upcoming&limit=100')).body.items;
  assert.ok(upcoming.length > 0 && upcoming.every((e) => (e.endDate || e.startDate) >= today));
  const past = (await json('/api/v1/events?status=past')).body.items;
  assert.ok(past.every((e) => (e.endDate || e.startDate) < today));

  for (const f of ['news.json', 'news/uae.json', 'news/topics/private-credit.json', 'news/sections/residential-real-estate.json', 'news/sections/commercial-real-estate.json', 'news/sections/ai-technology.json', 'employers.json', 'events.json', 'sponsors.json', 'content.json', 'economy.json']) {
    assert.equal((await get(`/api/v1/${f}?v=abc123`)).status, 200, f);
  }
  const content = (await json('/api/v1/content')).body;
  assert.deepEqual(Object.keys(content.slots).sort(), ['advertiseTiers', 'socialHighlights']);
});

test('meta says forms work here, ETags and HEAD work, and unknown methods are refused', async () => {
  const { res, body } = await json('/api/v1/meta.json');
  assert.equal(body.capabilities.submissions, true);
  assert.equal((await get('/api/v1/meta.json', { headers: { 'if-none-match': res.headers.get('etag') } })).status, 304);
  const head = await get('/api/v1/news.json', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const put = await get('/api/v1/news', { method: 'PUT' });
  assert.equal(put.status, 405);
  assert.match(put.headers.get('allow'), /GET/);
  assert.equal((await get('/api/v1/submissions/contact')).status, 405);
});

test('API responses carry security headers and read CORS', async () => {
  const res = await get('/api/v1/news', { headers: { origin: 'https://funds.example' } });
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://funds.example');
  const other = await get('/api/v1/news', { headers: { origin: 'https://evil.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

/* ---------------------------------- website --------------------------------- */

test('the website is served, and nothing outside it is', async () => {
  const root = await get('/');
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/frontend_demo/this.html');
  const page = await get('/frontend_demo/Contact.dc.html');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.equal((await get('/js/fundsae-api.js')).status, 200);
  assert.equal((await get('/i18n.js')).status, 200);
  for (const p of [
    '/backend/config/settings.json', '/admin/index.html', '/.github/workflows/tests.yml', '/frontend_demo/',
    '/frontend_demo/..%2f..%2fbackend/config/settings.json', '/frontend_demo/%2e%2e/backend/package.json',
    '/js/..%5c..%5cbackend%5cpackage.json', '/js/.hidden.js', '/frontend_demo/this.html%00.png', '/js/C:%5cWindows%5cwin.ini'
  ]) {
    assert.equal((await get(p)).status, 404, p);
  }
});

/* ----------------------------------- forms ---------------------------------- */

test('a valid contact form is stored with a hashed IP and nothing is echoed back', async () => {
  const res = await post('contact', contact, { 'user-agent': 'x'.repeat(500) });
  assert.equal(res.status, 202);
  const body = await res.json();
  assert.deepEqual(body, { ok: true, status: 'received', mode: 'demo' });
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const [record] = stored('contact').slice(-1);
  assert.equal(record.payload.email, 'aisha@example.ae');
  assert.equal(record.status, 'new');
  assert.match(record.ipHash, /^[a-f0-9]{32}$/);
  assert.equal(JSON.stringify(record).includes('127.0.0.1'), false, 'raw IP never stored');
  assert.equal(record.userAgent.length, 200);
});

test('bad form input is refused with a reason per field', async () => {
  const bad = await post('contact', { name: 'A', email: 'nope', subject: 'Hi', message: 'short', admin: true });
  assert.equal(bad.status, 400);
  const { error } = await bad.json();
  assert.equal(error.code, 'validation_failed');
  assert.deepEqual(Object.keys(error.fields).sort(), ['admin', 'email', 'message', 'name']);
  assert.equal((await post('contact', 'not json')).status, 400);
  assert.equal((await post('contact', contact, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post('contact', { ...contact, message: 'x'.repeat(20_000) })).status, 413);
  assert.equal((await post('nope', contact)).status, 404);
});

test('forms from other sites are refused; this site and listed origins are accepted', async () => {
  const before = stored('contact').length;
  assert.equal((await post('contact', contact, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('contact', contact, { origin: 'null' })).status, 403);
  assert.equal(stored('contact').length, before);
  assert.equal((await post('contact', contact, { origin: base })).status, 202);
  assert.equal((await post('contact', contact, { origin: 'https://funds.example' })).status, 202);
  const preflight = await fetch(`${base}/api/v1/submissions/contact`, { method: 'OPTIONS', headers: { origin: 'https://funds.example' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://funds.example');
  const evil = await fetch(`${base}/api/v1/submissions/contact`, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } });
  assert.equal(evil.status, 403);
});

test('the honeypot is silently dropped and newsletter sign-ups are stored once', async () => {
  const before = stored('contact').length;
  assert.equal((await post('contact', { ...contact, website: 'https://spam.example' })).status, 202);
  assert.equal(stored('contact').length, before);
  const first = await post('newsletter', { email: 'Reader@Example.ae', placement: 'home' });
  const again = await post('newsletter', { email: 'reader@example.ae', placement: 'careers' });
  assert.equal(first.status, 202);
  assert.equal(again.status, 202);
  assert.deepEqual(await first.json(), await again.json(), 'same answer, so subscribers cannot be probed');
  assert.equal(stored('newsletter').filter((r) => r.email.toLowerCase() === 'reader@example.ae').length, 1);
});

test('event and job suggestions wait for review', async () => {
  const ev = { title: 'Investor Breakfast', eventType: 'Networking', startDate: dubaiToday(), city: 'Dubai', organiser: 'Example Events', email: 'e@example.com' };
  assert.equal((await post('event', ev)).status, 202);
  assert.equal(stored('event').slice(-1)[0].status, 'pending-review');
  const job = {
    title: 'Analyst', company: 'Example Capital', location: 'Dubai', url: 'https://jobs.example.com/1', email: 'hr@example.com',
    salaryFrom: '18000', salaryCurrency: 'AED', salaryPeriod: 'month', visa: 'Visa sponsorship offered', name: 'Omar Haddad',
    description: 'Support the investment team with financial models, market research and portfolio reporting.'
  };
  assert.equal((await post('job', job)).status, 202);
  assert.equal(stored('job').slice(-1)[0].status, 'pending-review');
});

test('forms are rate limited per client', async () => {
  const limited = await start({ WRITE_RATE_LIMIT_PER_MIN: '2', WRITE_RATE_LIMIT_PER_HOUR: '100' }, 'limited');
  assert.equal((await post('contact', contact, {}, limited.url)).status, 202);
  assert.equal((await post('contact', contact, {}, limited.url)).status, 202);
  const third = await post('contact', contact, {}, limited.url);
  assert.equal(third.status, 429);
  assert.ok(Number(third.headers.get('retry-after')) >= 1);
});

test('forms can be switched off', async () => {
  const off = await start({ SUBMISSIONS_ENABLED: 'false' }, 'off');
  assert.equal((await (await fetch(`${off.url}/api/v1/meta`)).json()).capabilities.submissions, false);
  const res = await post('contact', contact, {}, off.url);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error.code, 'submissions_disabled');
});

/* ----------------------------------- admin ---------------------------------- */

test('the admin listing needs the token, and is off without one', async () => {
  assert.equal((await get('/api/v1/admin/submissions?kind=contact')).status, 401);
  assert.equal((await get('/api/v1/admin/submissions?kind=contact', { headers: { authorization: 'Bearer wrong' } })).status, 401);
  const ok = await json('/api/v1/admin/submissions?kind=contact&limit=5', { headers: { authorization: `Bearer ${ADMIN}` } });
  assert.equal(ok.res.status, 200);
  assert.ok(ok.body.items.length > 0 && ok.body.items.length <= 5);
  assert.equal(ok.res.headers.get('cache-control'), 'no-store, private');
  assert.equal(ok.res.headers.get('access-control-allow-origin'), null);
  assert.equal((await get('/api/v1/admin/submissions?kind=secrets', { headers: { authorization: `Bearer ${ADMIN}` } })).status, 400);
  const noToken = await start({ ADMIN_API_TOKEN: 'too-short' }, 'noadmin');
  assert.equal((await fetch(`${noToken.url}/api/v1/admin/submissions?kind=contact`, { headers: { authorization: 'Bearer too-short' } })).status, 404);
});

test('advertise enquiries must name a package currently published on the Partner with us page', async () => {
  const enquiry = { name: 'Sara Ali', email: 'sara@example.ae', company: 'Example Capital' };
  assert.equal((await post('advertise', { ...enquiry, tier: 'exclusive' })).status, 202, 'a published package');
  for (const tier of ['platinum', 'gold', 'silver-plus']) {
    const res = await post('advertise', { ...enquiry, tier });
    assert.equal(res.status, 400, `${tier} is not published`);
    assert.ok((await res.json()).error.fields.tier, `${tier} error names the field`);
  }
  // An editor adds a package in Sanity and it is published: enquiries for it are accepted.
  const file = path.join(apiDir, 'content.json');
  const original = readFileSync(file, 'utf8');
  try {
    const doc = JSON.parse(original);
    doc.slots.advertiseTiers.push({ ...doc.slots.advertiseTiers[0], id: 'silver-plus', name: 'Silver Plus' });
    writeFileSync(file, JSON.stringify(doc));
    utimesSync(file, new Date(), new Date(Date.now() + 5000));
    assert.equal((await post('advertise', { ...enquiry, tier: 'silver-plus' })).status, 202, 'a newly published package');
  } finally {
    writeFileSync(file, original);
    utimesSync(file, new Date(), new Date(Date.now() + 10000));
  }
});

/* ------------------------- Post a Job into the Sanity review queue ------------------------- */

const jobPost = {
  title: 'Associate, Private Credit', company: 'Example Capital', location: 'DIFC, Dubai', url: 'https://jobs.example.com/2',
  salaryFrom: '25,000', salaryTo: '35000', salaryCurrency: 'AED', salaryPeriod: 'month', visa: 'Visa sponsorship offered',
  description: 'Originate and monitor direct lending deals across the GCC with the private credit team.',
  name: 'Sara Ali', email: 'sara@example.ae', seniority: 'Associate'
};
async function startWith(options, name) {
  const dir = path.join(tmp, name);
  const server = createServer({ apiDir, dataDir: dir, ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  return { url: `http://127.0.0.1:${server.address().port}`, dir };
}
const sinkEnv = { FUNDSAE_JOBS_STORE: 'sanity', WRITE_RATE_LIMIT_PER_MIN: '1000', WRITE_RATE_LIMIT_PER_HOUR: '1000' };

test('with the Sanity review queue, a Post a Job submission becomes one Pending review job and nothing else', async () => {
  const sent = [];
  const site = await startWith({ env: sinkEnv, jobSink: { create: async (doc) => { sent.push(doc); } } }, 'job-sink');
  const res = await post('job', jobPost, {}, site.url);
  assert.equal(res.status, 202);
  assert.equal(sent.length, 1);
  const [doc] = sent;
  assert.match(doc._id, /^jobs\.sub_[a-f0-9]{20}$/);
  assert.equal(doc.status, 'pending_review');
  assert.equal(doc.salaryFrom, 25000, 'validated values, not raw text');
  assert.deepEqual(Object.keys(doc.filer).sort(), ['email', 'name', 'source', 'submittedAt']);
  assert.deepEqual(stored('job', site.dir), [], 'not also kept in the file queue');
  // Invalid submissions never reach Sanity.
  assert.equal((await post('job', { ...jobPost, visa: 'Maybe' }, {}, site.url)).status, 400);
  assert.equal((await post('job', { ...jobPost, website: 'https://spam.example' }, {}, site.url)).status, 202, 'the honeypot answers as usual');
  assert.equal(sent.length, 1);
});

test('past the daily cap, submissions go to the file queue instead of Sanity', async () => {
  const sent = [];
  const site = await startWith({ env: { ...sinkEnv, JOBS_SANITY_MAX_PER_DAY: '1' }, jobSink: { create: async (doc) => { sent.push(doc); } } }, 'job-sink-cap');
  assert.equal((await post('job', jobPost, {}, site.url)).status, 202);
  assert.equal((await post('job', jobPost, {}, site.url)).status, 202);
  assert.equal(sent.length, 1, 'only one reached Sanity');
  assert.equal(stored('job', site.dir).length, 1, 'the second is kept in the file queue');
});

test('if Sanity cannot be reached, the submission is kept in the file queue', async () => {
  const site = await startWith({ env: sinkEnv, jobSink: { create: async () => { throw new Error('Sanity is down'); } } }, 'job-sink-down');
  assert.equal((await post('job', jobPost, {}, site.url)).status, 202);
  const [record] = stored('job', site.dir);
  assert.equal(record.status, 'pending-review');
  assert.equal(record.payload.title, jobPost.title);
});

test('the Sanity job sink sends exactly one createIfNotExists with the write token', async () => {
  const { sanityJobSink } = await import('../src/server/index.js');
  const requests = [];
  const http = await import('node:http');
  const mock = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      requests.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ transactionId: 't1', results: [{ id: 'x', operation: 'create' }] }));
    });
  });
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const allowPrivate = process.env.FUNDSAE_ALLOW_PRIVATE_URLS;
  process.env.FUNDSAE_ALLOW_PRIVATE_URLS = '1'; // the mock Sanity runs on 127.0.0.1
  try {
    const env = { SANITY_PROJECT_ID: 'abc123', SANITY_DATASET: 'development', SANITY_WRITE_TOKEN: 'sk-write' };
    const sink = sanityJobSink(env, { baseUrl: `http://127.0.0.1:${mock.address().port}`, retries: 0 });
    const doc = { _id: 'jobs.sub_0123456789abcdef0123', _type: 'jobPosting', status: 'pending_review', title: 'Analyst', description: 'x'.repeat(60), filer: { name: 'A', email: 'a@example.ae', submittedAt: '2026-10-30T00:00:00.000Z', source: 'form' } };
    await sink.create(doc);
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /^\/v[\d-]+\/data\/mutate\/development\?/);
    assert.match(requests[0].url, /tag=fundsae\.jobs\.submit/);
    assert.equal(requests[0].auth, 'Bearer sk-write');
    assert.deepEqual(requests[0].body, { mutations: [{ createIfNotExists: doc }] });
    await assert.rejects(sink.create({ ...doc, status: 'published' }), /Refused job submission mutation/);
    assert.equal(requests.length, 1, 'a refused mutation is never sent');
    assert.equal(sanityJobSink({ SANITY_PROJECT_ID: 'abc123' }), null, 'no write token: no sink');
  } finally {
    if (allowPrivate === undefined) delete process.env.FUNDSAE_ALLOW_PRIVATE_URLS; else process.env.FUNDSAE_ALLOW_PRIVATE_URLS = allowPrivate;
    mock.close();
  }
});

test('our SVG artwork is served as an image that can run no script', async () => {
  const res = await fetch(`${base}/frontend_demo/img/hero-skyline.svg`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/svg+xml');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'.*sandbox/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

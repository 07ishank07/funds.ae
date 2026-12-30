// The config files Sanity owns must not drift from Sanity: cms:pull stamps them with a fingerprint and
// `npm run validate` / this suite fail when one is edited by hand (src/cms/fingerprint.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { fingerprint, stamp, checkPulledFiles, PULLED_FILES } = await import('../src/cms/fingerprint.js');
const { CONFIG_DIR } = await import('../src/config.js');

const SANITY = { content: { source: 'sanity' }, news: { registry: { source: 'sanity' } } };
const FILE = { content: { source: 'file' }, news: { registry: { source: 'file' } } };

function withDir(fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'fundsae-drift-'));
  try {
    return fn(dir, (name, data) => writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the fingerprint covers the data and ignores notes for people', () => {
  const data = { _generated: 'note', _help: ['a'], items: [{ title: 'A', _section: 'x' }] };
  assert.equal(fingerprint(data), fingerprint({ items: [{ title: 'A' }] }), 'notes (keys starting with _) do not count');
  assert.notEqual(fingerprint(data), fingerprint({ items: [{ title: 'B' }] }), 'a changed value does');
  const stamped = stamp(data);
  assert.deepEqual(Object.keys(stamped).slice(0, 2), ['_generated', '_fingerprint'], 'the stamp sits under the note');
  assert.equal(stamped._fingerprint, fingerprint(data));
});

test('a stamped file passes; a hand edit or a missing stamp fails while Sanity is the source', () => {
  withDir((dir, write) => {
    const content = stamp({ _generated: 'note', advertiseTiers: [{ id: 'silver', name: 'Gold Partner', price: 'AED 9,000' }] });
    write('content.json', content);
    write('sponsors.json', stamp({ sponsoredPosts: [] }));
    assert.deepEqual(checkPulledFiles({ settings: SANITY, configDir: dir }), []);

    write('content.json', { ...content, advertiseTiers: [{ id: 'silver', name: 'Gold Partner', price: 'AED 9,500' }] });
    const [problem, ...rest] = checkPulledFiles({ settings: SANITY, configDir: dir });
    assert.equal(rest.length, 0);
    assert.match(problem, /config\/content\.json was changed by hand/);
    assert.match(problem, /content\.source is "sanity"/);
    assert.match(problem, /Sanity Studio/);

    write('sponsors.json', { sponsoredPosts: [] });
    assert.match(checkPulledFiles({ settings: SANITY, configDir: dir }).join('\n'), /config\/sponsors\.json has no _fingerprint/);

    assert.deepEqual(checkPulledFiles({ settings: FILE, configDir: dir }), [], 'files edited by hand are fine while the source is "file"');
  });
});

test('the registry files are checked only when news.registry.source is "sanity"', () => {
  withDir((dir, write) => {
    write('sources.news.json', { sources: [] });
    const contentOnly = { content: { source: 'sanity' }, news: { registry: { source: 'file' } } };
    assert.deepEqual(checkPulledFiles({ settings: contentOnly, configDir: dir }), []);
    assert.equal(checkPulledFiles({ settings: SANITY, configDir: dir }).length, 1);
  });
});

test("this repository's Sanity-owned config files have not been edited by hand", () => {
  const settings = JSON.parse(readFileSync(path.join(CONFIG_DIR, 'settings.json'), 'utf8'));
  const problems = checkPulledFiles({ settings, configDir: CONFIG_DIR });
  assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
  assert.deepEqual(PULLED_FILES.content, ['sponsors.json', 'events.json', 'content.json']);
});

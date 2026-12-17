// The unattended GitHub workflows: failure alerts cover every one of them, and the Sanity backup never leaves the
// runner unencrypted (the repository and its artifacts are public; the export holds private data).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportUrl, summariseExport } from '../scripts/sanity-backup.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = path.join(repo, '.github', 'workflows');
const read = (f) => readFileSync(path.join(dir, f), 'utf8');
const nameOf = (yml) => /^name:\s*(.+)$/m.exec(yml)[1].trim();

test('failure alerts watch every scheduled or dispatched workflow, by its real name', () => {
  const alerts = read('alerts.yml');
  const watched = JSON.parse(/workflows:\s*(\[[^\]]*\])/.exec(alerts)[1]);
  // Unattended = runs on a schedule or a webhook (repository_dispatch); CI and Tests run on your own pushes.
  const unattended = readdirSync(dir).filter((f) => f.endsWith('.yml') && f !== 'alerts.yml')
    .map(read).filter((yml) => /^\s+(schedule|repository_dispatch):/m.test(yml)).map(nameOf);
  assert.deepEqual([...watched].sort(), [...unattended].sort());
  assert.ok(/permissions:\s*\n\s+issues: write\s*\n\s+actions: read\s*\n\s*\n/.test(alerts), 'only issues and actions permissions');
  assert.ok(alerts.includes('gh issue close') && alerts.includes('gh issue comment') && alerts.includes('gh issue create'), 'opens, updates and closes one issue per workflow');
  assert.ok(!/\$\{\{ github\.event\.workflow_run\.[a-z_]+ \}\}/.test(alerts.split('run: |')[1]), 'run details reach the script as env vars, never pasted into it');
});

test('the Sanity backup is encrypted before upload and never committed', () => {
  const yml = read('sanity-backup.yml');
  assert.equal(nameOf(yml), 'Sanity backup');
  assert.ok(/permissions:\s*\n\s+contents: read\s*\n/.test(yml), 'read-only');
  assert.ok(!/git (add|commit|push)/.test(yml), 'nothing is committed');
  assert.ok(!yml.includes('SANITY_WRITE_TOKEN'), 'the read token only');
  assert.ok(yml.includes('--symmetric --cipher-algo AES256') && yml.indexOf('gpg --batch') < yml.indexOf('actions/upload-artifact'), 'encrypted before upload');
  assert.ok(/path: \$\{\{ runner\.temp \}\}\/backup\/\*\.gpg/.test(yml) && yml.includes('retention-days: 30'), 'only the .gpg file is uploaded, kept 30 days');
  assert.ok(yml.includes('shred -u passphrase'), 'the plain file and the passphrase file are removed');
});

test('a backup export is checked and summarised by type, never shown', () => {
  const ndjson = [
    JSON.stringify({ _id: 'tier-silver', _type: 'advertiseTier', name: 'Gold Partner' }),
    JSON.stringify({ _id: 'jobs.abc', _type: 'jobSubmission', email: 'someone@example.com' }),
    JSON.stringify({ _id: 'drafts.tier-silver', _type: 'advertiseTier' }),
    ''
  ].join('\n');
  assert.deepEqual(summariseExport(ndjson), { total: 3, byType: { advertiseTier: 2, jobSubmission: 1 } });
  assert.throws(() => summariseExport(''), /empty/);
  assert.throws(() => summariseExport('{"_id": "x"'), /not valid JSON/);
  assert.throws(() => summariseExport('{"name": "no id"}'), /not a Sanity document/);
  assert.equal(exportUrl({ projectId: 'ab12cd34', dataset: 'production', apiVersion: '2025-02-19' }), 'https://ab12cd34.api.sanity.io/v2025-02-19/data/export/production');
});

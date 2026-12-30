// Nightly backup of the Sanity dataset (run by .github/workflows/sanity-backup.yml).
//
//   node scripts/sanity-backup.mjs <output.ndjson>
//
// Downloads every document with Sanity's export API (/data/export/<dataset>): published documents, drafts and the
// private queue.* / sponsors.* documents (with SANITY_READ_TOKEN). Image files are not included: the export holds their
// records and Sanity links. The file holds private data (job filers' details), so the workflow encrypts it before
// it leaves the runner; this script only writes it and prints a count per document type (never any content).
// The token goes in the Authorization header and is never logged. Restore: docs/SANITY-CMS-GUIDE.md, "Backups and alerts".

import { createWriteStream, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { sanityConfigFromEnv } from '../src/cms/sanity.js';

/**
 * Checks an export and counts its documents by type. Throws on an empty export or a line that is not a document.
 * @param {string} ndjson
 * @returns {{ total: number, byType: Record<string, number> }}
 */
export function summariseExport(ndjson) {
  const byType = {};
  let total = 0;
  String(ndjson).split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let doc;
    try { doc = JSON.parse(line); } catch { throw new Error(`Line ${i + 1} of the export is not valid JSON.`); }
    if (!doc || typeof doc !== 'object' || typeof doc._id !== 'string' || typeof doc._type !== 'string') {
      throw new Error(`Line ${i + 1} of the export is not a Sanity document.`);
    }
    byType[doc._type] = (byType[doc._type] || 0) + 1;
    total += 1;
  });
  if (!total) throw new Error('The export is empty: nothing was backed up.');
  return { total, byType };
}

export function exportUrl({ projectId, dataset, apiVersion }) {
  return `https://${projectId}.api.sanity.io/v${apiVersion}/data/export/${dataset}`;
}

async function main(out, env = process.env) {
  if (!out) throw new Error('Usage: node scripts/sanity-backup.mjs <output.ndjson>');
  const sanity = sanityConfigFromEnv(env);
  if (!sanity.token && env.SANITY_BACKUP_ALLOW_PUBLIC !== '1') {
    throw new Error('SANITY_READ_TOKEN is not set, so drafts and private documents would be missing. Add it as a GitHub secret.');
  }
  const res = await fetch(exportUrl(sanity), { headers: sanity.token ? { Authorization: `Bearer ${sanity.token}` } : {} });
  if (res.status === 401 || res.status === 403) throw new Error('Sanity refused the read token (check SANITY_READ_TOKEN and that it has Viewer access).');
  if (res.status === 404) throw new Error('Sanity project or dataset not found (check SANITY_PROJECT_ID and SANITY_DATASET).');
  if (!res.ok || !res.body) throw new Error(`Sanity's export failed with HTTP ${res.status}.`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(out));
  const { total, byType } = summariseExport(readFileSync(out, 'utf8'));
  console.log(`Backed up ${total} documents from ${sanity.dataset}.`);
  for (const [type, count] of Object.entries(byType).sort()) console.log(`  ${type}: ${count}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv[2]).catch((err) => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
}

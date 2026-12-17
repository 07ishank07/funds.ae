// Keeps the config files that Sanity owns from drifting away from Sanity.
//
// While settings.json content.source (or news.registry.source) is "sanity", `npm run cms:pull` writes the
// files below and stamps each with "_fingerprint": a hash of its data. A hand edit changes the data but
// not the stamp, so `npm run validate` and `npm test` fail, before the next publish from Sanity silently
// overwrites the edit (this happened between 2026-10-18 and 2026-12-17). Change the content in the
// Studio instead, then run Publish content (or `npm run cms:pull`), which writes a new stamp.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { readJson, stripDocs } from '../config.js';

/** The files cms:pull writes, by the setting that makes Sanity their source. */
export const PULLED_FILES = {
  content: ['sponsors.json', 'events.json', 'content.json'],
  registry: ['sources.news.json', 'news-taxonomy.json']
};

/** Hash of a file's data: everything except notes (keys starting with "_", so the stamp itself too). */
export function fingerprint(data) {
  return createHash('sha256').update(JSON.stringify(stripDocs(data))).digest('hex');
}

/** The object to write: its "_generated" note first, then the stamp, then the rest. */
export function stamp({ _generated, ...rest }) {
  return { ...(_generated ? { _generated } : {}), _fingerprint: fingerprint(rest), ...rest };
}

/**
 * Problems with the Sanity-owned files in configDir: one plain-language line per file that was changed
 * by hand (or never pulled) while its source is "sanity". Empty when everything is in step.
 * @param {{ settings: object, configDir: string }} o
 * @returns {string[]}
 */
export function checkPulledFiles({ settings, configDir }) {
  const groups = [
    settings.content?.source === 'sanity' && ['content.source', PULLED_FILES.content],
    settings.news?.registry?.source === 'sanity' && ['news.registry.source', PULLED_FILES.registry]
  ].filter(Boolean);
  const problems = [];
  for (const [setting, files] of groups) {
    for (const name of files) {
      const file = path.join(configDir, name);
      if (!existsSync(file)) continue;
      const data = readJson(file);
      if (data._fingerprint === fingerprint(data)) continue;
      problems.push(
        `config/${name} ${data._fingerprint ? 'was changed by hand' : 'has no _fingerprint'}, but settings.json ${setting} is "sanity", ` +
        'so the next publish from Sanity would overwrite it. Make the change in the Sanity Studio, then run Publish content ' +
        '(or `npm run cms:pull`). See docs/SANITY-CMS-GUIDE.md, "Keeping the files and Sanity in step".'
      );
    }
  }
  return problems;
}

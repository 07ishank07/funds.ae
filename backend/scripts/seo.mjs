// npm run seo: writes each public page's description, share previews and canonical address, sitemap.xml and
// robots.txt (backend/src/pipeline/seo.js), from settings.json publicBaseUrl (FUNDSAE_PUBLIC_BASE_URL overrides it).
// The publishing workflows run it after news and content are published, so the sitemap lists new story pages.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings } from '../src/config.js';
import { writeSeo } from '../src/pipeline/seo.js';

const repoDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { publicBaseUrl } = loadSettings();
const result = writeSeo({ repoDir, base: publicBaseUrl });
console.log(`seo: ${result.pages} pages, ${result.stories} story pages, ${result.jobs} job pages` +
  (result.sitemap ? `; sitemap.xml and robots.txt for ${publicBaseUrl}` : '; robots.txt only (set publicBaseUrl for canonical links and the sitemap)'));

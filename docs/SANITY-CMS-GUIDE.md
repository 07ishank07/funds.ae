# funds.ae: Sanity CMS developer guide

This guide explains how the Sanity CMS is built into funds.ae, how to set it up once, and how to develop it further: adding fields, adding content types and moving it to the Phase 3 worker.

- **Editors:** skip to [Part 9: Editor quick guide](#9-editor-quick-guide).
- **Developers:** read Parts 1-3 first. They explain why the design looks the way it does.

## Contents

1. [What lives in Sanity, and what does not](#1-what-lives-in-sanity-and-what-does-not)
2. [How it fits together](#2-how-it-fits-together)
3. [Where the code is](#3-where-the-code-is)
4. [One-time setup](#4-one-time-setup)
5. [Day-to-day development](#5-day-to-day-development)
6. [Adding a field or a new content type](#6-adding-a-field-or-a-new-content-type)
7. [Rules that keep it safe](#7-rules-that-keep-it-safe)
8. [Troubleshooting](#8-troubleshooting)
9. [Editor quick guide](#9-editor-quick-guide)
10. [Careers: jobs, employers and Post a Job](#10-careers-jobs-employers-and-post-a-job)
11. [Where this goes next](#11-where-this-goes-next)
12. [Editing each page](#12-editing-each-page)

---

## 1. What lives in Sanity, and what does not

Sanity holds **content people write by hand**, and since October 2026 the **News Review Queue**: ingested stories waiting for an editor, the news source registry, Capital Types and Asset Classes. The queue has its own guide, [NEWS-REVIEW-GUIDE.md](NEWS-REVIEW-GUIDE.md), because it works differently:

- the importer writes the stories, under private `queue.*` ids that a public dataset never shows to anonymous readers;
- only approvers can publish a story, through the queue's own workflow actions, never through Sanity's draft/published switch alone;
- the backend checks every licence, length and approval rule again before a story reaches the site.

The Careers section (posted jobs, employers, the Top Employers and Top Jobs lists) is in Sanity too, under its own review: Part 10. Jobs from automatic job feeds never go into Sanity.

| In Sanity (Studio menu) | Shown on the site | Sanity type | Published as |
|---|---|---|---|
| **Campaigns** (Sponsors & campaigns) | Every paid place: Sponsored Posts, sponsored videos, each news topic's partner, the five spots on Find Funding, and the large adverts on Watch & Learn and Events (12.1a). Places the site no longer has are in the Archive | `sponsorItem` | `config/sponsors.json` → `api/v1/sponsors.json` |
| **Sponsors (private)** | Nothing. The firm's record: contacts, agreements, prices and notes, under private `sponsors.*` ids. Only its logo and website are used, by a campaign that has none | `sponsor` | never published |
| **Sections: order, headings, hide** (Home page) | The home page itself: section headings, the line under each, link texts, the order, which sections show, how many items four of them show, and the Editor's selection (pinned story) | `homePage` (one document) | … `homePage`; the pin in `settings` |
| **Home page hero banner** | The banner under the header bar on the home page, and on About, Privacy, Terms, every story page and every job page: headline, subtitle, button and image on the home page; headline with a gold word on the others | `homeHero` (one document) | `config/content.json` → `api/v1/content.json` `hero` |
| **Events** | Home "Events" (the next major event, the five after it and a calendar), Events page | `event` | `config/events.json` → `api/v1/events.json` |
| **Top Tweets** | Not shown on the site since the December 2026 home page; kept in the Studio | `socialHighlight` | `config/content.json` → `api/v1/content.json` `slots.socialHighlights` |
| **Partner with us packages** | Partner with us page package cards (today Gold Partner, id `silver`, and Elite Partner, id `exclusive`, and any you add) and the enquiry form's package list | `advertiseTier` | … `slots.advertiseTiers` |
| **Pages** | About, Privacy Policy, Terms of Service body copy | `page` | … `pages.{about,privacy,terms}` |
| **Thought Leaders** | Not shown on the site since Industry Voices left the home page (December 2026); kept in the Studio | `thoughtLeader` | … `thoughtLeaders` |
| **Who's Hiring** | Home Jobs & Internships: the first twelve jobs in the order under "Who's Hiring in Private Capital?", and the first six graduate roles and internships under "Graduate & Internship Opportunities". The Jobs page (`Jobs.dc.html`) shows all of them | `hiringRole` | … `whosHiring` |
| **GCC Fund Tracker** | "Funds Update": the six newest funds on the home page; figures and the full table on Find Funding | `trackedFund` | … `fundTracker` |
| **Videos & Podcasts** | The Watch & Learn library (Videos & Podcasts page) and each item's own page; items link out to YouTube, Spotify or Apple Podcasts. **Picture** shows on Watch & Learn and in Top Videos on the home page; without one the site uses a stock photo. The page's banner is under Website settings and its advert is a campaign | `mediaItem` | … `media` |
| **Partner with us page copy** | The headline, "Our readers", the "Be seen." benefits, the contact details and the contact form's Subject menu | `partnerPage` (one document) | … `partnerPage` |

| Not in Sanity | Why |
|---|---|
| Jobs from job feeds | Ingested from job boards (`config/sources.jobs.json`). Posted jobs and employers are in Sanity (Part 10) once `jobs.source` is `"sanity"`; until then `config/jobs.manual.json` |
| Topic keywords, UAE terms, quality filters (`config/taxonomy.json`) | Classifier configuration with validation. Capital Types, Asset Classes and the news source registry are in Sanity ([NEWS-REVIEW-GUIDE.md](NEWS-REVIEW-GUIDE.md)) |
| Navigation, and the layout inside a page | Part of the site's code. Add them with the checklist in Part 6 when needed. The order, headings and visibility of the home page sections are in Sanity (Part 12.4b) |

## 2. How it fits together

```
 Editor in Sanity Studio (https://<host>.sanity.studio)
   │  presses Publish (drafts stay private in Sanity)
   ▼
 Sanity webhook ──POST──► GitHub API: repository_dispatch { event_type: "cms-publish" }
   ▼
 GitHub Action "Publish content" (.github/workflows/publish-content.yml)
   1. npm run cms:pull
        GET https://<project>.api.sanity.io/v2025-02-19/data/query/<dataset>?perspective=published
        (one GROQ query, src/cms/queries.js, read-only Viewer token)
        → src/cms/mapping.js turns Sanity documents into the config file shapes
        → validated with the SAME rules as hand-edited files
            sponsors: src/pipeline/sponsors.js   events: src/pipeline/events.js
            content:  src/pipeline/content.js
        → all valid: write backend/config/{sponsors,events,content}.json
          anything invalid: write NOTHING, fail the run with plain-language reasons
   2. npm run publish:content  → api/v1/{sponsors,events,content,meta}.json
   3. commit + push → GitHub Pages
   ▼
 Website: js/fundsae-connector.js reads api/v1 and fills data-fundsae-slot elements (textContent only)
```

Why it pulls into config files instead of having the browser read Sanity:

- **The website contract does not change.** Pages still read `api/v1/*.json`. Sanity is never contacted from a visitor's browser, so it needs no CORS for the site and no Sanity code in `js/`.
- **One set of rules.** Content from Sanity passes the same validators as content typed into the JSON files. Invalid content cannot go live, and the previous good version stays published.
- **Git is the audit trail.** Every publish is a commit showing exactly what changed and when.
- **It survives Sanity outages.** The site serves static JSON. If Sanity is down, publishing pauses and nothing breaks.
- **It moves cleanly to Phase 3.** The same `pullFromSanity()` becomes a pg-boss job (Part 10).

The cost is that changes take about 1-2 minutes to appear, the time the Action takes.

## 3. Where the code is

```
studio/                              Sanity Studio (its own package; Node >= 22.12; sanity v6)
  sanity.config.js                   Studio config: desk structure, templates, Vision (dev only)
  sanity.cli.js                      CLI config: project/dataset from env, studioHost, Vite PostCSS pin
  structure.js                       Left-hand menu (section 12)
  components/                        Start here, Places and availability, Preview, publish status
  actions/                           Workflow buttons: news, funds, jobs, and campaigns (Renew, End now)
  schemaTypes/
    rules.js                         ALL limits (slots, lengths, max items). Plain data, no imports
    campaignRules.js                 What a campaign's dates mean, clashes, Renew and End now. Pure; the backend tests load it
    simple.js                        Automatic ids and the closed "More options" part of a form
    validators.js                    Shared Studio validation (https, hex, images, max per group)
    sponsorItem.js, event.js, socialHighlight.js, advertiseTier.js, page.js
  .env.example                       SANITY_STUDIO_PROJECT_ID, SANITY_STUDIO_DATASET, SANITY_STUDIO_HOST

backend/
  src/cms/sanity.js                  Env config + read-only GROQ client (uses lib/http.js fetchText)
  src/cms/queries.js                 The one GROQ query (published, enabled documents only)
  src/cms/mapping.js                 Sanity docs → config shapes; Portable Text → safe blocks
  src/cms/pull.js                    Fetch, map, validate everything, write all three files or none
  src/pipeline/content.js            Validates config/content.json (Top Tweets, packages, pages)
  src/pipeline/publish.js            publishContent() → api/v1/content.json
  src/contracts/models.js            CONTENT_SLOTS, PAGE_SLUGS, records, DB_MODELS, DTO_FIELDS
  src/contracts/serializers.js       toSocialHighlightDto, toAdvertiseTierDto, toPageDto
  schema/schema.sql                  social_highlights, advertise_tiers, pages tables (for Phase 2)
  config/content.json                Content written by cms:pull (or by hand while source is "file")
  config/settings.json               content.source: "file" | "sanity"
  scripts/cms-seed.mjs               Today's content → studio/seed/fundsae-seed.ndjson for import
  test/cms.test.js                   Mapping, sanitising, pull against a mock Sanity, rule parity

js/fundsae-api.js                    valid.socialHighlight / advertiseTier / page, setCopyLink
js/fundsae-connector.js              renderHighlights, renderTiers, renderPage (createElement + textContent)
frontend_demo/                       Slots: this.html (home-hero, grants-directory, funding-types, fund-list, whos-hiring), Jobs (whos-hiring), GrantsFunding (fund-tracker), PartnerWithUs (advertise-tiers),
                                     About/Privacy/Terms (page-body on <main>)
.github/workflows/publish-content.yml  repository_dispatch "cms-publish" → cms:pull → publish → commit
.github/workflows/ci.yml             "studio" job: schema validate + build
```

The News Review Queue (stories, sources, categories, the daily import and its workflows) has its own code map: [NEWS-REVIEW-GUIDE.md](NEWS-REVIEW-GUIDE.md), Part 6.

## 4. One-time setup

These are **human tasks**: they need your accounts. Do them in order. Commands run in PowerShell or Git Bash. `npx sanity …` commands run from `studio/`.

### 4.1 Create the Sanity project

1. Sign up at <https://www.sanity.io> with a **Google or GitHub account that has two-factor authentication on**. Sanity uses that login, so 2FA on that account protects the Studio.
2. Go to <https://www.sanity.io/manage>, create a project called "funds.ae", and note its **Project ID** (8 characters, e.g. `ab12cd34`).
3. Create the datasets. On a paid plan, make both **private**. **On the Free plan datasets can only be public** (checked on 2026-10-26 at sanity.io/pricing/compare). That means:
   - Any published document can be read by anyone who knows the project ID, including sponsors switched off with **Show on the site**.
   - Drafts and documents with a dot in their id (`drafts.*`, and the news queue's `queue.*`) stay private on every plan.

   ```bash
   cd studio
   npm install
   npx sanity login
   npx sanity datasets create development   # add --visibility private on a paid plan
   npx sanity datasets create production    # if it does not exist yet (same note)
   ```

4. Copy `studio/.env.example` to `studio/.env` and fill in `SANITY_STUDIO_PROJECT_ID`. Use `SANITY_STUDIO_DATASET=development` while you try things.

### 4.2 Run the Studio and load today's content

```bash
cd backend
npm run cms:seed          # writes studio/seed/fundsae-seed.ndjson (git-ignored)
cd ../studio
npx sanity datasets import seed/fundsae-seed.ndjson development --replace
npm run dev               # http://localhost:3333
```

- The seed contains the current sponsors (including images from `assets/sponsors/`), events, the three Partner with us packages (with their placements, from `config/content.json`) and the About/Privacy/Terms copy.
- Relative page links such as `Contact.dc.html` become `https://funds.ae/frontend_demo/Contact.dc.html`. Pass `npm run cms:seed -- --site-url https://<your-site>/frontend_demo/` if the site lives elsewhere.
- The dummy Top Tweets are **not** seeded. They have no real post links, so add real ones in the Studio.
- Much of today's content is placeholder ("demo", "dummy"). Import into `production` only once you have replaced it with real content, or start production empty and enter the real content by hand.

If the dev server says the origin is not allowed, run `npx sanity cors add http://localhost:3333 --credentials`.

### 4.3 Deploy the Studio

```bash
cd studio
npm run deploy            # → https://fundsae.sanity.studio (SANITY_STUDIO_HOST in .env)
```

- Set `SANITY_STUDIO_DATASET=production` in `studio/.env` before deploying the editors' Studio.
- Sanity adds the hosted Studio's origin to CORS automatically.
- Redeploy after every schema change (Part 6).

### 4.4 Give GitHub read access to Sanity

1. Create a read-only token, either at sanity.io/manage → API → Tokens → **Add API token**, permission **Viewer**, or with the CLI:

   ```bash
   npx sanity tokens create "GitHub Actions (read)" --role viewer
   ```

2. Go to GitHub → repository → Settings → Secrets and variables → Actions → **New repository secret**, and add:

   | Secret | Value |
   |---|---|
   | `SANITY_PROJECT_ID` | your project ID |
   | `SANITY_DATASET` | `production` |
   | `SANITY_READ_TOKEN` | the Viewer token |

Never put the token in a file in the repository, in `studio/.env` or in a webhook. The Studio needs no token.

The news importer needs one more secret, a write token called `SANITY_WRITE_TOKEN`. Create it when you switch the news over: [NEWS-REVIEW-GUIDE.md](NEWS-REVIEW-GUIDE.md), Part 8, step 4.

### 4.5 Connect Publish in Sanity to the GitHub Action

1. Create a **fine-grained personal access token** on GitHub (Settings → Developer settings → Fine-grained tokens):
   - Repository access: **only this repository**.
   - Permissions: **Contents: Read and write**. Nothing else.
   - Expiry: 1 year. Put a reminder in the calendar to rotate it.
2. In sanity.io/manage → API → Webhooks → **Create webhook**:

   | Setting | Value |
   |---|---|
   | Name | Publish to funds.ae |
   | URL | `https://api.github.com/repos/<owner>/<repo>/dispatches` |
   | Dataset | `production` |
   | Trigger on | Create, Update, Delete |
   | Filter | `_type in ["sponsorItem", "event", "socialHighlight", "advertiseTier", "page", "newsSource", "capitalType", "assetClass", "newsPublishSignal", "newsAggregator", "employer", "careersPage", "homePage", "homeHero", "banner", "fundingType", "fundingProgramme", "siteSettings", "thoughtLeader", "hiringRole", "trackedFund", "mediaItem", "partnerPage"]` |
   | Projection | `{"event_type": select(_type == "newsAggregator" => "news-fetch", "cms-publish")}` |
   | HTTP method | POST |
   | HTTP headers | `Authorization: Bearer <the GitHub token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28` |
   | API version | `v2025-02-19` |
   | Trigger on drafts / versions | **off** |

   The news types in the filter are harmless before the news switch-over. The projection sends "news-fetch" for **Fetch News Now** and "cms-publish" for everything else, and never carries document content. Stories (`newsArticle`) are deliberately not in the filter. Details: [NEWS-REVIEW-GUIDE.md](NEWS-REVIEW-GUIDE.md), Part 8, step 5.

3. Test it:
   1. Publish a small change in the **development** Studio. With the webhook on `production`, nothing should happen.
   2. Publish the same change in production.
   3. Check GitHub → Actions → **Publish content**. A run starts within seconds.
   4. If it doesn't, Sanity → Webhooks → your hook → **Attempts log** shows GitHub's answer. `204` means it worked; `401` or `404` means the token or URL is wrong.

### 4.6 Switch the site over to Sanity

Until you do this, nothing changes: `content.source` is `"file"`, so `cms:pull` refuses to run and the JSON files stay the source.

1. Make sure production holds the content you want live (step 4.2), the webhook works (step 4.5) and the GitHub secrets are set (step 4.4).
2. In `backend/config/settings.json`, set `"content": { "source": "sanity" }`. Commit and push to `main`.
3. Go to GitHub → Actions → **Publish content** → **Run workflow**. Check the run is green and the site shows the content.
4. Retire the old sponsor editor (`admin/`), whose edits the next Sanity publish would overwrite. Done: it was removed on 2026-10-18 when the site switched to Sanity.

### 4.7 Invite editors

- Go to sanity.io/manage → Members → **Invite**, or run `npx sanity users invite name@funds.ae --role editor`.
- Which roles you can choose depends on your Sanity plan. Give editors the lowest role that lets them publish, and keep Administrator to one or two people.
- **2FA:** ask every editor to sign in with Google or GitHub, with 2FA turned on for that account. This matches CLAUDE.md's rule that 2FA is required for editor and above. On plans with SAML SSO, enforce it there instead.
- Remove people the day they leave.

## 5. Day-to-day development

### Work on the Studio

```bash
cd studio
npm run dev               # hot-reloads schema changes; uses studio/.env (point it at development)
npm run schema:validate   # the same check CI runs
npm run build             # the same build CI runs
```

The Vision tool (GROQ playground) appears in `npm run dev` only. Use it to try queries like the one in `backend/src/cms/queries.js`.

### See Sanity content on a local copy of the site

`cms:pull` and `publish:content` overwrite tracked files. Run them against `development`, look, then throw the changes away.

```bash
# Git Bash
cd backend
export FUNDSAE_CONTENT_SOURCE=sanity SANITY_PROJECT_ID=ab12cd34 SANITY_DATASET=development SANITY_READ_TOKEN=<viewer token>
npm run cms:pull && npm run publish:content && npm run serve      # http://localhost:8080
git checkout -- config ../api                                     # don't commit development content
```

```powershell
# PowerShell
cd backend
$env:FUNDSAE_CONTENT_SOURCE='sanity'; $env:SANITY_PROJECT_ID='ab12cd34'; $env:SANITY_DATASET='development'; $env:SANITY_READ_TOKEN='<viewer token>'
npm run cms:pull; npm run publish:content; npm run serve
git checkout -- config ../api
```

| Variable | Used by | Notes |
|---|---|---|
| `SANITY_PROJECT_ID` | `cms:pull` | Required |
| `SANITY_DATASET` | `cms:pull` | Default `production` |
| `SANITY_API_VERSION` | `cms:pull` | Default `2025-02-19`. Pinned on purpose: change it only after testing |
| `SANITY_READ_TOKEN` | `cms:pull` | Viewer token. Required for private datasets. Sent as a header, never logged |
| `FUNDSAE_CONTENT_SOURCE` | backend | Overrides `settings.json` `content.source` for one run |
| `SANITY_STUDIO_PROJECT_ID`, `SANITY_STUDIO_DATASET`, `SANITY_STUDIO_HOST` | Studio | In `studio/.env`. Not secret: they are built into the Studio bundle |

### Keeping the files and Sanity in step

While `content.source` is `"sanity"`, `config/sponsors.json`, `events.json` and `content.json` belong to Sanity (and, once `news.registry.source` is `"sanity"`, `sources.news.json` and `news-taxonomy.json` too). Every publish from the Studio overwrites them with what Sanity holds.

- **Change content in the Studio, never in these files.** A hand edit lasts only until the next publish. Between 18 October and 17 December 2026 the Partner with us packages, the About copy, Grants & Funding and the banners were changed in the files only, and the next publish would have put the October versions back. They were copied into Sanity on 17 December.
- `npm run cms:pull` stamps each file with `_fingerprint`, a hash of its data. `npm run validate` and `npm test` (`test/cmsDrift.test.js`) fail with `cms.drift` when a file no longer matches its stamp, which means it was edited by hand.
- **To fix a `cms.drift` failure:** undo the edit (`git checkout -- backend/config/<file>`), make the change in the Studio and publish. If the file is right and Sanity is behind, put the change into Sanity first (Studio, or an import built with `npm run cms:seed`), then run `npm run cms:pull` and commit what it writes. Never type a new `_fingerprint` by hand.
- **New fields:** follow Part 6. The Studio is deployed after the backend is merged, and the content comes in through the Studio and the next pull.

### Tests

```bash
cd backend && npm test
```

`test/cms.test.js` needs no Sanity account. It runs `pullFromSanity()` against a mock Sanity API on localhost and checks:
- the mapping, and Portable Text sanitising;
- all-or-nothing writes;
- the `Authorization` header, and that the token never appears in logs;
- that the seed file passes validation;
- that `studio/schemaTypes/rules.js` matches the backend rules.

`test/contract.test.js` checks that every slot the connector fills is declared on a page, and that `content.json` has exactly the contract fields.

## 6. Adding a field or a new content type

Content flows through six layers, and each one checks its neighbour. Follow this checklist **in order**, and put it all in one pull request so `npm test` can prove the layers agree.

| # | Layer | File(s) | What to do |
|---|---|---|---|
| 1 | Limits | `studio/schemaTypes/rules.js` **and** the backend twin (`SLOT_RULES` in `pipeline/sponsors.js`, `EVENT_SCHEMA` in `pipeline/events.js`, `CONTENT_LIMITS` in `pipeline/content.js`) | Same numbers in both. `test/cms.test.js` fails if they differ |
| 2 | Studio schema | `studio/schemaTypes/<type>.js`, `index.js`, `structure.js` | `defineField` with validation from `validators.js`. New type: add it to `schemaTypes` and give it a place in the menu |
| 3 | Query | `backend/src/cms/queries.js` | Project **only** the fields you need. Keep the `enabled != false` and published filters |
| 4 | Mapping | `backend/src/cms/mapping.js` | Map Sanity names to config names. Drop empty values with `compact()`. Rich text goes through `portableTextToBlocks()` only |
| 5 | Validation | `backend/src/pipeline/content.js` (or sponsors/events) | Add the field to the schema object (`rules.text`, `httpsUrl`, …). Unknown keys are rejected automatically |
| 6 | Contract | `src/contracts/models.js` (record typedef, `DB_MODELS`, `DTO_FIELDS`), `schema/schema.sql` (column), `src/contracts/serializers.js` (DTO) | CLAUDE.md: "changing a field means updating models, schema, serializers, js/ scripts and tests together" |
| 7 | Website | `js/fundsae-api.js` (`valid.*`), `js/fundsae-connector.js` (renderer), the page (`data-fundsae-slot`) | `textContent` / `createElement` only, never `innerHTML`. Links through `api.setLink` / `api.setCopyLink`, colours through `api.hex`, images through `api.imageUrl` |
| 8 | Tests | `test/cms.test.js`, `test/contract.test.js` | Fixture → mapping → validation → DTO keys. A slot test fails until page and connector agree |
| 9 | Docs | `backend/README.md` (config, endpoints, UI contract table), this guide (Part 1 table) | |
| 10 | Release | `npm test`, `cd studio && npm run build`, merge, then `npm run deploy` the Studio | Deploy the Studio **after** the backend is merged, or editors can publish fields the Action does not know yet. The Action would then fail safely with "Unknown field" |

**Example: add an optional "logo image" to Top Tweets avatars**

1. `rules.js`: nothing to change (no length limit).
2. `socialHighlight.js`: add `defineField({name: 'avatar', type: 'image', options: {accept: 'image/png,image/jpeg,image/webp'}, validation: imageRule})`.
3. `queries.js`: in `highlights`, add `"avatar": avatar.asset->{url, mimeType, size}`.
4. `mapping.js` `toHighlights`: check the type and size as `toSponsorsConfig` does, then set `avatar: img.url`.
5. `content.js` `HIGHLIGHT_SCHEMA`: add `avatar: httpsUrl({ required: false })`.
6. `models.js` and `schema.sql`: add the field and the `avatar` column. `serializers.js`: add `avatar: nullable(item.avatar)`.
7. `fundsae-api.js` `valid.socialHighlight`: add `optStr(h.avatar)`. In `renderHighlights`, use `api.imageUrl(item.avatar)` as a CSS background, the way `logoBox` does.
8. Tests: add `avatar` to the fixture and the expected DTO keys.

**Renaming or removing a field.** Sanity is schemaless, so old documents keep old fields. Either migrate them (`npx sanity migrations create`, then `npx sanity migrations run`), or keep mapping both names in `mapping.js` for one release. Never let an old field reach validation: `validate()` rejects unknown keys on purpose.

## 7. Rules that keep it safe

These follow from CLAUDE.md. Code review should check them on every CMS change.

- **Hand-written content, the news queue and posted jobs only.** Jobs from job feeds never go into Sanity; posted jobs live under private `jobs.*` ids (Part 10). News stories live under private `queue.*` ids and follow the queue's own rules ([NEWS-REVIEW-GUIDE.md](NEWS-REVIEW-GUIDE.md)).
- **Published only.**
  - Queries run with `perspective=published` and exclude `drafts.**`.
  - Sponsors, Top Tweets items and packages with `enabled == false` are filtered out in GROQ, so unannounced sponsors never reach the website or the git history.
  - On the Free plan's public dataset they can still be read through Sanity's API. Keep anything confidential out of Sanity until it can be announced.
- **Validated twice.**
  - The Studio validates as editors type.
  - The backend validates again with the rules that hand-edited files use. If anything is invalid, nothing is written.
- **Safe rendering.**
  - Page copy is reduced to `p`, `h2`, `h3`, list items, bold, italic and https/mailto links (`portableTextToBlocks` plus `pageBlocks` validation).
  - The website builds it with `createElement` and `textContent`. Markup typed into the CMS is shown as text.
- **Images.**
  - Sponsor images must be PNG, JPG or WebP, up to 500 KB. SVG is refused because it can carry scripts. These are checked in the Studio and again in `mapping.js`.
  - They are hot-linked from `cdn.sanity.io`, which the page CSP (`img-src https:`) already allows. They are sponsor-supplied, not publisher images.
- **Top Tweets.**
  - Editors write their own one-line summary and link to the post. The post's text is not copied.
  - Links must be `https://x.com/<handle>/status/<id>`.
- **Secrets.**
  - The read token is a GitHub secret with the Viewer role. It is sent only as an `Authorization` header and never logged (a test checks this).
  - The GitHub token used by the webhook can only write contents of this one repository.
  - Rotate both yearly, and immediately if someone with access leaves.
- **Accounts.** Invite only, with 2FA through Google or GitHub (Part 4.7).

### Backups and alerts

**Failure alerts** (`.github/workflows/alerts.yml`). When *Publish content*, *Daily news and jobs update*, *News ingest*
or *Sanity backup* fails, GitHub opens an issue titled "Alert: <workflow> failed" with the label `site-alert` and a link
to the failed run, and emails the repository owner (keep email on for this repository under GitHub → Settings →
Notifications). Another failure adds a comment to the same issue; the workflow's next successful run closes it. The site
keeps its last good content while a run is failing. Add a new unattended workflow to the list in `alerts.yml`
(`test/workflows.test.js` fails until you do).

**Nightly backup** (`.github/workflows/sanity-backup.yml`, 02:00 UTC, or *Run workflow* by hand).
- It exports every document in the dataset (published, drafts and the private `queue.*` / `jobs.*` documents) with
  `SANITY_READ_TOKEN`, through `backend/scripts/sanity-backup.mjs`. The run log lists only a count per document type.
- The repository and its artifacts are public, and the export holds private data, so the file is gzipped and encrypted
  (AES-256, `gpg`) with the secret **`SANITY_BACKUP_PASSPHRASE`** before upload. Nothing is committed. Each backup is
  kept 30 days under the run's **Artifacts**.
- One-time setup: add `SANITY_BACKUP_PASSPHRASE` under GitHub → Settings → Secrets and variables → Actions. Use a long
  random phrase and keep it in your password manager: **without it the backups cannot be opened**. Without the secret
  the backup run fails and raises an alert.
- Image files are not in the export (their records and Sanity links are). Restoring brings back every document; an
  image file deleted from Sanity would have to be uploaded again.

**Restoring.**
1. Open the backup run on GitHub → Artifacts, download it and unzip it to get `fundsae-production-<date>.ndjson.gz.gpg`.
2. Decrypt it (enter the passphrase when asked): `gpg -d fundsae-production-<date>.ndjson.gz.gpg | gunzip > backup.ndjson`.
3. Check it in a spare dataset first: `cd studio && npx sanity dataset create restore-check`, then
   `npx sanity datasets import ../backup.ndjson restore-check`, and look at it in the Studio.
4. Restore only what you need. One document: copy its line into a file of its own and import that with `--replace`.
   Everything: `npx sanity datasets import ../backup.ndjson production --replace` (this overwrites newer edits of the
   same documents). Then run **Publish content**. Delete `backup.ndjson` when done: it holds private data.

## 8. Troubleshooting

| Symptom | Where to look | Usual cause and fix |
|---|---|---|
| GitHub issue "Alert: <workflow> failed" | The run linked in the issue | Click the red step and read its last lines; the rows below cover the usual causes. Backup: a missing `SANITY_BACKUP_PASSPHRASE` or `SANITY_READ_TOKEN` secret. The issue closes itself after the next good run |
| Studio: you can't type in any field; the menu only offers Unpublish | The switch at the top left of the Studio | It is set to **Published**, which shows every document read-only. Switch it to **Drafts**, edit, then press Publish. Don't press Unpublish: it takes the content off the site |
| Published in Sanity, site unchanged after 5 min | Sanity → Webhooks → Attempts log | No attempt: the webhook filter or dataset is wrong. `401`: the GitHub token expired or lacks Contents write. `404`: wrong owner/repo in the URL |
| Action ran, step "Pull published content" skipped | `backend/config/settings.json` | `content.source` is still `"file"` (Part 4.6) |
| Action red: `cms.invalid …` lines | The failed step's log (also shown as annotations on the run page) | An item breaks a rule, e.g. "founding: 2 items are enabled but the page has room for 1". Fix it in the Studio and publish again. The site kept its previous content |
| Action red: "Sanity refused the read token" | GitHub secrets | `SANITY_READ_TOKEN` is wrong or was deleted. Create a new Viewer token |
| Action red: "project or dataset not found" | GitHub secrets | `SANITY_PROJECT_ID` / `SANITY_DATASET` |
| Studio: "Set SANITY_STUDIO_PROJECT_ID" | `studio/.env` | Copy `.env.example` |
| `sanity build` fails with a PostCSS / tailwind error | `studio/sanity.cli.js` | Vite found a `postcss.config.*` in a parent folder (e.g. `Downloads/`). The `vite` override in `sanity.cli.js` prevents this. Keep it |
| A page still shows the built-in copy | `api/v1/content.json` → `pages` | That page has never been published in Sanity, or failed validation. Pages and packages keep the built-in text when nothing is published |
| Top Tweets shows "Nothing to show yet" | `content.json` `slots.socialHighlights` | Live mode with no items published. Add up to 5 in the Studio |
| Arabic switch leaves CMS text in English | | Expected: `i18n.js` translates fixed page text only. See Part 10 |

## 9. Editor quick guide

- **Open the Studio** at `https://fundsae.sanity.studio` and sign in with the account you were invited with.
- **Change something:**
  1. Open **Start here**: it shows what needs you, with a button to each place. The one-page guide is `docs/OWNER-GUIDE.md`.
  2. Edit, then press **Publish**.
  3. The site updates within about 2 minutes.
  4. Drafts, meaning unpublished changes, are never shown.
- **Take something down without deleting it:** switch off **Show on the site** and publish.
- **Order:** lower **Order** numbers show first.
- **Limits:** the Studio tells you when a field is too long or an area is full. Each area holds only as many items as the page has room for: 5 Top Tweets, 4 Partner with us packages.
- **Top Tweets:** write one line in your own words about the post, then paste the link to the post. Don't paste the post's text.
- **Partner with us packages** (Partner with us packages in the Studio menu). Each document is one card on the Partner with us page and one choice in its enquiry form:
  - **Add** a package: create a document, give it a **Package id** (for example `silver-plus`; lowercase letters, numbers and dashes; keep it once the package is live, because enquiries record it), a title and a price. The page has room for 4 packages.
  - **Edit** the title, badge, price and price note, **Show the price on the card**, **Duration** (for example "Minimum term: 3 months"), **Other inclusions** (one line each: `Heading: detail` shows a bold heading with the detail under it; a line ending in `:` at the top becomes the gold lead-in, as on the Elite Partner card), **Highlight this card**, **Button text** and **Button link** (empty = the enquiry form opens with this package selected; otherwise an `https://` link).
  - **Home page placements:** add Sponsored Posts, Videos and Podcasts, Events and Expos, Thought Leaders and Influencers or Top Tweets (X posts) once each, switch each on or off for this package, and describe what the partner gets ("One slot, rotating weekly"). Only placements that are switched on appear on the card. A package needs at least one placement switched on or one other inclusion.
  - **Reorder:** change **Order** (lower first). **Hide:** switch off **Show on the site**. **Delete:** delete the document. Publish after each change.
  - The package with id `exclusive` is the dark Elite Partner card (id `elite-partner` on the page). The id `silver` is the Gold Partner card: ids stay fixed when titles change.
- **Top banner** (Home page → Top banner). On the **home page** it is the large photo banner: the headline, the subtitle, one **button** (text and the page it opens; leave both empty for the built-in button, which goes to Funding programmes) and the photo on the right. The three short ticks under the button are part of the page: "Links to official pages" and "Every listing shows when it was checked" appear by themselves once **every** published programme has an official link and a *Last checked* date. The site cuts your picture to 1400 × 880 and, for phones, 1035 × 880 (WebP) through Sanity's image service. The **same document** also feeds the slim banner on About, Privacy, Terms and every story and job page: there it shows the headline as a plain line with the **Banner style** (Photo, Minimal or Classic) and the **Word to highlight**, and cuts the picture to 1440 × 320 and 750 × 500, so keep the subject away from the edges. Upload only a photo you have the rights to (PNG, JPG or WebP up to 1.5 MB; best as WebP under 250 KB, landscape, at least 1440 px wide), with a description. Unpublish the document to go back to the built-in banners (licensed photos of Downtown Dubai, credited in frontend_demo/img/CREDITS.md).
- **Sponsored Posts** (Sponsors & campaigns → Places and availability → Sponsored Posts; home page, beside the news; four show): each post shows **Small label or sponsor name**
  as "Zoho:" above the headline (up to 40 characters; left empty, the line is hidden), the logo image (or the
  **Logo text** initials on the tile colour) on the right, and **Name or headline** followed by " — **One-line message**".
  The first 4 by **Order** show; the rest wait their turn.
- **Pillar partner** (Sponsors & campaigns → Places and availability → Pillar partner): one partner per news pillar, shown as the "In partnership with" line at the top of that pillar's page. Choose the pillar, fill in the name, an image and the link. Without one, no line shows (only Funds still invites firms to become its partner).
- **Exclusive Elite Sponsor** and **Gold Sponsors** are not shown on the site at present; their documents are kept in case the boxes return.
- **Links:** they must start with `https://`. On pages, `mailto:` also works.
- **If the site doesn't update:** tell the developer. The GitHub Action log says exactly which item broke which rule, and the site keeps the last good version in the meantime.

## 10. Careers: jobs, employers and Post a Job

> **The Finance Careers and Post a Job pages were removed (December 2026).** Their addresses forward to the new **Jobs** page (`Jobs.dc.html`), whose roles are edited under **Jobs & internships** (section 12.4c). The jobs, employers and lists below stay in Sanity, and the review workflow still works, but nothing here shows on the site. This part is kept in case the page returns.

The jobs, employers, Top Employers, Top Jobs and Career Resources of the Careers page are edited in the Studio. Jobs from automatic job feeds (`config/sources.jobs.json`, all switched off today) never go into Sanity.

### 10.1 How it works

```
 Post a Job form (page removed; the API remains)
   │  POST to the funds.ae server (settings submissions.endpoint when the site is on GitHub Pages)
   ▼
 funds.ae server: origin check → rate limit → validation → spam trap
   │  one createIfNotExists, SANITY_WRITE_TOKEN, checked by src/jobs/submissionMutations.js
   ▼
 Sanity jobPosting  _id = jobs.<id>   status = pending_review   (filer's name and email kept here only)
   │  an editor checks it; a review approver presses "Approve and publish" (or anyone presses Reject)
   ▼
 Sanity webhook → GitHub "Publish content" → npm run ingest:jobs (read-only token)
   │  keeps only jobs that are published, approved by a listed approver, unchanged since approval and not expired
   ▼
 api/v1/jobs.json, employers.json, careers.json + frontend_demo/jobs/<slug>.html → commit → GitHub Pages
```

Editors can also add jobs themselves with **Careers → Add a job**; they follow the same review.

### 10.2 Editor guide

- **Jobs: pending review** lists new jobs, newest first. Open one. Its tabs are:
  - **The role:** title, company, employer link, location, work mode, type, level, function, regulator, apply link, take-down date.
  - **Pay and visa:** the salary range, currency, period and visa line.
  - **Description:** paragraphs and requirements. Both appear on the job's own page.
  - **Submitted by:** who sent it from the Post a Job form. This is never shown on the site, and it is deleted when the job is archived.
  - **Workflow:** status and approval (read-only).
- **Actions:**
  - **Approve and publish:** review approvers only. The job goes live within minutes, for 60 days unless you set **Take down on**.
  - **Reject:** give a reason; the job never appears. The filer's email stays so you can tell them why.
  - **Unpublish:** takes a live job off the site and back to pending.
  - **Archive:** retires the job for good and deletes the filer's details.
  - **Delete:** removes the document.
- **Changing a live job:** only an approver can save changes to a live job, and saving re-approves it.
- **Employers:** name, a fixed id, logo (square, up to 500 KB), description and website. Link a job to its employer (**The role → Employer**) to show the logo on its card and page.
- **Top Employers and Top Jobs:** pick up to 20 of each and drag them into order. Only live jobs appear. Leave a list empty to use the automatic order: employers with the most open roles, and the newest jobs.
- **Career Resources:** **Archive → Career Resources**, as before. **Kind of resource** (Article, Guide, Career tip, External link) shows as a small label.

### 10.3 Switching it on

1. **Host the funds.ae server** (Render, Fly.io or a small VPS; see SETUP-GUIDE.md, part 7). Give it these environment variables:

   | Variable | Value |
   |---|---|
   | `SANITY_PROJECT_ID`, `SANITY_DATASET` | as in step 4.4 |
   | `SANITY_WRITE_TOKEN` | an Editor token. Treat it as high-value: it lives only on the server and in the News ingest secret. Rotate it yearly (`npx sanity tokens rotate`). |
   | `FUNDSAE_JOBS_STORE` | `sanity` (or set `jobs.review.store` in settings.json) |
   | `ALLOWED_ORIGINS` | the site's address, e.g. `https://07ishank07.github.io` |
   | `JOBS_SANITY_MAX_PER_DAY` | optional, default 50. Past this, submissions wait in the server's file queue. |

2. **In `backend/config/settings.json`:**
   - set `submissions.endpoint` to the server's API address, ending in `/` (e.g. `https://forms.funds.ae/api/v1/`);
   - set `jobs.source` to `"sanity"`;
   - set `mode` to `"live"` (Part 8 of NEWS-REVIEW-GUIDE.md).
3. **Approvers:** the same list as for news (NEWS-REVIEW-GUIDE.md, Part 4). With no approvers, nothing is published.
4. **Deploy the Studio** (step 4.3), and import the seed with `--missing` to add the empty Top lists document.
5. **Update the webhook filter** (step 4.5) so employer and Top list changes republish too:
   `_type in ["sponsorItem", "event", "socialHighlight", "advertiseTier", "page", "newsSource", "capitalType", "assetClass", "newsPublishSignal", "newsAggregator", "employer", "careersPage", "homePage", "homeHero", "banner", "fundingType", "fundingProgramme", "siteSettings", "thoughtLeader", "hiringRole", "trackedFund", "mediaItem", "partnerPage"]`.
   Job decisions already republish through `newsPublishSignal`; `jobPosting` is deliberately left out of the filter.
6. **Test it:**
   1. Send a test job from the Post a Job page and check it appears in **Jobs: pending review**.
   2. Approve it and check it reaches the Careers page.
   3. Archive it.

### 10.4 Limits to know

- **Forged approvals:** anyone holding an Editor token, including someone who breaks into the server, could write a fake approval with a listed approver's id. The publisher cannot tell who wrote it without Sanity's History API (paid plans). Keep the token secret and rotate it after any doubt.
- **Images:** employer logos are public Sanity images, readable by anyone with the URL.
- **Employer profiles** (logo, description, website) are editorial content, like sponsors: changes go live at the next publish without re-approving the jobs.
- **Rejected jobs** keep the filer's email until they are archived; archive rejected jobs once you have replied.
- **Taken-down jobs** stay in the public git history.

## 11. Where this goes next

- **Phase 2 (PostgreSQL).**
  - `schema/schema.sql` already has `sponsor_items`, `events`, `social_highlights`, `advertise_tiers` and `pages`.
  - Add `src/repositories/pg/` methods to save the validated content.
  - Change `pullFromSanity()` to write through the repositories instead of `config/*.json`.
  - The mapping and validation don't change.
- **Phase 3 (worker).**
  - Replace the GitHub `repository_dispatch` hop with a webhook endpoint on the web process, for example `POST /hooks/sanity`.
  - The endpoint verifies Sanity's webhook signature (HMAC secret set in the webhook), then `boss.send('cms.pull', {}, { singletonKey: 'cms', singletonSeconds: 20 })`.
  - The worker runs `pullFromSanity()` and queues `snapshot.build`.
  - The GitHub Action and the GitHub token can then be retired.
- **Phase 7 (snapshot builder).** `content.json` becomes one more file the snapshot builder uploads to R2, uploaded before `meta.json` like the others.
- **Arabic.**
  - Add `ar` variants of text fields, e.g. `title_ar`, or a localised object type.
  - Map them to `{ en, ar }` in `mapping.js`, extend the DTOs, and have the connector pick by `api.lang()`.
  - Re-render on `api.onLanguageChange`.
- **Live preview (optional).** Sanity's Presentation tool can show drafts on a preview build of the site. It needs a draft-aware read path, so keep it off the public site.

## 12. Editing each page

Each list is in one place. The one-page guide for the owner is [OWNER-GUIDE.md](OWNER-GUIDE.md).

| Menu | What you do there |
|---|---|
| **Start here** | See what is waiting for review, campaigns starting or ending soon, programmes not checked for 90 days, whether the last publish reached the site (and why not), and every home page section: live, sample or hidden |
| **Home page** | **Sections: order, headings, hide**, and the **Top banner** |
| **News** | The review queue; news sources, Capital Types and Asset Classes |
| **Funding programmes** | Programmes, and Types of funding (the twelve tiles) |
| **Funds** | Funds, and Funds to review |
| **Jobs & internships** | Jobs; Graduate roles and internships |
| **Videos & podcasts** | The Watch & Learn library |
| **Events** | Events and Expos |
| **Sponsors & campaigns** | Places and availability, campaigns by status, and the private sponsor records (12.1a) |
| **Website settings** | The banners of All News, Jobs and Watch & Learn; Partner with us; About, Privacy and Terms; the footer line |
| **Archive (not on the site)** | Kept, not shown: Top Tweets, Thought Leaders, the two old banners, Careers, and the sponsor places the site no longer has |

### 12.1a Sponsors and campaigns

- **Sponsor (private):** name, logo, website, contact, email, phone, agreements with prices, and notes. It can only be saved under a private `sponsors.*` id, which a public dataset never shows to anyone who is not signed in. The publisher asks for its logo and website only (`test/campaigns.test.js`).
- **Campaign:** a place on the site, a sponsor, a first day and a last day, and the words and picture to show. Pressing **Publish** is the approval. Its words and dates are public from then on, even before it starts; leave it as a draft to keep it secret.
- **Status** comes from the dates (UAE): Scheduled, Live, Ends in N days (from 30 days before), Ended, Switched off, or Example when no sponsor is linked. No dates means always on.
- **Start and end:** the publisher asks Sanity only for campaigns running today, so one starts with the daily run on its first day (usually by 9 am UAE), or with any publish that day. The website checks the last day itself, so a campaign ends at midnight UAE.
- **Clashes:** a place for one campaign refuses a second on the same days and names the other one. Shared places are refused only when full. Examples give way to a booked campaign.
- **Renew** makes a draft for the next period, as long as the last. **End now** takes a campaign off the site and keeps its record.
- **The two large adverts** (Watch & Learn, Events) show the built-in example only in demo mode, and nothing in live mode, until a campaign is booked.
- **Preview** (a tab on campaigns and banners) is a close picture drawn in the Studio, not the real page.
- A changed sponsor logo reaches the site with the next daily run or publish: sponsor records do not trigger one themselves.

### 12.1 Grants & Funding

Five of the campaign places are on Find Funding:

| Area | Where it shows | Room for |
|---|---|---|
| **Page sponsor** | At the top, beside "On this page" | 1 |
| **Topic sponsors** | "Sponsored by" on one type-of-funding tile, and a link above the results when a reader chooses that type | 1 for each type |
| **Sponsored listings** | Among the programme cards: after the 5th and the 12th | 2 |
| **Application help** | "Get help with your application", below the programmes | 3 |
| **Funds Update sponsor** | Above the Funds Update figures | 1 |

- **Add one:** Sponsors & campaigns → Places and availability → the place, press **+**, choose the sponsor and the dates, fill in the name and the link (`https://`), add a logo (or **Logo text** and a colour) and publish. A link button shows only when there is a link.
- **Take one down:** press **End now**.
- **Examples:** while the site is in demo mode, a spot without a sponsor shows an example marked "(demo)". Your first sponsor in an area replaces all of that area's examples. In live mode an empty spot is hidden.
- **Always labelled:** every spot says it is sponsored. Sponsors never change which programmes are listed, their order, their count or the Featured choice.
- **Funds looking for investors:** promoting funds is regulated in the UAE, so take legal advice before selling them a spot.


- **Programmes:** programme name, what it offers (Grant, Loan, Equity, Trade finance or Support), where it applies (UAE-wide, one of the seven emirates, or Northern Emirates), one to three types of funding, a short description (20 to 200 characters) and an optional https link. With no link the card says "View details" as coming soon. Tick *Featured* to highlight it; untick *Show on the site* to hide it.
- **Programme details (optional, shown on the home page cards):** **Amount** (as the provider states it, for example "AED 50,000 – 500,000", up to 60 characters), **Who can apply** (up to 120 characters), **Application deadline** or **Open all year** (not both), and **Last checked**: the date you last checked the programme against the provider's own page. A card shows the amount and who can apply when you fill them in, else the description; "Last checked: <date>" appears once it is set.
- **Types of funding:** the twelve tiles keep their icons, so you choose the tile and change its title, one-line description and order, or hide it. The number of programmes on each tile is counted automatically.
- Publishing works as for other content (Publish, then the site updates). With nothing published the page keeps its built-in programmes.

#### UAE Grants & Business Funding Directory

The directory page (`FundingDirectory.dc.html`, linked from the home page's programme cards and Find Funding) lists every published programme, featured first. Readers filter by **group**, emirate, business stage and who runs it, search by keyword, and tick *Open now* or *Open to non-nationals*. The filters stay in the address, so a filtered view can be shared. Choosing an emirate also shows the UAE-wide programmes (and, for Ajman, Umm Al Quwain, Ras Al Khaimah and Fujairah, the Northern Emirates ones).

Fields that feed it (all optional; fill in only what the provider's own page says):
- **Directory group:** Government grants, Startup support, SME financing, Innovation programmes or Investment. Left empty, the programme is grouped by *What it offers* (grant: Government grants; loan or trade finance: SME financing; equity: Investment; support: Startup support).
- **Run by:** the organisation behind it (a government body, free zone, bank or investor; up to 90 characters), shown under the programme name. Never a person.
- **Kind of organisation:** Government, Semi-government, Free zone, Development bank, Bank, Investor, or University or research (the *Who runs it* filter).
- **Business stages:** Idea, Startup, SME, Scale-up (the *Business stage* filter and the card's tags).
- **UAE nationals only:** tick only when the provider says so. The card shows a badge and *Open to non-nationals* hides it.
- **Last checked:** keep it current. The card shows "✓ Checked <date>", and readers can sort by it.

Each card links to the provider's own https page ("Official site ↗") and has its own address (`FundingDirectory.dc.html#p-<id>`), which the home page's "View details" uses. Up to 150 programmes.

### 12.2 Banners

- **All News, Jobs and Watch & Learn** (Website settings) each have one banner document: headline, one line, the button's words, and a photo with its description and its **credit and licence**, with optional Arabic and optional *Show from* / *Show until* dates. The button always opens the same place. Unpublished or outside its dates, the built-in banner shows. The Studio starts from the built-in words (`PAGE_BANNERS` in `rules.js`, checked against the pages by a test).
- Photos: PNG, JPG or WebP up to 1.5 MB, only photos you are licensed to use. The site crops them to 1200 × 531, and 900 × 556 on phones.
- Two older banners, for the Finance Careers page and the Grants & Funding card, are in the Archive: no page shows them.

### 12.3 Site settings

- The pinned home page story has moved to **Home page → Sections: order, headings, hide**. A pin set here before still works until you choose one there; the old field shows only while it holds a story.
- **Footer tagline:** the short line beside the logo in every page's footer ("Discover. Connect. Grow." today).
- The site does not show a contact email, so none is kept here: nothing personal is stored in site settings.

### 12.4 Thought Leaders

- One document per person (Archive → Thought Leaders): name, role or topic, an optional https link to their public profile, initials and avatar colour, the order (lowest first: the first is the **Top voice** and leads with a picture), and *Sponsored* for paid listings (the site labels them).
- List only people who agreed to be listed. A **photo** (PNG, JPG or WebP up to 500 KB, with a description) is published only when *This person agreed to be listed and we may use this photo* is ticked: the Studio and the publisher both refuse it otherwise. Keep their written agreement on file. Only the Top voice shows the photo; the others show initials.
- Up to 15 people. Since December 2026 the home page no longer shows Industry Voices, so nothing here appears on the site; the list is kept for later use.

### 12.4a GCC Fund Tracker

- One document per fund (Funds → Funds), from a **public announcement only**: fund name, manager, strategy, currency, **Target** and **Raised so far** in millions of that currency (750 means 750m; 1200 shows as 1.2bn), status (Launched, Raising, First close, Interim close, Final close, Withdrawn), the announcement date, and the **source name and https link** (required: each fund in the table links to it). Optional: the main GCC country, themes (Climate) and the **fundraising history** (one milestone per announcement, oldest first).
- Leave *Raised so far* empty when it has not been announced; a final close needs it. Untick *Show on the site* to hide a fund. A **Withdrawn** fund keeps its history in Sanity but never shows on the site.
- The section **Funds Update**, on the home page and Find Funding, is built from these funds:
  - **Figures**: funds tracked; raising now (Raising, First close, Interim close); launched in the last 90 days (the first step of the history); target capital tracked and capital raised (disclosed), in US dollars for USD, AED, SAR, QAR, BHD and OMR at their fixed pegs. Funds in other currencies, such as KWD, stay out of the dollar totals. In live mode the figures show once at least 15 funds are published; below that the table shows alone.
  - **Fund table** (Find Funding; the home page shows the six newest without tabs or figures): country tabs (All, UAE, Saudi Arabia, Qatar, Kuwait, Bahrain, Oman; a country with no funds is hidden), ten rows, then *All N funds* opens the rest. Columns: fund and manager (linked to the announcement), country, asset class, target, raised, status, launched (the first step) and updated (the newest step), newest first.
- With nothing published, demo mode shows sample figures and rows; live mode hides the section. The fund history still sets the Launched and Updated columns and the 90-day figure.

#### Funds to review (Funds → Funds to review)

Claude can propose funds and updates from the news, so the tracker does not have to be typed in by hand. Nothing it proposes reaches the site until an approver applies it.

- **How proposals arrive.** During each news import, stories from sources cleared to publish (public sector, wire, terms reviewed or permission granted) that report a fund launch, target or close are read by Claude: the **headline and the publisher's excerpt only** (280 characters at most). Claude returns the fund, its manager, the figures and the exact words each figure comes from. Code then clears any figure whose quote is not in the story, matches the fund against the tracker ("Fund II" = "Fund 2" = "Second Fund"; Ltd, LP and the like ignored) and flags **conflicts**: target or raised more than 5% away from the tracker, another currency, or an earlier status. Each proposal is one *Pending review* document under a private id.
- **What you see.** *What Claude found* (New fund, Update, or Possible match), *Matching fund*, the *Proposed fund details*, *Where each figure comes from*, *Conflicts with the tracker*, Claude's note and the story with its link. Open the link and check the announcement.
- **Correct, then decide.** You can edit the proposed details and the matching fund (Save changes). Then, as an approver:
  - **Add to tracker** (no matching fund): creates the tracked fund with its first milestone. A new fund needs its target.
  - **Apply update** (a matching fund): adds the announcement to the fund's history, and updates the row when the announcement is newer than the row's. A fund typed in by hand gets its current row as the first milestone.
  - **Dismiss**, with an optional reason (a company round, a deal, a duplicate).
  - Apply is refused when the source's licence is not cleared, when the fund has unsaved edits, when the announcement is already in its history, or when a figure has no quote or a conflict is open and *I checked this against the announcement* is not ticked.
- Applied and dismissed proposals are deleted after 90 days; undecided ones after the news queue's pending TTL. Firms only: never a person's name.
- **Turning it on.** It is off by default. Set `news.fundExtract.enabled` to true in `backend/config/settings.json` (`maxPerRun` caps the stories read per run, for cost) and make sure the **ANTHROPIC_API_KEY** secret is set for the News ingest workflow. The Studio must be deployed for the queue to appear.

### 12.4b The home page, section by section

**See how it stands:** **Start here** lists every section in the order the site shows it: *Live*, *Sample content* (nothing of yours is published there), *Built-in* (the hero banner) or *Hidden*, how much is filled, drafts and proposals waiting, and buttons to the right place. It changes nothing. In demo mode the site always shows sample events: yours appear once `mode` in `settings.json` is `live`.

**Change the page:** Home page → **Sections: order, headings, hide**, one document that starts with today's page.
- **Order:** drag the sections. **Hide:** open a section and switch off *Show on the site*; its content is kept.
- **Words:** the heading, the line under it and the link text (the page a link opens stays the same). An empty line or link text removes it.
- **How many to show:** 3, 6, 9 or 12, for Funding programmes, Funds Update, Jobs & Internships and Events. Empty keeps today's number.
- **Arabic:** the site only knows the Arabic for the original wording. When you change a text, fill in its Arabic field too, or Arabic readers see it in English.
- **Editor's selection:** choose a published UAE story for the large place in Fund News. Leave it empty for the automatic choice (the first featured story, or else the newest). A story that is no longer live, or is not a UAE story, is ignored.
- Publish. Unpublish the document to go back to the built-in page.
- Adding a new kind of section needs a developer: the page, `HOME_SECTIONS` in `models.js` and in the Studio's `rules.js`; the published layout must then be saved again with the new section in it.


| Section | Where its content comes from |
|---|---|
| Hero banner | Home page hero banner: headline, subtitle, one button and a photo |
| Funding programmes | Grants & Funding: Programmes, six cards, featured first. With a published **Sponsored listing**, the first one takes the third card, labelled Sponsored. A programme without an official link carries a "Sample" label while the site is in demo mode |
| Browse by type | Grants & Funding: Types of funding. Six tiles, each opening Find Funding on that type, with "Sponsored by" when the type has a **Topic sponsor** |
| Fund News | Published news: the pin in Sections: order, headings, hide, then featured, then newest; four Top stories; Latest by country (All, UAE, Saudi Arabia, Qatar, Kuwait, Bahrain, Oman: UAE and Saudi Arabia from the story's geography, every country also from place names in its headline and summary); the newsletter; Sponsored Posts. A publisher's picture shows only when the source allows it; every other story gets a picture from the site's own library |
| Funds Update | GCC Fund Tracker: the six newest funds. The figures, country tabs and full table are on Find Funding |
| Gulf economy | IMF growth and inflation for six countries (`npm run economy`) |
| Jobs & Internships | Who's Hiring: twelve jobs, and six graduate roles and internships; "All jobs" opens the Jobs page with all of them |
| Top Videos | Our newest video large, then up to four sponsored Videos and Podcasts, then more of the Videos & Podcasts library (five in all) |
| Events | Events: "Next major event" is the first coming event with **Featured** ticked (with none, the next event), then the five after it and a small calendar of every coming event (wide screens only). Fill in the organiser's page: "Visit event page" opens it, and without it the button says "See all events". Do not tick Featured for a paid event, because the panel has no "Sponsored" label |

### 12.4c Who's Hiring

- One document per open role (Jobs & internships → Jobs): the role as the employer names it, the city, the employer, and the **link to the role** on the employer's own job or careers page (https, required). It opens in a new tab.
- Type each role in from the employer's own page. Never copy roles from job boards or job feeds. Firms and roles only, never a person's name or email: the dataset is public.
- Optional: *Logo initials* and *Square colour* for the small square in front of the role (empty: the employer's first letters on the site's teal), and *Take down after*, the closing date; the role leaves the site the day after.
- **Kind of role** picks the list on the home page: *Job* shows under "Who's Hiring in Private Capital?", *Graduate role* and *Internship* under "Graduate & Internship Opportunities" with a small label. Empty counts as a job.
- The home page shows the first twelve jobs by *Order* (lowest first) and the first six graduate roles and internships beside them; phones start with fewer and a *Show more roles* button. The **Jobs** page in the header shows every role. Up to 60 can be shown or waiting. Untick *Show on the site* to hide one.
- With nothing published, demo mode shows sample roles in both lists and live mode hides the section. Once any role is published, a list with nothing in it is hidden.

### 12.5 Videos & Podcasts

- One document per item (Videos & podcasts): kind (Video, Podcast, Interview or Event: the tab it appears in), title, series, date (newest first), length, an optional guest role or format, the https **link** where it is hosted, the card colour and, optionally, a news pillar and *Sponsored* (labelled on the site; for example an Elite executive interview).
- Optional **Picture** (PNG, JPG or WebP up to 500 KB, wide): shown when the item is in Top Videos on the home page. Use your own picture or one you have the rights to; without one the site shows a stock photo.
- The site links out: the button says *Watch on YouTube*, *Listen on Spotify*, *Listen on Apple Podcasts* or *Watch now* / *Listen now*. Nothing is embedded. Without a link the card says *Coming soon*.
- Add a **summary** or **In this episode** lines to give the item its own page (PodcastEpisode.dc.html?ep=<id>). Keep the id once published: it is part of that page's address.
- With nothing published, demo mode keeps the built-in demo library and live mode says new videos and podcasts are coming soon.

### 12.6 Partner with us page copy

- One document (Partner with us → Page copy): the headline and the words in it to show in the accent colour, the *Our readers* chips, the *Be seen.* benefit lines, the enquiries email (a role mailbox such as partners@…, never a person's address), the office name and address, and the contact form's Subject choices (one to six). A package's *Get started* button chooses the **first** subject, so keep the partnerships subject first.
- Unpublished, the page keeps its built-in copy. The seed holds today's copy (including the dummy email and office): replace them with the real ones before going live.

### 12.7 Privacy

The dataset is public on the Free plan, so everything in these page groups can be read by anyone. Describe organisations and programmes only: never enter a person's phone number or personal email, and name people only in Thought Leaders, with their agreement. Private material (the news queue under `queue.*`, posted jobs and the job filer's details under `jobs.*`) stays in private documents, as before. The site only pulls published documents and only the fields it shows.

### 12.8 After an update to the Studio

1. Load the starting content into a test dataset: `cd backend && npm run cms:seed`, then `cd ../studio && npx sanity datasets import seed/fundsae-seed.ndjson development --replace`.
2. Deploy the Studio: `cd studio && npm run deploy`. Import into `production` once you are happy (use `--missing` to add only what is not there yet).


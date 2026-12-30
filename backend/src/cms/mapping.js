// Sanity documents -> the config file shapes the existing pipelines already
// validate and publish:
//   sponsors   -> config/sponsors.json   (validated by pipeline/sponsors.js)
//   events     -> config/events.json     (validated by pipeline/events.js)
//   highlights, tiers, pages -> config/content.json (validated by pipeline/content.js)
//
// The news review queue's documents (newsArticle, newsAggregatorState) are mapped at the end.
//
// This is the ONLY place that knows Sanity's field names. Each slot keeps only
// the fields it uses (a field hidden in the Studio can still hold an old value).
// Pure functions: no I/O, so tests can feed them fixtures.

import { SPONSOR_SLOTS, PAGE_LIST_TYPES, DB_MODELS } from '../contracts/models.js';
import { SLOT_RULES } from '../pipeline/sponsors.js';
import { safeHref } from '../pipeline/content.js';
import { cleanInline } from '../validation/validate.js';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const IMAGE_MAX_BYTES = 500 * 1024;
const HERO_IMAGE_MAX_BYTES = 1572864; // CONTENT_LIMITS.hero.imageMaxBytes
const STYLE_TO_TYPE = { normal: 'p', h2: 'h2', h3: 'h3' };

/** Drops null, undefined and '' so the config files stay as tidy as hand-written ones. */
function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && v !== ''));
}

const name = (doc, fallback) => doc?.id || doc?.title || doc?.accountName || fallback;

/**
 * Campaigns with a sponsor come first in their place, and an example (no sponsor) keeps only the room they leave. A place is
 * a slot, or one topic or news pillar of a slot that has one sponsor for each. Without a booked campaign nothing changes.
 */
function bookedFirst(docs) {
  const placeOf = (doc) => {
    const rule = SLOT_RULES[doc?.slot];
    if (!rule) return null;
    const part = rule.topic === 'required' ? doc.topic : rule.pillar === 'required' ? doc.pillar : null;
    return { key: `${doc.slot}:${part || ''}`, room: part ? 1 : rule.maxItems };
  };
  const booked = docs.filter((doc) => doc?.booked);
  const taken = {};
  for (const doc of booked) { const p = placeOf(doc); if (p) taken[p.key] = (taken[p.key] || 0) + 1; }
  const used = { ...taken };
  const rest = docs.filter((doc) => {
    if (doc?.booked) return false;
    const p = placeOf(doc);
    if (!p || !taken[p.key]) return true;
    used[p.key] += 1;
    return used[p.key] <= p.room;
  });
  return [...booked, ...rest];
}

/** @returns {{ config: Record<string, object[]>, errors: string[] }} */
export function toSponsorsConfig(docs) {
  const config = Object.fromEntries(SPONSOR_SLOTS.map((s) => [s, []]));
  const errors = [];
  for (const [i, doc] of bookedFirst(docs || []).entries()) {
    const where = `Sanity sponsor "${name(doc, `#${i + 1}`)}"`;
    const rule = SLOT_RULES[doc?.slot];
    if (!rule) { errors.push(`${where}: choose where it appears (slot).`); continue; }
    // A campaign without a link or picture of its own uses its sponsor's website and logo.
    const item = { id: doc.id, enabled: true, url: doc.url || doc.sponsorUrl, endDate: doc.endDate };
    for (const field of Object.keys(rule.text)) item[field] = doc[field];
    for (const field of rule.colors) item[field] = doc[field];
    if (rule.kinds && doc.resourceType) item.resourceType = doc.resourceType;
    if (rule.pillar && doc.pillar) item.pillar = doc.pillar;
    if (rule.topic && doc.topic) item.topic = doc.topic;
    for (const field of rule.images) {
      const img = doc[field]?.url ? doc[field] : rule.photo ? null : doc.sponsorLogo;
      if (!img?.url) continue;
      if (!IMAGE_TYPES.includes(img.mimeType)) errors.push(`${where}: the image must be PNG, JPG or WebP (it is ${img.mimeType || 'unknown'}).`);
      else if (img.size > IMAGE_MAX_BYTES) errors.push(`${where}: the image is ${Math.round(img.size / 1024)} KB; the limit is 500 KB.`);
      else item[field] = img.url;
    }
    config[doc.slot].push(compact(item));
  }
  return { config, errors };
}

export function toEventsList(docs) {
  return (docs || []).map((doc) => compact({
    id: doc.id,
    title: doc.title,
    eventType: doc.eventType,
    startDate: doc.startDate,
    endDate: doc.endDate,
    city: doc.city,
    venue: doc.venue,
    url: doc.url,
    organiser: doc.organiser,
    featured: doc.featured === true,
    pillar: doc.pillar
  }));
}

export function toHighlights(docs) {
  return (docs || []).map((doc) => compact({
    id: doc.id,
    accountName: doc.accountName,
    handle: doc.handle,
    text: doc.text,
    url: doc.url,
    initials: doc.initials,
    color: doc.color
  }));
}

export function toTiers(docs) {
  return (docs || []).map((doc) => compact({
    id: doc.tier,
    name: doc.name,
    badge: doc.badge,
    price: doc.price,
    priceNote: doc.priceNote,
    showPrice: doc.showPrice !== false,
    duration: doc.duration,
    placements: Array.isArray(doc.placements)
      ? doc.placements.map((p) => compact({ placement: p?.placement, enabled: p?.enabled !== false, detail: p?.detail }))
      : [],
    features: Array.isArray(doc.features) ? doc.features : [],
    ctaLabel: doc.ctaLabel,
    ctaUrl: doc.ctaUrl,
    featured: doc.featured === true
  }));
}

/**
 * Portable Text -> the safe block list the website renders with textContent.
 * Keeps: paragraphs, h2, h3, bullet/number list items, bold, italic, https/mailto links.
 * Drops everything else (images, custom blocks, unknown marks, unsafe links keep their text).
 */
export function portableTextToBlocks(body) {
  const blocks = [];
  for (const block of Array.isArray(body) ? body : []) {
    if (block?._type !== 'block' || !Array.isArray(block.children)) continue;
    const links = new Map((block.markDefs || []).filter((d) => d?._type === 'link').map((d) => [d._key, safeHref(d.href)]));
    const type = block.listItem ? 'li' : STYLE_TO_TYPE[block.style] || 'p';
    const list = type === 'li' ? (PAGE_LIST_TYPES.includes(block.listItem) ? block.listItem : 'bullet') : null;
    let spans = [];
    for (const child of block.children) {
      if (child?._type !== 'span' || typeof child.text !== 'string') continue;
      const marks = Array.isArray(child.marks) ? child.marks : [];
      const span = {
        text: cleanInline(child.text),
        bold: marks.includes('strong'),
        italic: marks.includes('em'),
        href: marks.map((m) => links.get(m)).find(Boolean) || null
      };
      const prev = spans[spans.length - 1];
      if (prev && prev.bold === span.bold && prev.italic === span.italic && prev.href === span.href) prev.text += span.text;
      else spans.push(span);
    }
    if (!spans.length) continue;
    spans[0].text = spans[0].text.trimStart();
    spans[spans.length - 1].text = spans[spans.length - 1].text.trimEnd();
    spans = spans.filter((s) => s.text);
    if (spans.length) blocks.push({ type, list, spans });
  }
  return blocks;
}

export function toPages(docs) {
  return (docs || []).map((doc) => compact({
    slug: doc.slug,
    title: doc.title,
    intro: doc.intro,
    updatedAt: doc.updatedAt,
    blocks: portableTextToBlocks(doc.body)
  }));
}

/**
 * Grants & Funding (Sanity fundingType + fundingProgramme), or undefined when neither is published, so the page keeps
 * its built-in content. Only the fields the site shows are copied.
 */
export function toGrants(types = [], programmes = []) {
  if (!types.length && !programmes.length) return undefined;
  return {
    types: types.map((t) => compact({ id: t.id, title: t.title, description: t.description, position: t.position })),
    programmes: programmes.map((p) => compact({
      id: p.id, provider: p.provider, organisation: p.organisation, category: p.category, kind: p.kind, place: p.place,
      providerType: p.providerType, stages: Array.isArray(p.stages) && p.stages.length ? p.stages : undefined,
      nationalsOnly: p.nationalsOnly ? true : undefined, types: p.types, description: p.description,
      url: p.url, amount: p.amount, eligibility: p.eligibility, deadline: p.deadline, rolling: p.rolling ? true : undefined,
      lastChecked: p.lastChecked, featured: Boolean(p.featured), position: p.position
    }))
  };
}

/**
 * GCC Fund Tracker (Sanity "trackedFund"), or undefined when none is published, so the home page keeps its sample rows
 * in demo mode. Only the fields the site shows are copied.
 */
export function toFundTracker(docs = []) {
  if (!docs.length) return undefined;
  return docs.map((f) => compact({
    id: f.id, name: f.name, manager: f.manager, strategy: f.strategy, currency: f.currency, target: f.target,
    raised: f.raised, status: f.status, announcedAt: f.announcedAt, sourceName: f.sourceName, sourceUrl: f.sourceUrl, country: f.country,
    themes: Array.isArray(f.themes) && f.themes.length ? f.themes : undefined,
    history: Array.isArray(f.history) && f.history.length
      ? f.history.map((m) => compact({ date: m?.date, status: m?.status, target: m?.target, raised: m?.raised, sourceName: m?.sourceName, sourceUrl: m?.sourceUrl }))
      : undefined
  }));
}

/** The home page layout (Sanity singleton "homePage"), or undefined when none is published. */
export function toHomePage(doc) {
  if (!doc) return undefined;
  return compact({
    sections: (Array.isArray(doc.sections) ? doc.sections : []).map((s) => compact({
      id: s?.id, show: s?.show !== false, title: s?.title, titleAr: s?.titleAr, intro: s?.intro, introAr: s?.introAr, linkText: s?.linkText, linkTextAr: s?.linkTextAr, count: s?.count
    }))
  });
}

/**
 * Site settings (Sanity singleton "siteSettings"), or undefined when nothing is set. The pinned story is chosen in the home
 * page layout; one still set in its old place, site settings, counts until then.
 */
export function toSettings(doc, homePage) {
  if (!doc && !homePage) return undefined;
  const settings = compact({ topUaeStoryId: homePage?.topUaeStoryId || doc?.topUaeStoryId, footerTagline: doc?.footerTagline });
  return Object.keys(settings).length ? settings : undefined;
}

/** Banners (Sanity "banner"), or undefined when none is published. Photo: PNG, JPG or WebP up to 1.5 MB. */
export function toBanners(docs = [], errors = []) {
  if (!docs.length) return undefined;
  return docs.map((doc) => {
    const b = compact({
      placement: doc.placement, eyebrow: doc.eyebrow, title: doc.title, titleAr: doc.titleAr, text: doc.text, textAr: doc.textAr,
      buttonLabel: doc.buttonLabel, buttonLabelAr: doc.buttonLabelAr,
      buttonTarget: doc.buttonTarget, imageAlt: doc.imageAlt, credit: doc.credit, startDate: doc.startDate, endDate: doc.endDate
    });
    const img = doc.image;
    if (img?.url) {
      if (!IMAGE_TYPES.includes(img.mimeType)) errors.push(`Sanity banner (${doc.placement}): the photo must be PNG, JPG or WebP (it is ${img.mimeType || 'unknown'}).`);
      else if (img.size > HERO_IMAGE_MAX_BYTES) errors.push(`Sanity banner (${doc.placement}): the photo is ${Math.round(img.size / 1024)} KB; the limit is ${HERO_IMAGE_MAX_BYTES / 1024} KB.`);
      else b.image = img.url;
    }
    return b;
  });
}

/**
 * Thought Leaders (Sanity "thoughtLeader"), or undefined when none is published. A photo is copied only when the
 * person's consent is ticked; otherwise the pull fails, so a photo never reaches the site without it.
 */
export function toThoughtLeaders(docs = [], errors = []) {
  if (!docs.length) return undefined;
  return docs.map((doc) => {
    const p = compact({
      id: doc.id, name: doc.name, role: doc.role, initials: doc.initials, color: doc.color, url: doc.url,
      sponsored: Boolean(doc.sponsored), position: doc.position
    });
    const img = doc.photo;
    if (img?.url) {
      const where = `Sanity thought leader "${doc.name || doc.id}"`;
      if (doc.photoConsent !== true) errors.push(`${where}: tick "This person agreed to be listed and we may use this photo", or remove the photo.`);
      else if (!IMAGE_TYPES.includes(img.mimeType)) errors.push(`${where}: the photo must be PNG, JPG or WebP (it is ${img.mimeType || 'unknown'}).`);
      else if (img.size > IMAGE_MAX_BYTES) errors.push(`${where}: the photo is ${Math.round(img.size / 1024)} KB; the limit is 500 KB.`);
      else Object.assign(p, compact({ photo: img.url, photoAlt: doc.photoAlt }));
    }
    return p;
  });
}

/** Who's Hiring (Sanity "hiringRole"), or undefined when none is published, so the home page keeps its demo roles. */
export function toWhosHiring(docs = []) {
  if (!docs.length) return undefined;
  return docs.map((doc) => compact({
    id: doc.id, role: doc.role, level: doc.level, city: doc.city, employer: doc.employer, url: doc.url,
    initials: doc.initials, color: doc.color, endDate: doc.endDate, position: doc.position
  }));
}

/** Videos & Podcasts (Sanity "mediaItem"), or undefined when none is published. A picture of the wrong type or size fails the pull. */
export function toMedia(docs = [], errors = []) {
  if (!docs.length) return undefined;
  const imageOf = (doc) => {
    const img = doc.image;
    if (!img || !img.url) return undefined;
    const where = `Sanity video or podcast "${doc.title || doc.id || '?'}"`;
    if (!IMAGE_TYPES.includes(img.mimeType)) errors.push(`${where}: the picture must be PNG, JPG or WebP (it is ${img.mimeType || 'unknown'}).`);
    else if (img.size > IMAGE_MAX_BYTES) errors.push(`${where}: the picture is ${Math.round(img.size / 1024)} KB; the limit is 500 KB.`);
    else return img.url;
    return undefined;
  };
  return docs.map((doc) => compact({
    id: doc.id, kind: doc.kind, series: doc.series, title: doc.title, date: doc.date, duration: doc.duration,
    label: doc.label, summary: doc.summary, topics: Array.isArray(doc.topics) && doc.topics.length ? doc.topics : undefined,
    url: doc.url, sponsored: Boolean(doc.sponsored), pillar: doc.pillar, image: imageOf(doc), thumb: doc.thumb
  }));
}

/** The Partner with us page copy (Sanity singleton "partnerPage"), or undefined when none is published. */
export function toPartnerPage(doc) {
  if (!doc || !doc.headline) return undefined;
  return compact({
    headline: doc.headline, highlight: doc.highlight, readers: doc.readers, benefits: doc.benefits,
    enquiriesEmail: doc.enquiriesEmail, officeName: doc.officeName, officeAddress: doc.officeAddress, subjects: doc.subjects
  });
}

/** The home page hero (Sanity singleton "homeHero"), or undefined when none is published. Image: PNG, JPG or WebP up to 1.5 MB. */
export function toHero(doc, errors = []) {
  if (!doc || !doc.title) return undefined;
  const hero = compact({
    eyebrow: doc.eyebrow, title: doc.title, highlight: doc.highlight, subtitle: doc.subtitle, imageAlt: doc.imageAlt,
    style: doc.style, buttonLabel: doc.buttonLabel, buttonTarget: doc.buttonTarget,
    button2Label: doc.button2Label, button2Target: doc.button2Target
  });
  const img = doc.image;
  if (img?.url) {
    if (!IMAGE_TYPES.includes(img.mimeType)) errors.push(`Sanity home hero: the image must be PNG, JPG or WebP (it is ${img.mimeType || 'unknown'}).`);
    else if (img.size > HERO_IMAGE_MAX_BYTES) errors.push(`Sanity home hero: the image is ${Math.round(img.size / 1024)} KB; the limit is ${HERO_IMAGE_MAX_BYTES / 1024} KB.`);
    else hero.image = img.url;
  }
  return hero;
}

/**
 * The whole CONTENT_QUERY result -> the three config documents.
 * @returns {{ sponsors: object, events: object[], content: object, errors: string[] }}
 */
export function mapSanityContent(result) {
  const r = result || {};
  const sponsors = toSponsorsConfig(r.sponsors);
  const errors = [...sponsors.errors];
  const hero = toHero(r.hero, errors);
  const grants = toGrants(r.fundingTypes || [], r.fundingProgrammes || []);
  const banners = toBanners(r.banners || [], errors);
  const homePage = toHomePage(r.homePage);
  const siteSettings = toSettings(r.settings, r.homePage);
  const thoughtLeaders = toThoughtLeaders(r.thoughtLeaders || [], errors);
  const media = toMedia(r.media || [], errors);
  const partnerPage = toPartnerPage(r.partnerPage);
  const fundTracker = toFundTracker(r.fundTracker || []);
  const whosHiring = toWhosHiring(r.whosHiring || []);
  return {
    sponsors: sponsors.config,
    events: toEventsList(r.events),
    content: { socialHighlights: toHighlights(r.highlights), advertiseTiers: toTiers(r.tiers), pages: toPages(r.pages), ...(hero ? { hero } : {}), ...(grants ? { grants } : {}), ...(banners ? { banners } : {}), ...(homePage ? { homePage } : {}), ...(siteSettings ? { settings: siteSettings } : {}),
      ...(thoughtLeaders ? { thoughtLeaders } : {}), ...(media ? { media } : {}), ...(partnerPage ? { partnerPage } : {}), ...(fundTracker ? { fundTracker } : {}), ...(whosHiring ? { whosHiring } : {}) },
    errors
  };
}

/* ------------------------------ news review queue ------------------------------ */

// Sanity image asset ids look like "image-<hash>-<width>x<height>-<format>".
const IMAGE_ASSET_REF = /^image-([A-Za-z0-9]+)-(\d{1,5}x\d{1,5})-(png|jpg|jpeg|webp)$/;
const PROJECT_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DATASET_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Where editor-uploaded images are served from, or null when the Sanity project is not configured. */
export function sanityImageConfigFromEnv(env = process.env) {
  const projectId = String(env.SANITY_PROJECT_ID || '').trim();
  const dataset = String(env.SANITY_DATASET || 'production').trim();
  return PROJECT_ID_RE.test(projectId) && DATASET_RE.test(dataset) ? { projectId, dataset } : null;
}

/**
 * The public CDN address of an image a story's editor uploaded (rights confirmed in the Studio),
 * limited to 1200 px wide. Only PNG, JPG and WebP assets; anything else gives null.
 */
export function sanityImageUrl(ref, config) {
  const m = IMAGE_ASSET_REF.exec(typeof ref === 'string' ? ref : '');
  if (!m || !config) return null;
  return `https://cdn.sanity.io/images/${config.projectId}/${config.dataset}/${m[1]}-${m[2]}.${m[3]}?w=1200&fit=max&auto=format`;
}

const NEWS_DOC_FIELDS = new Set([...DB_MODELS.newsReviewItems.fields, ...Object.keys(DB_MODELS.newsReviewItems.system)]);
const HEALTH_FIELDS = [
  'status', 'etag', 'lastModified', 'format', 'consecutiveFailures', 'lastError', 'lastFetchedAt', 'lastSuccessAt',
  'lastFailureAt', 'pausedUntil', 'lastItemCount'
];

/**
 * A newsArticle document as a review record (models.js NewsReviewDoc): known fields only, so
 * anything else a document may hold never travels further.
 */
export function fromSanityNewsDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  return Object.fromEntries(Object.entries(doc).filter(([k, v]) => NEWS_DOC_FIELDS.has(k) && v !== null && v !== undefined));
}

/** Source health from the newsAggregatorState document, in the pipeline's feed-state shape. */
export function feedStateFromSanity(stateDoc) {
  const sources = {};
  for (const s of Array.isArray(stateDoc?.sources) ? stateDoc.sources : []) {
    if (typeof s?.id !== 'string' || !s.id) continue;
    sources[s.id] = Object.fromEntries(HEALTH_FIELDS.filter((f) => s[f] !== undefined && s[f] !== null).map((f) => [f, s[f]]));
  }
  return { sources };
}

/**
 * The newsAggregatorState document's fields (without _id and _type) from news source health.
 * Jobs health (keys "jobs:<id>") stays in feed-state.json and is left out.
 */
export function stateFieldsFromFeedState(feedState, { now, lastRun = null, documents = null }) {
  const sources = Object.entries(feedState?.sources || {})
    .filter(([id]) => !id.startsWith('jobs:'))
    .map(([id, s]) => compact({ _key: id, id, ...Object.fromEntries(HEALTH_FIELDS.map((f) => [f, s?.[f]])) }));
  return compact({ updatedAt: now.toISOString(), lastRun, documents, sources });
}

const SOURCE_FIELDS = [
  'id', 'name', 'homepage', 'type', 'url', 'enabled', 'verified', 'region', 'focus', 'priority', 'tier', 'licenseStatus',
  'termsUrl', 'termsReviewedAt', 'allowImages', 'allowExcerpt', 'allowAiSummary', 'language', 'pollEveryHours', 'notes'
];

/** newsSource documents -> config/sources.news.json "sources" (validated by config.js validateSources). */
export function toSourcesConfig(sources = []) {
  return sources.map((s) => {
    const out = compact(Object.fromEntries(SOURCE_FIELDS.map((f) => [f, s?.[f]])));
    return s?.section ? { _section: s.section, ...out } : out;
  });
}

const keywordMap = (list) =>
  Object.fromEntries((Array.isArray(list) ? list : []).filter((k) => typeof k?.term === 'string').map((k) => [k.term, k.weight]));

/**
 * capitalType and assetClass documents -> config/news-taxonomy.json (validated by config.js
 * validateNewsTaxonomy). A document created in the Studio has a random _id, which is kept as
 * "docId" because stories reference it.
 */
export function toNewsTaxonomy({ capitalTypes = [], assetClasses = [] } = {}) {
  const docId = (doc, prefix) => (doc._id && doc._id !== `${prefix}${doc.id}` ? { docId: doc._id } : {});
  return {
    capitalTypes: capitalTypes.map((c) => ({
      id: c.id,
      name: c.name,
      ...docId(c, 'capitalType-'),
      description: c.description || '',
      displayOrder: c.displayOrder,
      showInNav: c.showInNav === true,
      navLabel: c.showInNav ? c.navLabel || '' : '',
      keywords: keywordMap(c.keywords)
    })),
    assetClasses: assetClasses.map((a) => ({
      id: a.id,
      name: a.name,
      ...docId(a, 'assetClass-'),
      description: a.description || '',
      displayOrder: a.displayOrder,
      homeSection: a.homeSection && a.homeSection !== 'none' ? a.homeSection : null,
      keywords: keywordMap(a.keywords)
    }))
  };
}

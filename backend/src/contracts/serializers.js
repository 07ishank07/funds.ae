// Record -> API DTO mapping. This is the ONLY place that decides what the
// public API exposes, so internal fields (scores, canonical URLs, feed state,
// submitter data) can never leak into api/v1 by accident.
//
// Rule: every DTO key in models.js DTO_FIELDS is always present; optional
// values are null, never "".

import { FUNDING_CATEGORY_BY_KIND, ADVERTISE_PLACEMENT_LABELS, HERO_BUTTON_TARGETS, HERO_STYLES, HOME_SECTIONS, BANNER_TARGETS, PAGE_BANNER_PLACEMENTS, FUND_STATUS_LABELS, FUND_STRATEGY_LABELS } from './models.js';
import { NEWS_PILLAR_LABELS,
  NEWS_GEOGRAPHIES, NEWS_GEOGRAPHY_LABELS, NEWS_TRANSACTION_LABELS, NEWS_TRANSACTION_TYPES, PUBLISHABLE_LICENSE_STATUSES
} from '../news/rules.js';
import { entriesFor } from '../news/reviewDocs.js';

const isoOrNull = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

/** Trimmed non-empty string, or null. */
/** An https link, or null (logos and websites from Sanity). */
const httpsOnly = (value) => (typeof value === 'string' && /^https:\/\/[^\s"'<>]+$/.test(value) ? value : null);

export function nullable(value) {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return s ? s : null;
}

/**
 * UAE or Rest of the World for a review document: the editor's geography decides when set,
 * otherwise the importer's UAE score (doc.category).
 */
export function storyCategory(doc) {
  if (Array.isArray(doc.geography) && doc.geography.length) return doc.geography.includes('uae') ? 'uae' : 'world';
  return doc.category === 'uae' ? 'uae' : 'world';
}

/**
 * A published review document (src/news/publicFilter.js has already passed it) as a public story.
 * Other outlets are listed only if they were attached before the approval (anything the importer
 * added later stays private until an approver approves the story again) and only if their own
 * source's licence is cleared: an outlet's headline and link are publisher content too.
 * Images: the editor's rights-cleared upload (imageOf resolves its URL), otherwise the publisher's feed
 * image while the source allows images, otherwise none.
 * @param {object} doc
 * @param {{topicLabels:Record<string,string>, categories:object[], allowsImages:(sourceId:string)=>boolean,
 *          licenseOf:(sourceId:string)=>string|undefined, index:ReturnType<import('../news/reviewDocs.js').buildTaxonomyIndex>,
 *          imageOf:(doc:object)=>string|null}} ctx
 */
export function toStoryDto(doc, { topicLabels, categories, allowsImages, licenseOf, index, imageOf, pillarOf }) {
  if (!doc?.storyId || !doc.originalUrl || !doc.sourceName) return null;
  const approvedAt = doc.approval?.approvedAt ? new Date(doc.approval.approvedAt).getTime() : 0;
  const lead = {
    articleId: doc.articleId,
    source: doc.sourceName,
    sourceId: doc.sourceId,
    title: doc.originalHeadline,
    url: doc.originalUrl,
    publishedAt: doc.sourcePublishedAt
  };
  const others = (doc.otherSources || [])
    .filter((o) => o.attachedAt && new Date(o.attachedAt).getTime() <= approvedAt && o.url && o.sourceName)
    .filter((o) => PUBLISHABLE_LICENSE_STATUSES.includes(licenseOf(o.sourceId)))
    .map((o) => ({ articleId: o.articleId, source: o.sourceName, sourceId: o.sourceId, title: o.title, url: o.url, publishedAt: o.publishedAt }));
  const sources = [lead, ...others];
  const times = sources.map((s) => new Date(s.publishedAt).getTime()).filter(Number.isFinite);
  const category = storyCategory(doc);
  const cat = categories.find((c) => c.id === category);
  const topic = doc.topic || 'general-investment';
  const tag = (e) => ({ id: e.id, label: e.name });
  const editorImage = doc.image?.rightsConfirmed === true ? imageOf(doc) : null;
  const assetTags = entriesFor(index.asset, doc.assetClasses).map(tag);
  const pillar = pillarOf ? pillarOf({ pillar: doc.pillar, topic, topics: doc.topics || [], assetClasses: assetTags.map((a) => a.id) }) : null;
  return {
    id: doc.storyId,
    headline: String(doc.headline).trim(),
    summary: nullable(doc.summary),
    url: doc.originalUrl,
    source: doc.sourceName,
    sourceId: doc.sourceId,
    publishedAt: new Date(Math.min(...times)).toISOString(),
    updatedAt: new Date(Math.max(...times)).toISOString(),
    category,
    categoryLabel: cat?.label || category,
    uiLabel: cat?.uiLabel || cat?.label || category,
    topic,
    topicLabel: topicLabels[topic] || topic,
    topics: doc.topics || [],
    pillar: pillar || null,
    pillarLabel: pillar ? NEWS_PILLAR_LABELS[pillar] || null : null,
    // Publisher images are hot-linked only while the source allows it (checked at publish time).
    imageUrl: editorImage || (allowsImages(doc.sourceId) ? nullable(doc.sourceImageUrl) : null),
    imageCredit: editorImage ? nullable(doc.image.credit) : null,
    sourceCount: new Set(sources.map((s) => s.sourceId)).size,
    sources,
    slug: nullable(doc.slug?.current),
    capitalTypes: entriesFor(index.capital, doc.capitalTypes).map(tag),
    assetClasses: assetTags,
    geography: (doc.geography || []).filter((g) => NEWS_GEOGRAPHIES.includes(g)).map((id) => ({ id, label: NEWS_GEOGRAPHY_LABELS[id] })),
    transactionType: NEWS_TRANSACTION_TYPES.includes(doc.transactionType)
      ? { id: doc.transactionType, label: NEWS_TRANSACTION_LABELS[doc.transactionType] }
      : null,
    featured: doc.featured === true,
    liveAt: isoOrNull(doc.publishedAt)
  };
}

export function toJobDto(job) {
  return {
    id: job.jobId,
    title: job.title,
    company: job.company,
    employerId: job.employerId,
    location: nullable(job.location),
    url: job.url,
    postedAt: job.postedAt,
    department: nullable(job.department),
    employmentType: nullable(job.employmentType),
    featured: Boolean(job.featured),
    source: job.sourceName,
    sourceId: job.sourceId,
    // Jobs posted through Sanity: their page, pay, visa line and the employer's logo (null for other jobs).
    slug: nullable(job.slug),
    salary: job.salary && Number.isInteger(job.salary.from)
      ? { from: job.salary.from, to: Number.isInteger(job.salary.to) ? job.salary.to : null, currency: job.salary.currency, period: job.salary.period }
      : null,
    visa: nullable(job.visa),
    seniority: nullable(job.seniority),
    workMode: nullable(job.workMode),
    regulator: nullable(job.regulator),
    logoUrl: httpsOnly(job.logoUrl)
  };
}

export function toEmployerDto(employer) {
  return {
    id: employer.id,
    name: employer.name,
    initials: employer.initials,
    openJobs: employer.openJobs,
    featured: Boolean(employer.featured),
    // From the employer's document in Sanity, when there is one.
    logoUrl: httpsOnly(employer.logoUrl),
    description: nullable(employer.description),
    website: httpsOnly(employer.website)
  };
}

export function toEventDto(event) {
  return {
    id: event.id,
    title: event.title,
    eventType: event.eventType,
    startDate: event.startDate,
    endDate: nullable(event.endDate),
    city: event.city,
    venue: nullable(event.venue),
    url: nullable(event.url),
    organiser: nullable(event.organiser),
    featured: Boolean(event.featured),
    pillar: nullable(event.pillar)
  };
}

/** One country's figures in api/v1/economy.json (src/pipeline/economy.js checks them first). */
export function toEconomyItemDto(item) {
  return {
    id: item.id,
    country: item.country,
    code: item.code,
    gdpGrowth: item.gdpGrowth,
    inflation: item.inflation,
    year: item.year
  };
}

export function toSponsorItemDto(item, { sponsored }) {
  return {
    id: item.id,
    title: nullable(item.title),
    blurb: nullable(item.blurb),
    label: nullable(item.label),
    logoText: nullable(item.logoText),
    website: nullable(item.website),
    url: nullable(item.url),
    image: nullable(item.image),
    colorFrom: nullable(item.colorFrom),
    colorTo: nullable(item.colorTo),
    resourceType: nullable(item.resourceType),
    pillar: nullable(item.pillar),
    topic: nullable(item.topic),
    endDate: nullable(item.endDate),
    sponsored: Boolean(sponsored)
  };
}

export function toSocialHighlightDto(item) {
  return {
    id: item.id,
    accountName: item.accountName,
    handle: item.handle,
    text: item.text,
    url: item.url,
    initials: item.initials,
    color: nullable(item.color)
  };
}

export function toAdvertiseTierDto(tier) {
  return {
    id: tier.id,
    name: tier.name,
    badge: nullable(tier.badge),
    price: tier.price,
    priceNote: nullable(tier.priceNote),
    showPrice: tier.showPrice !== false,
    duration: nullable(tier.duration),
    // Only the placements switched on for this package, in the order the editor listed them.
    placements: (tier.placements || []).filter((p) => p.enabled !== false).map((p) => ({
      type: p.placement,
      label: ADVERTISE_PLACEMENT_LABELS[p.placement],
      detail: p.detail
    })),
    features: [...(tier.features || [])],
    ctaLabel: nullable(tier.ctaLabel),
    ctaUrl: nullable(tier.ctaUrl),
    featured: Boolean(tier.featured)
  };
}

/** The hero banner (content.json "hero"). No style means the first (Photo); the buttons link only to known site pages. */
/** One Grants & Funding type tile; count is the number of shown programmes of that type. */
export function toFundingTypeDto(type, count) {
  return { id: type.id, title: type.title, description: type.description, count };
}

/** One Grants & Funding programme card. */
export function toFundingProgrammeDto(p) {
  return {
    id: p.id,
    provider: p.provider,
    organisation: nullable(p.organisation),
    category: p.category || FUNDING_CATEGORY_BY_KIND[p.kind],
    kind: p.kind,
    place: p.place,
    providerType: nullable(p.providerType),
    stages: Array.isArray(p.stages) ? [...p.stages] : [],
    nationalsOnly: Boolean(p.nationalsOnly),
    types: [...p.types],
    description: p.description,
    url: nullable(p.url),
    amount: nullable(p.amount),
    eligibility: nullable(p.eligibility),
    deadline: nullable(p.deadline),
    rolling: Boolean(p.rolling),
    lastChecked: nullable(p.lastChecked),
    featured: Boolean(p.featured)
  };
}

/** One GCC Fund Tracker row (amounts in millions of its currency; raised null = not announced). */
export function toTrackedFundDto(f) {
  return {
    id: f.id,
    name: f.name,
    manager: f.manager,
    strategy: f.strategy,
    strategyLabel: FUND_STRATEGY_LABELS[f.strategy] || f.strategy,
    currency: f.currency,
    target: f.target,
    raised: f.raised ?? null,
    status: f.status,
    statusLabel: FUND_STATUS_LABELS[f.status] || f.status,
    announcedAt: f.announcedAt,
    sourceName: f.sourceName,
    sourceUrl: f.sourceUrl,
    country: f.country ?? null,
    themes: Array.isArray(f.themes) ? f.themes : [],
    // Each step with its source: the home page counts new money per step and lists the newest steps with their links.
    history: (Array.isArray(f.history) ? f.history : []).map((m) => ({ date: m.date, status: m.status, raised: m.raised ?? null, sourceName: m.sourceName, sourceUrl: m.sourceUrl }))
  };
}

/** One Thought Leader; initials fall back to the name's first letters. A photo comes with its description. */
/** One Who's Hiring role (content.json whosHiring). initials: the given ones, else the employer's first letters. */
export function toHiringRoleDto(r) {
  const initials = r.initials || r.employer.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || null;
  return {
    id: r.id,
    role: r.role,
    level: r.level || 'experienced',
    city: r.city,
    employer: r.employer,
    url: r.url,
    initials,
    color: nullable(r.color),
    endDate: nullable(r.endDate)
  };
}

export function toThoughtLeaderDto(p) {
  const initials = p.initials || p.name.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || null;
  return {
    id: p.id,
    name: p.name,
    role: p.role,
    initials,
    color: nullable(p.color),
    url: nullable(p.url),
    photo: nullable(p.photo),
    photoAlt: p.photo ? nullable(p.photoAlt) : null,
    sponsored: Boolean(p.sponsored)
  };
}

/** One Videos & Podcasts item; no link means "coming soon"; thumb is the card colour (1 by default). */
export function toMediaItemDto(m) {
  return {
    id: m.id,
    kind: m.kind,
    series: m.series,
    title: m.title,
    date: m.date,
    duration: m.duration,
    label: nullable(m.label),
    summary: nullable(m.summary),
    topics: [...(m.topics || [])],
    url: nullable(m.url),
    sponsored: Boolean(m.sponsored),
    pillar: nullable(m.pillar),
    image: nullable(m.image),
    thumb: m.thumb || 1
  };
}

/** The Partner with us page copy. */
export function toPartnerPageDto(p) {
  return {
    headline: p.headline,
    highlight: nullable(p.highlight),
    readers: [...p.readers],
    benefits: [...p.benefits],
    enquiriesEmail: p.enquiriesEmail,
    officeName: p.officeName,
    officeAddress: p.officeAddress,
    subjects: [...p.subjects]
  };
}

/** The home page layout: headings, order and show/hide. A section only carries the texts it has a place for. */
export function toHomePageDto(p) {
  return {
    sections: p.sections.map((s) => {
      const has = HOME_SECTIONS[s.id];
      return {
        id: s.id,
        show: s.show !== false,
        title: s.title,
        titleAr: nullable(s.titleAr),
        intro: has.intro ? nullable(s.intro) : null,
        introAr: has.intro && s.intro ? nullable(s.introAr) : null,
        linkText: has.link ? nullable(s.linkText) : null,
        linkTextAr: has.link && s.linkText ? nullable(s.linkTextAr) : null,
        count: has.count ? s.count ?? null : null
      };
    })
  };
}

/** Site settings: the pinned Top UAE Story (a story id) and the footer tagline. */
export function toSiteSettingsDto(s) {
  return { topUaeStoryId: nullable(s.topUaeStoryId), footerTagline: nullable(s.footerTagline) };
}

/** One banner. A page banner's button keeps its place on the page; the others open a site page (text and page go together). */
export function toBannerDto(b) {
  const href = Object.hasOwn(BANNER_TARGETS, b.buttonTarget || '') ? BANNER_TARGETS[b.buttonTarget] : null;
  const onPage = PAGE_BANNER_PLACEMENTS.includes(b.placement);
  return {
    placement: b.placement,
    eyebrow: nullable(b.eyebrow),
    title: b.title,
    titleAr: nullable(b.titleAr),
    text: nullable(b.text),
    textAr: b.text ? nullable(b.textAr) : null,
    buttonLabel: href || onPage ? nullable(b.buttonLabel) : null,
    buttonLabelAr: onPage && b.buttonLabel ? nullable(b.buttonLabelAr) : null,
    buttonHref: !onPage && nullable(b.buttonLabel) ? href : null,
    image: nullable(b.image),
    imageAlt: nullable(b.imageAlt),
    credit: nullable(b.credit),
    startDate: nullable(b.startDate),
    endDate: nullable(b.endDate)
  };
}

export function toHeroDto(hero) {
  const page = (target) => (Object.hasOwn(HERO_BUTTON_TARGETS, target || '') ? HERO_BUTTON_TARGETS[target] : null);
  const href = page(hero.buttonTarget);
  const href2 = page(hero.button2Target);
  return {
    eyebrow: hero.eyebrow,
    title: hero.title,
    highlight: nullable(hero.highlight),
    subtitle: nullable(hero.subtitle),
    image: nullable(hero.image),
    imageAlt: nullable(hero.imageAlt),
    style: HERO_STYLES.includes(hero.style) ? hero.style : HERO_STYLES[0],
    buttonLabel: href ? nullable(hero.buttonLabel) : null,
    buttonHref: nullable(hero.buttonLabel) ? href : null,
    button2Label: href2 ? nullable(hero.button2Label) : null,
    button2Href: nullable(hero.button2Label) ? href2 : null
  };
}

export function toPageDto(page) {
  return {
    slug: page.slug,
    title: page.title,
    intro: nullable(page.intro),
    updatedAt: nullable(page.updatedAt),
    blocks: page.blocks.map((b) => ({
      type: b.type,
      list: b.type === 'li' ? b.list : null,
      spans: b.spans.map((s) => ({ text: s.text, bold: Boolean(s.bold), italic: Boolean(s.italic), href: nullable(s.href) }))
    }))
  };
}

export function toSourceDto(source, kind, health = {}) {
  return {
    id: source.id,
    kind,
    name: source.name,
    homepage: nullable(source.homepage),
    type: source.type,
    enabled: source.enabled !== false,
    verified: typeof source.verified === 'boolean' ? source.verified : null,
    region: nullable(source.region),
    status: source.enabled === false ? 'disabled' : health.status || 'not-run-yet',
    lastSuccessAt: health.lastSuccessAt || null,
    lastError: health.lastError || null,
    lastItemCount: health.lastItemCount ?? null,
    pausedUntil: health.pausedUntil || null
  };
}

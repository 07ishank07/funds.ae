// The one GROQ query `npm run cms:pull` runs. It asks for exactly the fields
// the mapping uses, so nothing else in Sanity (drafts, hidden placements,
// editor notes) is ever downloaded. Hidden sponsors, Top Tweets items and
// packages (enabled == false) stay in Sanity and never reach the repository. $today is the UAE date: only campaigns that
// run today are asked for, so one booked for later is not in the public files. Of the private sponsor record only the
// logo and website are read, never the contact, prices or notes (test/campaigns.test.js).

const published = '!(_id in path("drafts.**"))';

export const CONTENT_QUERY = `{
  "sponsors": *[_type == "sponsorItem" && enabled != false && ${published}
    && (!defined(startDate) || startDate <= $today) && (!defined(endDate) || endDate >= $today)] | order(slot asc, position asc, title asc) {
    "id": id.current, slot, title, blurb, label, logoText, website, url, colorFrom, colorTo, resourceType, pillar, topic, endDate,
    "image": image.asset->{url, mimeType, size},
    "booked": defined(sponsor), "sponsorUrl": sponsor->website, "sponsorLogo": sponsor->logo.asset->{url, mimeType, size}
  },
  "events": *[_type == "event" && ${published}] | order(startDate asc, title asc) {
    "id": id.current, title, eventType, startDate, endDate, city, venue, url, organiser, featured, pillar
  },
  "highlights": *[_type == "socialHighlight" && enabled != false && ${published}] | order(position asc, accountName asc) {
    "id": id.current, accountName, handle, text, url, initials, color
  },
  "tiers": *[_type == "advertiseTier" && enabled != false && ${published}] | order(position asc, tier asc) {
    tier, name, badge, price, priceNote, showPrice, duration, placements[]{ placement, enabled, detail }, features,
    ctaLabel, ctaUrl, featured
  },
  "pages": *[_type == "page" && ${published}] | order(slug asc) {
    slug, title, intro, updatedAt, body
  },
  "fundingTypes": *[_type == "fundingType" && enabled != false && ${published}] | order(position asc, title asc) {
    "id": typeId, title, description, position
  },
  "fundingProgrammes": *[_type == "fundingProgramme" && enabled != false && ${published}] | order(position asc, provider asc) {
    "id": id.current, provider, organisation, category, kind, place, providerType, stages, nationalsOnly, types, description, url, amount,
    eligibility, deadline, rolling, lastChecked, featured, position
  },
  "fundTracker": *[_type == "trackedFund" && enabled != false && status != "withdrawn" && ${published}] | order(announcedAt desc, name asc) {
    "id": id.current, name, manager, strategy, currency, target, raised, status, announcedAt, sourceName, sourceUrl,
    country, themes, history[]{ date, status, target, raised, sourceName, sourceUrl }
  },
  "banners": *[_type == "banner" && enabled != false && ${published}] | order(placement asc) {
    placement, eyebrow, title, titleAr, text, textAr, buttonLabel, buttonLabelAr, buttonTarget, imageAlt, credit, startDate, endDate,
    "image": image.asset->{url, mimeType, size}
  },
  "whosHiring": *[_type == "hiringRole" && enabled != false && ${published}] | order(position asc, employer asc) {
    "id": id.current, role, level, city, employer, url, initials, color, endDate, position
  },
  "thoughtLeaders": *[_type == "thoughtLeader" && enabled != false && ${published}] | order(position asc, name asc) {
    "id": id.current, name, role, initials, color, url, photoAlt, photoConsent, sponsored, position,
    "photo": photo.asset->{url, mimeType, size}
  },
  "media": *[_type == "mediaItem" && enabled != false && ${published}] | order(date desc, title asc) {
    "id": id.current, kind, series, title, date, duration, label, summary, topics, url, sponsored, pillar, thumb,
    "image": image.asset->{url, mimeType, size}
  },
  "partnerPage": *[_id == "partnerPage"][0] {
    headline, highlight, readers, benefits, enquiriesEmail, officeName, officeAddress, subjects
  },
  "homePage": *[_id == "homePage"][0] {
    "topUaeStoryId": topUaeStory->storyId,
    sections[]{ id, show, title, titleAr, intro, introAr, linkText, linkTextAr, count }
  },
  "settings": *[_id == "siteSettings"][0] {
    "topUaeStoryId": topUaeStory->storyId, footerTagline
  },
  "hero": *[_id == "homeHero"][0] {
    eyebrow, title, highlight, subtitle, imageAlt, style, buttonLabel, buttonTarget, button2Label, button2Target, "image": image.asset->{url, mimeType, size}
  }
}`;

/* ------------------------------ news review queue ------------------------------ */
// Run with perspective "raw": queue stories live under private queue.* ids, and
// path("queue.*") matches the published copy only (never drafts.queue.*).

const QUEUE = '_type == "newsArticle" && _id in path("queue.*")';

/** What the importer needs to deduplicate and group: recent stories of any status. */
export const NEWS_RECENT_QUERY = `*[${QUEUE} && (dateTime(lastSeenAt) >= dateTime($since) || dateTime(importedAt) >= dateTime($since))] {
  _id, _type, articleId, storyId, originalHeadline, sourceId, guid, sourcePublishedAt, canonicalUrl, importedAt, lastSeenAt,
  status, excerpt, sourceImageUrl, otherSources
}`;

/** Which of these stories an editor has an open draft of (the importer patches the draft too). */
export const NEWS_DRAFTS_QUERY = '*[_id in $draftIds]._id';

/** Candidates for the site: published and due. src/news/publicFilter.js checks each one again. */
export const NEWS_PUBLISHED_QUERY = `*[${QUEUE} && status == "published" && dateTime(publishedAt) <= dateTime($now)]`;

/** The safety stop: do these live stories still exist in the queue, in any status? */
export const NEWS_BY_STORY_QUERY = `*[${QUEUE} && storyId in $storyIds] { _id, storyId, status }`;

/** Documents held in the dataset (the Free plan allows 10,000), excluding Sanity's own system documents. */
export const DOCUMENT_COUNT_QUERY = 'count(*[!(_id in path("_.**"))])';

/** The importer's own state: per-source health and the last run. */
export const AGGREGATOR_STATE_QUERY = '*[_id == "newsAggregatorState"][0]';

/**
 * `npm run cms:pull` with news.registry.source "sanity": the news source registry and both category
 * systems, published documents only. Fetch health lives elsewhere (newsAggregatorState) and is not pulled.
 */
export const REGISTRY_QUERY = `{
  "sources": *[_type == "newsSource" && ${published}] | order(section asc, name asc) {
    "id": id.current, name, homepage, type, url, enabled, verified, region, focus, priority, tier, licenseStatus,
    termsUrl, termsReviewedAt, allowImages, allowExcerpt, allowAiSummary, language, pollEveryHours, notes, section
  },
  "capitalTypes": *[_type == "capitalType" && ${published}] | order(displayOrder asc, name asc) {
    _id, "id": id.current, name, description, displayOrder, showInNav, navLabel, keywords[]{ term, weight }
  },
  "assetClasses": *[_type == "assetClass" && ${published}] | order(displayOrder asc, name asc) {
    _id, "id": id.current, name, description, displayOrder, homeSection, keywords[]{ term, weight }
  }
}`;

/**
 * For the news importer's Fund tracker proposals: the published tracked funds (to match a story to a fund) and the
 * open proposals (to flag two about the same fund). Withdrawn funds are included: a story may be about one.
 */
export const FUND_CONTEXT_QUERY = `{
  "funds": *[_type == "trackedFund" && !(_id in path("drafts.**"))] | order(announcedAt desc) {
    _id, "id": id.current, name, manager, currency, target, raised, status
  },
  "open": *[_type == "fundCandidate" && _id in path("fundqueue.*") && status == "pending_review"] { _id, fund{ name, manager } }
}`;

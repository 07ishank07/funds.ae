// The data contract, in one place.
//
// Two kinds of shapes live here:
//   1. DB records: what the JSON store in backend/data/ holds today and what
//      schema/schema.sql holds once you move to PostgreSQL. Field names map
//      one-to-one (camelCase here, snake_case in SQL); test/contract.test.js
//      fails if a field has no column.
//   2. API DTOs: exactly what the public API (static api/v1/*.json and the
//      optional server) returns. The website scripts in js/ read only these
//      fields. src/contracts/serializers.js is the only code that builds them.
//
// Change a field here, in schema.sql, in serializers.js and in the js/ scripts
// together. The contract test catches drift between the first three.

export const API_VERSION = 1;

/* ------------------------------- enumerations ------------------------------ */

export const CATEGORY_IDS = ['uae', 'world'];
export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'];
export const JOB_STATUSES = ['open', 'closed', 'expired'];
export const SPONSOR_SLOTS = ['founding', 'platinum', 'gold', 'sponsoredPosts', 'sponsoredMedia', 'professionalServices', 'eliteExclusive', 'careerResources', 'pillarPartners',
  // Find Funding page (GrantsFunding.dc.html)
  'grantsSponsor', 'fundingTopicSponsors', 'fundingListings', 'fundingAdvisers', 'fundsUpdateSponsor',
  // The photo adverts of Watch & Learn (Videos.dc.html) and Events (Events.dc.html)
  'watchBanner', 'eventsBanner'];
export const SUBMISSION_KINDS = ['contact', 'newsletter', 'advertise', 'event', 'job'];
export const SUBMISSION_STATUSES = ['new', 'pending-review', 'approved', 'rejected', 'spam'];
// Partner with us packages are editor-defined in Sanity (any id like 'gold' or 'silver-plus'). These are the default
// packages: the seed, the page's built-in fallback cards and the enquiry form's fallback list.
export const ADVERTISING_TIERS = ['silver', 'gold', 'exclusive'];
// Home page placements a package can include, each switched on and described per package (Partner with us cards).
export const ADVERTISE_PLACEMENTS = ['sponsoredPosts', 'videos', 'events', 'influencers', 'tweets'];
export const ADVERTISE_PLACEMENT_LABELS = {
  sponsoredPosts: 'Sponsored Posts',
  videos: 'Videos and Podcasts',
  events: 'Events and Expos',
  influencers: 'Thought Leaders and Influencers',
  tweets: 'Top Tweets (X posts)'
};
// Packages no longer offered. An entry still in Sanity is skipped when content is published (not an error),
// and the enquiry form no longer accepts it. 'platinum' was the Elite Partner package.
export const RETIRED_ADVERTISING_TIERS = ['platinum'];
// Gulf Economy box (src/pipeline/economy.js): IMF three-letter code -> [two-letter badge, name]. funds.ae covers the
// UAE and the Gulf, so these are the six GCC states.
export const ECONOMY_COUNTRIES = {
  ARE: ['AE', 'UAE'], SAU: ['SA', 'Saudi Arabia'], QAT: ['QA', 'Qatar'], KWT: ['KW', 'Kuwait'],
  OMN: ['OM', 'Oman'], BHR: ['BH', 'Bahrain']
};
// Hero banner (Sanity "Home page hero banner"): its style, and the site pages its two buttons may open (not in Classic).
// A hero published without a style shows as the first one. Mirrored in studio/schemaTypes/rules.js.
export const HERO_STYLES = ['photo', 'minimal', 'classic'];
export const HERO_BUTTON_TARGETS = {
  news: 'News.dc.html', // All News (one page for every news topic)
  videos: 'Videos.dc.html',
  events: 'Events.dc.html',
  careers: 'Jobs.dc.html', // the Jobs page (it replaced the Finance Careers page)
  partner: 'PartnerWithUs.dc.html',
  grants: 'GrantsFunding.dc.html' // Find Funding
};
// The home page sections in their built-in order (ids of frontend_demo/this.html): whether each has a line under its
// heading, a link beside it and a choice of how many items show (HOME_COUNTS). Sanity's "Home page layout" (homePage)
// renames, orders and hides them. Mirrored in
// studio/schemaTypes/rules.js.
export const HOME_SECTIONS = {
  grants: { intro: true, link: true, count: true },
  browse: { intro: false, link: false, count: false },
  'top-news': { intro: false, link: true, count: false }, // Fund News
  funds: { intro: false, link: true, count: true },
  economy: { intro: false, link: false, count: false },
  jobs: { intro: false, link: true, count: true }, // the jobs list; graduate roles always show six
  watch: { intro: false, link: true, count: false },
  events: { intro: false, link: true, count: true }
};
export const HOME_COUNTS = [3, 6, 9, 12];
// Reusable banners (Sanity "banner", content.json banners): one per placement. The photo banners of All News, Jobs and
// Watch & Learn (PAGE_BANNER_PLACEMENTS) keep their own button, which moves down the page; only its words change. The
// button of the other two, which no page shows, opens a site page.
export const PAGE_BANNER_PLACEMENTS = ['news', 'jobs', 'watch'];
export const BANNER_PLACEMENTS = ['careers', 'grants', ...PAGE_BANNER_PLACEMENTS];
export const BANNER_TARGETS = { ...HERO_BUTTON_TARGETS };
// Editorial content managed in Sanity (studio/) and published as api/v1/content.json.
export const CONTENT_SLOTS = ['socialHighlights', 'advertiseTiers'];
// Grants & Funding (content.json "grants", edited in Sanity): the twelve funding types (each id has its own icon on
// the site, so the list is fixed), what a programme is, and where it applies. Equal to studio/schemaTypes/rules.js.
export const FUNDING_TYPE_IDS = ['sme-grants', 'startup', 'rd', 'technology', 'green', 'manufacturing', 'export', 'sme-loans', 'islamic', 'emirati', 'venture', 'free-zone'];
export const FUNDING_KINDS = ['grant', 'loan', 'equity', 'trade', 'support'];
export const FUNDING_KIND_LABELS = { grant: 'Grant', loan: 'Loan', equity: 'Equity', trade: 'Trade finance', support: 'Support' };
export const FUNDING_PLACES = ['uae', 'abu-dhabi', 'dubai', 'sharjah', 'ajman', 'umm-al-quwain', 'ras-al-khaimah', 'fujairah', 'northern'];
export const FUNDING_PLACE_LABELS = { uae: 'UAE-wide', 'abu-dhabi': 'Abu Dhabi', dubai: 'Dubai', sharjah: 'Sharjah', ajman: 'Ajman', 'umm-al-quwain': 'Umm Al Quwain', 'ras-al-khaimah': 'Ras Al Khaimah', fujairah: 'Fujairah', northern: 'Northern Emirates' };
// The Funding Directory's five main groups; a programme without one is grouped by its kind.
export const FUNDING_CATEGORIES = ['government-grant', 'startup-support', 'sme-finance', 'innovation', 'investment'];
export const FUNDING_CATEGORY_LABELS = { 'government-grant': 'Government grants', 'startup-support': 'Startup support', 'sme-finance': 'SME financing', innovation: 'Innovation programmes', investment: 'Investment' };
export const FUNDING_CATEGORY_BY_KIND = { grant: 'government-grant', loan: 'sme-finance', trade: 'sme-finance', equity: 'investment', support: 'startup-support' };
export const FUNDING_PROVIDER_TYPES = ['government', 'semi-government', 'free-zone', 'development-bank', 'bank', 'investor', 'university'];
export const FUNDING_PROVIDER_TYPE_LABELS = { government: 'Government', 'semi-government': 'Semi-government', 'free-zone': 'Free zone', 'development-bank': 'Development bank', bank: 'Bank', investor: 'Investor', university: 'University or research' };
export const FUNDING_STAGES = ['idea', 'startup', 'sme', 'scale-up'];
export const FUNDING_STAGE_LABELS = { idea: 'Idea', startup: 'Startup', sme: 'SME', 'scale-up': 'Scale-up' };
export const PAGE_SLUGS = ['about', 'privacy', 'terms'];
// GCC Fund Tracker (content.json "fundTracker", Sanity "trackedFund"): funds as announced in public; amounts in millions
// of the fund's currency. Equal to studio/schemaTypes/rules.js.
export const FUND_STRATEGIES = ['private-equity', 'venture-capital', 'private-credit', 'real-estate', 'infrastructure', 'secondaries', 'hedge-fund', 'fund-of-funds', 'other'];
export const FUND_STRATEGY_LABELS = { 'private-equity': 'Private equity', 'venture-capital': 'Venture capital', 'private-credit': 'Private credit', 'real-estate': 'Real estate', infrastructure: 'Infrastructure', secondaries: 'Secondaries', 'hedge-fund': 'Hedge fund', 'fund-of-funds': 'Fund of funds', other: 'Other' };
export const FUND_STATUSES = ['launched', 'raising', 'first-close', 'interim-close', 'final-close', 'withdrawn'];
export const FUND_STATUS_LABELS = { launched: 'Launched', raising: 'Raising', 'first-close': 'First close', 'interim-close': 'Interim close', 'final-close': 'Final close', withdrawn: 'Withdrawn' };
// Withdrawn funds stay in Sanity but never reach the website (src/cms/queries.js leaves them out).
export const FUND_PUBLIC_STATUSES = FUND_STATUSES.filter((s) => s !== 'withdrawn');
export const FUND_CURRENCIES = ['USD', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EUR', 'GBP'];
export const FUND_COUNTRIES = ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'];
export const FUND_COUNTRY_LABELS = { AE: 'UAE', SA: 'Saudi Arabia', QA: 'Qatar', KW: 'Kuwait', BH: 'Bahrain', OM: 'Oman' };
export const FUND_THEMES = ['climate'];
export const FUND_THEME_LABELS = { climate: 'Climate' };
// Watch & Learn (content.json "media", Sanity "mediaItem"): the tab an item appears in. Equal to studio/schemaTypes/rules.js.
export const MEDIA_KINDS = ['video', 'podcast', 'interview', 'event'];
// Who's Hiring (content.json "whosHiring", Sanity "hiringRole"): which home list a role shows in. Equal to studio/schemaTypes/rules.js.
export const HIRING_LEVELS = ['experienced', 'graduate', 'internship'];
export const PAGE_BLOCK_TYPES = ['p', 'h2', 'h3', 'li'];
export const PAGE_LIST_TYPES = ['bullet', 'number'];
// News review queue enumerations, shared with the Sanity Studio (src/news/rules.js).
export { NEWS_STATUSES, NEWS_GEOGRAPHIES, NEWS_TRANSACTION_TYPES, NEWS_HOME_SECTIONS } from '../news/rules.js';

/* -------------------------------- DB records ------------------------------- */

/**
 * @typedef {Object} ArticleRecord  one publisher article as the news pipeline builds it in memory
 *   (pipeline/news.js). It is stored only as part of a NewsReviewDoc: the lead article's fields,
 *   or an entry in otherSources.
 * @property {string} articleId     'a_' + sha256(canonicalUrl), 16 hex
 * @property {string} title
 * @property {string} sourceId
 * @property {string} sourceName
 * @property {string} originalUrl   always links to the publisher
 * @property {string} canonicalUrl  used for de-duplication
 * @property {string} guid
 * @property {string} publishedAt   ISO
 * @property {boolean} [dateEstimated]
 * @property {'uae'|'world'} category
 * @property {string} topic
 * @property {string[]} topics
 * @property {number} uaeScore
 * @property {number} relevanceScore
 * @property {string} summary       publisher excerpt, <= 280 chars
 * @property {string|null} imageUrl only when the source has allowImages
 * @property {boolean} [isPressRelease]
 * @property {Object} taxonomy      classifyTaxonomy() suggestions (lib/taxonomyClassify.js)
 */

/**
 * @typedef {Object} NewsReviewDoc  one story in the news review queue (docs/NEWS-REVIEW-GUIDE.md):
 *   a Sanity "newsArticle" document under queue.<articleId>, or the same record in
 *   data/demo/news-review.json. Field ownership (importer, editors, workflow) is in src/news/rules.js.
 * @property {string} _id           'queue.' + articleId
 * @property {'newsArticle'} _type
 * @property {string} articleId     the founding article: 'a_' + sha256(canonicalUrl), 16 hex
 * @property {string} storyId       public story id, 's_' + hash of articleId
 * @property {string} originalHeadline  as the publisher wrote it (never edited)
 * @property {string} originalUrl   always links to the publisher
 * @property {string} canonicalUrl
 * @property {string} [guid]
 * @property {{_ref:string, _weak:true}} source  newsSource document
 * @property {string} sourceId
 * @property {string} sourceName
 * @property {string} sourcePublishedAt  ISO, the publisher's date
 * @property {boolean} dateEstimated
 * @property {string} importedAt
 * @property {string} lastSeenAt
 * @property {string} [excerpt]     publisher excerpt, <= 280 chars
 * @property {string} [sourceImageUrl]  only when the source has allowImages
 * @property {string} topic         keyword topic (config/taxonomy.json)
 * @property {string[]} topics
 * @property {'uae'|'world'} category
 * @property {number} uaeScore
 * @property {number} relevanceScore
 * @property {boolean} isPressRelease
 * @property {Object} classification  {method, confidence, needsReview, reasons, explanation, suggested*}
 * @property {number} priority      0-5, review-queue order
 * @property {string} dedupeKey     canonical URL
 * @property {Object[]} otherSources  near-duplicates from other outlets: {articleId, sourceId, sourceName, title, url, publishedAt, attachedAt}
 * @property {string} headline      editorial fields from here: pre-filled once, then editor-owned
 * @property {{current:string}} slug
 * @property {string} [summary]     <= 280 chars
 * @property {'excerpt'|'editor'|'ai'} [summarySource]
 * @property {{_ref:string}[]} capitalTypes   capitalType-<id>
 * @property {{_ref:string}[]} assetClasses   assetClass-<id>
 * @property {string[]} geography   NEWS_GEOGRAPHIES
 * @property {string} [transactionType]  NEWS_TRANSACTION_TYPES
 * @property {boolean} [featured]
 * @property {Object} [image]       rights-cleared upload {asset, credit, rightsConfirmed}
 * @property {{_ref:string}} [duplicateOf]
 * @property {{title:string, description:string}} [seo]
 * @property {string} [editorNotes]
 * @property {string} status        NEWS_STATUSES; workflow fields from here, set only by the Studio's actions
 * @property {{approvedById:string, approvedByName:string, approvedAt:string, contentHash:string}} [approval]
 * @property {string} [publishedAt] go-live time (future = scheduled)
 * @property {string} [publishedById]
 * @property {string} [firstPublishedAt]
 * @property {string} [scheduledAt]
 * @property {string} [rejectionReason]
 * @property {string} [statusChangedAt]
 * @property {string} [statusChangedById]
 */

/**
 * @typedef {Object} JobRecord      (jobs-db.json "jobs")
 * @property {string} jobId         'j_' + hash
 * @property {string} employerId    'emp_' + hash of the normalised company name
 * @property {string} sourceId
 * @property {string} sourceName
 * @property {string} externalId
 * @property {string} title
 * @property {string} company
 * @property {string} location
 * @property {string} url
 * @property {string|null} canonicalUrl
 * @property {string} department
 * @property {string|null} employmentType  one of EMPLOYMENT_TYPES or null
 * @property {boolean} [featured]
 * @property {'open'|'closed'|'expired'} status
 * @property {string} postedAt
 * @property {string} [expiresAt]
 * @property {string} firstSeenAt
 * @property {string} lastSeenAt
 * @property {string|null} [closedAt]
 * Jobs posted through the Careers section of Sanity also carry (src/jobs/publicFilter.js toPublicJob):
 * @property {string} [slug]          job page frontend_demo/jobs/<slug>.html
 * @property {string} [companyUrl]
 * @property {string} [workMode]      one of JOB_FORM_OPTIONS.workMode
 * @property {string} [seniority]
 * @property {string} [regulator]
 * @property {{from:number, to:number|null, currency:string, period:string}} [salary]
 * @property {string} [visa]
 * @property {string} [description]   plain paragraphs (job page only)
 * @property {string[]} [requirements] (job page only)
 * @property {string} [logoUrl]       the employer's logo (Sanity CDN)
 * @property {string} [employerKey]   the employer document's id
 */

/**
 * @typedef {Object} EventRecord    (config/events.json, or the demo fixture)
 * @property {string} id
 * @property {string} title
 * @property {string} eventType     short label shown in the "Event Type" column, e.g. "Roundtable"
 * @property {string} startDate     YYYY-MM-DD (Asia/Dubai calendar date)
 * @property {string|null} endDate  YYYY-MM-DD, >= startDate
 * @property {string} city
 * @property {string|null} venue
 * @property {string|null} url      https only
 * @property {string|null} organiser
 * @property {boolean} featured
 */

/**
 * @typedef {Object} SponsorItemRecord  (config/sponsors.json, one array per slot)
 * @property {string} id
 * @property {boolean} [enabled]
 * @property {string|null} title
 * @property {string|null} blurb
 * @property {string|null} label
 * @property {string|null} logoText
 * @property {string|null} website   display text such as "www.example.ae", never a link
 * @property {string|null} url       https only; null renders as a non-link placeholder
 * @property {string|null} image     assets/sponsors/*.png|jpg|webp or https URL
 * @property {string|null} colorFrom #RRGGBB
 * @property {string|null} colorTo   #RRGGBB
 * @property {string|null} endDate   last day (UAE), YYYY-MM-DD; the website hides the item after it
 */

/**
 * @typedef {Object} SocialHighlightRecord  (config/content.json "socialHighlights"; home "Top Tweets")
 * @property {string} id
 * @property {boolean} [enabled]
 * @property {string} accountName
 * @property {string} handle        without the @
 * @property {string} text          editor-written line about the post, never the post itself
 * @property {string} url           https link to one post on x.com / twitter.com
 * @property {string} initials      avatar text, 1-3 capitals
 * @property {string|null} color    avatar #RRGGBB
 */

/**
 * @typedef {Object} ThoughtLeaderRecord  (config/content.json "thoughtLeaders"; home "UAE Thought Leaders and Influencers")
 * @property {string} id
 * @property {boolean} [enabled]
 * @property {string} name          as publicly known; only people who agreed to be listed
 * @property {string} role
 * @property {string|null} initials avatar text, 1-3 capitals (null: the site uses the name's first letters)
 * @property {string|null} color    avatar #RRGGBB
 * @property {string|null} url      https public profile
 * @property {string|null} photo    https image url, only with the person's consent (checked by cms:pull)
 * @property {string|null} photoAlt
 * @property {boolean} sponsored    part of a paid package: labelled "Sponsored"
 * @property {number|null} position the lowest is the Top voice
 */

/**
 * @typedef {Object} MediaItemRecord  (config/content.json "media"; Videos & Podcasts page and episode pages)
 * @property {string} id
 * @property {boolean} [enabled]
 * @property {'video'|'podcast'|'interview'|'event'} kind
 * @property {string} series
 * @property {string} title
 * @property {string} date          YYYY-MM-DD
 * @property {string} duration      display text, e.g. "14:32"
 * @property {string|null} label    guest role or event format
 * @property {string|null} summary  our own words
 * @property {string[]} topics
 * @property {string|null} url      https page where it is hosted (null: "coming soon")
 * @property {boolean} sponsored
 * @property {string|null} pillar
 * @property {number|null} thumb    card colour 1-7
 */

/**
 * @typedef {Object} TrackedFundRecord  (config/content.json "fundTracker"; home "GCC Fund Tracker")
 * @property {string} id
 * @property {boolean} [enabled]
 * @property {string} name
 * @property {string} manager       the firm, never a person
 * @property {string} strategy      one of FUND_STRATEGIES
 * @property {string} currency      one of FUND_CURRENCIES
 * @property {number} target        millions
 * @property {number|null} raised   millions, as last announced
 * @property {string} status        one of FUND_STATUSES
 * @property {string} announcedAt   YYYY-MM-DD of the latest announcement
 * @property {string} sourceName    who announced or reported it
 * @property {string} sourceUrl     https link to that announcement
 * @property {string|null} [country]  one of FUND_COUNTRIES
 * @property {string[]} [themes]     FUND_THEMES
 * @property {{date:string, status:string, target?:number, raised?:number, sourceName:string, sourceUrl:string}[]} [history]
 *   the fundraising milestones, oldest first (added by an approver's Apply in the fund tracker queue)
 */

/**
 * @typedef {Object} PartnerPageRecord  (config/content.json "partnerPage"; Partner with us page copy)
 * @property {string} headline
 * @property {string|null} highlight  words of the headline shown in the accent colour
 * @property {string[]} readers
 * @property {string[]} benefits
 * @property {string} enquiriesEmail  a role mailbox, never a person's address
 * @property {string} officeName
 * @property {string} officeAddress
 * @property {string[]} subjects      the contact form's Subject menu; the first is chosen by a package's button
 */

/**
 * @typedef {Object} AdvertiseTierRecord  (config/content.json "advertiseTiers"; Partner with us page cards)
 * @property {string} id            package id, lowercase letters, numbers and dashes (the value the enquiry form sends)
 * @property {boolean} [enabled]
 * @property {string} name
 * @property {string|null} badge
 * @property {string} price         display text, e.g. "AED 9,500"
 * @property {string|null} priceNote
 * @property {boolean} showPrice    false hides the price line on the card
 * @property {string|null} duration e.g. "Minimum term: 3 months"
 * @property {AdvertisePlacementRecord[]} placements  one per ADVERTISE_PLACEMENTS type at most
 * @property {string[]} features    other inclusions, free text
 * @property {string|null} ctaLabel button text (default "Get started")
 * @property {string|null} ctaUrl   https link; null = the enquiry form, with this package preselected
 * @property {boolean} featured
 */

/**
 * @typedef {Object} AdvertisePlacementRecord
 * @property {string} placement     one of ADVERTISE_PLACEMENTS
 * @property {boolean} enabled
 * @property {string} detail        e.g. "One slot, rotating weekly"
 */

/**
 * @typedef {Object} PageRecord     (config/content.json "pages"; About, Privacy, Terms body copy)
 * @property {string} slug          one of PAGE_SLUGS
 * @property {string} title
 * @property {string|null} intro
 * @property {string|null} updatedAt  YYYY-MM-DD
 * @property {PageBlock[]} blocks
 *
 * @typedef {Object} PageBlock      safe subset of Sanity Portable Text, rendered with textContent
 * @property {'p'|'h2'|'h3'|'li'} type
 * @property {'bullet'|'number'|null} list   set for 'li' only
 * @property {{text:string, bold:boolean, italic:boolean, href:string|null}[]} spans
 */

/**
 * @typedef {Object} SubmissionRecord (data/submissions/<kind>.jsonl, never committed)
 * @property {string} id            'sub_' + 20 hex
 * @property {string} kind          one of SUBMISSION_KINDS
 * @property {string} status        one of SUBMISSION_STATUSES
 * @property {Object} payload       the validated fields, plain text
 * @property {string|null} email    copied out of payload for lookups
 * @property {string} ipHash        HMAC-SHA256 of the client IP, never the IP itself
 * @property {string} userAgent     truncated to 200 chars
 * @property {string} createdAt
 */

// Field lists used by the contract test to prove schema.sql covers every model.
// "sources" merges config (sources.*.json) with health (feed-state.json).
export const DB_MODELS = {
  sources: {
    table: 'sources',
    fields: [
      'id', 'kind', 'name', 'type', 'url', 'board', 'company', 'homepage', 'region', 'focus', 'priority',
      'allowImages', 'enabled', 'verified', 'requireUaeLocation', 'relevanceFilter', 'titlePattern',
      'status', 'etag', 'lastModified', 'format', 'consecutiveFailures', 'lastError',
      'lastFetchedAt', 'lastSuccessAt', 'lastFailureAt', 'pausedUntil', 'lastItemCount'
    ]
  },
  newsReviewItems: {
    table: 'news_review_items',
    fields: [
      'articleId', 'storyId', 'originalHeadline', 'originalUrl', 'canonicalUrl', 'guid', 'source', 'sourceId', 'sourceName',
      'sourcePublishedAt', 'dateEstimated', 'importedAt', 'lastSeenAt', 'excerpt', 'sourceImageUrl', 'topic', 'topics',
      'category', 'uaeScore', 'relevanceScore', 'isPressRelease', 'classification', 'priority', 'dedupeKey', 'otherSources',
      'headline', 'slug', 'summary', 'summarySource', 'capitalTypes', 'assetClasses', 'geography', 'transactionType',
      'featured', 'pillar', 'image', 'duplicateOf', 'seo', 'editorNotes',
      'status', 'approval', 'publishedAt', 'publishedById', 'firstPublishedAt', 'scheduledAt', 'rejectionReason',
      'statusChangedAt', 'statusChangedById'
    ],
    // Sanity's own fields and the columns that hold them.
    system: { _id: 'id', _type: 'doc_type', _rev: 'rev', _createdAt: 'created_at', _updatedAt: 'updated_at' }
  },
  jobs: {
    table: 'jobs',
    fields: [
      'jobId', 'employerId', 'sourceId', 'sourceName', 'externalId', 'title', 'company', 'location', 'url',
      'canonicalUrl', 'department', 'employmentType', 'featured', 'status', 'postedAt', 'expiresAt',
      'firstSeenAt', 'lastSeenAt', 'closedAt', 'slug', 'companyUrl', 'workMode', 'seniority', 'regulator', 'salary',
      'visa', 'description', 'requirements', 'logoUrl', 'employerKey'
    ]
  },
  events: {
    table: 'events',
    fields: ['id', 'title', 'eventType', 'startDate', 'endDate', 'city', 'venue', 'url', 'organiser', 'featured', 'pillar']
  },
  sponsorItems: {
    table: 'sponsor_items',
    fields: ['id', 'slot', 'position', 'enabled', 'title', 'blurb', 'label', 'logoText', 'website', 'url', 'image', 'colorFrom', 'colorTo', 'resourceType', 'pillar', 'topic', 'endDate']
  },
  socialHighlights: {
    table: 'social_highlights',
    fields: ['id', 'position', 'enabled', 'accountName', 'handle', 'text', 'url', 'initials', 'color']
  },
  advertiseTiers: {
    table: 'advertise_tiers',
    fields: ['id', 'position', 'enabled', 'name', 'badge', 'price', 'priceNote', 'showPrice', 'duration', 'placements', 'features',
      'ctaLabel', 'ctaUrl', 'featured']
  },
  pages: {
    table: 'pages',
    fields: ['slug', 'title', 'intro', 'updatedAt', 'blocks']
  },
  homeHero: {
    table: 'home_hero',
    fields: ['eyebrow', 'title', 'highlight', 'subtitle', 'image', 'imageAlt', 'style', 'buttonLabel', 'buttonTarget', 'button2Label', 'button2Target']
  },
  // Gulf Economy box: one row per country, replaced by each run (src/pipeline/economy.js).
  // Grants & Funding (Sanity fundingType / fundingProgramme): public content, no personal data.
  fundingTypes: {
    table: 'funding_types',
    fields: ['id', 'title', 'description', 'position', 'enabled']
  },
  fundingProgrammes: {
    table: 'funding_programmes',
    fields: ['id', 'provider', 'organisation', 'category', 'kind', 'place', 'providerType', 'stages', 'nationalsOnly', 'types', 'description', 'url', 'amount', 'eligibility', 'deadline', 'rolling', 'lastChecked', 'featured', 'position', 'enabled']
  },
  // GCC Fund Tracker (Sanity "trackedFund"): public facts from public announcements, each with its source link.
  trackedFunds: {
    table: 'tracked_funds',
    fields: ['id', 'name', 'manager', 'strategy', 'currency', 'target', 'raised', 'status', 'announcedAt', 'sourceName', 'sourceUrl', 'country', 'themes', 'history', 'enabled']
  },
  // Reusable banners (Sanity "banner"): public content, a photo carries its credit and licence.
  siteBanners: {
    table: 'site_banners',
    fields: ['placement', 'eyebrow', 'title', 'titleAr', 'text', 'textAr', 'buttonLabel', 'buttonLabelAr', 'buttonTarget', 'image', 'imageAlt', 'credit', 'startDate', 'endDate', 'enabled']
  },
  // Home page layout (Sanity singleton "homePage"): public, headings and order only.
  homePage: {
    table: 'home_page',
    fields: ['sections']
  },
  // Site settings (Sanity singletons "siteSettings", and "homePage" for the pinned story): public, no personal data.
  siteSettings: {
    table: 'site_settings',
    fields: ['topUaeStoryId', 'footerTagline']
  },
  // Thought Leaders (Sanity "thoughtLeader"): public, people who agreed to be listed; a photo only with consent.
  thoughtLeaders: {
    table: 'thought_leaders',
    fields: ['id', 'name', 'role', 'initials', 'color', 'url', 'photo', 'photoAlt', 'sponsored', 'position', 'enabled']
  },
  // Who's Hiring (Sanity "hiringRole"): public; firms' open roles linking to the employers' own pages.
  hiringRoles: {
    table: 'hiring_roles',
    fields: ['id', 'role', 'level', 'city', 'employer', 'url', 'initials', 'color', 'endDate', 'position', 'enabled']
  },
  // Videos & Podcasts (Sanity "mediaItem"): public; items link out to where they are hosted.
  mediaItems: {
    table: 'media_items',
    fields: ['id', 'kind', 'series', 'title', 'date', 'duration', 'label', 'summary', 'topics', 'url', 'sponsored', 'pillar', 'image', 'thumb', 'enabled']
  },
  // Partner with us page copy (Sanity singleton "partnerPage"): public, a role mailbox only.
  partnerPage: {
    table: 'partner_page',
    fields: ['headline', 'highlight', 'readers', 'benefits', 'enquiriesEmail', 'officeName', 'officeAddress', 'subjects']
  },
  economyFigures: {
    table: 'economy_figures',
    fields: ['id', 'country', 'code', 'gdpGrowth', 'inflation', 'year', 'dataset', 'fetchedAt']
  },
  submissions: {
    table: 'submissions',
    fields: ['id', 'kind', 'status', 'payload', 'email', 'ipHash', 'userAgent', 'createdAt']
  },
  ingestionRuns: {
    table: 'ingestion_runs',
    fields: ['command', 'mode', 'status', 'startedAt', 'finishedAt', 'durationMs', 'steps', 'warnings', 'errors', 'error']
  }
};

/* --------------------------------- API DTOs -------------------------------- */
// Every key listed here is always present in the output. Optional values are
// null, never "" (the website treats null as "not provided").

export const DTO_FIELDS = {
  // publishedAt = the publisher's date (lists sort by it); liveAt = when an approver put it on the site.
  story: [
    'id', 'headline', 'summary', 'url', 'source', 'sourceId', 'publishedAt', 'updatedAt', 'category',
    'categoryLabel', 'uiLabel', 'topic', 'topicLabel', 'topics', 'pillar', 'pillarLabel', 'imageUrl', 'imageCredit', 'sourceCount', 'sources',
    'slug', 'capitalTypes', 'assetClasses', 'geography', 'transactionType', 'featured', 'liveAt'
  ],
  storySource: ['articleId', 'source', 'sourceId', 'title', 'url', 'publishedAt'],
  // capitalTypes, assetClasses, geography items and transactionType
  storyTag: ['id', 'label'],
  job: [
    'id', 'title', 'company', 'employerId', 'location', 'url', 'postedAt', 'department', 'employmentType',
    'featured', 'source', 'sourceId', 'slug', 'salary', 'visa', 'seniority', 'workMode', 'regulator', 'logoUrl'
  ],
  employer: ['id', 'name', 'initials', 'openJobs', 'featured', 'logoUrl', 'description', 'website'],
  event: ['id', 'title', 'eventType', 'startDate', 'endDate', 'city', 'venue', 'url', 'organiser', 'featured', 'pillar'],
  sponsorItem: ['id', 'title', 'blurb', 'label', 'logoText', 'website', 'url', 'image', 'colorFrom', 'colorTo', 'resourceType', 'pillar', 'topic', 'endDate', 'sponsored'],
  socialHighlight: ['id', 'accountName', 'handle', 'text', 'url', 'initials', 'color'],
  advertiseTier: ['id', 'name', 'badge', 'price', 'priceNote', 'showPrice', 'duration', 'placements', 'features', 'ctaLabel', 'ctaUrl', 'featured'],
  // content.json grants.types (count = shown programmes of that type) and grants.programmes (url null = "coming soon").
  fundingType: ['id', 'title', 'description', 'count'],
  // amount/eligibility: our words; deadline YYYY-MM-DD (null: none given); rolling: open all year; lastChecked: when an
  // editor last checked it against the provider's page. organisation/providerType: null when not given; category: always set
  // (from the kind when not given); stages: [] when not given; nationalsOnly: only when the provider says so.
  fundingProgramme: ['id', 'provider', 'organisation', 'category', 'kind', 'place', 'providerType', 'stages', 'nationalsOnly', 'types', 'description', 'url', 'amount', 'eligibility', 'deadline', 'rolling', 'lastChecked', 'featured'],
  // content.json fundTracker (null: the home page keeps its sample rows in demo mode), newest announcement first.
  // target/raised: millions of currency (raised null = not announced). country: null when not set. history: the
  // milestones as { date, status, raised (null = not announced), sourceName, sourceUrl }, oldest first: the home page
  // counts only new money and lists the newest steps with their sources.
  trackedFund: ['id', 'name', 'manager', 'strategy', 'strategyLabel', 'currency', 'target', 'raised', 'status', 'statusLabel', 'announcedAt', 'sourceName', 'sourceUrl', 'country', 'themes', 'history'],
  // content.json banners.<placement> (null: the built-in banner shows). Dates are checked by the website on the day.
  // content.json settings (null: today's defaults: featured or newest UAE story, built-in footer tagline).
  siteSettings: ['topUaeStoryId', 'footerTagline'],
  // content.json homePage (null: the page keeps its built-in headings and order). sections: every section,
  // in the order to show them; null texts: no line or no link. The *Ar texts are the editor's own Arabic (null: none).
  homePage: ['sections'],
  // count: one of HOME_COUNTS, or null for the usual number.
  homeSection: ['id', 'show', 'title', 'titleAr', 'intro', 'introAr', 'linkText', 'linkTextAr', 'count'],
  // content.json thoughtLeaders (null: built-in demo list, or the box hidden in live mode); the first is the Top voice.
  thoughtLeader: ['id', 'name', 'role', 'initials', 'color', 'url', 'photo', 'photoAlt', 'sponsored'],
  // content.json whosHiring (null: built-in demo roles, or the box hidden in live mode), lowest order first. endDate
  // YYYY-MM-DD or null: the website hides the role after that day. level: one of HIRING_LEVELS ('experienced' when not given).
  hiringRole: ['id', 'role', 'level', 'city', 'employer', 'url', 'initials', 'color', 'endDate'],
  // content.json media (null: built-in demo library, or "coming soon" in live mode), newest first; url null = coming soon.
  mediaItem: ['id', 'kind', 'series', 'title', 'date', 'duration', 'label', 'summary', 'topics', 'url', 'sponsored', 'pillar', 'image', 'thumb'],
  // content.json partnerPage (null: the page keeps its built-in copy).
  partnerPage: ['headline', 'highlight', 'readers', 'benefits', 'enquiriesEmail', 'officeName', 'officeAddress', 'subjects'],
  banner: ['placement', 'eyebrow', 'title', 'titleAr', 'text', 'textAr', 'buttonLabel', 'buttonLabelAr', 'buttonHref', 'image', 'imageAlt', 'credit', 'startDate', 'endDate'],
  advertisePlacement: ['type', 'label', 'detail'],
  page: ['slug', 'title', 'intro', 'updatedAt', 'blocks'],
  hero: ['eyebrow', 'title', 'highlight', 'subtitle', 'image', 'imageAlt', 'style', 'buttonLabel', 'buttonHref', 'button2Label', 'button2Href'],
  pageBlock: ['type', 'list', 'spans'],
  // api/v1/economy.json: one country's IMF figures (percent, one decimal) for `year`.
  economyItem: ['id', 'country', 'code', 'gdpGrowth', 'inflation', 'year'],
  economySource: ['name', 'dataset', 'url'],
  pageSpan: ['text', 'bold', 'italic', 'href'],
  source: [
    'id', 'kind', 'name', 'homepage', 'type', 'enabled', 'verified', 'region', 'status', 'lastSuccessAt',
    'lastError', 'lastItemCount', 'pausedUntil'
  ]
};

// Top-level keys of every public API document.
export const ENVELOPE_FIELDS = ['apiVersion', 'mode', 'generatedAt', 'notice'];

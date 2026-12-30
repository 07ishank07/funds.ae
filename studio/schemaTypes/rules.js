// Field rules shared by every Studio schema. Plain data with no imports, so the
// backend test suite (backend/test/cms.test.js) can load this file and prove it
// matches the rules the backend enforces before anything is published:
//   SPONSOR_SLOTS      == SLOT_RULES       in backend/src/pipeline/sponsors.js
//   EVENT_LIMITS       == EVENT_SCHEMA     in backend/src/pipeline/events.js
//   HIGHLIGHT/TIER/PAGE/HERO == CONTENT_LIMITS  in backend/src/pipeline/content.js
// Change a limit in both places, or the backend tests fail.

/** One entry per sponsor area on the website, in the order the Studio lists them. */
export const SPONSOR_SLOTS = {
  founding: {
    label: 'Elite Founding Sponsor (not shown)',
    where: 'Not shown on the website: the hero banner replaced this banner. Kept so the documents stay valid.',
    maxItems: 1, sponsored: true, text: { title: 60, blurb: 140 }, required: ['title'], images: ['image'], colors: []
  },
  platinum: {
    label: 'Spotlight (not shown)',
    where: 'Not shown on the website: the home page Spotlight section was removed.',
    maxItems: 5, sponsored: true, text: { label: 40, title: 60 }, required: ['title'], images: ['image'], colors: ['colorFrom', 'colorTo']
  },
  gold: {
    label: 'Gold Sponsors (not shown)',
    where: 'Not shown on the website: the home page Gold Sponsors box was removed.',
    maxItems: 10, sponsored: true, text: { title: 70, label: 20 }, required: ['title'], images: ['image'], colors: ['colorFrom', 'colorTo']
  },
  sponsoredPosts: {
    label: 'Sponsored Posts',
    where: 'Home page, "Sponsored Posts" in Fund News. The first 4 by order show; the rest wait their turn.',
    maxItems: 20, sponsored: true, text: { label: 40, title: 90, blurb: 160, logoText: 4 }, required: ['title'], images: ['image'], colors: ['colorFrom', 'colorTo'], pillar: 'optional'
  },
  sponsoredMedia: {
    label: 'Sponsored videos and podcasts',
    where: 'Home page, Top Videos: the first 4 by order show, labelled Sponsored, beside our own newest video.',
    maxItems: 15, sponsored: true, text: { label: 20, title: 90, blurb: 160 }, required: ['title'], images: ['image'], colors: [], pillar: 'optional'
  },
  professionalServices: {
    label: 'Featured Partners (not shown)',
    where: 'Not shown on the website: the scrolling Partners strip was removed.',
    maxItems: 20, sponsored: true, text: { title: 70, website: 80, logoText: 4 }, required: ['title'], images: ['image'], colors: ['colorFrom', 'colorTo']
  },
  eliteExclusive: {
    label: 'Exclusive Elite Sponsor (not shown on the site)',
    where: 'Not shown on the site at present: the Careers page box was removed. Kept so the data and Sanity documents stay valid if the box returns.',
    maxItems: 1, sponsored: true, text: { title: 60, blurb: 140, label: 24 }, required: ['title'], images: ['image'], colors: []
  },
  careerResources: {
    label: 'Career Resources (editorial)',
    where: 'Not shown on the site at present: the Finance Careers page was removed. Editorial links, not paid placements.',
    maxItems: 12, sponsored: false, text: { title: 70, logoText: 5 }, required: ['title'], images: [], colors: ['colorFrom', 'colorTo'],
    // The kind of resource shown as a label (equals CAREER_RESOURCE_TYPES in jobRules.js).
    kinds: ['Article', 'Guide', 'Career tip', 'External link']
  },
  pillarPartners: {
    label: 'Pillar partner',
    where: 'The "In partnership with" line under one news topic\'s heading on the All News page. One partner per pillar; without one, the line invites firms to become the partner (Markets and Economy and Business Funding show nothing).',
    maxItems: 6, sponsored: true, text: { title: 60 }, required: ['title'], images: ['image'], colors: [], pillar: 'required'
  },
  grantsSponsor: {
    label: 'Page sponsor',
    where: 'Find Funding page, at the top beside "On this page": one firm sponsors the whole page.',
    maxItems: 1, sponsored: true, text: { title: 60, logoText: 4 }, required: ['title'], images: ['image'], colors: ['colorFrom', 'colorTo']
  },
  fundingTopicSponsors: {
    label: 'Topic sponsors',
    where: 'Find Funding page and the home page: "Sponsored by" on one type-of-funding tile, and a link above the results when a reader chooses that type. One sponsor per type.',
    maxItems: 12, sponsored: true, text: { title: 40 }, required: ['title'], images: [], colors: [], topic: 'required'
  },
  fundingListings: {
    label: 'Sponsored listings',
    where: 'Find Funding page, among the programme cards; the first by order also takes one of the six cards on the home page. Labelled Sponsored and never counted as a programme. With a type of funding, it also shows when a reader chooses that type.',
    maxItems: 2, sponsored: true, text: { title: 60, label: 40, blurb: 140, logoText: 4 }, required: ['title', 'blurb'], images: ['image'], colors: ['colorFrom', 'colorTo'], topic: 'optional'
  },
  fundingAdvisers: {
    label: 'Application help',
    where: 'Find Funding page, "Get help with your application" below the programmes: accountants, grant advisers and business set-up firms.',
    maxItems: 3, sponsored: true, text: { title: 60, blurb: 80, logoText: 4 }, required: ['title', 'blurb'], images: ['image'], colors: ['colorFrom', 'colorTo']
  },
  fundsUpdateSponsor: {
    label: 'Funds Update sponsor',
    where: 'Find Funding page, above the Funds Update figures. Best for fund administrators and law firms.',
    maxItems: 1, sponsored: true, text: { title: 60, blurb: 80, logoText: 4 }, required: ['title'], images: ['image'], colors: ['colorFrom', 'colorTo']
  },
  // photo: the image fills the advert, so a sponsor's logo never stands in for it.
  watchBanner: {
    label: 'Watch & Learn advert',
    where: 'Watch & Learn page: the wide photo advert below the first group of videos.',
    maxItems: 1, sponsored: true, text: { label: 40, title: 60, blurb: 140 }, required: ['title'], images: ['image'], colors: [], photo: true
  },
  eventsBanner: {
    label: 'Events page advert',
    where: 'Events page: the tall photo advert beside the list of events.',
    maxItems: 1, sponsored: true, text: { label: 40, title: 60, blurb: 140 }, required: ['title'], images: ['image'], colors: [], photo: true
  }
};

/** Events: same bounds as the backend's EVENT_SCHEMA (lengths are [min, max]). */
export const EVENT_LIMITS = {
  title: [3, 90],
  eventType: [2, 40],
  city: [2, 60],
  venue: [2, 120],
  organiser: [2, 120],
  startDateDays: [-3650, 1100],
  endDateDays: [-3650, 1130]
};

/** Top Tweets box on the home page. */
export const HIGHLIGHT_LIMITS = { maxItems: 5, accountName: [2, 40], handle: [2, 16], text: [10, 140], initials: [1, 3] };

/** Partner with us page packages. Package ids are editor-defined (ID_PATTERN); the defaults are ADVERTISING_TIERS in
 *  backend/src/contracts/models.js. Placement types and labels equal ADVERTISE_PLACEMENTS / ADVERTISE_PLACEMENT_LABELS. */
export const TIER_LIMITS = { maxItems: 4, name: [2, 40], badge: [2, 30], price: [2, 30], priceNote: [2, 40], duration: [2, 40], features: 12, feature: [2, 120], ctaLabel: [2, 30], placementDetail: [2, 120] };
export const PLACEMENT_TYPES = ['sponsoredPosts', 'videos', 'events', 'influencers', 'tweets'];
export const PLACEMENT_LABELS = {
  sponsoredPosts: 'Sponsored Posts',
  videos: 'Videos and Podcasts',
  events: 'Events and Expos',
  influencers: 'Thought Leaders and Influencers',
  tweets: 'Top Tweets (X posts)'
};

/** About, Privacy and Terms page copy. */
export const PAGE_SLUGS = ['about', 'privacy', 'terms'];
export const PAGE_LIMITS = { title: [2, 80], intro: [0, 400], blocks: 120, blockText: 2000 };

/** The home page hero banner (equals CONTENT_LIMITS.hero in backend/src/pipeline/content.js). */
// Hero banner styles and the site pages its two buttons may open (not in Classic). Must equal HERO_STYLES and
// HERO_BUTTON_TARGETS in backend/src/contracts/models.js (test/cms.test.js checks).
export const HERO_STYLES = [
  {value: 'photo', title: 'Photo (the photo fills the banner, white text on top)'},
  {value: 'minimal', title: 'Minimal (light, with a wide photo under the text)'},
  {value: 'classic', title: 'Classic (teal, with the picture on the right)'},
]
export const HERO_BUTTON_TARGETS = {
  news: {page: 'News.dc.html', title: 'All News'},
  videos: {page: 'Videos.dc.html', title: 'Videos & Podcasts'},
  events: {page: 'Events.dc.html', title: 'Events and Expos'},
  careers: {page: 'Jobs.dc.html', title: 'Jobs'},
  partner: {page: 'PartnerWithUs.dc.html', title: 'Partner with us'},
  grants: {page: 'GrantsFunding.dc.html', title: 'Find Funding'},
}
export const HERO_LIMITS = { eyebrow: [2, 60], title: [8, 80], highlight: [0, 30], subtitle: [0, 240], imageAlt: [0, 140], buttonLabel: [2, 30], button2Label: [2, 30], imageMaxBytes: 1572864 };

/** Grants & Funding (equals CONTENT_LIMITS.grants and the FUNDING_* lists in the backend; test/cms.test.js checks). */
export const GRANTS_LIMITS = { typeTitle: [2, 40], typeDescription: [2, 80], maxProgrammes: 150, provider: [2, 70], organisation: [2, 90], description: [20, 200], types: [1, 3], amount: [2, 60], eligibility: [2, 120] };
// The twelve type tiles; each id has its own icon on the site, so the list is fixed.
export const FUNDING_TYPES = [
  {value: 'sme-grants', title: 'SME Grants'},
  {value: 'startup', title: 'Startup Funding'},
  {value: 'rd', title: 'Innovation & R&D'},
  {value: 'technology', title: 'Technology & AI'},
  {value: 'green', title: 'Green & Sustainability'},
  {value: 'manufacturing', title: 'Manufacturing & Industry'},
  {value: 'export', title: 'Export & Trade Finance'},
  {value: 'sme-loans', title: 'SME Loans'},
  {value: 'islamic', title: 'Islamic Finance'},
  {value: 'emirati', title: 'Emirati Founders'},
  {value: 'venture', title: 'Venture & Angel Investment'},
  {value: 'free-zone', title: 'Free Zone Support'},
];
export const FUNDING_KINDS = [
  {value: 'grant', title: 'Grant'},
  {value: 'loan', title: 'Loan'},
  {value: 'equity', title: 'Equity'},
  {value: 'trade', title: 'Trade finance'},
  {value: 'support', title: 'Support'},
];
// The directory's five main groups. A programme without one is grouped by what it offers (FUNDING_CATEGORY_BY_KIND).
export const FUNDING_CATEGORIES = [
  {value: 'government-grant', title: 'Government grants'},
  {value: 'startup-support', title: 'Startup support'},
  {value: 'sme-finance', title: 'SME financing'},
  {value: 'innovation', title: 'Innovation programmes'},
  {value: 'investment', title: 'Investment'},
];
export const FUNDING_CATEGORY_BY_KIND = {grant: 'government-grant', loan: 'sme-finance', trade: 'sme-finance', equity: 'investment', support: 'startup-support'};
export const FUNDING_PROVIDER_TYPES = [
  {value: 'government', title: 'Government'},
  {value: 'semi-government', title: 'Semi-government'},
  {value: 'free-zone', title: 'Free zone'},
  {value: 'development-bank', title: 'Development bank'},
  {value: 'bank', title: 'Bank'},
  {value: 'investor', title: 'Investor'},
  {value: 'university', title: 'University or research'},
];
export const FUNDING_STAGES = [
  {value: 'idea', title: 'Idea'},
  {value: 'startup', title: 'Startup'},
  {value: 'sme', title: 'SME'},
  {value: 'scale-up', title: 'Scale-up'},
];
export const FUNDING_PLACES = [
  {value: 'uae', title: 'UAE-wide'},
  {value: 'abu-dhabi', title: 'Abu Dhabi'},
  {value: 'dubai', title: 'Dubai'},
  {value: 'sharjah', title: 'Sharjah'},
  {value: 'ajman', title: 'Ajman'},
  {value: 'umm-al-quwain', title: 'Umm Al Quwain'},
  {value: 'ras-al-khaimah', title: 'Ras Al Khaimah'},
  {value: 'fujairah', title: 'Fujairah'},
  {value: 'northern', title: 'Northern Emirates'},
];

/** Reusable banners (equal to CONTENT_LIMITS.banners, BANNER_PLACEMENTS and BANNER_TARGETS in the backend). */
export const BANNER_LIMITS = { eyebrow: [2, 40], title: [8, 80], text: [0, 160], buttonLabel: [2, 30], imageAlt: [0, 140], credit: [2, 160], imageMaxBytes: 1572864 };
export const BANNER_PLACEMENTS = [
  {value: 'careers', title: 'Finance Careers banner (not shown on the site)'},
  {value: 'grants', title: 'Grants & Funding card (not shown on the site)'},
  {value: 'news', title: 'All News banner'},
  {value: 'jobs', title: 'Jobs banner'},
  {value: 'watch', title: 'Watch & Learn banner'},
];
/** The three page banners as they are built into the pages: what each starts with in the Studio. The button's words can
 *  change, not what it does. backend/test/homePage.test.js compares these with the pages. */
export const PAGE_BANNERS = {
  news: {title: 'Fund and business news for the Gulf', text: 'Real estate, funds, wealth, private capital, markets and business funding, all on one page.', buttonLabel: 'Browse by topic', photo: 'news-hero-1200x531.webp'},
  jobs: {title: 'Jobs and internships in Gulf finance', text: 'Open roles at the Gulf’s funds, managers and advisers.', buttonLabel: 'See open roles', photo: 'jobs-hero-1200x531.webp'},
  watch: {title: 'Watch and learn from Gulf private capital', text: 'Videos, podcasts, interviews and events.', buttonLabel: 'Watch the latest', photo: 'watch-hero-1200x531.webp'},
};
export const BANNER_TARGETS = {...HERO_BUTTON_TARGETS};

/** Home page "UAE Thought Leaders and Influencers" (equal to CONTENT_LIMITS.leaders in the backend). The first by order
 *  is the Top voice; seven show, the rest wait for View All. A photo needs the person's consent (photoConsent). */
export const LEADER_LIMITS = { maxItems: 15, shown: 7, name: [2, 60], role: [2, 80], initials: [1, 3], photoAlt: [0, 140] };

/** Home page Jobs & Internships (equal to CONTENT_LIMITS.hiring and HIRING_LEVELS in the backend): twelve jobs show under
 *  "Who's Hiring in Private Capital?" and six graduate roles and internships beside them; the Jobs page shows them all. */
export const HIRING_LEVELS = [
  {value: 'experienced', title: 'Job'},
  {value: 'graduate', title: 'Graduate role'},
  {value: 'internship', title: 'Internship'},
];
export const HIRING_LIMITS = { maxItems: 60, shown: 12, earlyShown: 6, role: [2, 80], city: [2, 40], employer: [2, 60], initials: [1, 3] };

/** Watch & Learn: the Videos & Podcasts library and its episode pages (equal to CONTENT_LIMITS.media and MEDIA_KINDS
 *  in the backend). Items link out to where they are hosted (YouTube, Spotify, Apple Podcasts); nothing is embedded. */
export const MEDIA_KINDS = [
  {value: 'video', title: 'Video'},
  {value: 'podcast', title: 'Podcast'},
  {value: 'interview', title: 'Interview'},
  {value: 'event', title: 'Event'},
];
export const MEDIA_LIMITS = { maxItems: 200, series: [2, 60], title: [8, 140], duration: [1, 20], label: [2, 60], summary: [0, 600], topics: 8, topic: [2, 120], thumbs: 7 };

/** Partner with us page copy (equal to CONTENT_LIMITS.partnerPage in the backend). The highlight must appear in the
 *  headline. The first subject is the one a package's "Get started" button chooses. */
export const PARTNER_PAGE_LIMITS = { headline: [8, 90], highlight: [0, 40], readers: [1, 12], reader: [2, 60], benefits: [1, 8], benefit: [2, 60], officeName: [2, 80], officeAddress: [2, 160], subjects: [1, 6], subject: [2, 60] };

/** GCC Fund Tracker (equal to CONTENT_LIMITS.fundTracker and the FUND_* lists in the backend). Amounts in millions. */
export const FUND_TRACKER_LIMITS = { maxItems: 100, name: [2, 70], manager: [2, 70], sourceName: [2, 60], amount: [1, 1000000], historyItems: 30 };
export const FUND_STRATEGIES = [
  {value: 'private-equity', title: 'Private equity'},
  {value: 'venture-capital', title: 'Venture capital'},
  {value: 'private-credit', title: 'Private credit'},
  {value: 'real-estate', title: 'Real estate'},
  {value: 'infrastructure', title: 'Infrastructure'},
  {value: 'secondaries', title: 'Secondaries'},
  {value: 'hedge-fund', title: 'Hedge fund'},
  {value: 'fund-of-funds', title: 'Fund of funds'},
  {value: 'other', title: 'Other'},
];
export const FUND_STATUSES = [
  {value: 'launched', title: 'Launched'},
  {value: 'raising', title: 'Raising'},
  {value: 'first-close', title: 'First close'},
  {value: 'interim-close', title: 'Interim close'},
  {value: 'final-close', title: 'Final close'},
  // Kept in Sanity with its history; the website leaves a withdrawn fund out.
  {value: 'withdrawn', title: 'Withdrawn'},
];
export const FUND_CURRENCIES = ['USD', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EUR', 'GBP'].map((value) => ({value, title: value}));
/** The fund's main GCC country: where the manager is based, the fund is domiciled or it mainly invests. */
export const FUND_COUNTRIES = [
  {value: 'AE', title: 'UAE'},
  {value: 'SA', title: 'Saudi Arabia'},
  {value: 'QA', title: 'Qatar'},
  {value: 'KW', title: 'Kuwait'},
  {value: 'BH', title: 'Bahrain'},
  {value: 'OM', title: 'Oman'},
];
/** Themes are tags on top of the strategy (a climate fund is usually infrastructure or private equity). */
export const FUND_THEMES = [{value: 'climate', title: 'Climate'}];

/**
 * Fund tracker queue (Sanity "fundCandidate", under private fundqueue.* ids): what Claude proposed from a news
 * story, for an approver to apply or dismiss. Equal to FUND_CANDIDATE_LIMITS in backend/src/funds/rules.js.
 * conflictTolerance: a target or raised figure more than 5% away from the tracker's is a conflict.
 */
export const FUND_CANDIDATE_STATUSES = [
  {value: 'pending_review', title: 'Pending review'},
  {value: 'applied', title: 'Applied'},
  {value: 'dismissed', title: 'Dismissed'},
];
export const FUND_CANDIDATE_RESULTS = [
  {value: 'new_fund', title: 'New fund'},
  {value: 'update', title: 'Update to a tracked fund'},
  {value: 'possible_match', title: 'Possible match: check which fund'},
];
export const FUND_EVIDENCE_FIELDS = ['name', 'manager', 'target', 'raised', 'status'];
export const FUND_CANDIDATE_LIMITS = { quote: [3, 280], note: [0, 300], headline: [1, 300], excerpt: [0, 280], reason: [0, 200], evidence: 10, conflictTolerance: 0.05 };

/** Home page layout (equal to CONTENT_LIMITS.homePage and HOME_SECTIONS in the backend). The sections in their built-in
 *  order, with the texts the page is built with; null: the section has no such line or link. count: how many items show
 *  when "How many to show" is empty (jobs: the jobs list); sections without one always show the same. */
export const HOME_SECTIONS = [
  {value: 'grants', title: 'Funding programmes', intro: 'Grants, loans, investment and trade finance for UAE businesses, from start-up to scale-up.', link: 'See all programmes', count: 6},
  {value: 'browse', title: 'Browse by type', intro: null, link: null},
  {value: 'top-news', title: 'Fund News', intro: null, link: 'All News'},
  {value: 'funds', title: 'Funds Update', intro: null, link: 'All funds', count: 6},
  {value: 'economy', title: 'Gulf economy', intro: null, link: null},
  {value: 'jobs', title: 'Jobs & Internships', intro: null, link: 'All jobs', count: 12},
  {value: 'watch', title: 'Top Videos', intro: null, link: 'All videos'},
  {value: 'events', title: 'Events', intro: null, link: 'All events', count: 6},
];
export const HOME_PAGE_LIMITS = { title: [2, 60], intro: [2, 160], linkText: [2, 40], counts: [3, 6, 9, 12] };

/** Site settings (equal to CONTENT_LIMITS.settings in the backend). */
export const SETTINGS_LIMITS = { footerTagline: [2, 60] };

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,60}$/;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const IMAGE_MAX_BYTES = 500 * 1024;

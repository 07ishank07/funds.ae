-- Funds.ae database schema, PostgreSQL 14+.
--
-- Today the same records live as JSON in backend/data/ (see src/repositories/).
-- This schema mirrors src/contracts/models.js exactly, so moving to PostgreSQL
-- is a straight copy plus a second repository implementation.
-- test/contract.test.js fails if a model field has no column here.
--
-- Naming rule: camelCase field in JSON  ->  snake_case column here
--   (articleId -> article_id, publishedAt -> published_at, ...).
-- Exceptions, where JSON holds one side of a relationship:
--   sources "kind"        -> which config file the source came from (news/jobs)
--   sponsor_items.slot    -> the group name in config/sponsors.json
--   sponsor_items.position-> the item's order within its group
--
-- Every query issued against this schema must be parameterised ($1, $2, ...);
-- never build SQL by concatenating request input.

CREATE TABLE IF NOT EXISTS sources (
    id                    TEXT NOT NULL,                        -- e.g. 'gulf-business'
    kind                  TEXT NOT NULL CHECK (kind IN ('news', 'jobs')),
    name                  TEXT NOT NULL,
    type                  TEXT NOT NULL CHECK (type IN ('rss', 'greenhouse', 'lever', 'ashby')),
    url                   TEXT CHECK (url IS NULL OR url ~* '^https://'),
    board                 TEXT,
    company               TEXT,
    homepage              TEXT,
    region                TEXT CHECK (region IN ('uae', 'global')),
    focus                 TEXT CHECK (focus IN ('private-markets', 'general-business')),
    priority              SMALLINT NOT NULL DEFAULT 5,
    allow_images          BOOLEAN NOT NULL DEFAULT TRUE,
    enabled               BOOLEAN NOT NULL DEFAULT TRUE,
    verified              BOOLEAN,
    require_uae_location  BOOLEAN NOT NULL DEFAULT TRUE,
    relevance_filter      BOOLEAN NOT NULL DEFAULT FALSE,
    title_pattern         TEXT,
    -- health / circuit breaker (feed-state.json)
    status                TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'ok', 'not-modified', 'error', 'not-found', 'paused')),
    etag                  TEXT,
    last_modified         TEXT,
    format                TEXT,
    consecutive_failures  INTEGER NOT NULL DEFAULT 0,
    last_error            TEXT,
    last_fetched_at       TIMESTAMPTZ,
    last_success_at       TIMESTAMPTZ,
    last_failure_at       TIMESTAMPTZ,
    paused_until          TIMESTAMPTZ,
    last_item_count       INTEGER,
    PRIMARY KEY (kind, id)
);

-- The news review queue (docs/NEWS-REVIEW-GUIDE.md). Today it is Sanity "newsArticle"
-- documents under queue.* ids (live) or data/demo/news-review.json (demo); one row per
-- story mirrors that document. Sanity's own fields: _id -> id, _type -> doc_type,
-- _rev -> rev, _createdAt -> created_at, _updatedAt -> updated_at. Nested Sanity
-- objects (references, slug, image, approval) are kept as JSONB.
CREATE TABLE IF NOT EXISTS news_review_items (
    id                    TEXT PRIMARY KEY CHECK (id ~ '^queue[.]a_[0-9a-f]{16}$'),
    doc_type              TEXT NOT NULL DEFAULT 'newsArticle',
    rev                   TEXT,
    article_id            TEXT NOT NULL UNIQUE,                 -- founding article
    story_id              TEXT NOT NULL,                        -- public id, 's_' + hash
    original_headline     TEXT NOT NULL,
    original_url          TEXT NOT NULL CHECK (original_url ~* '^https?://'),
    canonical_url         TEXT NOT NULL UNIQUE,
    guid                  TEXT,
    source                JSONB,                                -- weak reference to the newsSource document
    source_id             TEXT NOT NULL,
    source_name           TEXT NOT NULL,
    source_published_at   TIMESTAMPTZ NOT NULL,
    date_estimated        BOOLEAN NOT NULL DEFAULT FALSE,
    imported_at           TIMESTAMPTZ NOT NULL,
    last_seen_at          TIMESTAMPTZ NOT NULL,
    excerpt               TEXT CHECK (excerpt IS NULL OR char_length(excerpt) <= 280),
    source_image_url      TEXT CHECK (source_image_url IS NULL OR source_image_url ~* '^https://'),
    topic                 TEXT,
    topics                TEXT[] NOT NULL DEFAULT '{}',
    category              TEXT NOT NULL CHECK (category IN ('uae', 'world')),
    uae_score             INTEGER NOT NULL DEFAULT 0,
    relevance_score       INTEGER NOT NULL DEFAULT 0,
    is_press_release      BOOLEAN NOT NULL DEFAULT FALSE,
    classification        JSONB,
    priority              SMALLINT NOT NULL DEFAULT 0,
    dedupe_key            TEXT,
    other_sources         JSONB NOT NULL DEFAULT '[]',
    headline              TEXT NOT NULL,                        -- editor-owned from here
    slug                  JSONB,
    summary               TEXT CHECK (summary IS NULL OR char_length(summary) <= 280),
    summary_source        TEXT CHECK (summary_source IS NULL OR summary_source IN ('excerpt', 'editor', 'ai')),
    capital_types         JSONB NOT NULL DEFAULT '[]',
    asset_classes         JSONB NOT NULL DEFAULT '[]',
    geography             TEXT[] NOT NULL DEFAULT '{}',
    transaction_type      TEXT,
    featured              BOOLEAN NOT NULL DEFAULT FALSE,
    pillar                TEXT CHECK (pillar IS NULL OR pillar IN ('real-estate', 'funds', 'private-capital', 'business-funding', 'wealth', 'markets')),
    image                 JSONB,
    duplicate_of          JSONB,
    seo                   JSONB,
    editor_notes          TEXT,
    status                TEXT NOT NULL CHECK (status IN ('pending_review', 'approved', 'rejected', 'published', 'archived')),
    approval              JSONB,                                -- workflow fields from here: set only by the Studio's actions
    published_at          TIMESTAMPTZ,
    published_by_id       TEXT,
    first_published_at    TIMESTAMPTZ,
    scheduled_at          TIMESTAMPTZ,
    rejection_reason      TEXT,
    status_changed_at     TIMESTAMPTZ,
    status_changed_by_id  TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS news_review_status ON news_review_items (status, published_at DESC);
CREATE INDEX IF NOT EXISTS news_review_story ON news_review_items (story_id);

CREATE TABLE IF NOT EXISTS jobs (
    job_id           TEXT PRIMARY KEY,                          -- 'j_' + hash(canonical url)
    employer_id      TEXT NOT NULL,                             -- 'emp_' + hash(normalised company)
    source_id        TEXT NOT NULL,
    source_name      TEXT NOT NULL,
    external_id      TEXT,
    title            TEXT NOT NULL,
    company          TEXT NOT NULL,
    location         TEXT NOT NULL DEFAULT '',
    url              TEXT NOT NULL CHECK (url ~* '^https?://'),
    canonical_url    TEXT,
    department       TEXT NOT NULL DEFAULT '',
    employment_type  TEXT CHECK (employment_type IN ('Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary')),
    featured         BOOLEAN NOT NULL DEFAULT FALSE,
    status           TEXT NOT NULL CHECK (status IN ('open', 'closed', 'expired')),
    posted_at        TIMESTAMPTZ NOT NULL,
    expires_at       TIMESTAMPTZ,
    first_seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at        TIMESTAMPTZ,
    -- Jobs posted through the Careers section of Sanity (never the filer's contact details):
    slug             TEXT CHECK (slug IS NULL OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    company_url      TEXT CHECK (company_url IS NULL OR company_url ~* '^https://'),
    work_mode        TEXT,
    seniority        TEXT,
    regulator        TEXT,
    salary           JSONB,                                     -- {from, to, currency, period}
    visa             TEXT,
    description      TEXT CHECK (description IS NULL OR char_length(description) <= 5000),
    requirements     JSONB,                                     -- [text]
    logo_url         TEXT CHECK (logo_url IS NULL OR logo_url ~* '^https://'),
    employer_key     TEXT
);
CREATE INDEX IF NOT EXISTS jobs_open ON jobs (status, featured DESC, posted_at DESC);
CREATE INDEX IF NOT EXISTS jobs_employer ON jobs (employer_id) WHERE status = 'open';

-- Editor-maintained (config/events.json). Status (upcoming/past) is computed
-- from the dates at read time, never stored.
CREATE TABLE IF NOT EXISTS events (
    id          TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 90),
    event_type  TEXT NOT NULL CHECK (char_length(event_type) BETWEEN 2 AND 40),
    start_date  DATE NOT NULL,
    end_date    DATE,
    city        TEXT NOT NULL CHECK (char_length(city) BETWEEN 2 AND 60),
    venue       TEXT,
    url         TEXT CHECK (url IS NULL OR url ~* '^https://'),
    organiser   TEXT,
    featured    BOOLEAN NOT NULL DEFAULT FALSE,
    pillar      TEXT CHECK (pillar IS NULL OR pillar IN ('real-estate', 'funds', 'private-capital', 'business-funding', 'wealth', 'markets')),
    CONSTRAINT events_dates CHECK (end_date IS NULL OR end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS events_start ON events (start_date);

-- Editor-maintained in the Sanity Studio (written to config/sponsors.json by cms:pull).
CREATE TABLE IF NOT EXISTS sponsor_items (
    slot        TEXT NOT NULL CHECK (slot IN ('founding', 'platinum', 'gold', 'sponsoredPosts', 'sponsoredMedia', 'professionalServices', 'eliteExclusive', 'careerResources', 'pillarPartners',
                    'grantsSponsor', 'fundingTopicSponsors', 'fundingListings', 'fundingAdvisers', 'fundsUpdateSponsor', 'watchBanner', 'eventsBanner')),
    id          TEXT NOT NULL CHECK (id ~ '^[a-z0-9][a-z0-9-]{0,60}$'),
    position    INTEGER NOT NULL DEFAULT 0,
    enabled     BOOLEAN NOT NULL DEFAULT TRUE,
    title       TEXT,
    blurb       TEXT,
    label       TEXT,
    logo_text   TEXT,
    website     TEXT,                                           -- display text only, never a link
    url         TEXT CHECK (url IS NULL OR url ~* '^https://'),
    image       TEXT CHECK (image IS NULL OR image ~* '^(https://|assets/sponsors/)'),
    color_from  TEXT CHECK (color_from IS NULL OR color_from ~* '^#[0-9a-f]{6}$'),
    color_to    TEXT CHECK (color_to IS NULL OR color_to ~* '^#[0-9a-f]{6}$'),
    resource_type TEXT CHECK (resource_type IS NULL OR resource_type IN ('Article', 'Guide', 'Career tip', 'External link')),  -- careerResources only
    pillar      TEXT CHECK (pillar IS NULL OR pillar IN ('real-estate', 'funds', 'private-capital', 'business-funding', 'wealth', 'markets')),  -- sponsoredPosts, sponsoredMedia, pillarPartners
    topic       TEXT CHECK (topic IS NULL OR topic IN ('sme-grants', 'startup', 'rd', 'technology', 'green', 'manufacturing', 'export', 'sme-loans', 'islamic', 'emirati', 'venture', 'free-zone')),  -- fundingTopicSponsors, fundingListings
    end_date    DATE,                                           -- last day (UAE); the website hides it after
    PRIMARY KEY (slot, id)
);

-- Editorial content managed in Sanity (studio/), pulled into config/content.json by `npm run cms:pull`.
-- Home "Top Tweets": an editor-written line and a link to the post, never the post's text.
CREATE TABLE IF NOT EXISTS social_highlights (
    id            TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    position      INTEGER NOT NULL DEFAULT 0,
    enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    account_name  TEXT NOT NULL CHECK (char_length(account_name) BETWEEN 2 AND 40),
    handle        TEXT NOT NULL CHECK (handle ~ '^[A-Za-z0-9_]{2,16}$'),
    text          TEXT NOT NULL CHECK (char_length(text) BETWEEN 10 AND 140),
    url           TEXT NOT NULL CHECK (url ~* '^https://(www\.)?(x|twitter)\.com/'),
    initials      TEXT NOT NULL CHECK (initials ~ '^[A-Z0-9]{1,3}$'),
    color         TEXT CHECK (color IS NULL OR color ~* '^#[0-9a-f]{6}$')
);

-- Advertise page package cards. id is the tier the enquiry form sends.
CREATE TABLE IF NOT EXISTS advertise_tiers (
    id          TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    position    INTEGER NOT NULL DEFAULT 0,
    enabled     BOOLEAN NOT NULL DEFAULT TRUE,
    name        TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 40),
    badge       TEXT CHECK (badge IS NULL OR char_length(badge) BETWEEN 2 AND 20),
    price       TEXT NOT NULL CHECK (char_length(price) BETWEEN 2 AND 30),
    price_note  TEXT CHECK (price_note IS NULL OR char_length(price_note) BETWEEN 2 AND 40),
    show_price  BOOLEAN NOT NULL DEFAULT TRUE,
    duration    TEXT CHECK (duration IS NULL OR char_length(duration) BETWEEN 2 AND 40),
    -- [{ placement, enabled, detail }], placement one of ADVERTISE_PLACEMENTS in models.js
    placements  JSONB NOT NULL DEFAULT '[]'::jsonb,
    features    TEXT[] NOT NULL CHECK (cardinality(features) <= 8),
    cta_label   TEXT CHECK (cta_label IS NULL OR char_length(cta_label) BETWEEN 2 AND 30),
    cta_url     TEXT CHECK (cta_url IS NULL OR cta_url LIKE 'https://%'),
    featured    BOOLEAN NOT NULL DEFAULT FALSE
);

-- About, Privacy and Terms body copy: a safe subset of Portable Text (see PageBlock in models.js).
CREATE TABLE IF NOT EXISTS pages (
    slug        TEXT PRIMARY KEY CHECK (slug IN ('about', 'privacy', 'terms')),
    title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
    intro       TEXT CHECK (intro IS NULL OR char_length(intro) <= 400),
    updated_at  DATE,
    blocks      JSONB NOT NULL
);

-- The home page hero banner (Sanity singleton "homeHero"); at most one row.
CREATE TABLE IF NOT EXISTS home_hero (
    id          BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    eyebrow     TEXT NOT NULL CHECK (char_length(eyebrow) BETWEEN 2 AND 60),
    title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 8 AND 80),
    highlight   TEXT CHECK (highlight IS NULL OR char_length(highlight) <= 30),
    subtitle    TEXT CHECK (subtitle IS NULL OR char_length(subtitle) <= 240),
    image       TEXT CHECK (image IS NULL OR image ~* '^https://'),
    image_alt   TEXT CHECK (image_alt IS NULL OR char_length(image_alt) <= 140),
    style       TEXT CHECK (style IS NULL OR style IN ('photo', 'minimal', 'classic')),
    button_label TEXT CHECK (button_label IS NULL OR char_length(button_label) BETWEEN 2 AND 30),
    button_target TEXT CHECK (button_target IS NULL OR button_target IN ('news', 'videos', 'events', 'careers', 'partner')),
    button2_label TEXT CHECK (button2_label IS NULL OR char_length(button2_label) BETWEEN 2 AND 30),
    button2_target TEXT CHECK (button2_target IS NULL OR button2_target IN ('news', 'videos', 'events', 'careers', 'partner')),
    CHECK ((button_label IS NULL) = (button_target IS NULL)),
    CHECK ((button2_label IS NULL) = (button2_target IS NULL))
);

-- Gulf Economy box on the home page: IMF World Economic Outlook figures (percent), one row per country,
-- replaced by each run (src/pipeline/economy.js). Published as api/v1/economy.json with the IMF credit.
-- Grants & Funding (edited in Sanity: fundingType, fundingProgramme). Public content only, no personal data.
CREATE TABLE IF NOT EXISTS funding_types (
    id          TEXT PRIMARY KEY CHECK (id IN ('sme-grants', 'startup', 'rd', 'technology', 'green', 'manufacturing', 'export', 'sme-loans', 'islamic', 'emirati', 'venture', 'free-zone')),
    title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 40),
    description TEXT NOT NULL CHECK (char_length(description) BETWEEN 2 AND 80),
    position    INTEGER NOT NULL DEFAULT 10,
    enabled     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS funding_programmes (
    id          TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    provider    TEXT NOT NULL CHECK (char_length(provider) BETWEEN 2 AND 70),
    organisation TEXT CHECK (organisation IS NULL OR char_length(organisation) BETWEEN 2 AND 90),
    category    TEXT CHECK (category IS NULL OR category IN ('government-grant', 'startup-support', 'sme-finance', 'innovation', 'investment')),
    kind        TEXT NOT NULL CHECK (kind IN ('grant', 'loan', 'equity', 'trade', 'support')),
    place       TEXT NOT NULL CHECK (place IN ('uae', 'abu-dhabi', 'dubai', 'sharjah', 'ajman', 'umm-al-quwain', 'ras-al-khaimah', 'fujairah', 'northern')),
    provider_type TEXT CHECK (provider_type IS NULL OR provider_type IN ('government', 'semi-government', 'free-zone', 'development-bank', 'bank', 'investor', 'university')),
    stages      TEXT[] NOT NULL DEFAULT '{}',
    nationals_only BOOLEAN NOT NULL DEFAULT FALSE,
    types       TEXT[] NOT NULL CHECK (cardinality(types) BETWEEN 1 AND 3),
    description TEXT NOT NULL CHECK (char_length(description) BETWEEN 20 AND 200),
    url         TEXT CHECK (url IS NULL OR url ~ '^https://'),
    amount      TEXT CHECK (amount IS NULL OR char_length(amount) BETWEEN 2 AND 60),
    eligibility TEXT CHECK (eligibility IS NULL OR char_length(eligibility) BETWEEN 2 AND 120),
    deadline    DATE,
    rolling     BOOLEAN NOT NULL DEFAULT FALSE,
    last_checked DATE,
    featured    BOOLEAN NOT NULL DEFAULT FALSE,
    position    INTEGER NOT NULL DEFAULT 10,
    enabled     BOOLEAN NOT NULL DEFAULT TRUE
);

-- GCC Fund Tracker (edited in Sanity: trackedFund). Public facts from public announcements; amounts in millions.
CREATE TABLE IF NOT EXISTS tracked_funds (
    id           TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 70),
    manager      TEXT NOT NULL CHECK (char_length(manager) BETWEEN 2 AND 70),
    strategy     TEXT NOT NULL CHECK (strategy IN ('private-equity', 'venture-capital', 'private-credit', 'real-estate', 'infrastructure', 'secondaries', 'hedge-fund', 'fund-of-funds', 'other')),
    currency     TEXT NOT NULL CHECK (currency IN ('USD', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EUR', 'GBP')),
    target       INTEGER NOT NULL CHECK (target BETWEEN 1 AND 1000000),
    raised       INTEGER CHECK (raised IS NULL OR raised BETWEEN 0 AND 1000000),
    status       TEXT NOT NULL CHECK (status IN ('launched', 'raising', 'first-close', 'interim-close', 'final-close', 'withdrawn')),
    announced_at DATE NOT NULL,
    source_name  TEXT NOT NULL CHECK (char_length(source_name) BETWEEN 2 AND 60),
    source_url   TEXT NOT NULL CHECK (source_url ~ '^https://'),
    country      TEXT CHECK (country IS NULL OR country IN ('AE', 'SA', 'QA', 'KW', 'BH', 'OM')),
    themes       TEXT[] NOT NULL DEFAULT '{}',
    -- Fundraising milestones, oldest first: [{date, status, target, raised, sourceName, sourceUrl}].
    history      JSONB NOT NULL DEFAULT '[]'::jsonb,
    enabled      BOOLEAN NOT NULL DEFAULT TRUE
);

-- Reusable banners (edited in Sanity: banner). One per placement; public content, a photo carries its credit.
CREATE TABLE IF NOT EXISTS site_banners (
    placement     TEXT PRIMARY KEY CHECK (placement IN ('careers', 'grants', 'news', 'jobs', 'watch')),
    eyebrow       TEXT CHECK (eyebrow IS NULL OR char_length(eyebrow) BETWEEN 2 AND 40),
    title         TEXT NOT NULL CHECK (char_length(title) BETWEEN 8 AND 80),
    title_ar      TEXT CHECK (title_ar IS NULL OR char_length(title_ar) BETWEEN 8 AND 80),
    text          TEXT CHECK (text IS NULL OR char_length(text) <= 160),
    text_ar       TEXT CHECK (text_ar IS NULL OR char_length(text_ar) <= 160),
    button_label  TEXT CHECK (button_label IS NULL OR char_length(button_label) BETWEEN 2 AND 30),
    button_label_ar TEXT CHECK (button_label_ar IS NULL OR char_length(button_label_ar) BETWEEN 2 AND 30),
    button_target TEXT CHECK (button_target IS NULL OR button_target IN ('news', 'videos', 'events', 'careers', 'partner', 'grants')),
    image         TEXT CHECK (image IS NULL OR image ~ '^https://'),
    image_alt     TEXT CHECK (image_alt IS NULL OR char_length(image_alt) <= 140),
    credit        TEXT CHECK (credit IS NULL OR char_length(credit) BETWEEN 2 AND 160),
    start_date    DATE,
    end_date      DATE CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    -- the page banners (news, jobs, watch) keep their own button and have no small label
    CHECK (placement IN ('news', 'jobs', 'watch') OR (eyebrow IS NOT NULL AND (button_label IS NULL) = (button_target IS NULL))),
    CHECK (image IS NULL OR credit IS NOT NULL)
);

-- Home page layout (edited in Sanity: homePage). One row; public, no personal data. sections: a JSON array in the order
-- to show them ({ id, show, title, titleAr, intro, introAr, linkText, linkTextAr, count }).
CREATE TABLE IF NOT EXISTS home_page (
    id                BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    top_news_title    TEXT NOT NULL CHECK (char_length(top_news_title) BETWEEN 2 AND 60),
    top_news_title_ar TEXT CHECK (top_news_title_ar IS NULL OR char_length(top_news_title_ar) BETWEEN 2 AND 60),
    sections          JSONB NOT NULL CHECK (jsonb_typeof(sections) = 'array')
);

-- Site settings (edited in Sanity: siteSettings, and homePage for the pinned story). One row; public, no personal data.
CREATE TABLE IF NOT EXISTS site_settings (
    id               BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    top_uae_story_id TEXT CHECK (top_uae_story_id IS NULL OR top_uae_story_id ~ '^[A-Za-z0-9_-]{4,80}$'),
    footer_tagline   TEXT CHECK (footer_tagline IS NULL OR char_length(footer_tagline) BETWEEN 2 AND 60)
);

-- Thought Leaders (edited in Sanity: thoughtLeader). Public; people who agreed to be listed, a photo only with consent.
CREATE TABLE IF NOT EXISTS thought_leaders (
    id        TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    name      TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
    role      TEXT NOT NULL CHECK (char_length(role) BETWEEN 2 AND 80),
    initials  TEXT CHECK (initials IS NULL OR initials ~ '^[A-Z0-9]{1,3}$'),
    color     TEXT CHECK (color IS NULL OR color ~ '^#[0-9A-F]{6}$'),
    url       TEXT CHECK (url IS NULL OR url ~ '^https://'),
    photo     TEXT CHECK (photo IS NULL OR photo ~ '^https://'),
    photo_alt TEXT CHECK (photo_alt IS NULL OR char_length(photo_alt) <= 140),
    sponsored BOOLEAN NOT NULL DEFAULT FALSE,
    position  INTEGER NOT NULL DEFAULT 10,
    enabled   BOOLEAN NOT NULL DEFAULT TRUE
);

-- Who's Hiring (edited in Sanity: hiringRole). Public; firms' open roles, each linking to the employer's own page.
CREATE TABLE IF NOT EXISTS hiring_roles (
    id        TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    role      TEXT NOT NULL CHECK (char_length(role) BETWEEN 2 AND 80),
    level     TEXT NOT NULL DEFAULT 'experienced' CHECK (level IN ('experienced', 'graduate', 'internship')),
    city      TEXT NOT NULL CHECK (char_length(city) BETWEEN 2 AND 40),
    employer  TEXT NOT NULL CHECK (char_length(employer) BETWEEN 2 AND 60),
    url       TEXT NOT NULL CHECK (url ~ '^https://'),
    initials  TEXT CHECK (initials IS NULL OR initials ~ '^[A-Z0-9]{1,3}$'),
    color     TEXT CHECK (color IS NULL OR color ~ '^#[0-9A-F]{6}$'),
    end_date  DATE,
    position  INTEGER NOT NULL DEFAULT 10,
    enabled   BOOLEAN NOT NULL DEFAULT TRUE
);

-- Videos & Podcasts (edited in Sanity: mediaItem). Public; each item links out to where it is hosted.
CREATE TABLE IF NOT EXISTS media_items (
    id        TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    kind      TEXT NOT NULL CHECK (kind IN ('video', 'podcast', 'interview', 'event')),
    series    TEXT NOT NULL CHECK (char_length(series) BETWEEN 2 AND 60),
    title     TEXT NOT NULL CHECK (char_length(title) BETWEEN 8 AND 140),
    date      DATE NOT NULL,
    duration  TEXT NOT NULL CHECK (char_length(duration) BETWEEN 1 AND 20),
    label     TEXT CHECK (label IS NULL OR char_length(label) BETWEEN 2 AND 60),
    summary   TEXT CHECK (summary IS NULL OR char_length(summary) <= 600),
    topics    TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(topics) <= 8),
    url       TEXT CHECK (url IS NULL OR url ~ '^https://'),
    sponsored BOOLEAN NOT NULL DEFAULT FALSE,
    pillar    TEXT,
    image     TEXT CHECK (image IS NULL OR image ~ '^https://'),
    thumb     SMALLINT NOT NULL DEFAULT 1 CHECK (thumb BETWEEN 1 AND 7),
    enabled   BOOLEAN NOT NULL DEFAULT TRUE
);

-- Partner with us page copy (edited in Sanity: singleton partnerPage). Public; a role mailbox, never a person's address.
CREATE TABLE IF NOT EXISTS partner_page (
    id              BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    headline        TEXT NOT NULL CHECK (char_length(headline) BETWEEN 8 AND 90),
    highlight       TEXT CHECK (highlight IS NULL OR char_length(highlight) <= 40),
    readers         TEXT[] NOT NULL CHECK (cardinality(readers) BETWEEN 1 AND 12),
    benefits        TEXT[] NOT NULL CHECK (cardinality(benefits) BETWEEN 1 AND 8),
    enquiries_email TEXT NOT NULL,
    office_name     TEXT NOT NULL CHECK (char_length(office_name) BETWEEN 2 AND 80),
    office_address  TEXT NOT NULL CHECK (char_length(office_address) BETWEEN 2 AND 160),
    subjects        TEXT[] NOT NULL CHECK (cardinality(subjects) BETWEEN 1 AND 6)
);

CREATE TABLE IF NOT EXISTS economy_figures (
    id          TEXT PRIMARY KEY CHECK (id ~ '^[A-Z]{3}$'),      -- IMF country code, e.g. ARE
    country     TEXT NOT NULL CHECK (char_length(country) BETWEEN 2 AND 40),
    code        TEXT NOT NULL CHECK (code ~ '^[A-Z]{2}$'),       -- badge, e.g. AE
    gdp_growth  NUMERIC(5,1) NOT NULL CHECK (gdp_growth BETWEEN -60 AND 60),
    inflation   NUMERIC(6,1) NOT NULL CHECK (inflation BETWEEN -30 AND 1000),
    year        SMALLINT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
    dataset     TEXT NOT NULL,                                   -- e.g. World Economic Outlook (October 2026)
    fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Website form submissions. Personal data: never published, never logged,
-- deleted after settings.submissions.retentionDays (npm run submissions:prune).
CREATE TABLE IF NOT EXISTS submissions (
    id          TEXT PRIMARY KEY CHECK (id ~ '^sub_[a-f0-9]{20}$'),
    kind        TEXT NOT NULL CHECK (kind IN ('contact', 'newsletter', 'advertise', 'event', 'job')),
    status      TEXT NOT NULL CHECK (status IN ('new', 'pending-review', 'approved', 'rejected', 'spam')),
    payload     JSONB NOT NULL,                                 -- validated plain-text fields
    email       TEXT CHECK (email IS NULL OR char_length(email) <= 254),
    ip_hash     TEXT NOT NULL,                                  -- HMAC of the client IP, never the IP itself
    user_agent  TEXT NOT NULL DEFAULT '' CHECK (char_length(user_agent) <= 200),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS submissions_kind_date ON submissions (kind, created_at DESC);
-- One newsletter sign-up per address (the API answers repeat sign-ups with 202 and stores nothing).
CREATE UNIQUE INDEX IF NOT EXISTS submissions_newsletter_email ON submissions (lower(email)) WHERE kind = 'newsletter';

CREATE TABLE IF NOT EXISTS ingestion_runs (
    id           BIGSERIAL PRIMARY KEY,
    command      TEXT NOT NULL,
    mode         TEXT NOT NULL CHECK (mode IN ('demo', 'live')),
    status       TEXT NOT NULL,                                 -- ok | partial | all-sources-failed | invalid-content | crashed
    started_at   TIMESTAMPTZ NOT NULL,
    finished_at  TIMESTAMPTZ,
    duration_ms  INTEGER,
    steps        JSONB NOT NULL DEFAULT '{}',
    warnings     JSONB NOT NULL DEFAULT '[]',
    errors       JSONB NOT NULL DEFAULT '[]',
    error        TEXT
);

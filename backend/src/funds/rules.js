// The Fund tracker queue's fixed values, shared with the Sanity Studio (studio/schemaTypes/rules.js:
// FUND_CANDIDATE_*). test/fundTracker.test.js checks that both copies agree.

export const FUND_CANDIDATE_TYPE = 'fundCandidate';
export const FUND_QUEUE_PATH = 'fundqueue';
export const FUND_CANDIDATE_ID = /^fundqueue\.f_[0-9a-f]{16}$/;
export const isFundCandidateId = (id) => typeof id === 'string' && FUND_CANDIDATE_ID.test(id);

export const FUND_CANDIDATE_STATUSES = ['pending_review', 'applied', 'dismissed'];
export const FUND_CANDIDATE_RESULTS = ['new_fund', 'update', 'possible_match'];
export const FUND_EVIDENCE_FIELDS = ['name', 'manager', 'target', 'raised', 'status'];
export const FUND_CANDIDATE_LIMITS = { quote: [3, 280], note: [0, 300], headline: [1, 300], excerpt: [0, 280], reason: [0, 200], evidence: 10, conflictTolerance: 0.05 };

/** Decided proposals are deleted this many days after the decision (pending ones after news.review.pendingTtlDays). */
export const FUND_DECIDED_TTL_DAYS = 90;

/** Story transaction types that may report a fund's fundraising (src/news/rules.js NEWS_TRANSACTION_TYPES). */
export const FUND_TRANSACTION_TYPES = ['capital-raising', 'fund-launch', 'fund-close'];

/** Fields the importer may write on a new proposal; everything else belongs to editors and the Studio actions. */
export const FUND_CANDIDATE_CREATE_FIELDS = ['_id', '_type', 'status', 'result', 'matchedFund', 'fund', 'evidence', 'conflicts', 'note', 'story', 'extractedAt', 'model', 'checked'];

/** settings.json news.fundExtract defaults (src/ai/fundExtract.js): off until switched on, with ANTHROPIC_API_KEY set. */
export const FUND_AI_DEFAULTS = { enabled: false, model: 'claude-opus-5-5', effort: 'low', maxPerRun: 20 };

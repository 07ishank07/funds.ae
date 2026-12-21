// From a news story to a Fund tracker proposal, all deterministic: which stories are worth asking Claude about, the
// checks on Claude's answer (every figure must quote the story), matching against the tracked funds, conflicts, and
// the proposal document the importer creates (pending_review, private fundqueue.* id). Claude only reads; this code
// decides what is kept, and an approver decides what reaches the tracker (studio/schemaTypes/fundWorkflow.js).

import { FUND_COUNTRIES, FUND_CURRENCIES, FUND_STATUSES, FUND_STRATEGIES, FUND_THEMES } from '../contracts/models.js';
import { CONTENT_LIMITS } from '../pipeline/content.js';
import { PUBLISHABLE_LICENSE_STATUSES } from '../news/rules.js';
import { fnv1a64 } from '../news/workflow.js';
import { FUND_CANDIDATE_LIMITS, FUND_CANDIDATE_TYPE, FUND_EVIDENCE_FIELDS, FUND_QUEUE_PATH, FUND_TRANSACTION_TYPES } from './rules.js';

const L = CONTENT_LIMITS.fundTracker;
const ORDER = ['launched', 'raising', 'first-close', 'interim-close', 'final-close'];
const text = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

// A headline that says a fund launched, raised, closed or set a target (the rule-based classifier may have missed it).
const FUND_WORD = /\bfunds?\b/i;
const FUND_EVENT = /\b(launch(es|ed|ing)?|rais(e|es|ed|ing)|clos(e|es|ed|ing)|target(s|ed|ing)?|hard cap|fundrais\w*|commitments?)\b/i;

/** Whether a new story is worth asking Claude about: a cleared source, and a fund event by its type or headline. */
export function isFundStory(doc, licenseStatus) {
  if (!PUBLISHABLE_LICENSE_STATUSES.includes(licenseStatus)) return false;
  if (FUND_TRANSACTION_TYPES.includes(doc?.transactionType)) return true;
  const headline = text(doc?.originalHeadline || doc?.headline);
  return FUND_WORD.test(headline) && FUND_EVENT.test(headline);
}

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
const ORDINAL = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const LEGAL = new Set(['ltd', 'limited', 'lp', 'llp', 'llc', 'plc', 'scsp', 'sca', 'sicav', 'raif', 'inc', 'co', 'the', 'and']);

/** The words of a name, for matching: "Falcon Ridge Credit Fund II, L.P." and "Second Falcon Ridge Credit Fund" agree. */
export function nameTokens(name) {
  return text(name).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
    .replace(/\b([a-z])\.(?=[a-z]\.)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
    .map((w) => (ROMAN[w] ? String(ROMAN[w]) : ORDINAL[w] ? String(ORDINAL[w]) : /^(\d+)(st|nd|rd|th)$/.test(w) ? w.replace(/\D+$/, '') : w))
    .filter((w) => !LEGAL.has(w));
}
export const normaliseFundName = (name) => [...new Set(nameTokens(name))].sort().join(' ');

const overlap = (a, b) => {
  const x = new Set(nameTokens(a));
  const y = new Set(nameTokens(b));
  if (!x.size || !y.size) return 0;
  return [...x].filter((w) => y.has(w)).length / new Set([...x, ...y]).size;
};

/**
 * The tracked fund a proposal is about. exact: same manager and the same name once normalised. near: the same
 * manager and a similar name, or the same name under another manager. Never more than a suggestion for the editor.
 * @param {{name:string, manager:string}} proposed
 * @param {{_id:string, name:string, manager:string}[]} funds  published tracked funds
 * @returns {{exact:object|null, near:object|null}}
 */
export function matchFund(proposed, funds = []) {
  const name = normaliseFundName(proposed?.name);
  const manager = normaliseFundName(proposed?.manager);
  if (!name) return { exact: null, near: null };
  const exact = funds.filter((f) => normaliseFundName(f.name) === name && normaliseFundName(f.manager) === manager);
  if (exact.length === 1) return { exact: exact[0], near: null };
  if (exact.length > 1) return { exact: null, near: exact[0] };
  const scored = funds
    .map((f) => ({ f, sameManager: normaliseFundName(f.manager) === manager, sameName: normaliseFundName(f.name) === name, score: overlap(f.name, proposed.name) }))
    .filter((m) => m.sameName || (m.sameManager && m.score >= 0.6))
    .sort((a, b) => b.score - a.score);
  return { exact: null, near: scored[0]?.f || null };
}

/** Same rule as fundConflicts() in studio/schemaTypes/fundWorkflow.js (test/fundTracker.test.js proves it). */
export function fundConflicts(proposed = {}, tracked = null) {
  if (!tracked) return [];
  const out = [];
  const has = (value) => value !== undefined && value !== null && value !== '';
  const apart = (a, b) => Math.abs(a - b) / Math.max(a, b) > FUND_CANDIDATE_LIMITS.conflictTolerance;
  if (has(proposed.currency) && has(tracked.currency) && proposed.currency !== tracked.currency) {
    out.push({ field: 'currency', tracker: String(tracked.currency), thisItem: String(proposed.currency) });
  }
  for (const field of ['target', 'raised']) {
    const a = proposed[field];
    const b = tracked[field];
    if (typeof a === 'number' && typeof b === 'number' && a > 0 && b > 0 && apart(a, b)) out.push({ field, tracker: String(b), thisItem: String(a) });
  }
  const was = ORDER.indexOf(tracked.status);
  const now = ORDER.indexOf(proposed.status);
  if (was !== -1 && now !== -1 && now < was) out.push({ field: 'status', tracker: String(tracked.status), thisItem: String(proposed.status) });
  return out;
}

/** For the quote check: lower case, straight quotes, one space, no spaces around dashes. */
const comparable = (value) => text(value).toLowerCase().replace(/[\u2018\u2019\u201b]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/[\u2013\u2014]/g, '-').replace(/\s*-\s*/g, '-');

/**
 * Claude's answer, checked against the story and the allowed values. Evidence quotes must be words of the headline or
 * excerpt; a target, raised figure or status without one is cleared. Returns null for anything that is not a fund event.
 * @param raw   the parsed JSON answer (src/ai/fundExtract.js schema)
 * @param story {headline, excerpt}
 */
export function cleanExtraction(raw, story) {
  if (!raw || typeof raw !== 'object' || !['new_fund', 'update', 'possible_match'].includes(raw.result)) return null;
  const f = raw.fund && typeof raw.fund === 'object' ? raw.fund : {};
  const source = comparable(`${story.headline || ''} ${story.excerpt || ''}`);
  const [qMin, qMax] = FUND_CANDIDATE_LIMITS.quote;
  const evidence = [];
  for (const e of Array.isArray(raw.evidence) ? raw.evidence : []) {
    const quote = text(e?.quote);
    if (!FUND_EVIDENCE_FIELDS.includes(e?.field) || quote.length < qMin || quote.length > qMax) continue;
    if (!source.includes(comparable(quote))) continue;
    if (evidence.some((x) => x.field === e.field)) continue;
    evidence.push({ field: e.field, quote });
    if (evidence.length >= FUND_CANDIDATE_LIMITS.evidence) break;
  }
  const quoted = new Set(evidence.map((e) => e.field));
  const amount = (value, field) => (Number.isInteger(value) && value >= L.amount[0] && value <= L.amount[1] && quoted.has(field) ? value : null);
  const within = (value, [min, max]) => { const t = text(value); return t.length >= min && t.length <= max ? t : null; };
  const fund = {
    name: within(f.name, L.name),
    manager: within(f.manager, L.manager),
    country: FUND_COUNTRIES.includes(f.country) ? f.country : null,
    strategy: FUND_STRATEGIES.includes(f.strategy) ? f.strategy : null,
    themes: [...new Set((Array.isArray(f.themes) ? f.themes : []).filter((t) => FUND_THEMES.includes(t)))],
    currency: FUND_CURRENCIES.includes(f.currency) ? f.currency : null,
    target: amount(f.target, 'target'),
    raised: amount(f.raised, 'raised'),
    status: FUND_STATUSES.includes(f.status) && quoted.has('status') ? f.status : null,
    announcedAt: /^\d{4}-\d{2}-\d{2}$/.test(text(f.announcedAt)) ? text(f.announcedAt) : null
  };
  if (!fund.name || !fund.manager) return null; // nothing to track without a fund and its manager
  return {
    result: raw.result,
    matchedFundId: text(raw.matchedFundId) || null,
    fund,
    evidence,
    note: text(raw.note).slice(0, FUND_CANDIDATE_LIMITS.note[1]) || null
  };
}

/** The private id of the proposal for one fund in one story: the same story and fund never make two proposals. */
export const fundCandidateId = (storyUrl, fundName) => `${FUND_QUEUE_PATH}.f_${fnv1a64(`${storyUrl}|${normaliseFundName(fundName)}`)}`;

/**
 * The proposal document for an extraction (cleanExtraction()), checked again by code: the match, the conflicts and
 * any other open proposal about the same fund.
 * @param o.story   the new review doc (originalHeadline, originalUrl, excerpt, sourceId, sourceName, storyId, sourcePublishedAt)
 * @param o.funds   published tracked funds {_id, id, name, manager, currency, target, raised, status}
 * @param o.open    open proposals {_id, fund: {name, manager}}
 */
export function buildCandidate({ story, extraction, funds = [], open = [], licenseStatus, model, now }) {
  const f = extraction.fund;
  const byId = new Map(funds.map((x) => [x.id, x]));
  const claude = extraction.matchedFundId ? byId.get(extraction.matchedFundId) || null : null;
  const { exact, near } = matchFund(f, funds);
  let result;
  let matched = null;
  if (exact && claude?._id === exact._id && extraction.result === 'update') {
    result = 'update';
    matched = exact;
  } else if (exact || near || claude) {
    result = 'possible_match';
    matched = exact || claude || near;
  } else {
    result = 'new_fund';
  }
  const notes = [extraction.note];
  if (result === 'possible_match') notes.push(`Check that this is ${matched.name} (${matched.manager}); clear "Matching fund" if it is a new fund.`);
  const name = normaliseFundName(f.name);
  if (open.some((c) => normaliseFundName(c.fund?.name) === name && normaliseFundName(c.fund?.manager) === normaliseFundName(f.manager))) {
    notes.push('Another pending proposal is about the same fund.');
  }
  const announcedAt = f.announcedAt || String(story.sourcePublishedAt || now.toISOString()).slice(0, 10);
  const fund = Object.fromEntries(Object.entries({ ...f, announcedAt }).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)));
  const conflicts = fundConflicts(f, matched).map((c, i) => ({ _key: `c${i}`, ...c }));
  const doc = {
    _id: fundCandidateId(story.originalUrl, f.name),
    _type: FUND_CANDIDATE_TYPE,
    status: 'pending_review',
    result,
    fund,
    evidence: extraction.evidence.map((e, i) => ({ _key: `e${i}`, ...e })),
    conflicts,
    checked: false,
    story: {
      headline: text(story.originalHeadline).slice(0, FUND_CANDIDATE_LIMITS.headline[1]),
      excerpt: text(story.excerpt).slice(0, FUND_CANDIDATE_LIMITS.excerpt[1]),
      sourceName: story.sourceName,
      sourceUrl: story.originalUrl,
      sourceId: story.sourceId,
      licenseStatus,
      storyId: story.storyId,
      ...(story.sourcePublishedAt ? { publishedAt: story.sourcePublishedAt } : {})
    },
    extractedAt: now.toISOString(),
    model
  };
  if (matched) doc.matchedFund = { _type: 'reference', _ref: matched._id, _weak: true };
  const note = notes.filter(Boolean).join(' ').slice(0, FUND_CANDIDATE_LIMITS.note[1]);
  if (note) doc.note = note;
  return doc;
}

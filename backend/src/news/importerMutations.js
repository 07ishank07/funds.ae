// Everything the news importer may write, and the guard that refuses anything else.
//
// The importer creates pending stories, refreshes a few ingest-owned fields, prunes
// stale stories and records its own run state. It can never set a status other than
// pending_review, never write approval or publication fields, and never edit what
// editors own (src/news/rules.js). It may also create pending Fund tracker proposals (fundCandidate, private
// fundqueue.* ids; src/funds/candidates.js) and prune old ones, but never write a trackedFund: only an approver's
// Apply in the Studio does that. Every mutation passes assertImporterMutation()
// before it is sent to Sanity or applied to the file queue; tests check every request.

import { NEWS_INGEST_FIELDS, NEWS_INGEST_PATCH_FIELDS, NEWS_LIMITS, NEWS_PREFILL_FIELDS } from './rules.js';
import { NEWS_DOC_TYPE, draftIdFor, isReviewId } from './reviewDocs.js';
import { FUND_CANDIDATE_CREATE_FIELDS, FUND_CANDIDATE_LIMITS, FUND_CANDIDATE_TYPE, FUND_DECIDED_TTL_DAYS, isFundCandidateId } from '../funds/rules.js';

export class ImporterMutationError extends Error {}

export const STATE_DOC_ID = 'newsAggregatorState';
export const STATE_DOC_TYPE = 'newsAggregatorState';
const STATE_FIELDS = new Set(['_id', '_type', 'updatedAt', 'lastRun', 'sources', 'documents']);
const CREATE_FIELDS = new Set(['_id', '_type', 'status', 'statusChangedAt', ...NEWS_INGEST_FIELDS, ...NEWS_PREFILL_FIELDS]);
const PATCH_FIELDS = new Set(NEWS_INGEST_PATCH_FIELDS);
const PATCH_OPS = new Set(['set', 'setIfMissing']);

/**
 * Stale stories nobody decided on, and rejected ones, after their TTL. Approved, published and
 * archived stories never match. Sanity runs this filter server-side inside the delete, so a story
 * an editor acts on in the meantime cannot be deleted. pruneMatches() is the same rule in JavaScript.
 */
export const PRUNE_QUERY =
  '*[_type == "newsArticle" && (_id in path("queue.*") || _id in path("drafts.queue.*")) && ' +
  '((status == "pending_review" && dateTime(lastSeenAt) < dateTime($pendingBefore)) || ' +
  '(status == "rejected" && dateTime(coalesce(statusChangedAt, lastSeenAt)) < dateTime($rejectedBefore)))]';

export function pruneParams({ now, pendingTtlDays, rejectedTtlDays }) {
  const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000).toISOString();
  return { pendingBefore: daysAgo(pendingTtlDays), rejectedBefore: daysAgo(rejectedTtlDays) };
}

export function pruneMatches(doc, { pendingBefore, rejectedBefore }) {
  const id = String(doc?._id || '');
  if (doc?._type !== NEWS_DOC_TYPE || !(isReviewId(id) || isReviewId(id.replace(/^drafts\./, '')))) return false;
  const before = (value, limit) => typeof value === 'string' && new Date(value) < new Date(limit);
  if (doc.status === 'pending_review') return before(doc.lastSeenAt, pendingBefore);
  if (doc.status === 'rejected') return before(doc.statusChangedAt || doc.lastSeenAt, rejectedBefore);
  return false;
}

/**
 * Fund tracker proposals nobody decided on after the pending TTL, and decided ones FUND_DECIDED_TTL_DAYS after the
 * decision. fundPruneMatches() is the same rule in JavaScript (the file queue).
 */
export const FUND_PRUNE_QUERY =
  '*[_type == "fundCandidate" && (_id in path("fundqueue.*") || _id in path("drafts.fundqueue.*")) && ' +
  '((status == "pending_review" && dateTime(extractedAt) < dateTime($pendingBefore)) || ' +
  '(status in ["applied", "dismissed"] && dateTime(coalesce(decidedAt, extractedAt)) < dateTime($decidedBefore)))]';

export function fundPruneParams({ now, pendingTtlDays }) {
  const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000).toISOString();
  return { pendingBefore: daysAgo(pendingTtlDays), decidedBefore: daysAgo(FUND_DECIDED_TTL_DAYS) };
}

export function fundPruneMatches(doc, { pendingBefore, decidedBefore }) {
  const id = String(doc?._id || '').replace(/^drafts\./, '');
  if (doc?._type !== FUND_CANDIDATE_TYPE || !isFundCandidateId(id)) return false;
  const before = (value, limit) => typeof value === 'string' && new Date(value) < new Date(limit);
  if (doc.status === 'pending_review') return before(doc.extractedAt, pendingBefore);
  if (doc.status === 'applied' || doc.status === 'dismissed') return before(doc.decidedAt || doc.extractedAt, decidedBefore);
  return false;
}

const fail = (message) => {
  throw new ImporterMutationError(`Refused importer mutation: ${message}`);
};

/** Never more than a 280-character excerpt or summary of publisher text (CLAUDE.md legal rules). */
function assertShortText(fields) {
  const texts = { excerpt: fields.excerpt, summary: fields.summary, suggestedSummary: fields.classification?.suggestedSummary };
  for (const [field, value] of Object.entries(texts)) {
    if (value !== undefined && (typeof value !== 'string' || value.length > NEWS_LIMITS.excerpt[1])) {
      fail(`"${field}" must be text of at most ${NEWS_LIMITS.excerpt[1]} characters.`);
    }
  }
}

/** A new Fund tracker proposal: pending, private id, importer fields only, short publisher text. */
function assertFundCandidate(doc) {
  if (!isFundCandidateId(doc._id)) fail(`"${doc._id}" is not a fund queue id (fundqueue.f_<16 hex>).`);
  if (doc.status !== 'pending_review') fail(`a new fund proposal must be pending_review, not "${doc.status}".`);
  for (const key of Object.keys(doc)) if (!FUND_CANDIDATE_CREATE_FIELDS.includes(key)) fail(`the importer may not write "${key}" on a fund proposal.`);
  if (doc.checked !== undefined && doc.checked !== false) fail('only an editor can tick "checked".');
  const max = FUND_CANDIDATE_LIMITS.excerpt[1];
  if (doc.story?.excerpt !== undefined && (typeof doc.story.excerpt !== 'string' || doc.story.excerpt.length > max)) fail(`the story excerpt must be text of at most ${max} characters.`);
  for (const e of doc.evidence || []) {
    if (typeof e?.quote !== 'string' || e.quote.length > FUND_CANDIDATE_LIMITS.quote[1]) fail(`an evidence quote must be text of at most ${FUND_CANDIDATE_LIMITS.quote[1]} characters.`);
  }
}

function assertCreate(doc) {
  if (!doc || typeof doc !== 'object') fail('createIfNotExists needs a document.');
  if (doc._type === FUND_CANDIDATE_TYPE) return assertFundCandidate(doc);
  if (!isReviewId(doc._id)) fail(`"${doc._id}" is not a queue id (queue.a_<16 hex>).`);
  if (doc._type !== NEWS_DOC_TYPE) fail(`type must be ${NEWS_DOC_TYPE}.`);
  if (doc.status !== 'pending_review') fail(`a new story must be pending_review, not "${doc.status}".`);
  for (const key of Object.keys(doc)) if (!CREATE_FIELDS.has(key)) fail(`the importer may not write "${key}".`);
  assertShortText(doc);
}

function assertPatch(patch) {
  const id = String(patch?.id || '');
  if (!isReviewId(id) && !isReviewId(id.replace(/^drafts\./, ''))) fail(`cannot patch "${id}".`);
  const ops = Object.keys(patch).filter((key) => key !== 'id');
  if (!ops.length) fail('empty patch.');
  for (const op of ops) {
    if (!PATCH_OPS.has(op)) fail(`patch operation "${op}" is not allowed.`);
    const fields = patch[op];
    if (!fields || typeof fields !== 'object' || !Object.keys(fields).length) fail(`"${op}" needs fields.`);
    for (const path of Object.keys(fields)) {
      const field = path.split(/[.[]/)[0];
      if (!PATCH_FIELDS.has(field)) fail(`the importer may not change "${field}" on an existing story.`);
    }
    assertShortText(fields);
  }
}

/** Throws ImporterMutationError unless the mutation is one the importer is allowed to make. */
export function assertImporterMutation(mutation) {
  const kinds = mutation && typeof mutation === 'object' ? Object.keys(mutation) : [];
  if (kinds.length !== 1) fail('one operation per mutation.');
  const [kind] = kinds;
  const body = mutation[kind];
  if (kind === 'createIfNotExists') return assertCreate(body);
  if (kind === 'patch') return assertPatch(body);
  if (kind === 'delete') {
    if (body?.query === FUND_PRUNE_QUERY) {
      if (!body.params?.pendingBefore || !body.params?.decidedBefore) fail('the fund prune needs both dates.');
      return undefined;
    }
    if (body?.query !== PRUNE_QUERY || !body.params?.pendingBefore || !body.params?.rejectedBefore) {
      fail('deletes are only allowed through the prune query.');
    }
    return undefined;
  }
  if (kind === 'createOrReplace') {
    if (body?._id !== STATE_DOC_ID || body?._type !== STATE_DOC_TYPE) fail('only the aggregator state document can be replaced.');
    for (const key of Object.keys(body)) if (!STATE_FIELDS.has(key)) fail(`aggregator state may not hold "${key}".`);
    return undefined;
  }
  return fail(`"${kind}" is not allowed.`);
}

const checked = (mutation) => {
  assertImporterMutation(mutation);
  return mutation;
};

export const createMutation = (doc) => checked({ createIfNotExists: doc });

/**
 * Patches for ingest-owned fields. When an editor has a draft open, the draft gets the same
 * patch: publishing a draft replaces the whole document, so a patch on the published copy
 * alone would be undone (docs/NEWS-REVIEW-GUIDE.md, Part 5).
 */
export function ingestPatchMutations(id, { set, setIfMissing } = {}, { hasDraft = false } = {}) {
  const ops = {};
  if (set && Object.keys(set).length) ops.set = set;
  if (setIfMissing && Object.keys(setIfMissing).length) ops.setIfMissing = setIfMissing;
  if (!Object.keys(ops).length) return [];
  const ids = hasDraft ? [id, draftIdFor(id)] : [id];
  return ids.map((target) => checked({ patch: { id: target, ...ops } }));
}

export const pruneMutation = (opts) => checked({ delete: { query: PRUNE_QUERY, params: pruneParams(opts) } });

export const fundCandidateMutation = (doc) => checked({ createIfNotExists: doc });
export const fundPruneMutation = (opts) => checked({ delete: { query: FUND_PRUNE_QUERY, params: fundPruneParams(opts) } });

export const stateMutation = (state) => checked({ createOrReplace: { _id: STATE_DOC_ID, _type: STATE_DOC_TYPE, ...state } });

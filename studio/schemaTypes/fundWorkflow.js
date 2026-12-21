// The Fund tracker queue as pure functions. The Studio's document actions (studio/actions/fundActions.jsx) are thin
// wrappers around planApply() and planDismiss(); backend/test/fundTracker.test.js tests them directly. The importer
// keeps its own copy of fundConflicts() in backend/src/funds/candidates.js, and the same test proves both agree.
// No imports from 'sanity' here, so Node can load this file.
//
// A candidate (fundCandidate, private id fundqueue.*) is what Claude proposed from one news story. Only an approver
// can apply it: "Add to tracker" creates a trackedFund, "Apply update" changes the matched one, and both add the
// announcement to the fund's history. Nothing here runs by itself.

import {
  FUND_CANDIDATE_LIMITS,
  FUND_COUNTRIES,
  FUND_CURRENCIES,
  FUND_STATUSES,
  FUND_STRATEGIES,
  FUND_THEMES,
  FUND_TRACKER_LIMITS,
  ID_PATTERN,
} from './rules.js'
import {PUBLISHABLE_LICENSE_STATUSES} from './newsRules.js'
import {fnv1a64} from './newsWorkflow.js'

const values = (list) => list.map((o) => o.value)
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const isAmount = (value) => Number.isInteger(value) && value >= FUND_TRACKER_LIMITS.amount[0] && value <= FUND_TRACKER_LIMITS.amount[1]
const has = (value) => value !== undefined && value !== null && value !== ''
const between = (value, [min, max]) => value.length >= min && value.length <= max
const DATE = /^\d{4}-\d{2}-\d{2}$/
const ORDER = ['launched', 'raising', 'first-close', 'interim-close', 'final-close']

/** "Falcon Ridge Credit Fund II" -> "falcon-ridge-credit-fund-ii" (an id the website can use). */
export function fundSlug(name) {
  const slug = text(name).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return slug.slice(0, 61).replace(/-+$/, '')
}

/** The id of the Sanity document "Add to tracker" creates (public: no dot). */
export const fundDocId = (slug) => `fund-${slug}`

/**
 * Where a proposal disagrees with the tracked fund: target or raised more than 5% apart, another currency, or a
 * status earlier than the tracker's (a first close reported after a final close). Withdrawn is never "earlier".
 * @returns {{field:string, tracker:string, thisItem:string}[]}
 */
export function fundConflicts(proposed = {}, tracked = null) {
  if (!tracked) return []
  const out = []
  const tolerance = FUND_CANDIDATE_LIMITS.conflictTolerance
  const apart = (a, b) => Math.abs(a - b) / Math.max(a, b) > tolerance
  if (has(proposed.currency) && has(tracked.currency) && proposed.currency !== tracked.currency) {
    out.push({field: 'currency', tracker: String(tracked.currency), thisItem: String(proposed.currency)})
  }
  for (const field of ['target', 'raised']) {
    const a = proposed[field]
    const b = tracked[field]
    if (typeof a === 'number' && typeof b === 'number' && a > 0 && b > 0 && apart(a, b)) out.push({field, tracker: String(b), thisItem: String(a)})
  }
  const was = ORDER.indexOf(tracked.status)
  const now = ORDER.indexOf(proposed.status)
  if (was !== -1 && now !== -1 && now < was) out.push({field: 'status', tracker: String(tracked.status), thisItem: String(proposed.status)})
  return out
}

function approverProblem(userId, approverIds) {
  if (!approverIds?.length) return 'No approvers are set up yet (NEWS_APPROVER_IDS in newsRules.js).'
  if (!userId || !approverIds.includes(userId)) return 'Only approvers can apply or dismiss a proposal. See docs/NEWS-REVIEW-GUIDE.md, "Approvers".'
  return null
}

/** Why the proposal's own fields cannot go into the tracker (empty = they can). */
function fieldProblems(f, {isNew}) {
  const reasons = []
  if (!between(text(f.name), FUND_TRACKER_LIMITS.name)) reasons.push(`The fund name must be ${FUND_TRACKER_LIMITS.name.join('-')} characters.`)
  if (!between(text(f.manager), FUND_TRACKER_LIMITS.manager)) reasons.push(`The manager must be ${FUND_TRACKER_LIMITS.manager.join('-')} characters (a firm, never a person).`)
  if (!values(FUND_STRATEGIES).includes(f.strategy)) reasons.push('Choose a strategy.')
  if (!values(FUND_CURRENCIES).includes(f.currency)) reasons.push('Choose the currency of the announcement.')
  if (!values(FUND_STATUSES).includes(f.status)) reasons.push('Choose a status.')
  if (has(f.country) && !values(FUND_COUNTRIES).includes(f.country)) reasons.push('Choose a listed country, or leave it empty.')
  if ((f.themes || []).some((t) => !values(FUND_THEMES).includes(t))) reasons.push('Use the listed themes only.')
  if (!DATE.test(text(f.announcedAt))) reasons.push('Enter the date of the announcement.')
  if (has(f.target) && !isAmount(f.target)) reasons.push('The target must be a whole number of millions.')
  if (has(f.raised) && !isAmount(f.raised)) reasons.push('Raised so far must be a whole number of millions.')
  if (isNew && !has(f.target)) reasons.push('A new fund needs its target. Enter it if the announcement gives one; if not, dismiss the proposal or wait for a later one.')
  return reasons
}

const milestoneKey = (date, sourceUrl) => `m${fnv1a64(`${date}|${sourceUrl}`).slice(0, 12)}`

function milestone({date, status, target, raised, sourceName, sourceUrl}) {
  const m = {_key: milestoneKey(date, sourceUrl), _type: 'fundMilestone', date, status, sourceName, sourceUrl}
  if (has(target)) m.target = target
  if (has(raised)) m.raised = raised
  return m
}

/**
 * What "Add to tracker" or "Apply update" does with this proposal.
 * ctx: {userId, userName, approverIds, now, licenseStatus (the source's today), fund (the matched trackedFund, published,
 *       or null), fundHasDraft, fundCount (tracked funds today), slugTaken (another fund has this proposal's id)}
 * @returns {{ok:false, reasons:string[]} | {ok:true, create?:object, patch?:{id:string, set:object, ifRevisionId?:string}, candidate:{set:object}}}
 */
export function planApply(candidate = {}, ctx = {}) {
  const {userId = null, userName = null, approverIds = [], now = new Date(), licenseStatus, fund = null, fundHasDraft = false, fundCount = 0, slugTaken = false} = ctx
  const reasons = []
  if ((candidate.status || 'pending_review') !== 'pending_review') reasons.push('This proposal was already decided.')
  const who = approverProblem(userId, approverIds)
  if (who) reasons.push(who)
  if (!PUBLISHABLE_LICENSE_STATUSES.includes(licenseStatus)) {
    reasons.push(`The source's licence is not cleared to publish (${licenseStatus || 'unknown'}). Clear it under News sources first, or dismiss the proposal.`)
  }
  const story = candidate.story || {}
  const sourceUrl = text(story.sourceUrl)
  const sourceName = text(story.sourceName).slice(0, FUND_TRACKER_LIMITS.sourceName[1])
  if (!/^https:\/\//.test(sourceUrl)) reasons.push('The story has no https link to the announcement.')
  if (!between(sourceName, FUND_TRACKER_LIMITS.sourceName)) reasons.push('The story has no source name.')

  const matched = candidate.matchedFund?._ref || null
  const isNew = !matched
  const f = {...(candidate.fund || {}), name: text(candidate.fund?.name), manager: text(candidate.fund?.manager), themes: candidate.fund?.themes || []}
  reasons.push(...fieldProblems(f, {isNew}))

  // Every figure needs the words it came from, unless the approver ticked that they checked the announcement.
  const quoted = new Set((candidate.evidence || []).map((e) => e?.field))
  const unquoted = ['target', 'raised', 'status'].filter((field) => has(f[field]) && !quoted.has(field))
  const conflicts = fundConflicts(f, fund)
  if ((unquoted.length || conflicts.length) && candidate.checked !== true) {
    const what = [
      ...conflicts.map((c) => `${c.field}: the tracker says ${c.tracker}, this story ${c.thisItem}`),
      ...unquoted.map((field) => `${field} has no quote from the story`),
    ]
    reasons.push(`Check against the announcement, then tick "I checked this against the announcement" (${what.join('; ')}).`)
  }

  let result
  if (isNew) {
    const slug = fundSlug(f.name)
    if (!ID_PATTERN.test(slug)) reasons.push('The fund name gives no usable id; edit the name.')
    if (slugTaken) reasons.push(`A tracked fund already has the id "${slug}". If it is the same fund, choose it under "Matching fund" and use Apply update.`)
    if (fundCount >= FUND_TRACKER_LIMITS.maxItems) reasons.push(`The tracker holds ${FUND_TRACKER_LIMITS.maxItems} funds at most. Delete or hide an old one first.`)
    if (f.status === 'final-close' && !has(f.raised)) reasons.push('A final close needs the amount closed.')
    if (reasons.length) return {ok: false, reasons}
    const doc = {
      _id: fundDocId(slug),
      _type: 'trackedFund',
      name: f.name,
      id: {_type: 'slug', current: slug},
      manager: f.manager,
      strategy: f.strategy,
      currency: f.currency,
      target: f.target,
      status: f.status,
      announcedAt: f.announcedAt,
      sourceName,
      sourceUrl,
      enabled: true,
      history: [milestone({date: f.announcedAt, status: f.status, target: f.target, raised: f.raised, sourceName, sourceUrl})],
    }
    if (has(f.raised)) doc.raised = f.raised
    if (has(f.country)) doc.country = f.country
    if (f.themes.length) doc.themes = [...f.themes]
    result = {create: doc, fundId: doc._id}
  } else {
    if (!fund || fund._id !== matched) reasons.push('The matching fund was not found. Choose it again under "Matching fund", or clear it to add a new fund.')
    if (fundHasDraft) reasons.push('The matching fund has unsaved edits. Publish or discard them first, so they do not undo this update.')
    const history = Array.isArray(fund?.history) ? fund.history : []
    if (history.some((m) => m?.sourceUrl === sourceUrl)) reasons.push('This announcement is already in the fund\'s history.')
    if (history.length >= FUND_TRACKER_LIMITS.historyItems) reasons.push(`The fund's history holds ${FUND_TRACKER_LIMITS.historyItems} milestones at most.`)
    if (reasons.length) return {ok: false, reasons}
    // A fund typed in by hand has no history yet: its current row becomes the first milestone, so the site counts only
    // the money added since.
    const seeded = history.length
      ? history
      : [milestone({date: fund.announcedAt, status: fund.status, target: fund.target, raised: fund.raised, sourceName: fund.sourceName, sourceUrl: fund.sourceUrl})]
    const next = [...seeded, milestone({date: f.announcedAt, status: f.status, target: f.target, raised: f.raised, sourceName, sourceUrl})]
      .sort((a, b) => a.date.localeCompare(b.date))
    const set = {history: next}
    // The row shows the newest announcement; an older one only joins the history.
    if (f.announcedAt >= (fund.announcedAt || '')) {
      Object.assign(set, {status: f.status, announcedAt: f.announcedAt, sourceName, sourceUrl})
      if (has(f.target)) set.target = f.target
      if (has(f.raised)) set.raised = f.raised
      if (set.status === 'final-close' && !has(set.raised) && !has(fund.raised)) return {ok: false, reasons: ['A final close needs the amount closed.']}
    }
    if (!has(fund.country) && has(f.country)) set.country = f.country
    if (f.themes.length) set.themes = [...new Set([...(fund.themes || []), ...f.themes])]
    result = {patch: {id: fund._id, set, ...(fund._rev ? {ifRevisionId: fund._rev} : {})}, fundId: fund._id}
  }
  const {fundId, ...writes} = result
  return {
    ok: true,
    ...writes,
    candidate: {set: {status: 'applied', appliedFundId: fundId, decidedAt: new Date(now).toISOString(), decidedBy: userId, decidedByName: userName || null}},
  }
}

/** What "Dismiss" does. ctx: {userId, userName, approverIds, now, reason}. */
export function planDismiss(candidate = {}, ctx = {}) {
  const {userId = null, userName = null, approverIds = [], now = new Date(), reason = ''} = ctx
  const reasons = []
  if ((candidate.status || 'pending_review') !== 'pending_review') reasons.push('This proposal was already decided.')
  const who = approverProblem(userId, approverIds)
  if (who) reasons.push(who)
  const why = text(reason)
  if (why.length > FUND_CANDIDATE_LIMITS.reason[1]) reasons.push(`Keep the reason to ${FUND_CANDIDATE_LIMITS.reason[1]} characters.`)
  if (reasons.length) return {ok: false, reasons}
  const set = {status: 'dismissed', decidedAt: new Date(now).toISOString(), decidedBy: userId, decidedByName: userName || null}
  if (why) set.dismissReason = why
  return {ok: true, candidate: {set}}
}

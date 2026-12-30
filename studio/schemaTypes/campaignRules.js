// Sponsor campaigns: which places can be booked, what a campaign's dates mean, and which bookings clash. A campaign is a
// sponsorItem document. Pure functions with no imports beyond rules.js, so backend/test/campaigns.test.js can prove them.
// Dates are UAE calendar days ("YYYY-MM-DD"); a campaign runs from the start of its first day to the end of its last.

import {SPONSOR_SLOTS} from './rules.js'

/** Places the website no longer shows. Their documents are kept (Archive); no new campaign can be booked there. */
export const RETIRED_SLOTS = ['founding', 'platinum', 'gold', 'professionalServices', 'eliteExclusive', 'careerResources']
export const BOOKABLE_SLOTS = Object.keys(SPONSOR_SLOTS).filter((slot) => !RETIRED_SLOTS.includes(slot))
/** Where fewer show at once than may be booked: the rest wait their turn, by order. */
export const SHOWN_AT_ONCE = {sponsoredPosts: 4, sponsoredMedia: 4}

export const ENDING_SOON_DAYS = 30
export const LAST_CALL_DAYS = 7

const DAY = 86_400_000
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const utc = (date) => Date.parse(`${date}T00:00:00Z`)
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)

export const uaeToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dubai'}).format(now)
export const addDays = (date, n) => iso(utc(date) + n * DAY)
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY)
/** The same day n months later, or that month's last day. */
export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return iso(Date.UTC(y, m - 1 + n, Math.min(d, last)))
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const showDate = (date) => (isDate(date) ? `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}` : '')
/** "1 Jan 2027 to 31 Mar 2027", "from 1 Jan 2027", "until 31 Mar 2027" or "no end date". */
export function showDates({startDate, endDate}) {
  if (startDate && endDate) return `${showDate(startDate)} to ${showDate(endDate)}`
  if (startDate) return `from ${showDate(startDate)}, no end date`
  return endDate ? `until ${showDate(endDate)}` : 'no end date'
}

/** Linked to a sponsor record. Without one it is an example, which gives way to real campaigns. */
export const isBooked = (doc) => Boolean(doc?.sponsor)
export const runsOn = (doc, day) => (!doc.startDate || doc.startDate <= day) && (!doc.endDate || doc.endDate >= day)

/** @returns {{id: string, label: string, tone: string}} what a published campaign is doing today */
export function campaignStatus(doc, today = uaeToday()) {
  if (RETIRED_SLOTS.includes(doc.slot)) return {id: 'retired', label: 'Place no longer on the site', tone: 'default'}
  if (doc.endDate && doc.endDate < today) return {id: 'ended', label: `Ended ${showDate(doc.endDate)}`, tone: 'default'}
  if (doc.enabled === false) return {id: 'off', label: 'Switched off', tone: 'default'}
  if (doc.startDate && doc.startDate > today) return {id: 'scheduled', label: `Starts ${showDate(doc.startDate)}`, tone: 'primary'}
  if (doc.endDate) {
    const left = daysBetween(today, doc.endDate)
    if (left <= ENDING_SOON_DAYS) return {id: 'ending', label: left === 0 ? 'Last day today' : `Ends in ${left} ${left === 1 ? 'day' : 'days'}`, tone: left <= LAST_CALL_DAYS ? 'critical' : 'caution'}
    return {id: 'live', label: `Live until ${showDate(doc.endDate)}`, tone: 'positive'}
  }
  return isBooked(doc) ? {id: 'live', label: 'Live, no end date', tone: 'positive'} : {id: 'example', label: 'Example, no sponsor linked', tone: 'default'}
}

/** The exact place: a slot, or one topic or news pillar of a slot that has one sponsor for each. */
export function placeOf(doc) {
  const rules = SPONSOR_SLOTS[doc?.slot]
  if (!rules) return null
  const part = rules.topic === 'required' ? doc.topic : rules.pillar === 'required' ? doc.pillar : null
  return {key: part ? `${doc.slot}:${part}` : doc.slot, room: rules.topic === 'required' || rules.pillar === 'required' ? 1 : rules.maxItems, label: rules.label}
}

/**
 * Is there room for this campaign on every day it runs? `others` are the published campaigns; examples only count
 * against another example. `taken` is the busiest day's number of other campaigns, `clashing` who runs that day.
 */
export function checkRoom(doc, others) {
  const place = placeOf(doc)
  if (!place) return {ok: true, taken: 0, room: Infinity, clashing: []}
  const id = String(doc._id || '').replace(/^drafts\./, '')
  const rivals = others.filter((o) => o.enabled !== false && o._id !== id && placeOf(o)?.key === place.key && (!isBooked(doc) || isBooked(o)))
  const first = doc.startDate || '0000-01-01'
  const last = doc.endDate || '9999-12-31'
  // The number running can only rise on a day one of them starts.
  const days = [first, ...rivals.map((o) => o.startDate).filter((d) => d && d > first && d <= last)]
  const clashing = days.map((day) => rivals.filter((o) => runsOn(o, day))).sort((a, b) => b.length - a.length)[0]
  return {ok: clashing.length < place.room, taken: clashing.length, room: place.room, label: place.label, clashing}
}

/** How full one place is today: booked campaigns, the examples beside them, and the first day a full place frees up. */
export function placeUse(slot, docs, today = uaeToday()) {
  const room = SPONSOR_SLOTS[slot].maxItems
  const running = docs.filter((d) => d.slot === slot && d.enabled !== false && runsOn(d, today))
  const booked = running.filter(isBooked)
  const upcoming = docs.filter((d) => d.slot === slot && d.enabled !== false && isBooked(d) && d.startDate > today).length
  const ends = booked.map((d) => d.endDate).filter(Boolean).sort()
  const full = booked.length >= room
  return {room, taken: booked.length, free: Math.max(0, room - booked.length), examples: running.length - booked.length, upcoming, freeFrom: full && ends.length ? addDays(ends[0], 1) : null}
}

/** Why the campaign cannot be booked, or null. */
export function roomProblem(doc, others) {
  const r = checkRoom(doc, others)
  if (r.ok) return null
  const names = r.clashing.map((o) => `${o.title || 'an untitled campaign'} (${showDates(o)})`).slice(0, 3).join('; ')
  const more = r.clashing.length > 3 ? ` and ${r.clashing.length - 3} more` : ''
  const ends = r.clashing.map((o) => o.endDate)
  const free = ends.every(Boolean) ? ` It is free again from ${showDate(addDays([...ends].sort()[0], 1))}.` : ' Give the other one an end date first, or choose another place.'
  return `${r.room === 1 ? 'This place is already booked' : `All ${r.room} places are already booked`} on those dates: ${names}${more}.${free}`
}

/** The next period: starts the day after this one ends (never in the past) and lasts as long, in whole months if it did. */
export function renewedDates({startDate, endDate}, today = uaeToday()) {
  const start = endDate && addDays(endDate, 1) > today ? addDays(endDate, 1) : today
  if (!startDate || !endDate) return {startDate: start}
  for (let months = 1; months <= 36; months += 1) {
    if (addMonths(startDate, months) === addDays(endDate, 1)) return {startDate: start, endDate: addDays(addMonths(start, months), -1)}
  }
  return {startDate: start, endDate: addDays(start, daysBetween(startDate, endDate))}
}

/** What "End now" sets: yesterday as the last day, or switched off when it has not run a full day yet. */
export function endedNow({startDate}, today = uaeToday()) {
  const yesterday = addDays(today, -1)
  return !startDate || startDate <= yesterday ? {endDate: yesterday} : {enabled: false}
}

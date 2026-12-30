// An event for "Events and Expos" (home page) and the Events page.
// Published as backend/config/events.json -> api/v1/events.json.
// Fields match EventRecord in backend/src/contracts/models.js.

import {defineField, defineType} from 'sanity'
import {withMoreOptions} from './simple.js'
import {EVENT_LIMITS} from './rules.js'
import {NEWS_PILLAR_LABELS, NEWS_PILLARS} from './newsRules.js'
import {showDate, uaeToday} from './campaignRules.js'
import {httpsRule, idRule, maybeDuplicate, textRule} from './validators.js'

const DAY = 86_400_000

/** YYYY-MM-DD within [today + min, today + max] days, as the backend checks it. */
function dateWindow(rule, [minDays, maxDays], {required}) {
  const r = required ? rule.required() : rule
  return r.custom((value) => {
    if (!value) return true
    const now = new Date()
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    const t = Date.parse(`${value}T00:00:00Z`)
    if (t < today + minDays * DAY) return 'This date is too far in the past.'
    if (t > today + maxDays * DAY) return 'This date is too far in the future.'
    return true
  })
}

export const event = withMoreOptions(defineType({
  name: 'event',
  title: 'Event',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Event name',
      type: 'string',
      validation: (rule) => [
        textRule(rule, EVENT_LIMITS.title),
        maybeDuplicate({type: 'event', name: 'title', match: 'lower(title) == $title && startDate == $start', params: (d) => d.title && d.startDate && {title: d.title.trim().toLowerCase(), start: d.startDate}})(rule),
      ],
    }),
    defineField({
      name: 'id',
      title: 'Id',
      type: 'slug',
      options: {source: 'title', maxLength: 61},
      description: 'Stable id used by the website. Do not change it once published.',
      validation: idRule,
    }),
    defineField({
      name: 'eventType',
      title: 'Event type',
      type: 'string',
      description: 'Short label for the "Event Type" column, for example Roundtable or Finance week.',
      validation: (rule) => textRule(rule, EVENT_LIMITS.eventType),
    }),
    defineField({
      name: 'startDate',
      title: 'Start date',
      type: 'date',
      description: 'UAE calendar date.',
      options: {dateFormat: 'YYYY-MM-DD'},
      validation: (rule) => dateWindow(rule, EVENT_LIMITS.startDateDays, {required: true}),
    }),
    defineField({
      name: 'endDate',
      title: 'End date',
      type: 'date',
      description: 'Only for events that run over several days.',
      options: {dateFormat: 'YYYY-MM-DD'},
      validation: (rule) =>
        dateWindow(rule, EVENT_LIMITS.endDateDays, {required: false}).custom((value, context) => {
          const start = context.document?.startDate
          return !value || !start || value >= start ? true : 'The end date must be on or after the start date.'
        }),
    }),
    defineField({
      name: 'city',
      title: 'City',
      type: 'string',
      validation: (rule) => textRule(rule, EVENT_LIMITS.city),
    }),
    defineField({
      name: 'venue',
      title: 'Venue',
      type: 'string',
      validation: (rule) => textRule(rule, EVENT_LIMITS.venue, {required: false}),
    }),
    defineField({
      name: 'organiser',
      title: 'Organiser',
      type: 'string',
      validation: (rule) => textRule(rule, EVENT_LIMITS.organiser, {required: false}),
    }),
    defineField({
      name: 'url',
      title: "Organiser's page",
      type: 'url',
      description: 'https:// only.',
      validation: (rule) => httpsRule(rule),
    }),
    defineField({
      name: 'featured',
      title: 'Featured',
      type: 'boolean',
      description: 'Your own choice for "Next major event" on the home page. The first coming featured event is used; with none, the next event. Not for paid events: the panel has no "Sponsored" label.',
      initialValue: false,
    }),
    defineField({
      name: 'pillar',
      title: 'News pillar',
      type: 'string',
      description: 'Optional: the news pillar this event belongs to, shown as a small label (lets a pillar partner own its events too).',
      options: {list: NEWS_PILLARS.map((value) => ({value, title: NEWS_PILLAR_LABELS[value]})), layout: 'radio'},
    }),
  ],
  orderings: [{title: 'Start date', name: 'startDate', by: [{field: 'startDate', direction: 'asc'}]}],
  preview: {
    select: {title: 'title', startDate: 'startDate', endDate: 'endDate', city: 'city', featured: 'featured'},
    prepare: ({title, startDate, endDate, city, featured}) => ({
      title: `${title || '(no name)'}${featured ? ' ★' : ''}`,
      subtitle: [(endDate || startDate) < uaeToday() ? 'Past, not shown' : null, showDate(startDate), city].filter(Boolean).join(' · '),
    }),
  },
}), ['pillar', 'id'], {idPrefix: 'event'})

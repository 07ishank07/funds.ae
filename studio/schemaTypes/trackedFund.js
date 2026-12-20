// One fund in the home page "GCC Fund Tracker" (section 03, Funds & Private Capital): a fund launch, a close or a
// fundraising update, as announced in public. Amounts are in millions of the fund's currency. Each row links to the
// announcement it comes from. Published as backend/config/content.json -> api/v1/content.json (fundTracker); the
// home page also works out its "Investment data" figures (section 05) from these rows.
//
// Privacy: everything here is public (the dataset is public and these documents have no dot in their id). Name firms
// only; never a person's name, phone number or personal email.

import {defineField, defineType} from 'sanity'
import {FUND_CURRENCIES, FUND_STATUSES, FUND_STRATEGIES, FUND_TRACKER_LIMITS} from './rules.js'
import {httpsRule, idRule, maxPerGroup, textRule} from './validators.js'

const title = (list, value) => (list.find((o) => o.value === value) || {}).title || value
const amountRule = (rule, {required}) => {
  const r = rule.integer().min(required ? FUND_TRACKER_LIMITS.amount[0] : 0).max(FUND_TRACKER_LIMITS.amount[1])
  return required ? r.required() : r
}

export const trackedFund = defineType({
  name: 'trackedFund',
  title: 'Tracked fund',
  type: 'document',
  description: 'One row of the home page GCC Fund Tracker. Shown on the public website and readable by anyone: name firms only, no personal details.',
  validation: maxPerGroup({type: 'trackedFund', field: '_type', max: FUND_TRACKER_LIMITS.maxItems, label: () => 'The GCC Fund Tracker'}),
  fields: [
    defineField({name: 'name', title: 'Fund name', type: 'string', description: 'For example "Falcon Ridge Credit Fund II".', validation: (rule) => textRule(rule, FUND_TRACKER_LIMITS.name)}),
    defineField({name: 'id', title: 'Id', type: 'slug', options: {source: 'name', maxLength: 61}, validation: idRule}),
    defineField({name: 'manager', title: 'Manager', type: 'string', description: 'The firm that manages the fund. Not a person.', validation: (rule) => textRule(rule, FUND_TRACKER_LIMITS.manager)}),
    defineField({name: 'strategy', title: 'Strategy', type: 'string', options: {list: FUND_STRATEGIES}, validation: (rule) => rule.required()}),
    defineField({name: 'currency', title: 'Currency', type: 'string', options: {list: FUND_CURRENCIES, layout: 'radio', direction: 'horizontal'}, initialValue: 'USD', validation: (rule) => rule.required()}),
    defineField({name: 'target', title: 'Target (millions)', type: 'number', description: 'The fund\'s target size in millions of its currency, for example 750 for $750m or 1200 for $1.2bn.', validation: (rule) => amountRule(rule, {required: true})}),
    defineField({name: 'raised', title: 'Raised so far (millions)', type: 'number', description: 'As last announced. Leave empty when not announced. Needed for a final close.', validation: (rule) => amountRule(rule, {required: false}).custom((raised, {document}) => (document?.status === 'final-close' && (raised === undefined || raised === null) ? 'Enter the amount closed for a final close.' : true))}),
    defineField({name: 'status', title: 'Status', type: 'string', options: {list: FUND_STATUSES, layout: 'radio', direction: 'horizontal'}, validation: (rule) => rule.required()}),
    defineField({name: 'announcedAt', title: 'Date of the latest announcement', type: 'date', description: 'The newest rows show first.', validation: (rule) => rule.required()}),
    defineField({name: 'sourceName', title: 'Announced by', type: 'string', description: 'Who announced or reported it, for example "PR Newswire" or the manager\'s own name.', validation: (rule) => textRule(rule, FUND_TRACKER_LIMITS.sourceName)}),
    defineField({name: 'sourceUrl', title: 'Link to the announcement', type: 'url', description: 'The https page of the announcement. Required: every row links to its source.', validation: (rule) => httpsRule(rule, {required: true})}),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Newest announcement first', name: 'announcedDesc', by: [{field: 'announcedAt', direction: 'desc'}]}],
  preview: {
    select: {name: 'name', manager: 'manager', status: 'status', target: 'target', currency: 'currency', enabled: 'enabled'},
    prepare: ({name, manager, status, target, currency, enabled}) => ({
      title: `${name || '(no name)'}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: [manager, title(FUND_STATUSES, status), target ? `${currency || ''} ${target}m`.trim() : null].filter(Boolean).join(' · '),
    }),
  },
})

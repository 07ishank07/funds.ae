// One fund in "Funds Update" (the home page and Find Funding; the "GCC Fund Tracker"): a fund launch, a close or a
// fundraising update, as announced in public. Amounts are in millions of the fund's currency. Each row links to the
// announcement it comes from. Published as backend/config/content.json -> api/v1/content.json (fundTracker); the
// figures above the table are worked out from these rows.
//
// Rows come from two places: an editor types one here, or an approver applies a proposal from the Fund tracker
// queue (fundCandidate, studio/schemaTypes/fundWorkflow.js), which also adds a milestone to the history. A withdrawn
// fund stays here with its history but is left off the website.
//
// Privacy: everything here is public (the dataset is public and these documents have no dot in their id). Name firms
// only; never a person's name, phone number or personal email.

import {defineField, defineType} from 'sanity'
import {withMoreOptions} from './simple.js'
import {FUND_COUNTRIES, FUND_CURRENCIES, FUND_STATUSES, FUND_STRATEGIES, FUND_THEMES, FUND_TRACKER_LIMITS} from './rules.js'
import {showDate} from './campaignRules.js'
import {httpsRule, idRule, maxPerGroup, maybeDuplicate, textRule} from './validators.js'

const title = (list, value) => (list.find((o) => o.value === value) || {}).title || value
const amountRule = (rule, {required}) => {
  const r = rule.integer().min(required ? FUND_TRACKER_LIMITS.amount[0] : 0).max(FUND_TRACKER_LIMITS.amount[1])
  return required ? r.required() : r
}

export const trackedFund = withMoreOptions(defineType({
  name: 'trackedFund',
  title: 'Tracked fund',
  type: 'document',
  description: 'One row of the GCC Fund Tracker (Funds Update on the home page and Find Funding). Shown on the public website and readable by anyone: name firms only, no personal details.',
  validation: maxPerGroup({type: 'trackedFund', field: '_type', max: FUND_TRACKER_LIMITS.maxItems, label: () => 'The GCC Fund Tracker'}),
  fields: [
    defineField({name: 'name', title: 'Fund name', type: 'string', description: 'For example "Falcon Ridge Credit Fund II".', validation: (rule) => [textRule(rule, FUND_TRACKER_LIMITS.name), maybeDuplicate({type: 'trackedFund', name: 'name', match: 'lower(name) == $name', params: (d) => d.name && {name: d.name.trim().toLowerCase()}})(rule)]}),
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
    defineField({name: 'country', title: 'Main country', type: 'string', description: 'Where the manager is based, the fund is domiciled or it mainly invests. Optional.', options: {list: FUND_COUNTRIES}}),
    defineField({name: 'themes', title: 'Themes', type: 'array', description: 'Tags on top of the strategy, for example Climate.', of: [{type: 'string'}], options: {list: FUND_THEMES}, validation: (rule) => rule.unique()}),
    defineField({
      name: 'history',
      title: 'Fundraising history',
      type: 'array',
      description: 'Each announcement, oldest first. Added by "Add to tracker" or "Apply update" in the Fund tracker queue; you can also add one by hand. The website counts only the money added in each step.',
      validation: (rule) => rule.max(FUND_TRACKER_LIMITS.historyItems),
      of: [{
        type: 'object',
        name: 'fundMilestone',
        title: 'Milestone',
        fields: [
          defineField({name: 'date', title: 'Date announced', type: 'date', validation: (rule) => rule.required()}),
          defineField({name: 'status', title: 'Status', type: 'string', options: {list: FUND_STATUSES}, validation: (rule) => rule.required()}),
          defineField({name: 'target', title: 'Target (millions)', type: 'number', validation: (rule) => amountRule(rule, {required: false})}),
          defineField({name: 'raised', title: 'Raised so far (millions)', type: 'number', validation: (rule) => amountRule(rule, {required: false})}),
          defineField({name: 'sourceName', title: 'Announced by', type: 'string', validation: (rule) => textRule(rule, FUND_TRACKER_LIMITS.sourceName)}),
          defineField({name: 'sourceUrl', title: 'Link to the announcement', type: 'url', validation: (rule) => httpsRule(rule, {required: true})}),
        ],
        preview: {
          select: {date: 'date', status: 'status', raised: 'raised', sourceName: 'sourceName'},
          prepare: ({date, status, raised, sourceName}) => ({
            title: `${date || '(no date)'} · ${title(FUND_STATUSES, status)}`,
            subtitle: [raised ? `${raised}m raised` : null, sourceName].filter(Boolean).join(' · '),
          }),
        },
      }],
    }),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Newest announcement first', name: 'announcedDesc', by: [{field: 'announcedAt', direction: 'desc'}]}],
  preview: {
    select: {name: 'name', manager: 'manager', status: 'status', target: 'target', currency: 'currency', raised: 'raised', announcedAt: 'announcedAt', enabled: 'enabled'},
    prepare: ({name, manager, status, target, currency, raised, announcedAt, enabled}) => ({
      title: `${name || '(no name)'}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: [manager, title(FUND_STATUSES, status), target ? `${currency || ''} ${raised ? `${raised}m of ` : ''}${target}m`.trim() : null, showDate(announcedAt)].filter(Boolean).join(' · '),
    }),
  },
}), ['country', 'themes', 'id'], {idPrefix: 'fund'})

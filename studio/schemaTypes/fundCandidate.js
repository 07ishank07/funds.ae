// One proposal in the Fund tracker queue: what Claude read in one news story about a fund's fundraising (a launch, a
// target, a close). The news importer creates it under a private "fundqueue.f_<16 hex>" id as Pending review
// (backend/src/funds/candidates.js). Nothing here reaches the website: an approver checks it against the
// announcement and uses "Add to tracker" or "Apply update" (studio/actions/fundActions.jsx), which writes the
// trackedFund the home page shows; or "Dismiss".
//
// Editors may correct the proposed figures before applying. Evidence, conflicts and the story are read-only: they
// show where each figure came from. Firms only: never a person's name.

import {defineArrayMember, defineField, defineType} from 'sanity'
import {
  FUND_CANDIDATE_LIMITS,
  FUND_CANDIDATE_RESULTS,
  FUND_CANDIDATE_STATUSES,
  FUND_COUNTRIES,
  FUND_CURRENCIES,
  FUND_STATUSES,
  FUND_STRATEGIES,
  FUND_THEMES,
  FUND_TRACKER_LIMITS,
} from './rules.js'
import {textRule} from './validators.js'

const locked = {readOnly: true}
const label = (list, value) => (list.find((o) => o.value === value) || {}).title || value || ''
const amount = (rule) => rule.integer().min(FUND_TRACKER_LIMITS.amount[0]).max(FUND_TRACKER_LIMITS.amount[1])

export const fundCandidate = defineType({
  name: 'fundCandidate',
  title: 'Fund tracker proposal',
  type: 'document',
  description: 'A fund launch, target or close that Claude found in a news story. Check it against the announcement, then add it to the tracker or dismiss it.',
  fieldsets: [
    {name: 'decision', title: 'Decision', options: {collapsible: true, collapsed: true}},
  ],
  fields: [
    defineField({name: 'status', title: 'Status', type: 'string', options: {list: FUND_CANDIDATE_STATUSES}, ...locked}),
    defineField({name: 'result', title: 'What Claude found', type: 'string', options: {list: FUND_CANDIDATE_RESULTS}, ...locked}),
    defineField({
      name: 'matchedFund',
      title: 'Matching fund',
      type: 'reference',
      weak: true,
      to: [{type: 'trackedFund'}],
      description: 'The tracked fund this story updates. Empty: "Add to tracker" adds a new fund. Change it if Claude matched the wrong fund.',
    }),
    defineField({
      name: 'fund',
      title: 'Proposed fund details',
      type: 'object',
      description: 'From the story only. Correct anything the announcement says differently; leave a figure empty when it was not announced.',
      fields: [
        defineField({name: 'name', title: 'Fund name', type: 'string', validation: (rule) => textRule(rule, FUND_TRACKER_LIMITS.name)}),
        defineField({name: 'manager', title: 'Manager (a firm, never a person)', type: 'string', validation: (rule) => textRule(rule, FUND_TRACKER_LIMITS.manager)}),
        defineField({name: 'country', title: 'Main country', type: 'string', options: {list: FUND_COUNTRIES}}),
        defineField({name: 'strategy', title: 'Strategy', type: 'string', options: {list: FUND_STRATEGIES}}),
        defineField({name: 'themes', title: 'Themes', type: 'array', of: [{type: 'string'}], options: {list: FUND_THEMES}}),
        defineField({name: 'currency', title: 'Currency', type: 'string', options: {list: FUND_CURRENCIES, layout: 'radio', direction: 'horizontal'}}),
        defineField({name: 'target', title: 'Target (millions)', type: 'number', validation: amount}),
        defineField({name: 'raised', title: 'Raised so far (millions)', type: 'number', description: 'Capital committed at the latest close. Not capital called or invested, and not the firm\'s assets under management.', validation: amount}),
        defineField({name: 'status', title: 'Status', type: 'string', options: {list: FUND_STATUSES}}),
        defineField({name: 'announcedAt', title: 'Date of the announcement', type: 'date'}),
      ],
    }),
    defineField({
      name: 'checked',
      title: 'I checked this against the announcement',
      type: 'boolean',
      description: 'Needed when a figure has no quote from the story or disagrees with the tracker (see Conflicts).',
      initialValue: false,
    }),
    defineField({
      name: 'evidence',
      title: 'Where each figure comes from',
      type: 'array',
      ...locked,
      of: [defineArrayMember({
        type: 'object',
        name: 'fundEvidence',
        fields: [
          defineField({name: 'field', title: 'Field', type: 'string'}),
          defineField({name: 'quote', title: 'Words in the story', type: 'string'}),
        ],
        preview: {select: {title: 'quote', subtitle: 'field'}},
      })],
    }),
    defineField({
      name: 'conflicts',
      title: 'Conflicts with the tracker',
      type: 'array',
      ...locked,
      description: `Target or raised more than ${Math.round(FUND_CANDIDATE_LIMITS.conflictTolerance * 100)}% apart, another currency, or an earlier status. Checked again when you apply.`,
      of: [defineArrayMember({
        type: 'object',
        name: 'fundConflict',
        fields: [
          defineField({name: 'field', title: 'Field', type: 'string'}),
          defineField({name: 'tracker', title: 'The tracker says', type: 'string'}),
          defineField({name: 'thisItem', title: 'This story says', type: 'string'}),
        ],
        preview: {select: {field: 'field', tracker: 'tracker', thisItem: 'thisItem'}, prepare: ({field, tracker, thisItem}) => ({title: `${field}: ${tracker} → ${thisItem}`})},
      })],
    }),
    defineField({name: 'note', title: 'Note from Claude', type: 'text', rows: 2, ...locked}),
    defineField({
      name: 'story',
      title: 'The news story',
      type: 'object',
      ...locked,
      fields: [
        defineField({name: 'headline', title: 'Headline', type: 'string'}),
        defineField({name: 'excerpt', title: 'Publisher excerpt (280 characters at most)', type: 'text', rows: 3}),
        defineField({name: 'sourceName', title: 'Source', type: 'string'}),
        defineField({name: 'sourceUrl', title: 'Link to the announcement', type: 'url'}),
        defineField({name: 'sourceId', title: 'Source id', type: 'string'}),
        defineField({name: 'licenseStatus', title: 'Source licence when found', type: 'string'}),
        defineField({name: 'storyId', title: 'Story id', type: 'string'}),
        defineField({name: 'publishedAt', title: 'Published', type: 'datetime'}),
      ],
    }),
    defineField({name: 'extractedAt', title: 'Found', type: 'datetime', ...locked}),
    defineField({name: 'model', title: 'Claude model', type: 'string', ...locked}),
    defineField({name: 'dismissReason', title: 'Why it was dismissed', type: 'string', fieldset: 'decision', ...locked}),
    defineField({name: 'appliedFundId', title: 'Tracked fund written', type: 'string', fieldset: 'decision', ...locked}),
    defineField({name: 'decidedAt', title: 'Decided', type: 'datetime', fieldset: 'decision', ...locked}),
    defineField({name: 'decidedBy', title: 'Decided by (user id)', type: 'string', fieldset: 'decision', ...locked}),
    defineField({name: 'decidedByName', title: 'Decided by', type: 'string', fieldset: 'decision', ...locked}),
  ],
  orderings: [{title: 'Newest first', name: 'extractedDesc', by: [{field: 'extractedAt', direction: 'desc'}]}],
  preview: {
    select: {name: 'fund.name', manager: 'fund.manager', result: 'result', status: 'status', fundStatus: 'fund.status'},
    prepare: ({name, manager, result, status, fundStatus}) => ({
      title: name || '(no fund name)',
      subtitle: [label(FUND_CANDIDATE_STATUSES, status), label(FUND_CANDIDATE_RESULTS, result), manager, label(FUND_STATUSES, fundStatus)].filter(Boolean).join(' · '),
    }),
  },
})

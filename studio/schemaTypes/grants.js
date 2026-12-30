// Grants & Funding page: the funding types (the twelve tiles) and the programmes (the opportunity cards).
// Published as backend/config/content.json -> api/v1/content.json (grants), which js/fundsae-connector.js puts into
// the Grants & Funding page and the home page's funding tiles. With nothing published the pages keep their built-in
// content. Limits and lists: GRANTS_LIMITS, FUNDING_TYPES, FUNDING_KINDS and FUNDING_PLACES in rules.js (equal to
// the backend's; test/cms.test.js checks).
//
// Privacy: everything here is public (the dataset is public and these documents have no dot in their id). Describe
// programmes and organisations only; never enter a person's name, phone number or personal email.

import {defineField, defineType} from 'sanity'
import {withMoreOptions} from './simple.js'
import {FUNDING_KINDS, FUNDING_CATEGORIES, FUNDING_PROVIDER_TYPES, FUNDING_STAGES, FUNDING_PLACES, FUNDING_TYPES, GRANTS_LIMITS} from './rules.js'
import {addDays, showDate, uaeToday} from './campaignRules.js'
import {httpsRule, idRule, maxPerGroup, maybeDuplicate, textRule} from './validators.js'

const PUBLIC_NOTE = 'Shown on the public website and readable by anyone: describe organisations only, no personal details.'
const label = (list, value) => (list.find((o) => o.value === value) || {}).title || value

export const fundingType = defineType({
  name: 'fundingType',
  title: 'Type of funding',
  type: 'document',
  description: `One of the twelve type tiles on the Grants & Funding page and the home page. ${PUBLIC_NOTE}`,
  validation: maxPerGroup({
    type: 'fundingType',
    field: 'typeId',
    max: 1,
    label: (doc) => `The "${label(FUNDING_TYPES, doc.typeId)}" tile`,
  }),
  fields: [
    defineField({
      name: 'typeId',
      title: 'Which tile',
      type: 'string',
      description: 'Each tile keeps its icon; this only changes its words, order and whether it shows.',
      options: {list: FUNDING_TYPES},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (rule) => textRule(rule, GRANTS_LIMITS.typeTitle),
    }),
    defineField({
      name: 'description',
      title: 'One-line description',
      type: 'string',
      validation: (rule) => textRule(rule, GRANTS_LIMITS.typeDescription),
    }),
    defineField({name: 'position', title: 'Order', type: 'number', initialValue: 10, validation: (rule) => rule.integer().min(0).max(999)}),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Order', name: 'position', by: [{field: 'position', direction: 'asc'}]}],
  preview: {
    select: {title: 'title', typeId: 'typeId', description: 'description', enabled: 'enabled'},
    prepare: ({title, typeId, description, enabled}) => ({
      title: `${title || label(FUNDING_TYPES, typeId) || '(no title)'}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: description,
    }),
  },
})

/** Programmes not checked against their official page for this long are listed in Start here. */
export const PROGRAMME_CHECK_DAYS = 90

export const fundingProgramme = withMoreOptions(defineType({
  name: 'fundingProgramme',
  title: 'Funding programme',
  type: 'document',
  description: `One opportunity card on the Grants & Funding page. ${PUBLIC_NOTE}`,
  fields: [
    defineField({
      name: 'provider',
      title: 'Programme or provider name',
      type: 'string',
      description: 'The programme\'s name, for example "SME Growth Grant". Not a person.',
      validation: (rule) => [
        textRule(rule, GRANTS_LIMITS.provider),
        maybeDuplicate({
          type: 'fundingProgramme',
          name: 'provider',
          match: '(defined($url) && url == $url) || (lower(provider) == $provider && lower(coalesce(organisation, "")) == $organisation)',
          params: (d) => d.provider && {provider: d.provider.trim().toLowerCase(), organisation: (d.organisation || '').trim().toLowerCase(), url: d.url || null},
        })(rule),
      ],
    }),
    defineField({
      name: 'id',
      title: 'Id',
      type: 'slug',
      options: {source: 'provider', maxLength: 61},
      validation: idRule,
    }),
    defineField({
      name: 'organisation',
      title: 'Run by',
      type: 'string',
      description: `Optional. The organisation that runs it, for example a government fund, free zone or bank (up to ${GRANTS_LIMITS.organisation[1]} characters). Not a person.`,
      validation: (rule) => textRule(rule, GRANTS_LIMITS.organisation, {required: false}),
    }),
    defineField({
      name: 'category',
      title: 'Directory group',
      type: 'string',
      description: 'The directory\'s main group. Leave empty to group it by "What it offers" (grant: Government grants, loan or trade finance: SME financing, equity: Investment, support: Startup support).',
      options: {list: FUNDING_CATEGORIES, layout: 'radio'},
    }),
    defineField({
      name: 'kind',
      title: 'What it offers',
      type: 'string',
      options: {list: FUNDING_KINDS, layout: 'radio', direction: 'horizontal'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'place',
      title: 'Where it applies',
      type: 'string',
      options: {list: FUNDING_PLACES},
      initialValue: 'uae',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'providerType',
      title: 'Kind of organisation',
      type: 'string',
      description: 'Optional. Used by the directory\'s "Who runs it" filter.',
      options: {list: FUNDING_PROVIDER_TYPES},
    }),
    defineField({
      name: 'stages',
      title: 'Business stages',
      type: 'array',
      of: [{type: 'string'}],
      description: 'Optional. The stages it is meant for.',
      options: {list: FUNDING_STAGES},
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: 'nationalsOnly',
      title: 'UAE nationals only',
      type: 'boolean',
      initialValue: false,
      description: 'Tick only when the provider\'s own page says so. The card shows a "UAE nationals only" badge.',
    }),
    defineField({
      name: 'types',
      title: 'Types of funding',
      type: 'array',
      of: [{type: 'string'}],
      description: `The tiles this programme is counted under (${GRANTS_LIMITS.types[0]} to ${GRANTS_LIMITS.types[1]}).`,
      options: {list: FUNDING_TYPES},
      validation: (rule) => rule.required().min(GRANTS_LIMITS.types[0]).max(GRANTS_LIMITS.types[1]).unique(),
    }),
    defineField({
      name: 'description',
      title: 'Short description',
      type: 'text',
      rows: 3,
      description: `What it offers and to whom, in your own words (${GRANTS_LIMITS.description[0]} to ${GRANTS_LIMITS.description[1]} characters).`,
      validation: (rule) => textRule(rule, GRANTS_LIMITS.description),
    }),
    defineField({
      name: 'url',
      title: 'Link to the programme',
      type: 'url',
      description: 'The official page of the organisation that runs it (https). Without one, the card says "coming soon".',
      validation: (rule) => [httpsRule(rule), rule.custom((url) => (url ? true : 'Add the official page, so readers can check the details.')).warning()],
    }),
    defineField({
      name: 'amount',
      title: 'Amount',
      type: 'string',
      description: `Optional. How much it offers, in your words, for example "AED 50,000 to 500,000" or "Up to AED 2m at 0-3%" (up to ${GRANTS_LIMITS.amount[1]} characters).`,
      validation: (rule) => textRule(rule, GRANTS_LIMITS.amount, {required: false}),
    }),
    defineField({
      name: 'eligibility',
      title: 'Who can apply',
      type: 'string',
      description: `Optional, for example "UAE SMEs trading for 2+ years" (up to ${GRANTS_LIMITS.eligibility[1]} characters).`,
      validation: (rule) => textRule(rule, GRANTS_LIMITS.eligibility, {required: false}),
    }),
    defineField({
      name: 'deadline',
      title: 'Application deadline',
      type: 'date',
      description: 'Optional. Leave empty if there is none, or tick "Open all year".',
      validation: (rule) => rule.custom((deadline, {document}) => (deadline && document?.rolling ? 'Choose a deadline or "Open all year", not both.' : true)),
    }),
    defineField({name: 'rolling', title: 'Open all year', type: 'boolean', initialValue: false, description: 'Applications are taken at any time.'}),
    defineField({
      name: 'lastChecked',
      title: 'Last checked',
      type: 'date',
      description: 'When you last checked these details against the official page. The card shows "Checked <date>". Start here reminds you after 90 days.',
      validation: (rule) => rule.custom((date) => (!date ? 'Add the date you checked the official page.' : date < addDays(uaeToday(), -PROGRAMME_CHECK_DAYS) ? `Last checked ${showDate(date)}: check the official page again.` : true)).warning(),
    }),
    defineField({name: 'featured', title: 'Featured', type: 'boolean', initialValue: false, description: 'Highlighted at the top of the list.'}),
    defineField({name: 'position', title: 'Order', type: 'number', initialValue: 10, validation: (rule) => rule.integer().min(0).max(999)}),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Order', name: 'position', by: [{field: 'position', direction: 'asc'}]}],
  preview: {
    select: {title: 'provider', organisation: 'organisation', kind: 'kind', place: 'place', featured: 'featured', enabled: 'enabled', deadline: 'deadline', lastChecked: 'lastChecked'},
    prepare: ({title, organisation, kind, place, featured, enabled, deadline, lastChecked}) => ({
      title: `${title || '(no name)'}${featured ? ' ★' : ''}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: [organisation, label(FUNDING_KINDS, kind), label(FUNDING_PLACES, place), deadline ? `${deadline < uaeToday() ? 'closed' : 'closes'} ${showDate(deadline)}` : null, lastChecked ? `checked ${showDate(lastChecked)}` : 'not checked yet'].filter(Boolean).join(' · '),
    }),
  },
}), ['category', 'providerType', 'stages', 'nationalsOnly', 'position', 'id'], {idPrefix: 'programme'})

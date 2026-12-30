// One sponsor campaign: a place on the site, its wording, and the days it runs. Every place ("slot") uses this document
// type; the slot decides which fields are shown and how long they may be (rules.js). What the dates mean and which
// bookings clash is in campaignRules.js. Without dates it is always on, as placements were before campaigns.
//
// Privacy: once published, everything here can be read by anyone, even before the start date. Contacts, prices and
// notes belong in the private sponsor record (sponsor.js).
// Published as backend/config/sponsors.json -> api/v1/sponsors.json.

import {defineField, defineType} from 'sanity'
import {withMoreOptions} from './simple.js'
import {FUNDING_TYPES, SPONSOR_SLOTS} from './rules.js'
import {API_VERSION, hexRule, httpsRule, idRule, imageRule, websiteRule} from './validators.js'
import {BOOKABLE_SLOTS, RETIRED_SLOTS, SHOWN_AT_ONCE, campaignStatus, checkRoom, roomProblem} from './campaignRules.js'
import {CAREER_RESOURCE_TYPES} from './jobRules.js'
import {NEWS_PILLAR_LABELS, NEWS_PILLARS} from './newsRules.js'

const LABELS = {
  title: 'Name or headline',
  blurb: 'One-line message',
  label: 'Small label or sponsor name',
  logoText: 'Logo text (initials)',
  website: 'Website (shown as text)',
}
const HINTS = {
  blurb: 'One short sentence.',
  label: 'Page adverts: the small line above the headline, for example "Executive education". Sponsored Posts: the sponsor\'s name, shown above the headline (for example Zoho). Sponsored listings: the kind of funding and the place, for example "Trade finance · UAE-wide". Other slots: for example "Sponsored" or "Podcast".',
  logoText: 'Shown on the coloured tile when there is no logo image.',
  website: 'For example www.example.ae. Shown as text only; the link below is what people click.',
}

const rulesFor = (doc) => SPONSOR_SLOTS[doc?.slot]
const uses = (doc, field) => {
  const r = rulesFor(doc)
  return Boolean(r && (field in r.text || r.images.includes(field) || r.colors.includes(field)))
}

function textField(name) {
  return defineField({
    name,
    title: LABELS[name],
    type: 'string',
    description: HINTS[name],
    hidden: ({document}) => !uses(document, name),
    validation: (rule) =>
      rule.custom((value, context) => {
        const r = rulesFor(context.document)
        if (!r || !(name in r.text)) return true
        const max = r.text[name]
        if (r.required.includes(name) && !value) return 'Required for this slot.'
        if (value && value.length > max) return `Use ${max} characters or fewer for this slot.`
        return true
      }),
  })
}

/** The published campaigns in the same place, for the clash check. */
const sameSlot = (doc, context) =>
  context.getClient({apiVersion: API_VERSION}).fetch(
    '*[_type == "sponsorItem" && slot == $slot && enabled != false && !(_id in path("drafts.**"))]{_id, title, slot, topic, pillar, startDate, endDate, enabled, "sponsor": defined(sponsor)}',
    {slot: doc.slot},
  )

export const sponsorItem = withMoreOptions(defineType({
  name: 'sponsorItem',
  title: 'Campaign',
  description: 'One paid place on the site. Press Publish to approve it: it appears on its start date and leaves by itself after its end date.',
  type: 'document',
  validation: (rule) => [
    rule.custom((doc) => (doc?.startDate && doc.endDate && doc.endDate < doc.startDate ? 'The last day is before the first day.' : true)),
    rule.custom(async (doc, context) => (!doc?.slot || doc.enabled === false ? true : roomProblem(doc, await sameSlot(doc, context)) || true)),
    rule
      .custom(async (doc, context) => {
        const shown = SHOWN_AT_ONCE[doc?.slot]
        if (!shown || doc.enabled === false) return true
        const {ok, taken} = checkRoom(doc, await sameSlot(doc, context))
        return ok && taken >= shown ? `${taken} others run on those dates and ${shown} show at once. The lowest order numbers show first (More options).` : true
      })
      .warning(),
  ],
  fields: [
    defineField({
      name: 'slot',
      title: 'Where it appears',
      type: 'string',
      options: {
        list: BOOKABLE_SLOTS.map((value) => ({value, title: SPONSOR_SLOTS[value].label})),
      },
      description: 'Each place uses different fields. Places and availability shows what is free.',
      // A place the site no longer shows keeps its value; it is not offered for new campaigns.
      hidden: ({document}) => RETIRED_SLOTS.includes(document?.slot),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'sponsor',
      title: 'Sponsor',
      type: 'reference',
      to: [{type: 'sponsor'}],
      weak: true,
      options: {disableNew: true},
      description: 'Choose the company. Add it first with Sponsors & campaigns > Add a sponsor. Without one this counts as an example, and a real campaign takes its place.',
    }),
    defineField({name: 'startDate', title: 'First day', type: 'date', description: 'Appears during the morning of this day, UAE time. Leave empty to start straight away.'}),
    defineField({name: 'endDate', title: 'Last day', type: 'date', description: 'Leaves the site at midnight, UAE time, at the end of this day. Leave empty for no end.'}),
    defineField({
      name: 'enabled',
      title: 'Show on the site',
      type: 'boolean',
      initialValue: true,
      description: 'Switch off to take it down without deleting it.',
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
      name: 'position',
      title: 'Order',
      type: 'number',
      initialValue: 10,
      description: 'Lower numbers show first.',
      validation: (rule) => rule.integer().min(0).max(999),
    }),
    textField('title'),
    defineField({
      name: 'resourceType',
      title: 'Kind of resource',
      type: 'string',
      description: 'Shown as a small label on the Careers page.',
      options: {list: CAREER_RESOURCE_TYPES.map((value) => ({value, title: value})), layout: 'radio'},
      hidden: ({document}) => document?.slot !== 'careerResources',
    }),
    defineField({
      name: 'pillar',
      title: 'News pillar',
      type: 'string',
      description:
        'Pillar partner: the pillar this firm sponsors (one partner per pillar; Real Estate is the flagship). Sponsored Posts and Videos: optional, shown as a small label.',
      options: {list: NEWS_PILLARS.map((value) => ({value, title: NEWS_PILLAR_LABELS[value]})), layout: 'radio'},
      hidden: ({document}) => !rulesFor(document)?.pillar,
      validation: (rule) =>
        rule.custom((value, context) => {
          const r = rulesFor(context.document)
          if (!r?.pillar) return true
          if (r.pillar === 'required' && !value) return 'Choose the pillar this partner sponsors.'
          return !value || NEWS_PILLARS.includes(value) ? true : 'Choose one of the listed pillars.'
        }),
    }),
    defineField({
      name: 'topic',
      title: 'Type of funding',
      type: 'string',
      description: 'Topic sponsor: the type this firm sponsors (one firm per type). Sponsored listing: optional; it then also shows when a reader chooses this type.',
      options: {list: FUNDING_TYPES},
      hidden: ({document}) => !rulesFor(document)?.topic,
      validation: (rule) =>
        rule.custom((value, context) => {
          const r = rulesFor(context.document)
          if (!r?.topic) return true
          if (!value) return r.topic === 'required' ? 'Choose the type of funding this firm sponsors.' : true
          if (!FUNDING_TYPES.some((t) => t.value === value)) return 'Choose one of the listed types.'
          return true
        }),
    }),
    textField('blurb'),
    textField('label'),
    textField('logoText'),
    defineField({
      name: 'website',
      title: LABELS.website,
      type: 'string',
      description: HINTS.website,
      hidden: ({document}) => !uses(document, 'website'),
      validation: (rule) => websiteRule(rule, 80),
    }),
    defineField({
      name: 'url',
      title: 'Link',
      type: 'url',
      description: 'https:// only. Leave empty to use the sponsor\'s website.',
      validation: (rule) => httpsRule(rule),
    }),
    defineField({
      name: 'image',
      title: 'Logo or image',
      type: 'image',
      description: 'PNG, JPG or WebP up to 500 KB. Leave empty to use the sponsor\'s logo. The Watch & Learn and Events page adverts need a photo that fills the space, with a plain area for the words.',
      options: {accept: 'image/png,image/jpeg,image/webp'},
      hidden: ({document}) => !uses(document, 'image'),
      validation: imageRule,
    }),
    defineField({
      name: 'colorFrom',
      title: 'Tile colour (start)',
      type: 'string',
      description: 'Hex colour such as #137A72. Used when there is no image.',
      hidden: ({document}) => !uses(document, 'colorFrom'),
      validation: hexRule,
    }),
    defineField({
      name: 'colorTo',
      title: 'Tile colour (end of gradient)',
      type: 'string',
      hidden: ({document}) => !uses(document, 'colorTo'),
      validation: hexRule,
    }),
  ],
  orderings: [{title: 'Order', name: 'position', by: [{field: 'position', direction: 'asc'}]}],
  preview: {
    select: {title: 'title', slot: 'slot', enabled: 'enabled', startDate: 'startDate', endDate: 'endDate', sponsor: 'sponsor._ref', media: 'image'},
    prepare: ({title, slot, enabled, startDate, endDate, sponsor, media}) => ({
      title: title || '(no name)',
      subtitle: [campaignStatus({slot, enabled, startDate, endDate, sponsor}).label, SPONSOR_SLOTS[slot]?.label || 'No place chosen'].join(' · '),
      media,
    }),
  },
}), ['resourceType', 'position', 'logoText', 'website', 'colorFrom', 'colorTo', 'id'], {idPrefix: 'sponsor'})

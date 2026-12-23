// One sponsor placement. Every slot uses the same document type; the slot
// decides which fields are shown and how long they may be (rules.js).
// Published as backend/config/sponsors.json -> api/v1/sponsors.json.

import {defineField, defineType} from 'sanity'
import {FUNDING_TYPES, SPONSOR_SLOTS} from './rules.js'
import {API_VERSION, hexRule, httpsRule, idRule, imageRule, maxPerGroup, textRule, websiteRule} from './validators.js'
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
  label: 'Sponsored Posts and Spotlight: the sponsor\'s name, shown above the headline (for example Zoho). Sponsored listings: the kind of funding and the place, for example "Trade finance · UAE-wide". Other slots: for example "Sponsored" or "Podcast".',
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

export const sponsorItem = defineType({
  name: 'sponsorItem',
  title: 'Sponsor placement',
  type: 'document',
  validation: maxPerGroup({
    type: 'sponsorItem',
    field: 'slot',
    max: (doc) => rulesFor(doc)?.maxItems ?? Infinity,
    label: (doc) => `"${rulesFor(doc)?.label}"`,
  }),
  fields: [
    defineField({
      name: 'slot',
      title: 'Where it appears',
      type: 'string',
      options: {
        list: Object.entries(SPONSOR_SLOTS).map(([value, r]) => ({value, title: r.label})),
        layout: 'radio',
      },
      description: 'Each area of the site accepts different fields.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'enabled',
      title: 'Show on the site',
      type: 'boolean',
      initialValue: true,
      description: 'Switch off to take a placement down without deleting it.',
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
        rule.custom(async (value, context) => {
          const doc = context.document
          const r = rulesFor(doc)
          if (!r?.topic) return true
          if (!value) return r.topic === 'required' ? 'Choose the type of funding this firm sponsors.' : true
          if (!FUNDING_TYPES.some((t) => t.value === value)) return 'Choose one of the listed types.'
          if (r.topic !== 'required' || doc.enabled === false) return true
          // One sponsor per type: the site refuses a second one, so stop it here, before it is published.
          const id = doc._id.replace(/^drafts\./, '')
          const taken = await context.getClient({apiVersion: API_VERSION}).fetch(
            'count(*[_type == "sponsorItem" && slot == $slot && topic == $topic && enabled != false && !(_id in [$id, $draftId]) && !(_id in path("drafts.**"))])',
            {slot: doc.slot, topic: value, id, draftId: `drafts.${id}`},
          )
          return taken ? 'This type already has a sponsor. Switch that one off first.' : true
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
      description: 'https:// only. Leave empty for a placeholder that is not clickable.',
      validation: (rule) => httpsRule(rule),
    }),
    defineField({
      name: 'image',
      title: 'Logo or image',
      type: 'image',
      description: 'PNG, JPG or WebP up to 500 KB.',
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
    select: {title: 'title', slot: 'slot', enabled: 'enabled', media: 'image'},
    prepare: ({title, slot, enabled, media}) => ({
      title: title || '(no name)',
      subtitle: [SPONSOR_SLOTS[slot]?.label || 'No slot', enabled === false ? 'hidden' : null].filter(Boolean).join(' · '),
      media,
    }),
  },
})

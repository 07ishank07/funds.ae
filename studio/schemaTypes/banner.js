// The photo banners of All News, Jobs and Watch & Learn: one fixed document each, starting with today's banner
// (PAGE_BANNERS in rules.js). Two older placements, the Finance Careers banner and the Grants & Funding card, are on no page
// and stay in the Archive. One document per placement. Published as backend/config/content.json -> api/v1/content.json (banners), which js/fundsae-connector.js
// puts into each banner. Unpublished, hidden or outside its dates, the built-in banner shows.
// Limits: BANNER_LIMITS, BANNER_PLACEMENTS and BANNER_TARGETS in rules.js (equal to the backend's).
//
// Privacy: public content (readable by anyone). No personal details; a photo needs its credit and licence.

import {defineField, defineType} from 'sanity'
import {BANNER_LIMITS, BANNER_PLACEMENTS, BANNER_TARGETS, IMAGE_TYPES, PAGE_BANNERS} from './rules.js'
import {API_VERSION, maxPerGroup, textRule} from './validators.js'

/** PNG, JPG or WebP up to BANNER_LIMITS.imageMaxBytes. */
const bannerImageRule = (rule) =>
  rule.custom(async (value, context) => {
    const ref = value?.asset?._ref
    if (!ref) return true
    const asset = await context.getClient({apiVersion: API_VERSION}).fetch('*[_id == $ref][0]{mimeType, size}', {ref})
    if (!asset) return true
    if (!IMAGE_TYPES.includes(asset.mimeType)) return 'Use a PNG, JPG or WebP image (not SVG or GIF).'
    if (asset.size > BANNER_LIMITS.imageMaxBytes) return `This image is ${Math.round(asset.size / 1024)} KB; the limit is ${BANNER_LIMITS.imageMaxBytes / 1024} KB.`
    return true
  })

/** One of the three page banners, whose button moves down its own page. */
const onPage = (doc) => Object.hasOwn(PAGE_BANNERS, doc?.placement || '')
const ARABIC_HINT = 'Optional. Shown to Arabic readers. Leave empty to use the built-in Arabic, which exists only for the original wording.'

const placementLabel = (value) => (BANNER_PLACEMENTS.find((p) => p.value === value) || {}).title || value

const arabic = (name, title, limit) =>
  defineField({name, title, type: 'string', description: ARABIC_HINT, hidden: ({document}) => !onPage(document), validation: (rule) => textRule(rule, limit, {required: false})})

export const banner = defineType({
  name: 'banner',
  title: 'Banner',
  type: 'document',
  description: 'Shown on the public website and readable by anyone: no personal details. A photo needs its credit and licence.',
  validation: (rule) => [
    maxPerGroup({type: 'banner', field: 'placement', max: 1, label: (doc) => `The ${placementLabel(doc.placement)}`})(rule),
    rule.custom((doc) => {
      if (!doc) return true
      if (doc.image?.asset && !doc.credit) return 'Add the photo credit and licence before publishing.'
      if (doc.image?.asset && !doc.imageAlt) return 'Describe the photo for people who cannot see it.'
      if (!onPage(doc) && !doc.eyebrow) return 'Add the small label.'
      if (!onPage(doc) && Boolean(doc.buttonLabel) !== Boolean(doc.buttonTarget)) return 'Set the button text and the page it opens together, or neither.'
      if (doc.startDate && doc.endDate && doc.endDate < doc.startDate) return 'The end date is before the start date.'
      return true
    }),
  ],
  fields: [
    defineField({
      name: 'placement',
      title: 'Which banner',
      type: 'string',
      options: {list: BANNER_PLACEMENTS, layout: 'radio'},
      hidden: ({document}) => onPage(document),
      validation: (rule) => rule.required(),
    }),
    defineField({name: 'eyebrow', title: 'Small label', type: 'string', description: 'For example "Finance Careers".', hidden: ({document}) => onPage(document), validation: (rule) => textRule(rule, BANNER_LIMITS.eyebrow, {required: false})}),
    defineField({name: 'title', title: 'Heading', type: 'string', validation: (rule) => textRule(rule, BANNER_LIMITS.title)}),
    arabic('titleAr', 'Heading in Arabic', BANNER_LIMITS.title),
    defineField({
      name: 'text',
      title: 'One line of text',
      type: 'text',
      rows: 2,
      description: 'Optional.',
      validation: (rule) => textRule(rule, BANNER_LIMITS.text, {required: false}),
    }),
    arabic('textAr', 'One line of text in Arabic', BANNER_LIMITS.text),
    defineField({name: 'buttonLabel', title: 'Button text', type: 'string', description: 'Leave empty to keep the built-in words.', validation: (rule) => textRule(rule, BANNER_LIMITS.buttonLabel, {required: false})}),
    arabic('buttonLabelAr', 'Button text in Arabic', BANNER_LIMITS.buttonLabel),
    defineField({
      name: 'buttonTarget',
      title: 'Button opens',
      type: 'string',
      hidden: ({document}) => onPage(document),
      options: {list: Object.entries(BANNER_TARGETS).map(([value, t]) => ({value, title: t.title}))},
    }),
    defineField({
      name: 'image',
      title: 'Photo',
      type: 'image',
      description: `PNG, JPG or WebP up to ${BANNER_LIMITS.imageMaxBytes / 1024} KB. Wide, 1200 px or more, with the subject on the right: the words cover the left. Leave empty to keep the built-in photo. Only use photos you are licensed to use.`,
      options: {hotspot: true},
      validation: bannerImageRule,
    }),
    defineField({name: 'imageAlt', title: 'Photo description', type: 'string', validation: (rule) => textRule(rule, BANNER_LIMITS.imageAlt, {required: false})}),
    defineField({
      name: 'credit',
      title: 'Photo credit and licence',
      type: 'string',
      description: 'For example "Photo: Jane Smith, Unsplash Licence". Kept with the banner for the licence record.',
      validation: (rule) => textRule(rule, BANNER_LIMITS.credit, {required: false}),
    }),
    defineField({name: 'startDate', title: 'Show from', type: 'date', description: 'Optional. Leave empty to show straight away.'}),
    defineField({name: 'endDate', title: 'Show until', type: 'date', description: 'Optional. After this date the built-in banner shows again.'}),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  preview: {
    select: {placement: 'placement', title: 'title', enabled: 'enabled', media: 'image'},
    prepare: ({placement, title, enabled, media}) => ({
      title: `${placementLabel(placement) || '(choose the banner)'}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: title,
      media,
    }),
  },
})

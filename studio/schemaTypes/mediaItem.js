// One item of the Watch & Learn library (Videos & Podcasts page: Videos, Podcasts, Interviews and Events tabs). Items
// with a summary or topics get their own page (PodcastEpisode.dc.html?ep=<id>). The site links out to where the item
// is hosted (YouTube, Spotify, Apple Podcasts or any https page); nothing is embedded.
// Published as backend/config/content.json -> api/v1/content.json (media).
//
// Privacy: everything here is public. Name guests by their role ("CEO of a Gulf logistics group") unless they agreed
// to be named.

import {defineArrayMember, defineField, defineType} from 'sanity'
import {withMoreOptions} from './simple.js'
import {MEDIA_KINDS, MEDIA_LIMITS} from './rules.js'
import {NEWS_PILLAR_LABELS, NEWS_PILLARS} from './newsRules.js'
import {httpsRule, idRule, imageRule, maxPerGroup, textRule} from './validators.js'

const kindTitle = (value) => (MEDIA_KINDS.find((k) => k.value === value) || {}).title || value
const THUMBS = Array.from({length: MEDIA_LIMITS.thumbs}, (_, i) => ({value: i + 1, title: `Colour ${i + 1}`}))

export const mediaItem = withMoreOptions(defineType({
  name: 'mediaItem',
  title: 'Video or podcast',
  type: 'document',
  description: 'One card on the Videos & Podcasts page. Shown on the public site and readable by anyone.',
  validation: maxPerGroup({type: 'mediaItem', field: '_type', max: MEDIA_LIMITS.maxItems, label: () => 'The Videos & Podcasts library'}),
  fields: [
    defineField({
      name: 'kind',
      title: 'Kind',
      type: 'string',
      description: 'Decides the tab it appears in.',
      options: {list: MEDIA_KINDS, layout: 'radio', direction: 'horizontal'},
      initialValue: 'video',
      validation: (rule) => rule.required(),
    }),
    defineField({name: 'title', title: 'Title', type: 'string', validation: (rule) => textRule(rule, MEDIA_LIMITS.title)}),
    defineField({name: 'id', title: 'Id', type: 'slug', description: 'Part of the episode page address; keep it once published.', options: {source: 'title', maxLength: 61}, validation: idRule}),
    defineField({
      name: 'series',
      title: 'Series or show',
      type: 'string',
      description: 'For example "The Capital Briefing" or "The Funds.ae Podcast".',
      validation: (rule) => textRule(rule, MEDIA_LIMITS.series),
    }),
    defineField({name: 'date', title: 'Date', type: 'date', description: 'Release date; the newest show first.', validation: (rule) => rule.required()}),
    defineField({
      name: 'duration',
      title: 'Length',
      type: 'string',
      description: 'For example "14:32" or "38 min".',
      validation: (rule) => textRule(rule, MEDIA_LIMITS.duration),
    }),
    defineField({
      name: 'label',
      title: 'Guest role or format',
      type: 'string',
      description: 'Optional. Interviews: the guest\'s role ("CEO, Gulf logistics group"). Events: the format ("Panel discussion").',
      validation: (rule) => textRule(rule, MEDIA_LIMITS.label, {required: false}),
    }),
    defineField({
      name: 'url',
      title: 'Link to watch or listen',
      type: 'url',
      description: 'The https page where it is hosted (YouTube, Spotify, Apple Podcasts…). Leave empty to show "coming soon".',
      validation: (rule) => httpsRule(rule),
    }),
    defineField({
      name: 'summary',
      title: 'Summary',
      type: 'text',
      rows: 4,
      description: `Optional, in your own words (up to ${MEDIA_LIMITS.summary[1]} characters). With a summary or topics the item gets its own page.`,
      validation: (rule) => textRule(rule, MEDIA_LIMITS.summary, {required: false}),
    }),
    defineField({
      name: 'topics',
      title: 'In this episode',
      type: 'array',
      description: `Optional: up to ${MEDIA_LIMITS.topics} short lines on what it covers.`,
      of: [defineArrayMember({type: 'string', validation: (rule) => textRule(rule, MEDIA_LIMITS.topic)})],
      validation: (rule) => rule.max(MEDIA_LIMITS.topics),
    }),
    defineField({
      name: 'image',
      title: 'Picture',
      type: 'image',
      description: 'Optional: shown on Watch & Learn and in Top Videos on the home page. PNG, JPG or WebP up to 500 KB, wide (16:9, 1200 px or more). Use your own picture or one you have the rights to; without one the site shows a stock photo.',
      options: {accept: 'image/png,image/jpeg,image/webp'},
      validation: imageRule,
    }),
    defineField({
      name: 'thumb',
      title: 'Card colour',
      type: 'number',
      description: 'The colour of the item\'s picture block on its own page and under "More episodes" (the site draws it; no image needed).',
      options: {list: THUMBS},
      initialValue: 1,
      validation: (rule) => rule.required().integer().min(1).max(MEDIA_LIMITS.thumbs),
    }),
    defineField({
      name: 'pillar',
      title: 'News pillar',
      type: 'string',
      description: 'Optional: shown as a small label.',
      options: {list: NEWS_PILLARS.map((value) => ({value, title: NEWS_PILLAR_LABELS[value]}))},
    }),
    defineField({
      name: 'sponsored',
      title: 'Sponsored',
      type: 'boolean',
      initialValue: false,
      description: 'Tick when it is part of a paid package (for example an Elite executive interview); the site labels it "Sponsored".',
    }),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Newest first', name: 'dateDesc', by: [{field: 'date', direction: 'desc'}]}],
  preview: {
    select: {title: 'title', kind: 'kind', series: 'series', date: 'date', url: 'url', sponsored: 'sponsored', enabled: 'enabled'},
    prepare: ({title, kind, series, date, url, sponsored, enabled}) => ({
      title: `${title || '(no title)'}${sponsored ? ' · Sponsored' : ''}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: [kindTitle(kind), series, date, url ? null : 'no link yet'].filter(Boolean).join(' · '),
    }),
  },
}), ['thumb', 'pillar', 'id'], {idPrefix: 'watch'})

// One person in the home page box "UAE Thought Leaders and Influencers". The first by order is the Top voice and
// leads with a picture; seven show, the rest wait for View All. Sold as an Elite placement: mark paid features as
// Sponsored. Published as backend/config/content.json -> api/v1/content.json (thoughtLeaders).
//
// Privacy: the dataset is public, so everything here can be read by anyone. List only people who agreed to be listed,
// with their public role. A photo is published only when "agreed to be listed and we may use this photo" is ticked.

import {defineField, defineType} from 'sanity'
import {LEADER_LIMITS} from './rules.js'
import {hexRule, httpsRule, idRule, imageRule, maxPerGroup, textRule} from './validators.js'

export const thoughtLeader = defineType({
  name: 'thoughtLeader',
  title: 'Thought leader',
  type: 'document',
  description: 'Shown on the public home page and readable by anyone: only people who agreed to be listed, with their public role.',
  validation: maxPerGroup({
    type: 'thoughtLeader',
    field: '_type',
    max: LEADER_LIMITS.maxItems,
    label: () => 'The Thought Leaders box',
  }),
  fields: [
    defineField({
      name: 'name',
      title: 'Name',
      type: 'string',
      description: 'The person or the firm, as they are publicly known.',
      validation: (rule) => textRule(rule, LEADER_LIMITS.name),
    }),
    defineField({name: 'id', title: 'Id', type: 'slug', options: {source: 'name', maxLength: 61}, validation: idRule}),
    defineField({
      name: 'role',
      title: 'Role or topic',
      type: 'string',
      description: 'One line, for example "Real estate funds analyst".',
      validation: (rule) => textRule(rule, LEADER_LIMITS.role),
    }),
    defineField({
      name: 'url',
      title: 'Link',
      type: 'url',
      description: 'Optional: their public profile (LinkedIn, X or their firm\'s page), https only.',
      validation: (rule) => httpsRule(rule),
    }),
    defineField({
      name: 'initials',
      title: 'Initials',
      type: 'string',
      description: 'Shown in the round avatar when there is no photo. Leave empty to use the first letters of the name.',
      validation: (rule) =>
        textRule(rule, LEADER_LIMITS.initials, {required: false}).regex(/^[A-Z0-9]+$/, {name: 'capital letters'}),
    }),
    defineField({name: 'color', title: 'Avatar colour', type: 'string', description: 'Optional, for example #0E3A43.', validation: hexRule}),
    defineField({
      name: 'photo',
      title: 'Photo',
      type: 'image',
      description: 'Optional. PNG, JPG or WebP up to 500 KB. The Top voice (first in the list) shows it large; the others keep the initials.',
      options: {accept: 'image/png,image/jpeg,image/webp'},
      validation: (rule) =>
        imageRule(rule).custom((value, context) =>
          value?.asset && context.document?.photoConsent !== true
            ? 'Tick "This person agreed to be listed and we may use this photo" before adding a photo.'
            : true,
        ),
    }),
    defineField({
      name: 'photoAlt',
      title: 'Photo description',
      type: 'string',
      description: 'For people who cannot see the photo, for example "Dina Karam speaking at a conference".',
      hidden: ({document}) => !document?.photo,
      validation: (rule) => textRule(rule, LEADER_LIMITS.photoAlt, {required: false}),
    }),
    defineField({
      name: 'photoConsent',
      title: 'This person agreed to be listed and we may use this photo',
      type: 'boolean',
      initialValue: false,
      description: 'Required for a photo. Keep their written agreement on file.',
    }),
    defineField({
      name: 'sponsored',
      title: 'Sponsored',
      type: 'boolean',
      initialValue: false,
      description: 'Tick when this listing is part of a paid package; the site labels it "Sponsored".',
    }),
    defineField({name: 'position', title: 'Order', type: 'number', initialValue: 10, description: 'Lowest first; the first is the Top voice.', validation: (rule) => rule.integer().min(0).max(999)}),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Order', name: 'position', by: [{field: 'position', direction: 'asc'}]}],
  preview: {
    select: {title: 'name', role: 'role', media: 'photo', sponsored: 'sponsored', enabled: 'enabled', position: 'position'},
    prepare: ({title, role, media, sponsored, enabled, position}) => ({
      title: `${title || '(no name)'}${sponsored ? ' · Sponsored' : ''}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: [role, Number.isFinite(position) ? `order ${position}` : null].filter(Boolean).join(' · '),
      media,
    }),
  },
})

// Site settings: one fixed document ("siteSettings") for things that are not tied to one page.
//   - Footer tagline: the short line beside the logo in every page's footer.
// Published as backend/config/content.json -> api/v1/content.json (settings). Limits: SETTINGS_LIMITS in rules.js.
//
// Privacy: public content (readable by anyone). No personal details.

import {defineField, defineType} from 'sanity'
import {SETTINGS_LIMITS} from './rules.js'
import {textRule} from './validators.js'

export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  description: 'Readable by anyone: no personal details.',
  fields: [
    defineField({
      name: 'footerTagline',
      title: 'Footer tagline',
      type: 'string',
      description: 'The short line beside the logo in the footer of every page, for example "Discover. Connect. Grow."',
      validation: (rule) => textRule(rule, SETTINGS_LIMITS.footerTagline, {required: false}),
    }),
  ],
  preview: {prepare: () => ({title: 'Site settings'})},
})

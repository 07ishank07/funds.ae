// The home page layout: one fixed document ("homePage"). It holds the page itself, not its content: the heading, line
// under it and link text of every section, the order of the sections and which ones show. Top News always comes first and
// also takes the pinned story. Published as backend/config/content.json -> api/v1/content.json (homePage), which
// js/fundsae-connector.js applies to frontend_demo/this.html. With nothing published the page keeps its built-in layout,
// which is also what a new document starts with (HOME_SECTIONS in rules.js; backend/test/homePage.test.js compares them).
//
// Privacy: public content (readable by anyone). The story pin stores only the story's reference; no personal details.

import {defineArrayMember, defineField, defineType} from 'sanity'
import {HOME_PAGE_LIMITS, HOME_SECTIONS, HOME_TOP_TITLE} from './rules.js'
import {textRule} from './validators.js'

const sectionOf = (id) => HOME_SECTIONS.find((s) => s.value === id)
const ARABIC_HINT = 'Optional. Shown to Arabic readers. Leave empty to use the built-in Arabic, which exists only for the original wording.'

const homeSection = defineArrayMember({
  name: 'homeSection',
  title: 'Section',
  type: 'object',
  fields: [
    // Which section this is: set once, never edited.
    defineField({name: 'id', title: 'Section', type: 'string', readOnly: true, hidden: true, validation: (rule) => rule.required()}),
    defineField({name: 'show', title: 'Show on the site', type: 'boolean', initialValue: true, description: 'Switch off to hide the whole section. Its content is kept.'}),
    defineField({name: 'title', title: 'Heading', type: 'string', validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.title)}),
    defineField({name: 'titleAr', title: 'Heading in Arabic', type: 'string', description: ARABIC_HINT, validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.title, {required: false})}),
    defineField({
      name: 'intro',
      title: 'Line under the heading',
      type: 'text',
      rows: 2,
      description: 'Leave empty for no line.',
      hidden: ({parent}) => !sectionOf(parent?.id)?.intro,
      validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.intro, {required: false}),
    }),
    defineField({
      name: 'introAr',
      title: 'Line under the heading, in Arabic',
      type: 'text',
      rows: 2,
      description: ARABIC_HINT,
      hidden: ({parent}) => !sectionOf(parent?.id)?.intro,
      validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.intro, {required: false}),
    }),
    defineField({
      name: 'linkText',
      title: 'Link text',
      type: 'string',
      description: 'The link beside the heading. The site adds the arrow, and the page it opens stays the same. Leave empty for no link.',
      hidden: ({parent}) => !sectionOf(parent?.id)?.link,
      validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.linkText, {required: false}),
    }),
    defineField({
      name: 'linkTextAr',
      title: 'Link text in Arabic',
      type: 'string',
      description: ARABIC_HINT,
      hidden: ({parent}) => !sectionOf(parent?.id)?.link,
      validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.linkText, {required: false}),
    }),
  ],
  preview: {
    select: {id: 'id', title: 'title', show: 'show'},
    prepare: ({id, title, show}) => {
      const original = sectionOf(id)?.title
      return {
        title: title || original || '(no heading)',
        subtitle: [show === false ? 'Hidden' : 'Shown', original && title && title !== original ? `was ${original}` : null].filter(Boolean).join(' · '),
      }
    },
  },
})

export const homePage = defineType({
  name: 'homePage',
  title: 'Home page layout',
  type: 'document',
  description: 'The headings and the order of the home page. Readable by anyone: no personal details.',
  fields: [
    defineField({
      name: 'topNewsTitle',
      title: 'Top News: heading',
      type: 'string',
      description: 'Top News is always the first section.',
      initialValue: HOME_TOP_TITLE,
      validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.title),
    }),
    defineField({name: 'topNewsTitleAr', title: 'Top News: heading in Arabic', type: 'string', description: ARABIC_HINT, validation: (rule) => textRule(rule, HOME_PAGE_LIMITS.title, {required: false})}),
    defineField({
      name: 'topUaeStory',
      title: "Top News: Editor's selection",
      type: 'reference',
      to: [{type: 'newsArticle'}],
      weak: true,
      description: 'Optional. Pick a published UAE story for the large place at the top. Leave empty to show the first featured story, or else the newest.',
      options: {filter: 'status == "published" && defined(storyId)', disableNew: true},
    }),
    defineField({
      name: 'sections',
      title: 'The other sections, from top to bottom',
      type: 'array',
      description: 'Drag to change the order. Open one to rename or hide it. What each section shows is edited in its own place under Home page.',
      of: [homeSection],
      options: {disableActions: ['add', 'addBefore', 'addAfter', 'duplicate', 'remove', 'copy'], collapseItemsAfter: false},
      initialValue: HOME_SECTIONS.map((s) => ({
        _type: 'homeSection',
        _key: s.value,
        id: s.value,
        show: true,
        title: s.title,
        ...(s.intro ? {intro: s.intro} : {}),
        ...(s.link ? {linkText: s.link} : {}),
      })),
      validation: (rule) => [
        rule.required().custom((value) => {
          const ids = (value || []).map((s) => s?.id)
          const complete = ids.length === HOME_SECTIONS.length && HOME_SECTIONS.every((s) => ids.includes(s.value))
          return complete ? true : 'Every section must be here exactly once. Switch off "Show on the site" to hide one.'
        }),
        rule
          .custom((value) => ((value || []).some((s) => s?.id === 'spotlight' && s.show === false) ? 'Spotlight is hidden: the sponsors who paid for it will not show on the home page.' : true))
          .warning(),
      ],
    }),
  ],
  preview: {prepare: () => ({title: 'Home page layout'})},
})

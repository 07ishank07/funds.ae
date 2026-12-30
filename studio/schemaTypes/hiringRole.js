// One role in the home page section "Jobs & Internships": jobs under "Who's Hiring in Private Capital?" (twelve show),
// graduate roles and internships under "Graduate & Internship Opportunities" (six show), lowest order first. The Jobs page shows all of them. Each opens the employer's own job or careers page in a new tab. Published as
// backend/config/content.json -> api/v1/content.json (whosHiring).
//
// Typed in by editors from the employer's own careers page: never copied from job boards or job feeds.
// Privacy: the dataset is public, so everything here can be read by anyone. Firms and roles only, never a person.

import {defineField, defineType} from 'sanity'
import {withMoreOptions} from './simple.js'
import {HIRING_LEVELS, HIRING_LIMITS} from './rules.js'
import {showDate, uaeToday} from './campaignRules.js'
import {hexRule, httpsRule, idRule, maxPerGroup, maybeDuplicate, textRule} from './validators.js'

export const hiringRole = withMoreOptions(defineType({
  name: 'hiringRole',
  title: 'Job or internship',
  type: 'document',
  description: "Shown on the public home page and readable by anyone: a firm's open role, linking to the firm's own job page.",
  validation: maxPerGroup({
    type: 'hiringRole',
    field: '_type',
    max: HIRING_LIMITS.maxItems,
    label: () => "Who's Hiring",
  }),
  fields: [
    defineField({
      name: 'role',
      title: 'Role',
      type: 'string',
      description: 'As the employer names it, for example "Vice President, Private Credit".',
      validation: (rule) => [
        textRule(rule, HIRING_LIMITS.role),
        maybeDuplicate({
          type: 'hiringRole',
          name: 'role',
          match: 'lower(role) == $role && lower(employer) == $employer && lower(city) == $city',
          params: (d) => d.role && d.employer && d.city && {role: d.role.trim().toLowerCase(), employer: d.employer.trim().toLowerCase(), city: d.city.trim().toLowerCase()},
        })(rule),
      ],
    }),
    defineField({
      name: 'level',
      title: 'Kind of role',
      type: 'string',
      description: 'Jobs show under "Who\'s Hiring"; graduate roles and internships show under "Graduate & Internship Opportunities". Empty counts as a job.',
      options: {list: HIRING_LEVELS, layout: 'radio', direction: 'horizontal'},
      initialValue: 'experienced',
    }),
    defineField({name: 'city', title: 'City', type: 'string', description: 'For example "Abu Dhabi" or "Remote".', validation: (rule) => textRule(rule, HIRING_LIMITS.city)}),
    defineField({name: 'employer', title: 'Employer', type: 'string', description: 'The firm, as it is publicly known.', validation: (rule) => textRule(rule, HIRING_LIMITS.employer)}),
    defineField({name: 'id', title: 'Id', type: 'slug', options: {source: (doc) => `${doc.employer || ''} ${doc.role || ''}`, maxLength: 61}, validation: idRule}),
    defineField({
      name: 'url',
      title: 'Link to the role',
      type: 'url',
      description: "The employer's own job page or careers page (https). It opens in a new tab.",
      validation: (rule) => httpsRule(rule, {required: true}),
    }),
    defineField({
      name: 'initials',
      title: 'Logo initials',
      type: 'string',
      description: 'Shown in the small square instead of a logo. Leave empty to use the first letters of the employer.',
      validation: (rule) => textRule(rule, HIRING_LIMITS.initials, {required: false}).regex(/^[A-Z0-9]+$/, {name: 'capital letters'}),
    }),
    defineField({name: 'color', title: 'Square colour', type: 'string', description: 'Optional, for example #0B3D5C.', validation: hexRule}),
    defineField({name: 'endDate', title: 'Take down after', type: 'date', description: 'Optional: the closing date. The role leaves the site the day after.'}),
    defineField({name: 'position', title: 'Order', type: 'number', initialValue: 10, description: 'Lowest first; the first twelve jobs and the first six graduate roles and internships show on the home page, and all of them on the Jobs page.', validation: (rule) => rule.integer().min(0).max(999)}),
    defineField({name: 'enabled', title: 'Show on the site', type: 'boolean', initialValue: true}),
  ],
  orderings: [{title: 'Order', name: 'position', by: [{field: 'position', direction: 'asc'}]}],
  preview: {
    select: {role: 'role', level: 'level', city: 'city', employer: 'employer', enabled: 'enabled', endDate: 'endDate'},
    prepare: ({role, level, city, employer, enabled, endDate}) => ({
      title: `${role || '(no role)'}${city ? `, ${city}` : ''}${enabled === false ? ' (hidden)' : ''}`,
      subtitle: [employer, level === 'graduate' || level === 'internship' ? HIRING_LEVELS.find((l) => l.value === level).title : null, endDate ? `${endDate < uaeToday() ? 'closed' : 'until'} ${showDate(endDate)}` : null].filter(Boolean).join(' · '),
    }),
  },
}), ['initials', 'color', 'position', 'id'], {idPrefix: 'job'})

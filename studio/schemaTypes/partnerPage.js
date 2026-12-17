// The words of the Partner with us page around the packages: the headline, "Our readers", the "Be seen." benefits,
// the contact details and the Contact us form's Subject menu. One fixed document (id partnerPage); unpublished, the
// page keeps its built-in copy. Published as backend/config/content.json -> api/v1/content.json (partnerPage).
//
// Privacy: the dataset is public. Use a role mailbox (partners@…) and the office address, never a person's name,
// phone number or personal email.

import {defineArrayMember, defineField, defineType} from 'sanity'
import {PARTNER_PAGE_LIMITS as L} from './rules.js'
import {textRule} from './validators.js'

const lines = (name, title, description, [min, max], item) =>
  defineField({
    name,
    title,
    type: 'array',
    description,
    of: [defineArrayMember({type: 'string', validation: (rule) => textRule(rule, item)})],
    validation: (rule) => rule.required().min(min).max(max).unique(),
  })

export const partnerPage = defineType({
  name: 'partnerPage',
  title: 'Partner with us page copy',
  type: 'document',
  description: 'Shown on the public Partner with us page and readable by anyone. No personal details.',
  fields: [
    defineField({
      name: 'headline',
      title: 'Headline',
      type: 'string',
      description: 'For example "Put your firm in front of the region\'s capital, every day."',
      validation: (rule) => textRule(rule, L.headline),
    }),
    defineField({
      name: 'highlight',
      title: 'Words to highlight',
      type: 'string',
      description: 'Optional: words from the headline shown in the accent colour, for example "region\'s capital".',
      validation: (rule) =>
        textRule(rule, L.highlight, {required: false}).custom((value, context) =>
          !value || (context.document?.headline || '').includes(value) ? true : 'Use words that appear in the headline.',
        ),
    }),
    lines('readers', 'Our readers', 'The groups who read Funds.ae, one per line (shown as chips).', L.readers, L.reader),
    lines('benefits', '"Be seen." benefits', 'Short lines in the photo banner above the contact form.', L.benefits, L.benefit),
    defineField({
      name: 'enquiriesEmail',
      title: 'Enquiries email',
      type: 'string',
      description: 'A role mailbox such as partners@funds.ae, never a personal address.',
      validation: (rule) => rule.required().email(),
    }),
    defineField({name: 'officeName', title: 'Office name', type: 'string', description: 'The company name, for example "Funds.ae Media Ltd".', validation: (rule) => textRule(rule, L.officeName)}),
    defineField({name: 'officeAddress', title: 'Office address', type: 'string', description: 'One line.', validation: (rule) => textRule(rule, L.officeAddress)}),
    lines(
      'subjects',
      'Contact form subjects',
      'The choices in the Subject menu. The first is chosen when someone presses a package\'s button, so keep the partnerships one first.',
      L.subjects,
      L.subject,
    ),
  ],
  preview: {prepare: () => ({title: 'Partner with us page copy'})},
})

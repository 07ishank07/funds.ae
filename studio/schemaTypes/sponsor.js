// A sponsor: the firm behind one or more campaigns (sponsorItem), with the details that must stay private: who to
// contact, what was agreed, prices and notes.
//
// Privacy: the dataset is public, so a sponsor lives under a private "sponsors.<id>" id (made by "Add a sponsor" in
// structure.js), which is never shown to anonymous readers. The website receives only the logo and website, and only
// through a running campaign (backend/src/cms/queries.js). Contacts, prices and notes are never requested by any script.

import {defineArrayMember, defineField, defineType} from 'sanity'
import {httpsRule, imageRule} from './validators.js'

export const SPONSOR_ID_PATH = 'sponsors'

export const sponsor = defineType({
  name: 'sponsor',
  title: 'Sponsor',
  type: 'document',
  description: 'Private: only people who can sign in to this Studio see the contact, prices and notes. The logo and website show on the site with a campaign.',
  validation: (rule) =>
    rule.custom((doc) =>
      !doc || new RegExp(`^(drafts\\.)?${SPONSOR_ID_PATH}\\.`).test(doc._id) ? true : 'This record would be public. Delete it and use Sponsors & campaigns > Add a sponsor.',
    ),
  fields: [
    defineField({name: 'name', title: 'Company name', type: 'string', validation: (rule) => rule.required().max(80)}),
    defineField({
      name: 'logo',
      title: 'Logo',
      type: 'image',
      description: 'PNG, JPG or WebP up to 500 KB. Used by every campaign that has no picture of its own.',
      options: {accept: 'image/png,image/jpeg,image/webp'},
      validation: imageRule,
    }),
    defineField({name: 'website', title: 'Website', type: 'url', description: 'Starts with https://. Used by every campaign that has no link of its own.', validation: (rule) => httpsRule(rule)}),
    defineField({name: 'contact', title: 'Who to talk to', type: 'string', description: 'Private.', validation: (rule) => rule.max(120)}),
    defineField({name: 'email', title: 'Email', type: 'string', description: 'Private.', validation: (rule) => rule.email()}),
    defineField({name: 'phone', title: 'Phone', type: 'string', description: 'Private.', validation: (rule) => rule.max(40)}),
    defineField({
      name: 'agreements',
      title: 'What was agreed',
      type: 'array',
      description: 'Private. One line for each deal.',
      of: [
        defineArrayMember({
          name: 'agreement',
          title: 'Agreement',
          type: 'object',
          fields: [
            defineField({name: 'what', title: 'What they bought', type: 'string', description: 'For example "Page sponsor, January to March".', validation: (rule) => rule.required().max(120)}),
            defineField({name: 'price', title: 'Price (AED)', type: 'number', validation: (rule) => rule.min(0)}),
            defineField({name: 'per', title: 'Charged', type: 'string', options: {list: ['Once', 'Each month', 'Each quarter', 'Each year'], layout: 'radio', direction: 'horizontal'}}),
            defineField({name: 'payment', title: 'Payment', type: 'string', options: {list: ['Not invoiced', 'Invoiced', 'Paid'], layout: 'radio', direction: 'horizontal'}, initialValue: 'Not invoiced'}),
            defineField({name: 'notes', title: 'Notes', type: 'text', rows: 2, validation: (rule) => rule.max(1000)}),
          ],
          preview: {
            select: {what: 'what', price: 'price', per: 'per', payment: 'payment'},
            prepare: ({what, price, per, payment}) => ({
              title: what || '(no description)',
              subtitle: [Number.isFinite(price) ? `AED ${price.toLocaleString('en')}${per ? `, ${per.toLowerCase()}` : ''}` : null, payment].filter(Boolean).join(' · '),
            }),
          },
        }),
      ],
    }),
    defineField({name: 'notes', title: 'Private notes', type: 'text', rows: 4, validation: (rule) => rule.max(4000)}),
  ],
  orderings: [{title: 'Name', name: 'name', by: [{field: 'name', direction: 'asc'}]}],
  preview: {
    select: {title: 'name', website: 'website', media: 'logo'},
    prepare: ({title, website, media}) => ({title: title || '(no name)', subtitle: website ? website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '') : 'No website yet', media}),
  },
})

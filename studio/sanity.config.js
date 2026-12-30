// funds.ae content studio: one place to run the site's content (structure.js is the menu, "Start here" the overview).
// Publishing triggers the "Publish content"
// GitHub Action, which validates everything again and updates the site.
// See docs/SANITY-CMS-GUIDE.md and docs/NEWS-REVIEW-GUIDE.md.

import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {visionTool} from '@sanity/vision'
import {schemaTypes} from './schemaTypes/index.js'
import {bannerTemplates, defaultDocumentNode, hiringTemplates, pageTemplates, sponsorTemplates, structure} from './structure.js'
import {FetchNewsNowAction, newsWorkflowActions, withNewsSave} from './actions/newsActions.jsx'
import {jobWorkflowActions, withJobSave} from './actions/jobActions.jsx'
import {fundWorkflowActions} from './actions/fundActions.jsx'
import {EndNowAction, RenewAction, makeCopyAction} from './actions/campaignActions.jsx'

const projectId = process.env.SANITY_STUDIO_PROJECT_ID
const dataset = process.env.SANITY_STUDIO_DATASET || 'production'
const SINGLETON_TYPES = new Set(['page', 'careersPage', 'homePage', 'homeHero', 'partnerPage'])
// Created by the importer, the submissions server or the seed, never from the "create" menu.
// Jobs and sponsors are created only with "Add a job" and "Add a sponsor", which give them a private id (jobs.<id>,
// sponsors.<id>).
const NO_CREATE_TYPES = new Set(['newsArticle', 'fundCandidate', 'newsAggregator', 'newsAggregatorState', 'newsPublishSignal', 'careersPage', 'jobPosting', 'homePage', 'homeHero', 'partnerPage', 'sponsor', 'banner'])
// Fixed documents that open filled in with today's page: their template carries the starting values (structure.js asks for
// it). They stay out of the "create" menu like the rest of NO_CREATE_TYPES (newDocumentOptions below).
const START_FILLED = new Set(['homePage', 'homeHero'])
// Types whose id must differ: "Make a copy" replaces Sanity's Duplicate, which would copy the id too. The word starts it.
const COPY = Object.fromEntries(
  Object.entries({sponsorItem: 'sponsor', event: 'event', fundingProgramme: 'programme', hiringRole: 'job', trackedFund: 'fund', mediaItem: 'watch'}).map(([type, prefix]) => [type, makeCopyAction(prefix)]),
)
// Written only by the importer or by the workflow actions.
const READ_ONLY_TYPES = new Set(['newsAggregatorState', 'newsPublishSignal'])

if (!projectId) {
  throw new Error('Set SANITY_STUDIO_PROJECT_ID in studio/.env (copy studio/.env.example).')
}

export default defineConfig({
  name: 'default',
  title: 'funds.ae',
  projectId,
  dataset,

  plugins: [
    structureTool({structure, defaultDocumentNode}),
    // The GROQ playground is for developers; it is left out of the deployed Studio.
    ...(process.env.NODE_ENV === 'development' ? [visionTool({defaultApiVersion: '2025-02-19'})] : []),
  ],

  schema: {
    types: schemaTypes,
    templates: (previous) => [
      ...previous.filter((t) => t.schemaType !== 'page' && t.schemaType !== 'sponsorItem' && (!NO_CREATE_TYPES.has(t.schemaType) || START_FILLED.has(t.schemaType))),
      ...sponsorTemplates,
      ...hiringTemplates,
      ...bannerTemplates,
      ...pageTemplates,
    ],
  },

  document: {
    // Stories: "Save changes" (Sanity's publish, guarded), the workflow actions and "Discard changes".
    // No delete, duplicate or unpublish: provenance is kept, and taking a story down is Unpublish or Archive.
    // Pages are fixed documents (one per page): no "duplicate" and no "create new" from the global menu.
    actions: (previous, {schemaType}) => {
      if (schemaType === 'newsArticle') {
        const publish = previous.find(({action}) => action === 'publish')
        const discard = previous.find(({action}) => action === 'discardChanges')
        return [publish && withNewsSave(publish), ...newsWorkflowActions, discard].filter(Boolean)
      }
      // Jobs: "Save changes" (guarded), the job workflow actions, "Discard changes" and Delete.
      if (schemaType === 'jobPosting') {
        const publish = previous.find(({action}) => action === 'publish')
        const keep = previous.filter(({action}) => action === 'discardChanges' || action === 'delete')
        return [publish && withJobSave(publish), ...jobWorkflowActions, ...keep].filter(Boolean)
      }
      // Fund tracker proposals: "Save changes" (an editor's corrections), Add to tracker / Apply update, Dismiss.
      // No delete or duplicate: the importer prunes decided proposals after 90 days.
      if (schemaType === 'fundCandidate') {
        const publish = previous.find(({action}) => action === 'publish')
        const discard = previous.find(({action}) => action === 'discardChanges')
        return [...fundWorkflowActions, publish && {...publish, label: 'Save changes'}, discard].filter(Boolean)
      }
      if (schemaType === 'careersPage' || schemaType === 'homePage' || schemaType === 'homeHero' || schemaType === 'partnerPage' || schemaType === 'banner') return previous.filter(({action}) => !['duplicate', 'delete'].includes(action))
      if (COPY[schemaType]) {
        const actions = previous.map((a) => (a.action === 'duplicate' ? COPY[schemaType] : a))
        // Campaigns: Publish, then Renew and End now. Ended campaigns stay as the record of what ran.
        return schemaType === 'sponsorItem' ? [actions[0], RenewAction, EndNowAction, ...actions.slice(1)] : actions
      }
      if (schemaType === 'sponsor') return previous.filter(({action}) => action !== 'duplicate')
      if (schemaType === 'newsAggregator') return [FetchNewsNowAction]
      if (READ_ONLY_TYPES.has(schemaType)) return []
      return SINGLETON_TYPES.has(schemaType) ? previous.filter(({action}) => action !== 'duplicate') : previous
    },
    // The "create" menu offers one "Campaign"; each place's own list pre-fills its place.
    newDocumentOptions: (previous, {creationContext}) =>
      previous.filter(({templateId}) => !/^(page|banner)-/.test(templateId) && !NO_CREATE_TYPES.has(templateId) && !(creationContext?.type === 'global' && templateId.startsWith('sponsorItem-'))),
  },
})

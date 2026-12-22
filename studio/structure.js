// The Studio's left-hand menu, organised like the website: one group per page (Home, News (the six pillars),
// Grants & Funding, Watch & Learn, Events, Finance Careers, Partner with us), then Site-wide items. Every sponsor area appears exactly once.

import {PAGE_TITLES} from './schemaTypes/page.js'
import {PAGE_SLUGS, SPONSOR_SLOTS} from './schemaTypes/rules.js'
import {JOB_ID_PATH} from './schemaTypes/jobRules.js'

const byPosition = [{field: 'position', direction: 'asc'}]
const byOrder = [{field: 'displayOrder', direction: 'asc'}, {field: 'name', direction: 'asc'}]
const newest = [{field: 'importedAt', direction: 'desc'}]
const STORY = '_type == "newsArticle"'

/** One queue view: a filtered list of stories. Stories are never created by hand, so no "create" button. */
const storyList = (S, id, title, filter, ordering = newest) =>
  S.listItem()
    .id(id)
    .title(title)
    .child(S.documentTypeList('newsArticle').title(title).filter(`${STORY} && ${filter}`).defaultOrdering(ordering).initialValueTemplates([]))

/** Stories tagged with one category or from one source. */
const storiesFor = (S, type, title) =>
  S.listItem()
    .id(`by-${type}`)
    .title(title)
    .child(
      S.documentTypeList(type)
        .title(title)
        .defaultOrdering(type === 'newsSource' ? [{field: 'name', direction: 'asc'}] : byOrder)
        .child((refId) =>
          S.documentTypeList('newsArticle').title('Stories').filter(`${STORY} && references($refId)`).params({refId}).defaultOrdering(newest).initialValueTemplates([]),
        ),
    )

const newsQueue = (S) =>
  S.listItem()
    .id('news-review-queue')
    .title('News Review Queue')
    .child(
      S.list()
        .title('News Review Queue')
        .items([
          storyList(S, 'pending', 'Pending review', 'status == "pending_review"', [{field: 'priority', direction: 'desc'}, ...newest]),
          storyList(S, 'attention', 'Needs attention (unclassified or low confidence)', 'status == "pending_review" && classification.needsReview == true'),
          storyList(S, 'approved', 'Approved, not live yet', 'status == "approved"'),
          storyList(S, 'scheduled', 'Scheduled', 'status == "published" && dateTime(publishedAt) > dateTime(now())', [{field: 'publishedAt', direction: 'asc'}]),
          storyList(S, 'published', 'Published', 'status == "published" && dateTime(publishedAt) <= dateTime(now())', [{field: 'publishedAt', direction: 'desc'}]),
          storyList(S, 'rejected', 'Rejected', 'status == "rejected"', [{field: 'statusChangedAt', direction: 'desc'}]),
          storyList(S, 'archived', 'Archived', 'status == "archived"', [{field: 'statusChangedAt', direction: 'desc'}]),
          S.divider(),
          storiesFor(S, 'capitalType', 'By Capital Type'),
          storiesFor(S, 'assetClass', 'By Asset Class'),
          storiesFor(S, 'newsSource', 'By source'),
          storyList(S, 'all', 'All stories', 'defined(status)'),
        ]),
    )

const newsSettings = (S) =>
  S.listItem()
    .id('news-settings')
    .title('News sources and categories')
    .child(
      S.list()
        .title('News sources and categories')
        .items([
          S.listItem().id('sources').title('News sources').child(S.documentTypeList('newsSource').title('News sources').defaultOrdering([{field: 'name', direction: 'asc'}])),
          S.listItem().id('capital-types').title('Capital Types').child(S.documentTypeList('capitalType').title('Capital Types').defaultOrdering(byOrder)),
          S.listItem().id('asset-classes').title('Asset Classes').child(S.documentTypeList('assetClass').title('Asset Classes').defaultOrdering(byOrder)),
          S.divider(),
          S.listItem().id('aggregator').title('Fetch News Now').child(S.document().schemaType('newsAggregator').documentId('newsAggregator')),
          S.listItem().id('aggregator-status').title('Aggregator status').child(S.document().schemaType('newsAggregatorState').documentId('newsAggregatorState')),
        ]),
    )

const JOB = '_type == "jobPosting"'
/** One Careers list: jobs with a status. Jobs are added with "Add a job", never with the list's own create button. */
const jobList = (S, id, title, filter, ordering = [{field: '_createdAt', direction: 'desc'}]) =>
  S.listItem()
    .id(id)
    .title(title)
    .child(S.documentTypeList('jobPosting').title(title).filter(`${JOB} && ${filter}`).defaultOrdering(ordering).initialValueTemplates([]))

// Every job lives under a private "jobs.<id>" id, which a public dataset never shows to anonymous readers
// (pending jobs, editor notes, approvers). "Add a job" opens a new document with such an id; the same id is
// offered until that job has been saved, so reopening the item does not scatter empty documents.
let pendingJobId = null
const newJobId = () => `${JOB_ID_PATH}.${crypto.randomUUID()}`
const addJob = (S, context) =>
  S.listItem()
    .id('jobs-add')
    .title('Add a job')
    .child(async () => {
      if (pendingJobId) {
        const saved = await context.getClient({apiVersion: '2025-02-19'}).fetch('count(*[_id in [$id, "drafts." + $id]])', {id: pendingJobId})
        if (saved > 0) pendingJobId = null
      }
      pendingJobId = pendingJobId || newJobId()
      return S.document().schemaType('jobPosting').documentId(pendingJobId).title('New job')
    })

const careers = (S, context) =>
  S.listItem()
    .id('careers')
    .title('Careers')
    .child(
      S.list()
        .title('Careers')
        .items([
          addJob(S, context),
          S.divider(),
          jobList(S, 'jobs-pending', 'Jobs: pending review', '(status == "pending_review" || !defined(status))'),
          jobList(S, 'jobs-published', 'Jobs: published', 'status == "published"', [{field: 'publishedAt', direction: 'desc'}]),
          jobList(S, 'jobs-rejected', 'Jobs: rejected', 'status == "rejected"'),
          jobList(S, 'jobs-archived', 'Jobs: archived', 'status == "archived"'),
          jobList(S, 'jobs-all', 'All jobs', 'true'),
          S.divider(),
          S.listItem().id('employers').title('Employers').child(S.documentTypeList('employer').title('Employers').defaultOrdering([{field: 'name', direction: 'asc'}])),
          S.listItem().id('careers-top').title('Top Employers and Top Jobs').child(S.document().schemaType('careersPage').documentId('careersPage')),
        ]),
    )

/** "New document" templates that pre-fill a sponsor's slot. */
export const sponsorTemplates = Object.keys(SPONSOR_SLOTS).map((slot) => ({
  id: `sponsorItem-${slot}`,
  title: `Sponsor: ${SPONSOR_SLOTS[slot].label}`,
  schemaType: 'sponsorItem',
  value: {slot, enabled: true, position: 10},
}))

/** One sponsor area (a slot of sponsorItem documents), with a "new" button that pre-fills the slot. */
const sponsorArea = (S, slot) =>
  S.listItem()
    .id(slot)
    .title(`${SPONSOR_SLOTS[slot].label} (max ${SPONSOR_SLOTS[slot].maxItems})`)
    .child(
      S.documentTypeList('sponsorItem')
        .title(SPONSOR_SLOTS[slot].label)
        .filter('_type == "sponsorItem" && slot == $slot')
        .params({slot})
        .defaultOrdering(byPosition)
        .initialValueTemplates([S.initialValueTemplateItem(`sponsorItem-${slot}`)]),
    )

/** A top-level page group: the site page's name, then everything edited for that page. */
const pageGroup = (S, id, title, items) => S.listItem().id(id).title(title).child(S.list().title(title).items(items))

// The menu mirrors the website: one group per page, then site-wide items.
// Nothing here changes what is stored; it only decides where each document is found.
export const structure = (S, context) =>
  S.list()
    .title('funds.ae')
    .items([
      pageGroup(S, 'page-home', 'Home page', [
        S.listItem().id('home-top-story').title('UAE Top Story (pin)').child(S.document().schemaType('siteSettings').documentId('siteSettings')),
        // One fixed document: the banner at the top of the home page. Unpublish it to show the built-in banner.
        S.listItem().id('home-hero').title('Hero banner').child(S.document().schemaType('homeHero').documentId('homeHero')),
        sponsorArea(S, 'platinum'),
        sponsorArea(S, 'sponsoredPosts'),
        sponsorArea(S, 'sponsoredMedia'),
        sponsorArea(S, 'professionalServices'),
        S.listItem().id('top-tweets').title('Top Tweets').child(S.documentTypeList('socialHighlight').title('Top Tweets').defaultOrdering(byPosition)),
        // Jobs & Internships: twenty jobs, and ten graduate roles and internships, each linking to the employer's own page.
        S.listItem().id('whos-hiring').title("Who's Hiring").child(S.documentTypeList('hiringRole').title("Who's Hiring").defaultOrdering(byPosition)),
        // Thought Leaders (no longer shown on the home page; kept for later use). The first by order is the Top voice.
        S.listItem().id('thought-leaders').title('Thought Leaders').child(S.documentTypeList('thoughtLeader').title('Thought Leaders').defaultOrdering(byPosition)),
        // Section 03: funds as publicly announced, newest first.
        S.listItem().id('fund-tracker').title('GCC Fund Tracker').child(S.documentTypeList('trackedFund').title('GCC Fund Tracker').defaultOrdering([{field: 'announcedAt', direction: 'desc'}])),
        // What Claude proposed from fund news (private fundqueue.* ids): an approver adds it to the tracker or dismisses it.
        S.listItem().id('fund-queue').title('Fund tracker queue').child(
          S.list().title('Fund tracker queue').items(
            [['pending_review', 'Pending review'], ['applied', 'Applied'], ['dismissed', 'Dismissed']].map(([status, title]) =>
              S.listItem().id(`fund-queue-${status}`).title(title).child(
                S.documentTypeList('fundCandidate').title(title).filter('_type == "fundCandidate" && status == $status').params({status})
                  .defaultOrdering([{field: 'extractedAt', direction: 'desc'}]).initialValueTemplates([]),
              ),
            ),
          ),
        ),
      ]),
      // News: the review queue and its settings, and each pillar page's partner ("In partnership with").
      pageGroup(S, 'page-news', 'News (six pillars)', [newsQueue(S), newsSettings(S), sponsorArea(S, 'pillarPartners')]),
      pageGroup(S, 'page-grants', 'Grants & Funding', [
        S.listItem().id('funding-programmes').title('Programmes').child(S.documentTypeList('fundingProgramme').title('Funding programmes').defaultOrdering(byPosition)),
        S.listItem().id('funding-types').title('Types of funding (tiles)').child(S.documentTypeList('fundingType').title('Types of funding').defaultOrdering(byPosition)),
      ]),
      // Watch & Learn: the Videos & Podcasts library (newest first) and its episode pages.
      pageGroup(S, 'page-media', 'Watch & Learn', [
        S.listItem().id('media').title('Videos & Podcasts').child(S.documentTypeList('mediaItem').title('Videos & Podcasts').defaultOrdering([{field: 'date', direction: 'desc'}])),
      ]),
      pageGroup(S, 'page-events', 'Events', [
        S.listItem().id('events').title('Events').child(S.documentTypeList('event').title('Events').defaultOrdering([{field: 'startDate', direction: 'desc'}])),
      ]),
      // The Finance Careers and Post a Job pages were removed: these documents are kept, but nothing here shows on the site.
      // Roles for the home page's Jobs & Internships go in Home page > Who's Hiring.
      pageGroup(S, 'page-careers', 'Finance Careers (page removed)', [careers(S, context), sponsorArea(S, 'careerResources')]),
      pageGroup(S, 'page-partner', 'Partner with us', [
        S.listItem().id('packages').title('Packages').child(S.documentTypeList('advertiseTier').title('Partner with us packages').defaultOrdering(byPosition)),
        // One fixed document: the headline, readers, benefits, contact details and form subjects around the packages.
        S.listItem().id('partner-page').title('Page copy').child(S.document().schemaType('partnerPage').documentId('partnerPage')),
      ]),
      S.divider(),
      pageGroup(S, 'banners', 'Banners', [
        S.listItem().id('banners-list').title('Finance Careers banner and Grants & Funding card (not shown)').child(S.documentTypeList('banner').title('Banners')),
      ]),
      pageGroup(S, 'site-wide', 'Site-wide', [
        // One fixed document: the pinned Top UAE Story and the footer tagline.
        S.listItem().id('site-settings').title('Site settings').child(S.document().schemaType('siteSettings').documentId('siteSettings')),
        sponsorArea(S, 'founding'),
        S.listItem()
          .id('pages')
          .title('About, Privacy and Terms')
          .child(
            S.list()
              .title('Pages')
              .items(
                // One fixed document per page, so there is never a second "Privacy Policy".
                PAGE_SLUGS.map((slug) =>
                  S.listItem()
                    .id(slug)
                    .title(PAGE_TITLES[slug])
                    .child(S.document().schemaType('page').documentId(`page-${slug}`).initialValueTemplate(`page-${slug}`)),
                ),
              ),
          ),
        S.divider(),
        // Kept so stored documents stay valid; nothing here shows on the site at present.
        sponsorArea(S, 'gold'),
        sponsorArea(S, 'eliteExclusive'),
      ]),
    ])

export const pageTemplates = PAGE_SLUGS.map((slug) => ({
  id: `page-${slug}`,
  title: PAGE_TITLES[slug],
  schemaType: 'page',
  value: {slug, title: PAGE_TITLES[slug]},
}))

// The Studio's left-hand menu, organised like the website: Home page (its sections in page order, by the names on the
// site), then one group per page, Site-wide items, and last what the site does not show at present. Some lists open from two
// places (events, programmes, videos, the news queue): the same documents, never copies.

import {PAGE_TITLES} from './schemaTypes/page.js'
import {PAGE_SLUGS, SPONSOR_SLOTS} from './schemaTypes/rules.js'
import {JOB_ID_PATH} from './schemaTypes/jobRules.js'
import {HomeOverview} from './components/HomeOverview.jsx'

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

/** "New document" template for a graduate role (the plain one starts as a job). */
export const hiringTemplates = [{id: 'hiringRole-early', title: 'Graduate role or internship', schemaType: 'hiringRole', value: {level: 'graduate', enabled: true, position: 10}}]

/** Jobs & Internships: the two lists of the home page, from one document type. */
const EARLY = 'level in ["graduate", "internship"]'
const jobRoles = (S) =>
  S.documentTypeList('hiringRole').title('Jobs').filter(`_type == "hiringRole" && !(${EARLY})`).defaultOrdering(byPosition)
const earlyRoles = (S) =>
  S.documentTypeList('hiringRole').title('Graduate roles and internships').filter(`_type == "hiringRole" && ${EARLY}`).defaultOrdering(byPosition)
    .initialValueTemplates([S.initialValueTemplateItem('hiringRole-early')])

// Lists that open from the Home page group and from their own page's group.
const programmes = (S) => S.documentTypeList('fundingProgramme').title('Funding programmes').defaultOrdering(byPosition)
const events = (S) => S.documentTypeList('event').title('Events').defaultOrdering([{field: 'startDate', direction: 'desc'}])
const videos = (S) => S.documentTypeList('mediaItem').title('Videos & Podcasts').defaultOrdering([{field: 'date', direction: 'desc'}])
// Funds as publicly announced, newest first.
const funds = (S) => S.documentTypeList('trackedFund').title('Funds').defaultOrdering([{field: 'announcedAt', direction: 'desc'}])
// What Claude proposed from fund news (private fundqueue.* ids): an approver adds it to the tracker or dismisses it.
const fundQueue = (S) =>
  S.list().title('Funds to review').items(
    [['pending_review', 'Pending review'], ['applied', 'Applied'], ['dismissed', 'Dismissed']].map(([status, title]) =>
      S.listItem().id(`fund-queue-${status}`).title(title).child(
        S.documentTypeList('fundCandidate').title(title).filter('_type == "fundCandidate" && status == $status').params({status})
          .defaultOrdering([{field: 'extractedAt', direction: 'desc'}]).initialValueTemplates([]),
      ),
    ),
  )
const sponsorList = (S, slot) => sponsorArea(S, slot).getChild()
const fundingTypes = (S) => S.documentTypeList('fundingType').title('Types of funding').defaultOrdering(byPosition)
const layoutDoc = (S) => S.document().schemaType('homePage').documentId('homePage').initialValueTemplate('homePage')
const heroDoc = (S) => S.document().schemaType('homeHero').documentId('homeHero').initialValueTemplate('homeHero')

/** What the Edit buttons of "Home page at a glance" open, beside it (ids used in components/HomeOverview.jsx). */
const OVERVIEW_TARGETS = {
  layout: layoutDoc,
  hero: heroDoc,
  news: (S) => newsQueue(S).getChild(),
  posts: (S) => sponsorList(S, 'sponsoredPosts'),
  programmes,
  types: fundingTypes,
  spotlight: (S) => sponsorList(S, 'platinum'),
  funds,
  'fund-queue': fundQueue,
  jobs: jobRoles,
  early: earlyRoles,
  videos,
  'sponsored-videos': (S) => sponsorList(S, 'sponsoredMedia'),
  events,
}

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

// The menu mirrors the website. Nothing here changes what is stored; it only decides where each document is found.
export const structure = (S, context) =>
  S.list()
    .title('funds.ae')
    .items([
      pageGroup(S, 'page-home', 'Home page', [
        // Each section: live, sample content or hidden, with a button to the right place.
        S.listItem().id('home-overview').title('Home page at a glance').child(
          S.component(HomeOverview).id('home-overview').title('Home page at a glance').child((id) => OVERVIEW_TARGETS[id]?.(S)),
        ),
        // One fixed document: headings, order and show/hide of the sections. Unpublish it to go back to the built-in layout.
        S.listItem().id('home-layout').title('Home page layout').child(layoutDoc(S)),
        S.divider(),
        // One fixed document: the banner at the top of the home page. Unpublish it to show the built-in banner.
        S.listItem().id('home-hero').title('Hero banner').child(heroDoc(S)),
        S.listItem().id('home-grants').title('Funding programmes').child(programmes(S)),
        S.listItem().id('home-types').title('Browse by type').child(fundingTypes(S)),
        pageGroup(S, 'home-top-news', 'Fund News', [newsQueue(S), sponsorArea(S, 'sponsoredPosts')]),
        sponsorArea(S, 'platinum').title('Spotlight'),
        pageGroup(S, 'home-funds', 'Funds Update', [
          S.listItem().id('fund-tracker').title('Funds').child(funds(S)),
          S.listItem().id('fund-queue').title('Funds to review').child(fundQueue(S)),
        ]),
        // Twelve jobs and six graduate roles and internships show here, and all of them on the Jobs page; each links to the
        // employer's own page.
        pageGroup(S, 'home-jobs', 'Jobs & Internships', [
          S.listItem().id('whos-hiring').title('Jobs').child(jobRoles(S)),
          S.listItem().id('graduate-roles').title('Graduate roles and internships').child(earlyRoles(S)),
        ]),
        pageGroup(S, 'home-videos', 'Top Videos', [
          S.listItem().id('home-media').title('Our videos and podcasts').child(videos(S)),
          sponsorArea(S, 'sponsoredMedia'),
        ]),
        S.listItem().id('home-events').title('Events').child(events(S)),
      ]),
      // News: the review queue and its settings, and each news topic's partner on the All News page.
      pageGroup(S, 'page-news', 'News (six pillars)', [newsQueue(S), newsSettings(S), sponsorArea(S, 'pillarPartners')]),
      pageGroup(S, 'page-grants', 'Grants & Funding', [
        S.listItem().id('funding-programmes').title('Programmes').child(programmes(S)),
        S.listItem().id('funding-types').title('Types of funding (tiles)').child(fundingTypes(S)),
        pageGroup(S, 'funding-sponsors', 'Sponsors on this page', [
          sponsorArea(S, 'grantsSponsor'),
          sponsorArea(S, 'fundingTopicSponsors'),
          sponsorArea(S, 'fundingListings'),
          sponsorArea(S, 'fundingAdvisers'),
          sponsorArea(S, 'fundsUpdateSponsor'),
        ]),
      ]),
      // Watch & Learn: the Videos & Podcasts library (newest first) and its episode pages.
      pageGroup(S, 'page-media', 'Watch & Learn', [
        S.listItem().id('media').title('Videos & Podcasts').child(videos(S)),
        sponsorArea(S, 'professionalServices'),
      ]),
      pageGroup(S, 'page-events', 'Events', [
        S.listItem().id('events').title('Events').child(events(S)),
        sponsorArea(S, 'professionalServices'),
      ]),
      pageGroup(S, 'page-partner', 'Partner with us', [
        S.listItem().id('packages').title('Packages').child(S.documentTypeList('advertiseTier').title('Partner with us packages').defaultOrdering(byPosition)),
        // One fixed document: the headline, readers, benefits, contact details and form subjects around the packages.
        S.listItem().id('partner-page').title('Page copy').child(S.document().schemaType('partnerPage').documentId('partnerPage')),
      ]),
      S.divider(),
      pageGroup(S, 'site-wide', 'Site-wide', [
        // One fixed document: the footer tagline.
        S.listItem().id('site-settings').title('Site settings (footer line)').child(S.document().schemaType('siteSettings').documentId('siteSettings')),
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
      ]),
      // Kept so stored documents stay valid and can come back; nothing here shows on the site at present.
      pageGroup(S, 'not-on-site', 'Not on the site', [
        S.listItem().id('top-tweets').title('Top Tweets').child(S.documentTypeList('socialHighlight').title('Top Tweets').defaultOrdering(byPosition)),
        S.listItem().id('thought-leaders').title('Thought Leaders').child(S.documentTypeList('thoughtLeader').title('Thought Leaders').defaultOrdering(byPosition)),
        S.listItem().id('banners-list').title('Banners').child(S.documentTypeList('banner').title('Banners')),
        S.divider(),
        sponsorArea(S, 'founding'),
        sponsorArea(S, 'gold'),
        sponsorArea(S, 'eliteExclusive'),
        S.divider(),
        // The Finance Careers and Post a Job pages were removed. Roles for the home page and the Jobs page go in Home page > Jobs & Internships.
        careers(S, context),
        sponsorArea(S, 'careerResources'),
      ]),
    ])

export const pageTemplates = PAGE_SLUGS.map((slug) => ({
  id: `page-${slug}`,
  title: PAGE_TITLES[slug],
  schemaType: 'page',
  value: {slug, title: PAGE_TITLES[slug]},
}))

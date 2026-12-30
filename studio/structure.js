// The Studio's left-hand menu: one entry for each thing the owner manages, in the order it is used, and each list in one
// place only. "Start here" links to all of them. "Archive" holds what the site does not show at present.

import {PAGE_TITLES} from './schemaTypes/page.js'
import {PAGE_BANNERS, PAGE_SLUGS, SPONSOR_SLOTS} from './schemaTypes/rules.js'
import {BOOKABLE_SLOTS, ENDING_SOON_DAYS, RETIRED_SLOTS, addDays, uaeToday} from './schemaTypes/campaignRules.js'
import {PROGRAMME_CHECK_DAYS} from './schemaTypes/grants.js'
import {JOB_ID_PATH} from './schemaTypes/jobRules.js'
import {SPONSOR_ID_PATH} from './schemaTypes/sponsor.js'
import {StartHere} from './components/StartHere.jsx'
import {Places} from './components/Places.jsx'
import {BannerPreview, CampaignPreview} from './components/Preview.jsx'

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

// Jobs and sponsors live under a private id ("jobs.<id>", "sponsors.<id>"), which a public dataset never shows to anonymous
// readers. Their "Add" item opens a new document with such an id; the same id is offered until that document has been saved,
// so reopening the item does not scatter empty documents.
const pendingIds = {}
const addPrivate = (S, context, {id, title, type, path, docTitle}) =>
  S.listItem()
    .id(id)
    .title(title)
    .child(async () => {
      if (pendingIds[type]) {
        const saved = await context.getClient({apiVersion: '2025-02-19'}).fetch('count(*[_id in [$id, "drafts." + $id]])', {id: pendingIds[type]}, {perspective: 'raw'})
        if (saved > 0) pendingIds[type] = null
      }
      pendingIds[type] = pendingIds[type] || `${path}.${crypto.randomUUID()}`
      return S.document().schemaType(type).documentId(pendingIds[type]).title(docTitle)
    })
const addJob = (S, context) => addPrivate(S, context, {id: 'jobs-add', title: 'Add a job', type: 'jobPosting', path: JOB_ID_PATH, docTitle: 'New job'})
const addSponsor = (S, context) => addPrivate(S, context, {id: 'sponsor-add', title: 'Add a sponsor', type: 'sponsor', path: SPONSOR_ID_PATH, docTitle: 'New sponsor'})

const careers = (S, context) =>
  S.listItem()
    .id('careers')
    .title('Careers (old page)')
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

/** "New document" templates: a campaign, and one for each place that pre-fills it. */
export const sponsorTemplates = [
  {id: 'campaign', title: 'Campaign', schemaType: 'sponsorItem', value: {enabled: true, position: 10}},
  ...BOOKABLE_SLOTS.map((slot) => ({
    id: `sponsorItem-${slot}`,
    title: `Campaign: ${SPONSOR_SLOTS[slot].label}`,
    schemaType: 'sponsorItem',
    value: {slot, enabled: true, position: 10},
  })),
]

/** The three page banners start as the ones built into the pages. */
export const bannerTemplates = Object.entries(PAGE_BANNERS).map(([placement, {title, text, buttonLabel}]) => ({
  id: `banner-${placement}`,
  title: `Banner: ${placement}`,
  schemaType: 'banner',
  value: {placement, title, text, buttonLabel, enabled: true},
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

const programmes = (S) => S.documentTypeList('fundingProgramme').title('Programmes').defaultOrdering(byPosition)
const events = (S) => S.documentTypeList('event').title('Events').defaultOrdering([{field: 'startDate', direction: 'desc'}])
const videos = (S) => S.documentTypeList('mediaItem').title('Videos & podcasts').defaultOrdering([{field: 'date', direction: 'desc'}])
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
const fundingTypes = (S) => S.documentTypeList('fundingType').title('Types of funding').defaultOrdering(byPosition)
const layoutDoc = (S) => S.document().schemaType('homePage').documentId('homePage').initialValueTemplate('homePage')
const heroDoc = (S) => S.document().schemaType('homeHero').documentId('homeHero').initialValueTemplate('homeHero')

/* ------------------------------ sponsors and campaigns ------------------------------ */

const CAMPAIGN = '_type == "sponsorItem" && slot in $bookable'
const byEnd = [{field: 'endDate', direction: 'asc'}]

/** Campaigns that match a filter, by their dates today (UAE). */
const campaignList = (S, title, filter, ordering = byEnd) => {
  const today = uaeToday()
  return S.documentTypeList('sponsorItem')
    .title(title)
    .filter(`${CAMPAIGN} && ${filter}`)
    .params({bookable: BOOKABLE_SLOTS, today, soon: addDays(today, ENDING_SOON_DAYS)})
    .defaultOrdering(ordering)
    .initialValueTemplates([S.initialValueTemplateItem('campaign')])
}
const RUNNING = 'enabled != false && (!defined(startDate) || startDate <= $today) && (!defined(endDate) || endDate >= $today)'
const CAMPAIGN_LISTS = {
  'campaigns-live': ['Live now', `defined(sponsor) && ${RUNNING}`],
  'campaigns-starting': ['Starting later', 'defined(sponsor) && enabled != false && startDate > $today', [{field: 'startDate', direction: 'asc'}]],
  'campaigns-ending': [`Ending in the next ${ENDING_SOON_DAYS} days`, `defined(sponsor) && ${RUNNING} && endDate <= $soon`],
  'campaigns-ended': ['Ended or switched off', '(endDate < $today || enabled == false)', [{field: 'endDate', direction: 'desc'}]],
  'campaigns-examples': ['Examples (no sponsor linked)', `!defined(sponsor) && ${RUNNING}`, [{field: 'slot', direction: 'asc'}]],
}
const campaigns = (S, id) => {
  const [title, filter, ordering] = CAMPAIGN_LISTS[id]
  return campaignList(S, title, filter, ordering)
}

/** Every campaign in one place, with a "new" button that pre-fills it. */
const placeList = (S, slot) =>
  S.documentTypeList('sponsorItem')
    .title(SPONSOR_SLOTS[slot].label)
    .filter('_type == "sponsorItem" && slot == $slot')
    .params({slot})
    .defaultOrdering(byPosition)
    .initialValueTemplates(RETIRED_SLOTS.includes(slot) ? [] : [S.initialValueTemplateItem(`sponsorItem-${slot}`)])
const places = (S) => S.component(Places).id('places').title('Places and availability').child((slot) => (BOOKABLE_SLOTS.includes(slot) ? placeList(S, slot) : undefined))

/* ------------------------------------- "Start here" ------------------------------------- */

/** What the buttons of "Start here" open, beside it (ids used in components/StartHere.jsx). */
const START_TARGETS = {
  layout: layoutDoc,
  hero: heroDoc,
  news: (S) => newsQueue(S).getChild(),
  posts: (S) => placeList(S, 'sponsoredPosts'),
  programmes,
  'programmes-check': (S) =>
    S.documentTypeList('fundingProgramme').title('Programmes to check')
      .filter('_type == "fundingProgramme" && enabled != false && (!defined(lastChecked) || lastChecked < $limit)').params({limit: addDays(uaeToday(), -PROGRAMME_CHECK_DAYS)})
      .defaultOrdering([{field: 'lastChecked', direction: 'asc'}]),
  types: fundingTypes,
  funds,
  'fund-queue': fundQueue,
  jobs: jobRoles,
  early: earlyRoles,
  videos,
  'sponsored-videos': (S) => placeList(S, 'sponsoredMedia'),
  events,
  ...Object.fromEntries(Object.keys(CAMPAIGN_LISTS).map((id) => [id, (S) => campaigns(S, id)])),
}

/** A menu group: its title, then its items. */
const group = (S, id, title, items) => S.listItem().id(id).title(title).child(S.list().title(title).items(items))

/** The form, and a Preview tab for what has one (campaigns and the page banners). */
export const defaultDocumentNode = (S, {schemaType}) => {
  const preview = {sponsorItem: CampaignPreview, banner: BannerPreview}[schemaType]
  return preview ? S.document().views([S.view.form().title('Edit'), S.view.component(preview).id('preview').title('Preview')]) : S.document()
}

/** One of the page banners: a fixed document. Unpublish it to show the built-in banner. */
const pageBanner = (S, placement, title) =>
  S.listItem().id(`banner-${placement}`).title(title).child(
    defaultDocumentNode(S, {schemaType: 'banner'}).schemaType('banner').documentId(`banner-${placement}`).initialValueTemplate(`banner-${placement}`).title(title),
  )

// Nothing here changes what is stored; it only decides where each document is found.
export const structure = (S, context) =>
  S.list()
    .title('funds.ae')
    .items([
      S.listItem().id('start').title('Start here').child(
        S.component(StartHere).id('start').title('Start here').child((id) => START_TARGETS[id]?.(S)),
      ),
      S.divider(),
      group(S, 'home', 'Home page', [
        // One fixed document: headings, order, show/hide and "How many to show". Unpublish it to go back to the built-in layout.
        S.listItem().id('home-layout').title('Sections: order, headings, hide').child(layoutDoc(S)),
        // One fixed document: the banner at the top of the home page. Unpublish it to show the built-in banner.
        S.listItem().id('home-hero').title('Top banner').child(heroDoc(S)),
      ]),
      group(S, 'news', 'News', [newsQueue(S), newsSettings(S)]),
      group(S, 'funding', 'Funding programmes', [
        S.listItem().id('funding-programmes').title('Programmes').child(programmes(S)),
        S.listItem().id('funding-types').title('Types of funding (tiles)').child(fundingTypes(S)),
      ]),
      group(S, 'funds', 'Funds', [
        S.listItem().id('fund-tracker').title('Funds').child(funds(S)),
        S.listItem().id('fund-queue').title('Funds to review').child(fundQueue(S)),
      ]),
      // Twelve jobs and six graduate roles and internships show on the home page, all of them on the Jobs page; each links
      // to the employer's own page.
      group(S, 'jobs', 'Jobs & internships', [
        S.listItem().id('whos-hiring').title('Jobs').child(jobRoles(S)),
        S.listItem().id('graduate-roles').title('Graduate roles and internships').child(earlyRoles(S)),
      ]),
      S.listItem().id('media').title('Videos & podcasts').child(videos(S)),
      S.listItem().id('events').title('Events').child(events(S)),
      group(S, 'sponsors', 'Sponsors & campaigns', [
        S.listItem().id('places').title('Places and availability').child(places(S)),
        S.divider(),
        ...Object.entries(CAMPAIGN_LISTS).map(([id, [title]]) => S.listItem().id(id).title(title).child(() => campaigns(S, id))),
        S.listItem().id('campaigns-all').title('All campaigns').child(() => campaignList(S, 'All campaigns', 'defined(slot)', [{field: '_updatedAt', direction: 'desc'}])),
        S.divider(),
        addSponsor(S, context),
        S.listItem().id('sponsor-list').title('Sponsors (private)').child(
          S.documentTypeList('sponsor').title('Sponsors (private)').defaultOrdering([{field: 'name', direction: 'asc'}]).initialValueTemplates([]),
        ),
      ]),
      S.divider(),
      group(S, 'settings', 'Website settings', [
        pageBanner(S, 'news', 'All News banner'),
        pageBanner(S, 'jobs', 'Jobs banner'),
        pageBanner(S, 'watch', 'Watch & Learn banner'),
        S.divider(),
        S.listItem().id('packages').title('Partner with us: packages').child(S.documentTypeList('advertiseTier').title('Packages').defaultOrdering(byPosition)),
        // One fixed document: the headline, readers, benefits, contact details and form subjects around the packages.
        S.listItem().id('partner-page').title('Partner with us: page wording').child(S.document().schemaType('partnerPage').documentId('partnerPage')),
        S.divider(),
        // One fixed document per page, so there is never a second "Privacy Policy".
        ...PAGE_SLUGS.map((slug) =>
          S.listItem().id(slug).title(PAGE_TITLES[slug]).child(S.document().schemaType('page').documentId(`page-${slug}`).initialValueTemplate(`page-${slug}`)),
        ),
        S.listItem().id('site-settings').title('Footer line').child(S.document().schemaType('siteSettings').documentId('siteSettings')),
      ]),
      // Kept so stored documents stay valid and can come back; nothing here shows on the site at present.
      group(S, 'archive', 'Archive (not on the site)', [
        S.listItem().id('top-tweets').title('Top Tweets').child(S.documentTypeList('socialHighlight').title('Top Tweets').defaultOrdering(byPosition)),
        S.listItem().id('thought-leaders').title('Thought Leaders').child(S.documentTypeList('thoughtLeader').title('Thought Leaders').defaultOrdering(byPosition)),
        S.listItem().id('banners-list').title('Old banners').child(
          S.documentTypeList('banner').title('Old banners').filter('_type == "banner" && !(placement in $onPage)').params({onPage: Object.keys(PAGE_BANNERS)}).initialValueTemplates([]),
        ),
        // The Finance Careers and Post a Job pages were removed. Roles for the site go in Jobs & internships.
        careers(S, context),
        S.divider(),
        ...RETIRED_SLOTS.map((slot) => S.listItem().id(slot).title(SPONSOR_SLOTS[slot].label.replace(/ \(.*\)$/, '')).child(placeList(S, slot))),
      ]),
    ])

export const pageTemplates = PAGE_SLUGS.map((slug) => ({
  id: `page-${slug}`,
  title: PAGE_TITLES[slug],
  schemaType: 'page',
  value: {slug, title: PAGE_TITLES[slug]},
}))

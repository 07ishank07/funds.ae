// "Home page at a glance": one row per home page section, in the order the site shows them, saying whether it is live,
// showing sample content or hidden, how much of it is filled, and what needs attention. Read-only: it changes nothing. The
// Edit buttons open the right list or form beside it (OVERVIEW_TARGETS in structure.js).

import {useCallback, useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {usePaneRouter} from 'sanity/structure'
import {Badge, Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {HIRING_LIMITS, HOME_SECTIONS, SPONSOR_SLOTS} from '../schemaTypes/rules.js'

const API_VERSION = '2025-02-19'
// How many of each the home page has room for (js/fundsae-connector.js and js/fundsae-media.js).
const SHOWN = {posts: 4, programmes: 6, types: 6, videos: 5, sponsoredVideos: 4, events: 6}

const on = 'enabled != false && !(_id in path("drafts.**"))'
const draft = '_id in path("drafts.**")'
const EARLY = 'level in ["graduate", "internship"]'
const sponsors = (slot) => `_type == "sponsorItem" && slot == "${slot}"`
const TYPES = {
  hero: '_type == "homeHero"',
  posts: sponsors('sponsoredPosts'),
  programmes: '_type == "fundingProgramme"',
  types: '_type == "fundingType"',
  spotlight: sponsors('platinum'),
  funds: '_type == "trackedFund"',
  jobs: `_type == "hiringRole" && !(${EARLY})`,
  early: `_type == "hiringRole" && ${EARLY}`,
  videos: '_type == "mediaItem"',
  sponsoredVideos: sponsors('sponsoredMedia'),
  events: '_type == "event"',
}
// What the site leaves out although it is published and switched on.
const LIVE = {
  funds: ' && status != "withdrawn"',
  jobs: ' && (!defined(endDate) || endDate >= $today)',
  early: ' && (!defined(endDate) || endDate >= $today)',
  events: ' && coalesce(endDate, startDate) >= $today',
}
const QUERY = `{
  "layout": *[_id == "homePage"][0]{sections[]{id, show, title}},
  "layoutDraft": defined(*[_id == "drafts.homePage"][0]._id),
  "stories": count(*[_type == "newsArticle" && _id in path("queue.*") && status == "published"]),
  "pending": count(*[_type == "newsArticle" && _id in path("queue.*") && status == "pending_review"]),
  "fundsPending": count(*[_type == "fundCandidate" && _id in path("fundqueue.*") && status == "pending_review"]),
  "closed": count(*[_type == "hiringRole" && ${on} && defined(endDate) && endDate < $today]),
  "live": {${Object.entries(TYPES).map(([k, f]) => `"${k}": count(*[${f} && ${on}${LIVE[k] || ''}])`).join(', ')}},
  "drafts": {${Object.entries(TYPES).map(([k, f]) => `"${k}": count(*[${f} && ${draft}])`).join(', ')}}
}`

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const of = (n, room, what) => `${Math.min(n, room)} of ${room} ${what}`

/** Each section: the counts it shows, what needs attention, whether visitors see samples, and its Edit buttons. */
function describe(id, d) {
  const {live, drafts} = d
  const waiting = (...keys) => {
    const n = keys.reduce((sum, k) => sum + drafts[k], 0)
    return n ? `${plural(n, 'unpublished draft')}` : null
  }
  switch (id) {
    case 'hero':
      return {info: live.hero ? 'Your banner' : 'The built-in banner', sample: false, builtIn: !live.hero, notes: [waiting('hero')], edit: [['hero', 'Edit']]}
    case 'top-news':
      return {
        info: `${plural(d.stories, 'published story', 'published stories')} · ${of(live.posts, SHOWN.posts, 'Sponsored Posts')}`,
        sample: !d.stories,
        notes: [d.pending ? `${plural(d.pending, 'story', 'stories')} waiting for review` : null, live.posts ? null : 'No Sponsored Posts: sample ones show', waiting('posts')],
        edit: [['news', 'News queue'], ['posts', 'Sponsored Posts']],
      }
    case 'grants':
      return {info: of(live.programmes, SHOWN.programmes, 'cards'), sample: !live.programmes, notes: [waiting('programmes')], edit: [['programmes', 'Edit']]}
    case 'browse':
      return {info: live.types ? 'The six types on the page, in your words' : 'The built-in types of funding', sample: false, builtIn: !live.types, notes: [waiting('types')], edit: [['types', 'Types of funding']]}
    case 'economy':
      return {info: 'IMF figures, updated by the site itself', sample: false, notes: [], edit: []}
    case 'spotlight':
      return {info: `${of(live.spotlight, SPONSOR_SLOTS.platinum.maxItems, 'sponsors')}, one shown per visit`, sample: !live.spotlight, notes: [waiting('spotlight')], edit: [['spotlight', 'Edit']]}
    case 'funds':
      return {
        info: plural(live.funds, 'fund'),
        sample: !live.funds,
        notes: [d.fundsPending ? `${plural(d.fundsPending, 'fund')} to review` : null, waiting('funds')],
        edit: [['funds', 'Funds'], ['fund-queue', 'To review']],
      }
    case 'jobs':
      return {
        info: `${of(live.jobs, HIRING_LIMITS.shown, 'jobs')} · ${of(live.early, HIRING_LIMITS.earlyShown, 'graduate roles and internships')}`,
        sample: !live.jobs && !live.early,
        notes: [d.closed ? `${plural(d.closed, 'role')} past the closing date, no longer shown` : null, waiting('jobs', 'early')],
        edit: [['jobs', 'Jobs'], ['early', 'Graduate roles']],
      }
    case 'watch':
      return {
        info: `${plural(live.videos, 'video or podcast', 'videos and podcasts')} of ours · ${of(live.sponsoredVideos, SHOWN.sponsoredVideos, 'sponsored')}`,
        sample: !live.videos,
        notes: [waiting('videos', 'sponsoredVideos')],
        edit: [['videos', 'Our videos'], ['sponsored-videos', 'Sponsored']],
      }
    case 'events':
      return {info: of(live.events, SHOWN.events, 'coming events'), sample: !live.events, notes: ['While the site is in demo mode it shows sample events, even after you publish yours', waiting('events')], edit: [['events', 'Edit']]}
    default:
      return {info: '', sample: false, notes: [], edit: []}
  }
}

const STATUS = {
  live: {text: 'Live', tone: 'positive'},
  builtIn: {text: 'Built-in', tone: 'default'},
  sample: {text: 'Sample content', tone: 'caution'},
  hidden: {text: 'Hidden', tone: 'default'},
}

function Row({title, status, section}) {
  const {ChildLink} = usePaneRouter()
  const s = STATUS[status]
  const notes = section.notes.filter(Boolean)
  return (
    <Card padding={3} radius={2} border>
      <Flex align="center" gap={3} wrap="wrap">
        <Box flex={1} style={{minWidth: 220}}>
          <Stack gap={3}>
            <Flex align="center" gap={2} wrap="wrap">
              <Text size={2} weight="semibold">{title}</Text>
              <Badge tone={s.tone}>{s.text}</Badge>
            </Flex>
            <Text size={1} muted>{section.info}</Text>
            {notes.map((note) => <Text key={note} size={1}>• {note}</Text>)}
          </Stack>
        </Box>
        <Flex gap={2} wrap="wrap">
          {section.edit.map(([id, label]) => (
            <Button key={id} as={ChildLink} childId={id} mode="ghost" fontSize={1} padding={3} text={label} aria-label={`${title}: ${label}`} />
          ))}
        </Flex>
      </Flex>
    </Card>
  )
}

export function HomeOverview() {
  const client = useClient({apiVersion: API_VERSION})
  const {ChildLink} = usePaneRouter()
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)

  const load = useCallback(() => {
    setError(false)
    // "raw" so drafts can be counted; every count above says which copies it wants. Dates are the UAE's.
    const today = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dubai'}).format(new Date())
    return client.fetch(QUERY, {today}, {perspective: 'raw'}).then(setData, () => setError(true))
  }, [client])
  useEffect(() => {
    load()
  }, [load])

  if (error) {
    return (
      <Box padding={4}>
        <Stack gap={4}>
          <Text size={1}>The home page could not be checked. Check your connection and try again.</Text>
          <Box><Button text="Try again" mode="ghost" onClick={load} /></Box>
        </Stack>
      </Box>
    )
  }
  if (!data) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>

  // The published layout decides the order; without one the site keeps the built-in order.
  const saved = data.layout?.sections || []
  const sections = saved.length ? saved : HOME_SECTIONS.map((s) => ({id: s.value, show: true, title: s.title}))
  const rows = [
    {id: 'hero', title: 'Hero banner'},
    ...sections,
  ].map((s) => {
    const section = describe(s.id, data)
    const status = s.show === false ? 'hidden' : section.sample ? 'sample' : section.builtIn ? 'builtIn' : 'live'
    return {...s, section, status}
  })
  const samples = rows.filter((r) => r.status === 'sample').length

  return (
    <Box padding={4} overflow="auto" style={{height: '100%'}}>
      <Stack gap={4}>
        <Flex align="center" gap={2} wrap="wrap">
          <Box flex={1} style={{minWidth: 220}}>
            <Text size={1}>
              {samples ? `${plural(samples, 'section')} still ${samples === 1 ? 'shows' : 'show'} sample content because nothing of yours is published there.` : 'No section shows sample content.'}
            </Text>
          </Box>
          <Button as={ChildLink} childId="layout" tone="primary" fontSize={1} padding={3} text="Edit headings and order" />
          <Button mode="ghost" fontSize={1} padding={3} text="Refresh" onClick={load} />
        </Flex>
        {data.layoutDraft ? (
          <Card padding={3} radius={2} border tone="caution">
            <Text size={1}>The layout has changes that are not published yet. This list shows the published layout.</Text>
          </Card>
        ) : null}
        <Stack gap={2}>{rows.map((r) => <Row key={r.id} title={r.title} status={r.status} section={r.section} />)}</Stack>
      </Stack>
    </Box>
  )
}

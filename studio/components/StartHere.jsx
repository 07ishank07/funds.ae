// "Start here": what needs doing today, whether the last publish reached the website, and every home page section (live,
// sample content or hidden). Read-only: it changes nothing. Its buttons open the right list or form beside it
// (START_TARGETS in structure.js).

import {useCallback, useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {usePaneRouter} from 'sanity/structure'
import {Badge, Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {HIRING_LIMITS, HOME_SECTIONS} from '../schemaTypes/rules.js'
import {ENDING_SOON_DAYS, LAST_CALL_DAYS, addDays, campaignStatus, daysBetween, isBooked, showDate, uaeToday} from '../schemaTypes/campaignRules.js'
import {PROGRAMME_CHECK_DAYS} from '../schemaTypes/grants.js'
import {CAMPAIGNS_QUERY} from './Places.jsx'
import {loadPublishStatus} from './publishStatus.js'

const API_VERSION = '2025-02-19'
// How many of each the home page has room for (js/fundsae-connector.js and js/fundsae-media.js).
const SHOWN = {posts: 4, types: 6, sponsoredVideos: 4}
const builtInCount = (id) => HOME_SECTIONS.find((s) => s.value === id).count

const on = 'enabled != false && !(_id in path("drafts.**"))'
const draft = '_id in path("drafts.**")'
const EARLY = 'level in ["graduate", "internship"]'
const sponsors = (slot) => `_type == "sponsorItem" && slot == "${slot}" && (!defined(startDate) || startDate <= $today) && (!defined(endDate) || endDate >= $today)`
const TYPES = {
  hero: '_type == "homeHero"',
  posts: sponsors('sponsoredPosts'),
  programmes: '_type == "fundingProgramme"',
  types: '_type == "fundingType"',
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
  "layout": *[_id == "homePage"][0]{sections[]{id, show, title, count}},
  "layoutDraft": defined(*[_id == "drafts.homePage"][0]._id),
  "stories": count(*[_type == "newsArticle" && _id in path("queue.*") && status == "published"]),
  "pending": count(*[_type == "newsArticle" && _id in path("queue.*") && status == "pending_review"]),
  "fundsPending": count(*[_type == "fundCandidate" && _id in path("fundqueue.*") && status == "pending_review"]),
  "campaigns": ${CAMPAIGNS_QUERY},
  "unchecked": count(*[_type == "fundingProgramme" && ${on} && (!defined(lastChecked) || lastChecked < $checkedSince)]),
  "closed": count(*[_type == "hiringRole" && ${on} && defined(endDate) && endDate < $today]),
  "live": {${Object.entries(TYPES).map(([k, f]) => `"${k}": count(*[${f} && ${on}${LIVE[k] || ''}])`).join(', ')}},
  "drafts": {${Object.entries(TYPES).map(([k, f]) => `"${k}": count(*[${f} && ${draft}])`).join(', ')}}
}`

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const of = (n, room, what) => `${Math.min(n, room)} of ${room} ${what}`

/** What needs doing: [words, the button's target, its text, is it urgent]. */
function tasks(d, today) {
  const booked = d.campaigns.filter(isBooked).map((c) => ({...c, status: campaignStatus(c, today)}))
  const ending = booked.filter((c) => c.status.id === 'ending').sort((a, b) => (a.endDate < b.endDate ? -1 : 1))
  const starting = booked.filter((c) => c.status.id === 'scheduled' && daysBetween(today, c.startDate) <= ENDING_SOON_DAYS).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  const names = (list, date) => list.slice(0, 3).map((c) => `${c.title} (${showDate(c[date])})`).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '')
  return [
    d.pending ? [`${plural(d.pending, 'news story', 'news stories')} waiting for review`, 'news', 'Review'] : null,
    d.fundsPending ? [`${plural(d.fundsPending, 'fund')} to review`, 'fund-queue', 'Review'] : null,
    ending.length ? [`${plural(ending.length, 'campaign')} ending soon: ${names(ending, 'endDate')}`, 'campaigns-ending', 'Renew or end', daysBetween(today, ending[0].endDate) <= LAST_CALL_DAYS] : null,
    starting.length ? [`${plural(starting.length, 'campaign')} starting soon: ${names(starting, 'startDate')}`, 'campaigns-starting', 'Open'] : null,
    d.unchecked ? [`${plural(d.unchecked, 'funding programme')} not checked against the official page in the last ${PROGRAMME_CHECK_DAYS} days`, 'programmes-check', 'Check'] : null,
  ].filter(Boolean)
}

const uaeTime = (iso) => new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}).format(new Date(iso))

/** Whether the last publish reached the website, and why not. */
function PublishCard({status}) {
  const at = status?.at ? ` (${uaeTime(status.at)}, UAE time)` : ''
  const [tone, text] = {
    ok: ['positive', `Your last publish reached the website${at}.`],
    running: ['primary', 'The website is updating now. It usually takes a few minutes.'],
    failed: ['critical', `The last update had a problem${at}. The website keeps its last good version of the part named here.`],
    unknown: ['default', 'The website’s last update could not be checked just now. Publishing still works.'],
  }[status?.state] || ['default', 'Checking the website’s last update…']
  return (
    <Card padding={3} radius={2} border tone={tone}>
      <Stack gap={3}>
        <Text size={1} weight="semibold">{text}</Text>
        {(status?.reasons || []).slice(0, 6).map((reason) => <Text key={reason} size={1}>• {reason}</Text>)}
      </Stack>
    </Card>
  )
}

function Task({task: [text, target, label, urgent]}) {
  const {ChildLink} = usePaneRouter()
  return (
    <Card padding={3} radius={2} border tone={urgent ? 'critical' : 'caution'}>
      <Flex align="center" gap={3} wrap="wrap">
        <Box flex={1} style={{minWidth: 220}}><Text size={1}>{text}</Text></Box>
        <Button as={ChildLink} childId={target} mode="ghost" fontSize={1} padding={3} text={label} aria-label={`${label}: ${text}`} />
      </Flex>
    </Card>
  )
}

/** Each section: the counts it shows, what needs attention, whether visitors see samples, and its Edit buttons. */
function describe(id, d, count) {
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
      return {info: of(live.programmes, count, 'cards'), sample: !live.programmes, notes: [waiting('programmes')], edit: [['programmes', 'Edit']]}
    case 'browse':
      return {info: live.types ? 'The six types on the page, in your words' : 'The built-in types of funding', sample: false, builtIn: !live.types, notes: [waiting('types')], edit: [['types', 'Types of funding']]}
    case 'economy':
      return {info: 'IMF figures, updated by the site itself', sample: false, notes: [], edit: []}
    case 'funds':
      return {
        info: `${plural(live.funds, 'fund')}, the newest ${count} show here`,
        sample: !live.funds,
        notes: [d.fundsPending ? `${plural(d.fundsPending, 'fund')} to review` : null, waiting('funds')],
        edit: [['funds', 'Funds'], ['fund-queue', 'To review']],
      }
    case 'jobs':
      return {
        info: `${of(live.jobs, count, 'jobs')} · ${of(live.early, HIRING_LIMITS.earlyShown, 'graduate roles and internships')}`,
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
      return {info: of(live.events, count, 'coming events'), sample: !live.events, notes: ['While the site is in demo mode it shows sample events, even after you publish yours', waiting('events')], edit: [['events', 'Edit']]}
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

export function StartHere() {
  const client = useClient({apiVersion: API_VERSION})
  const {ChildLink} = usePaneRouter()
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [status, setStatus] = useState(null)
  const today = uaeToday()

  const load = useCallback(() => {
    setError(false)
    // "raw" so drafts can be counted; every count above says which copies it wants. Dates are the UAE's.
    setStatus(null)
    loadPublishStatus().then(setStatus, () => setStatus({state: 'unknown'}))
    const day = uaeToday()
    return client.fetch(QUERY, {today: day, checkedSince: addDays(day, -PROGRAMME_CHECK_DAYS)}, {perspective: 'raw'}).then(setData, () => setError(true))
  }, [client])
  useEffect(() => {
    load()
  }, [load])

  if (error) {
    return (
      <Box padding={4}>
        <Stack gap={4}>
          <Text size={1}>The content could not be checked. Check your connection and try again.</Text>
          <Box><Button text="Try again" mode="ghost" onClick={load} /></Box>
        </Stack>
      </Box>
    )
  }
  if (!data) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>

  // The published layout decides the order; without one the site keeps the built-in order.
  const saved = data.layout?.sections || []
  const sections = saved.length ? saved : HOME_SECTIONS.map((s) => ({id: s.value, show: true, title: s.title}))
  const todo = tasks(data, today)
  const rows = [
    {id: 'hero', title: 'Hero banner'},
    ...sections,
  ].map((s) => {
    const section = describe(s.id, data, s.count || (s.id === 'hero' ? undefined : builtInCount(s.id)))
    const status = s.show === false ? 'hidden' : section.sample ? 'sample' : section.builtIn ? 'builtIn' : 'live'
    return {...s, section, status}
  })
  const samples = rows.filter((r) => r.status === 'sample').length

  return (
    <Box padding={4} overflow="auto" style={{height: '100%'}}>
      <Stack gap={4}>
        <PublishCard status={status} />
        <Text size={2} weight="semibold">To do</Text>
        {todo.length ? <Stack gap={2}>{todo.map((t) => <Task key={t[1]} task={t} />)}</Stack> : <Text size={1} muted>Nothing is waiting for you.</Text>}
        <Text size={2} weight="semibold">Home page</Text>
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

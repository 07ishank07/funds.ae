// "Places and availability": every place a sponsor can book, how much of it is taken today, and when it frees up. Read-only;
// the button opens that place's campaigns, whose "new" button pre-fills the place (structure.js).

import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {usePaneRouter} from 'sanity/structure'
import {Badge, Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {SPONSOR_SLOTS} from '../schemaTypes/rules.js'
import {BOOKABLE_SLOTS, SHOWN_AT_ONCE, placeUse, showDate} from '../schemaTypes/campaignRules.js'

export const CAMPAIGNS_QUERY = '*[_type == "sponsorItem" && !(_id in path("drafts.**"))]{_id, title, slot, topic, pillar, startDate, endDate, enabled, "sponsor": defined(sponsor)}'

function Place({slot, use}) {
  const {ChildLink} = usePaneRouter()
  const {label, where} = SPONSOR_SLOTS[slot]
  const notes = [
    use.freeFrom ? `Free again from ${showDate(use.freeFrom)}` : null,
    use.upcoming ? `${use.upcoming} booked to start later` : null,
    use.examples ? `${use.examples} ${use.examples === 1 ? 'example' : 'examples'} without a sponsor, replaced when you book` : null,
    SHOWN_AT_ONCE[slot] && use.taken > SHOWN_AT_ONCE[slot] ? `${SHOWN_AT_ONCE[slot]} show at once, by order` : null,
  ].filter(Boolean)
  return (
    <Card padding={3} radius={2} border>
      <Flex align="center" gap={3} wrap="wrap">
        <Box flex={1} style={{minWidth: 220}}>
          <Stack gap={3}>
            <Flex align="center" gap={2} wrap="wrap">
              <Text size={2} weight="semibold">{label}</Text>
              <Badge tone={use.free ? 'positive' : 'caution'}>{use.free ? `${use.free} of ${use.room} free` : 'Full'}</Badge>
            </Flex>
            <Text size={1} muted>{where}</Text>
            {notes.map((note) => <Text key={note} size={1}>• {note}</Text>)}
          </Stack>
        </Box>
        <Button as={ChildLink} childId={slot} mode="ghost" fontSize={1} padding={3} text="Open" aria-label={`Open ${label}`} />
      </Flex>
    </Card>
  )
}

export function Places() {
  const client = useClient({apiVersion: '2025-02-19'})
  const [docs, setDocs] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let open = true
    client.fetch(CAMPAIGNS_QUERY, {}, {perspective: 'raw'}).then((d) => open && setDocs(d), () => open && setError(true))
    return () => {
      open = false
    }
  }, [client])

  if (error) return <Box padding={4}><Text size={1}>The places could not be checked. Check your connection and open this again.</Text></Box>
  if (!docs) return <Box padding={4}><Text size={1} muted>Loading…</Text></Box>
  return (
    <Box padding={4} overflow="auto" style={{height: '100%'}}>
      <Stack gap={4}>
        <Text size={1}>Open a place and press the plus button to book it. The site labels every paid place “Sponsored”.</Text>
        <Stack gap={2}>{BOOKABLE_SLOTS.map((slot) => <Place key={slot} slot={slot} use={placeUse(slot, docs)} />)}</Stack>
      </Stack>
    </Box>
  )
}

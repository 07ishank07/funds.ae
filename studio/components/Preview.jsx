// The Preview tab of campaigns and page banners: a close drawing of how it will look, with the unpublished changes. It is
// drawn here in the Studio, not on the website, so spacing and fonts differ a little; the tab says so.

import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {Box, Card, Stack, Text} from '@sanity/ui'
import {PAGE_BANNERS, SPONSOR_SLOTS} from '../schemaTypes/rules.js'
import {campaignStatus, showDates} from '../schemaTypes/campaignRules.js'

const SITE = 'https://07ishank07.github.io/funds.ae/frontend_demo/img/'
const NAVY = '#0A1C30'
const FONT = {fontFamily: 'Inter, system-ui, sans-serif', lineHeight: 1.4}

/** The picture's address from its reference ("image-<hash>-<size>-<type>"), or null. */
function imageUrl(client, image, params = '') {
  const m = /^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z]+)$/.exec(image?.asset?._ref || '')
  const {projectId, dataset} = client.config()
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}${params}` : null
}

const Label = ({children, light}) => (
  <span style={{display: 'inline-block', padding: '1px 6px', border: `1px solid ${light ? '#E7CFA9' : '#C9A961'}`, borderRadius: 2, fontSize: 11, fontWeight: 600, color: light ? '#F1DDB8' : '#7A5B16'}}>{children}</span>
)

const Frame = ({note, children}) => (
  <Box padding={4} overflow="auto" style={{height: '100%'}}>
    <Stack gap={4}>
      <Card padding={3} radius={2} border tone="transparent"><Text size={1}>{note}</Text></Card>
      {children}
    </Stack>
  </Box>
)

function PhotoAdvert({doc, image, tall}) {
  return (
    <div style={{...FONT, position: 'relative', display: 'flex', alignItems: 'flex-end', minHeight: tall ? 440 : 280, maxWidth: tall ? 340 : 900, padding: 28, borderRadius: 8, color: '#FFFFFF', background: image ? `linear-gradient(${tall ? 180 : 90}deg, rgba(9,28,33,${tall ? 0.1 : 0.94}), rgba(9,28,33,${tall ? 0.94 : 0.15})), url("${image}") center / cover` : '#071626'}}>
      <span style={{position: 'absolute', top: 14, [tall ? 'left' : 'right']: 14}}><Label light>Sponsored</Label></span>
      <div style={{maxWidth: 520}}>
        {doc.label ? <div style={{fontSize: 12, color: '#E6C982'}}>{doc.label}</div> : null}
        <div style={{margin: '8px 0', fontSize: 28, fontWeight: 600, lineHeight: 1.15}}>{doc.title || 'Headline'}</div>
        {doc.blurb ? <div style={{fontSize: 14}}>{doc.blurb}</div> : null}
        <div style={{display: 'inline-block', marginTop: 16, padding: '9px 16px', background: '#C9A961', color: '#071626', fontSize: 12, fontWeight: 600}}>Visit website</div>
      </div>
    </div>
  )
}

function SponsorCard({doc, image}) {
  const initials = doc.logoText || String(doc.title || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  const lead = {fundingTopicSponsors: 'Sponsored by', pillarPartners: 'In partnership with'}[doc.slot]
  return (
    <div style={{...FONT, display: 'flex', gap: 14, alignItems: 'center', maxWidth: 560, padding: 18, border: '1px solid #DDE3EA', borderRadius: 10, background: '#FFFFFF', color: '#10243A'}}>
      <div style={{flex: 'none', display: 'grid', placeItems: 'center', width: 64, height: 64, borderRadius: 8, fontWeight: 700, color: '#FFFFFF', background: image ? `#FFFFFF url("${image}") center / contain no-repeat` : `linear-gradient(135deg, ${doc.colorFrom || '#137A72'}, ${doc.colorTo || doc.colorFrom || '#0B3D5C'})`}}>{image ? '' : initials}</div>
      <div>
        {lead ? <span style={{fontSize: 13}}>{lead}</span> : <Label>Sponsored</Label>}
        {doc.label ? <div style={{marginTop: 4, fontSize: 12, color: '#5A6B7D'}}>{doc.label}</div> : null}
        <div style={{fontSize: 17, fontWeight: 700}}>{doc.title || 'Name or headline'}</div>
        {doc.blurb ? <div style={{fontSize: 14}}>{doc.blurb}</div> : null}
      </div>
    </div>
  )
}

export function CampaignPreview({document}) {
  const doc = document.displayed
  const client = useClient({apiVersion: '2025-02-19'})
  const [sponsor, setSponsor] = useState(null)
  const ref = doc.sponsor?._ref
  useEffect(() => {
    let open = true
    setSponsor(null)
    if (ref) client.fetch('*[_id in [$id, "drafts." + $id]] | order(_id desc)[0]{logo}', {id: ref}, {perspective: 'raw'}).then((s) => open && setSponsor(s), () => {})
    return () => {
      open = false
    }
  }, [client, ref])
  const slot = SPONSOR_SLOTS[doc.slot]
  if (!slot) return <Frame note="Choose where it appears first, in the Edit tab." />
  const image = imageUrl(client, doc.image, '?w=1200&fit=max') || (slot.photo ? null : imageUrl(client, sponsor?.logo, '?w=400&fit=max'))
  return (
    <Frame note={`${campaignStatus(doc).label} (${showDates(doc)}). A close picture, not the real page: fonts and spacing differ a little.`}>
      {slot.photo ? <PhotoAdvert doc={doc} image={image} tall={doc.slot === 'eventsBanner'} /> : <SponsorCard doc={doc} image={slot.images.length ? image : null} />}
      <Text size={1} muted>{slot.where}</Text>
    </Frame>
  )
}

function Banner({photo, title, text, button, rtl}) {
  return (
    <div dir={rtl ? 'rtl' : 'ltr'} style={{...FONT, maxWidth: 960, padding: '44px 28px', borderRadius: 8, color: '#FFFFFF', background: `linear-gradient(${rtl ? 270 : 90}deg, ${NAVY} 35%, rgba(10,28,48,0.1)), ${NAVY} url("${photo}") ${rtl ? 'left' : 'right'} / auto 100% no-repeat`}}>
      <div style={{maxWidth: 420, fontSize: 32, fontWeight: 800, lineHeight: 1.1}}>{title}</div>
      {text ? <div style={{maxWidth: 400, margin: '12px 0 18px', fontSize: 15}}>{text}</div> : null}
      <span style={{display: 'inline-block', marginTop: 8, padding: '11px 20px', borderRadius: 6, background: '#4FD3AC', color: '#06231A', fontWeight: 700}}>{button}</span>
    </div>
  )
}

export function BannerPreview({document}) {
  const doc = document.displayed
  const client = useClient({apiVersion: '2025-02-19'})
  const own = PAGE_BANNERS[doc.placement]
  if (!own) return <Frame note="This banner is not on the site." />
  const photo = imageUrl(client, doc.image, '?w=1200&h=531&fit=crop') || SITE + own.photo
  const button = doc.buttonLabel || own.buttonLabel
  return (
    <Frame note="A close picture, not the real page: fonts and spacing differ a little. On phones the photo sits above the words.">
      <Banner photo={photo} title={doc.title || 'Heading'} text={doc.text} button={button} />
      {doc.titleAr ? <Banner rtl photo={photo} title={doc.titleAr} text={doc.textAr || doc.text} button={doc.buttonLabelAr || button} /> : null}
    </Frame>
  )
}

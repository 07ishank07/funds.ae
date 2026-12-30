// Actions for campaigns (sponsorItem): Renew makes a draft copy with the next dates, End now takes one off the site and
// keeps its record. The dates come from schemaTypes/campaignRules.js. "Make a copy" replaces Sanity's own Duplicate on
// types whose id must differ: the copy gets a new id, stays a draft and is opened.

import {useState} from 'react'
import {useClient, useDocumentOperation} from 'sanity'
import {useRouter} from 'sanity/router'
import {campaignStatus, endedNow, renewedDates, showDates, uaeToday} from '../schemaTypes/campaignRules.js'
import {newId} from '../schemaTypes/simple.js'
import {reasonsDialog} from './newsActions.jsx'

const API_VERSION = '2025-02-19'

/** Creates a draft from `doc` with a new id and the changes in `set`, and opens it. An undefined value clears a field. */
function useCopy(type, idPrefix) {
  const client = useClient({apiVersion: API_VERSION})
  const router = useRouter()
  return async (doc, set = {}) => {
    const {_id, _rev, _createdAt, _updatedAt, ...rest} = doc
    const id = crypto.randomUUID()
    await client.create(JSON.parse(JSON.stringify({...rest, ...set, _id: `drafts.${id}`, _type: type, id: {_type: 'slug', current: newId(idPrefix)}})))
    router.navigateIntent('edit', {id, type})
  }
}

function useRun() {
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const run = async (work) => {
    setBusy(true)
    try {
      await work()
    } catch (error) {
      setDialog(reasonsDialog('That did not work', [error?.message || 'Check your connection and try again.'], () => setDialog(null)))
    } finally {
      setBusy(false)
    }
  }
  return {busy, dialog, setDialog, run}
}

export const makeCopyAction = (idPrefix) => {
  function MakeCopyAction(props) {
    const copy = useCopy(props.type, idPrefix)
    const {busy, dialog, run} = useRun()
    const doc = props.draft || props.published
    if (!doc) return null
    return {label: 'Make a copy', disabled: busy, dialog, onHandle: () => run(() => copy(doc)).then(props.onComplete)}
  }
  MakeCopyAction.action = 'duplicate'
  return MakeCopyAction
}

export function RenewAction(props) {
  const copy = useCopy(props.type, 'sponsor')
  const {busy, dialog, run} = useRun()
  const doc = props.published
  if (!doc || !doc.endDate) return null
  const next = renewedDates(doc)
  return {
    label: 'Renew',
    title: `Makes a draft for ${showDates(next)}. This campaign stays as it is.`,
    disabled: busy,
    dialog,
    onHandle: () => run(() => copy(doc, {startDate: next.startDate, endDate: next.endDate, enabled: true})).then(props.onComplete),
  }
}

export function EndNowAction(props) {
  const {patch, publish} = useDocumentOperation(props.id, props.type)
  const [asking, setAsking] = useState(false)
  const doc = props.published
  if (!doc || !['live', 'ending', 'scheduled', 'example'].includes(campaignStatus(doc).id)) return null
  // Publishing would also publish half-finished edits, so those come first.
  const unfinished = Boolean(props.draft)
  return {
    label: 'End now',
    tone: 'critical',
    disabled: unfinished,
    title: unfinished ? 'Publish or discard your changes first.' : undefined,
    onHandle: () => setAsking(true),
    dialog: asking && {
      type: 'confirm',
      tone: 'critical',
      message: 'Take this campaign off the site? It leaves within a few minutes. Its record is kept.',
      confirmButtonText: 'End now',
      onCancel: () => setAsking(false),
      onConfirm: () => {
        patch.execute([{set: endedNow(doc, uaeToday())}])
        publish.execute()
        setAsking(false)
        props.onComplete()
      },
    },
  }
}

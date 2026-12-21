// Document actions for the Fund tracker queue (fundCandidate). Every decision is computed by the pure functions in
// schemaTypes/fundWorkflow.js (tested by backend/test/fundTracker.test.js); these components only fetch what the
// decision needs, show the reasons when something is blocked, and apply the result: create or patch the trackedFund,
// mark the proposal, and touch the newsPublishSignal document so the Sanity webhook republishes the site.
//
// Approvers only (NEWS_APPROVER_IDS). Editors can still correct a proposal's figures and save them.

import {useState} from 'react'
import {useCurrentUser, useClient, useDocumentOperation} from 'sanity'
import {Button, Flex, Stack, Text, TextInput} from '@sanity/ui'
import {NEWS_APPROVER_IDS} from '../schemaTypes/newsRules.js'
import {FUND_CANDIDATE_LIMITS} from '../schemaTypes/rules.js'
import {fundSlug, planApply, planDismiss} from '../schemaTypes/fundWorkflow.js'
import {reasonsDialog, signal} from './newsActions.jsx'

const API_VERSION = '2025-02-19'

/** Everything planApply() needs to know about the tracker today. */
async function applyContext(client, doc) {
  const matched = doc.matchedFund?._ref || null
  const [fund, fundHasDraft, fundCount, slugTaken, source] = await Promise.all([
    matched ? client.fetch('*[_id == $id][0]', {id: matched}) : null,
    matched ? client.fetch('count(*[_id == $id]) > 0', {id: `drafts.${matched}`}) : false,
    client.fetch('count(*[_type == "trackedFund" && !(_id in path("drafts.**"))])'),
    matched ? false : client.fetch('count(*[_type == "trackedFund" && id.current == $slug]) > 0', {slug: fundSlug(doc.fund?.name)}),
    doc.story?.sourceId ? client.fetch('*[_type == "newsSource" && id.current == $id][0]{licenseStatus}', {id: doc.story.sourceId}) : null,
  ])
  // The source's licence today; the one recorded when the story was found if the source is not in Sanity.
  return {fund, fundHasDraft, fundCount, slugTaken, licenseStatus: source?.licenseStatus || doc.story?.licenseStatus}
}

function DismissForm({onSubmit, onCancel}) {
  const [reason, setReason] = useState('')
  const max = FUND_CANDIDATE_LIMITS.reason[1]
  return (
    <Stack space={3}>
      <Text size={1}>Why is this not a fund to track (for example a company round, a deal, or a duplicate)? Optional.</Text>
      <TextInput value={reason} onChange={(e) => setReason(e.currentTarget.value)} maxLength={max} />
      <Flex gap={2} justify="flex-end">
        <Button mode="ghost" text="Cancel" onClick={onCancel} />
        <Button tone="critical" text="Dismiss" onClick={() => onSubmit(reason)} />
      </Flex>
    </Stack>
  )
}

function useFundAction(props) {
  const doc = props.draft || props.published
  const user = useCurrentUser()
  const client = useClient({apiVersion: API_VERSION})
  const {patch, publish} = useDocumentOperation(props.id, props.type)
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const isApprover = Boolean(user && NEWS_APPROVER_IDS.includes(user.id))
  const ctx = {userId: user?.id, userName: user?.name, approverIds: NEWS_APPROVER_IDS, now: new Date()}
  const close = () => setDialog(null)
  /** Marks the proposal decided and publishes it (it may hold an editor's corrections as a draft). */
  const finish = (set) => {
    patch.execute([{set}])
    publish.execute()
  }
  return {doc, client, ctx, isApprover, dialog, setDialog, busy, setBusy, close, finish}
}

const notApprover = 'Only approvers can do this. See docs/NEWS-REVIEW-GUIDE.md, "Approvers".'

export function ApplyFundAction(props) {
  const a = useFundAction(props)
  if (!a.doc || (a.doc.status || 'pending_review') !== 'pending_review') return null
  const label = a.doc.matchedFund?._ref ? 'Apply update' : 'Add to tracker'
  return {
    label: a.busy ? `${label}…` : label,
    tone: 'positive',
    disabled: a.busy || !a.isApprover,
    title: a.isApprover ? undefined : notApprover,
    dialog: a.dialog,
    onHandle: async () => {
      a.setBusy(true)
      try {
        const plan = planApply(a.doc, {...a.ctx, ...(await applyContext(a.client, a.doc))})
        if (!plan.ok) {
          a.setDialog(reasonsDialog(`${label}: not possible yet`, plan.reasons, a.close))
          return
        }
        const tx = a.client.transaction()
        if (plan.create) tx.create(plan.create)
        if (plan.patch) {
          const p = a.client.patch(plan.patch.id).set(plan.patch.set)
          tx.patch(plan.patch.ifRevisionId ? p.ifRevisionId(plan.patch.ifRevisionId) : p)
        }
        await tx.commit()
        a.finish(plan.candidate.set)
        await signal(a.client, 'fund-apply')
        a.close()
        props.onComplete()
      } catch (err) {
        a.setDialog(reasonsDialog('Something went wrong', [String(err?.message || err), 'The tracker was not changed if this happened before the write. Check the fund, then try again.'], a.close))
      } finally {
        a.setBusy(false)
      }
    },
  }
}
ApplyFundAction.action = 'fund-apply'

export function DismissFundAction(props) {
  const a = useFundAction(props)
  if (!a.doc || (a.doc.status || 'pending_review') !== 'pending_review') return null
  const dismiss = (reason) => {
    const plan = planDismiss(a.doc, {...a.ctx, reason})
    if (!plan.ok) {
      a.setDialog(reasonsDialog('Dismiss: not possible', plan.reasons, a.close))
      return
    }
    a.finish(plan.candidate.set)
    a.close()
    props.onComplete()
  }
  return {
    label: 'Dismiss',
    tone: 'critical',
    disabled: a.busy || !a.isApprover,
    title: a.isApprover ? undefined : notApprover,
    dialog: a.dialog,
    onHandle: () => a.setDialog({type: 'dialog', header: 'Dismiss this proposal', onClose: a.close, content: <DismissForm onSubmit={dismiss} onCancel={a.close} />}),
  }
}
DismissFundAction.action = 'fund-dismiss'

/** In the order they appear in the Studio's action menu. */
export const fundWorkflowActions = [ApplyFundAction, DismissFundAction]

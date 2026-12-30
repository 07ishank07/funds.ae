// Did the last publish reach the website? Read from GitHub's public API (the repository is public, so no key is needed).
// The functions that decide are pure, so backend/test/studioMenu.test.js can prove them.

export const REPOSITORY = '07ishank07/funds.ae'
const API = `https://api.github.com/repos/${REPOSITORY}`

/**
 * The newest run that says something. Two scheduled runs start each day and one of them only finds no work, which also
 * ends in "success": so a scheduled success alone proves nothing, and two in a row mean the daily run is fine again.
 */
export function publishState(runs) {
  let quiet = 0
  const run = (runs || []).find((r) => {
    if (r.status !== 'completed' || r.event !== 'schedule') return true
    if (r.conclusion === 'failure') return quiet < 2
    quiet += 1
    return false
  })
  if (!run) return {state: 'unknown'}
  const state = run.status !== 'completed' ? 'running' : run.conclusion === 'success' ? 'ok' : run.conclusion === 'cancelled' ? 'unknown' : 'failed'
  return {state, at: run.updated_at || run.run_started_at, jobsUrl: run.jobs_url}
}

/** The reasons a run gave, in its own words: without GitHub's technical lines and the log's field names. */
export function failureReasons(annotations) {
  const messages = (annotations || []).filter((a) => a.annotation_level === 'failure').map((a) => {
    const message = String(a.message || '').trim()
    const detail = / detail=("(?:[^"\\]|\\.)*")/.exec(message)
    return detail ? JSON.parse(detail[1]) : message
  })
  return [...new Set(messages)].filter((m) => m && !/^Process completed with exit code/.test(m))
}

const json = async (url) => {
  const res = await fetch(url, {headers: {Accept: 'application/vnd.github+json'}})
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
  return res.json()
}

export async function loadPublishStatus() {
  const {workflow_runs: runs} = await json(`${API}/actions/workflows/publish-content.yml/runs?per_page=15`)
  const status = publishState(runs)
  if (status.state !== 'failed' || !status.jobsUrl?.startsWith(API)) return {...status, reasons: []}
  const {jobs} = await json(status.jobsUrl)
  const failed = (jobs || []).find((j) => j.conclusion === 'failure')
  return {...status, reasons: failed ? failureReasons(await json(`${API}/check-runs/${Number(failed.id)}/annotations`)) : []}
}

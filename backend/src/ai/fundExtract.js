// Optional Fund tracker proposals (settings.json news.fundExtract, off by default).
//
// For each new fund story from a cleared source (src/funds/candidates.js isFundStory), it asks Claude, through the
// official SDK, which fund the story is about and what it says about its fundraising: target, amount raised, status,
// each with the exact words it came from. Claude sees the headline, the publisher's excerpt (280 characters at most)
// and the tracked funds' names, nothing else. cleanExtraction() then drops every figure whose quote is not in the
// story, and buildCandidate() matches and checks it again in code. The result is a proposal in the Fund tracker queue;
// an approver adds it to the tracker or dismisses it. Same limits as src/ai/enrich.js: a per-request timeout, a time
// budget for the run, a cap per run, and no model output in the logs (the run history is public).

import { log } from '../lib/logger.js';
import { FUND_COUNTRIES, FUND_CURRENCIES, FUND_STATUSES, FUND_STRATEGIES, FUND_THEMES } from '../contracts/models.js';
import { FUND_AI_DEFAULTS, FUND_EVIDENCE_FIELDS } from '../funds/rules.js';
import { cleanExtraction } from '../funds/candidates.js';
import { AI_EFFORTS } from './enrich.js';

export { AI_EFFORTS, FUND_AI_DEFAULTS };
const REQUEST_TIMEOUT_MS = 60_000;
const RUN_BUDGET_MS = 4 * 60_000; // the news ingest has 15 minutes in all; AI summaries take up to 5
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-1', 'claude-sonnet-5-5']);
const MAX_FUNDS_LISTED = 100;

export const FUND_SYSTEM = `You extract fundraising facts for the Funds.ae GCC Fund Tracker. You do not publish anything. For the news item you
are given, you decide whether it reports a fund's fundraising, and if so you return structured facts for an editor
to review. An editor approves every new fund and every change before it appears on the site.

Scope
- Countries: the six GCC states (UAE, Saudi Arabia, Qatar, Kuwait, Bahrain, Oman). A fund is in scope if its manager
  is based in, or the fund is domiciled in, or it mainly invests in, one of them.
- Events: a fund launch, a fundraising target, a first close, an interim close, a final close, a change to the target,
  an extension of the fundraising period, or a withdrawn fund.
- Not in scope: single deals, company funding rounds, acquisitions, assets under management of a whole firm, and listed
  funds' daily performance. Return "not_a_fund_event" for these.

Input
You receive the headline, the publisher's excerpt (at most 280 characters), the source name, the publication date and
the list of funds already in the tracker (id, fund name, manager). Use only this input. Never use outside knowledge to
fill a figure, a date or a name. If a fact is not in the headline or excerpt, leave it null.

Output fields
- result: "new_fund", "update" (a fund in the tracker list), "possible_match" (maybe a fund in the list) or
  "not_a_fund_event".
- matchedFundId: the id from the tracker list for "update" or "possible_match", else null.
- fund.name as announced; fund.manager: the managing firm, never a person.
- fund.country: AE, SA, QA, KW, BH or OM, or null. fund.strategy: one of the listed strategies. fund.themes: ["climate"]
  for a climate or energy-transition fund, else [].
- fund.currency: the currency of the announcement. fund.target and fund.raised: numbers in millions of that currency
  ($750m is 750 with USD; AED 1.2bn is 1200 with AED), or null.
- fund.status: launched, raising, first-close, interim-close, final-close or withdrawn.
- fund.announcedAt: the publication date of this item, YYYY-MM-DD.
- evidence: for target, raised and status (and the name and manager when you can), the exact words from the headline
  or excerpt that state it. A value without a quote must be null.
- note: one short sentence for the editor, or null.

Definitions
- target: the size the manager says it aims to raise. A hard cap counts as the target only if no target is given; say so
  in the note.
- raised: capital committed by investors at the latest close announced. Not capital called, deployed or invested, and
  never the manager's total assets under management.
- launched: the fund is announced, with no close yet. raising: the manager says it is raising or has raised part of it,
  with no close named. first-close, interim-close, final-close: only when the item uses those words or clearly says so.
  withdrawn: the manager says it has stopped raising or cancelled the fund.
- Never infer a final close from an amount equal to the target. Never infer a figure from a percentage unless the item
  gives both numbers.

Matching
- Compare with the tracker list by manager and fund name. Treat "Fund II", "Fund 2" and "Second Fund" as the same;
  ignore "Ltd", "LP", "SCSp" and similar.
- Same manager and the same fund name: "update". Same manager and a similar name, or a fund described without a name:
  "possible_match". No match: "new_fund". Never merge on your own.
- For an update, return only what this item states.

Rules that are never broken
- Name firms only. Never a person's name, title, phone number or email, even if the item names them.
- Never estimate, round or convert an amount. Keep the currency of the announcement.
- Use only the headline and the excerpt. Quotes are the exact words of the item.
- A sovereign wealth fund or institution investing in a fund is not a fund event on its own. It is one only if the item
  also reports the fund's target, close or amount raised.
- If you are unsure whether the item is a fund event, return "not_a_fund_event" with a note.`;

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });

export const FUND_SCHEMA = {
  type: 'object',
  properties: {
    result: { type: 'string', enum: ['new_fund', 'update', 'possible_match', 'not_a_fund_event'] },
    matchedFundId: nullable({ type: 'string' }),
    fund: {
      type: 'object',
      properties: {
        name: nullable({ type: 'string' }),
        manager: nullable({ type: 'string' }),
        country: nullable({ type: 'string', enum: FUND_COUNTRIES }),
        strategy: nullable({ type: 'string', enum: FUND_STRATEGIES }),
        themes: { type: 'array', items: { type: 'string', enum: FUND_THEMES } },
        currency: nullable({ type: 'string', enum: FUND_CURRENCIES }),
        target: nullable({ type: 'number' }),
        raised: nullable({ type: 'number' }),
        status: nullable({ type: 'string', enum: FUND_STATUSES }),
        announcedAt: nullable({ type: 'string' })
      },
      required: ['name', 'manager', 'country', 'strategy', 'themes', 'currency', 'target', 'raised', 'status', 'announcedAt'],
      additionalProperties: false
    },
    evidence: {
      type: 'array',
      items: {
        type: 'object',
        properties: { field: { type: 'string', enum: FUND_EVIDENCE_FIELDS }, quote: { type: 'string' } },
        required: ['field', 'quote'],
        additionalProperties: false
      }
    },
    note: nullable({ type: 'string' })
  },
  required: ['result', 'matchedFundId', 'fund', 'evidence', 'note'],
  additionalProperties: false
};

/** Whether fund proposals are switched on for this run. */
export function fundAiEnabled(settings, env = process.env) {
  return settings.news.fundExtract?.enabled === true && Boolean(String(env.ANTHROPIC_API_KEY || '').trim());
}

/** The user message: the story, then the tracker list (names only; figures stay out so Claude cannot copy them). */
export function fundPrompt(story, funds = []) {
  const list = funds.slice(0, MAX_FUNDS_LISTED).map((f) => `- ${f.id}: ${f.name} (${f.manager})`).join('\n') || '(none yet)';
  return [
    `Source: ${story.sourceName}`,
    `Published: ${String(story.publishedAt || '').slice(0, 10) || 'unknown'}`,
    `Headline: ${story.headline}`,
    `Excerpt: ${story.excerpt || '(none)'}`,
    '',
    'Funds already in the tracker (id: name (manager)):',
    list
  ].join('\n');
}

/**
 * @param {{settings:object, client?:object, env?:object, clock?:()=>number}} o
 *   client: an Anthropic client (tests pass a stand-in); created from the SDK when omitted.
 * @returns {Promise<{extract:(story:object, funds:object[])=>Promise<object|null>, stats:object, model:string}>}
 */
export async function createFundExtractor({ settings, client, env = process.env, clock = Date.now }) {
  const cfg = { ...FUND_AI_DEFAULTS, ...(settings.news.fundExtract || {}) };
  if (!client) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: REQUEST_TIMEOUT_MS });
  }
  const startedAt = clock();
  const stats = { requested: 0, proposals: 0, notFundEvents: 0, refused: 0, failed: 0, outOfTime: false };
  let stopped = false;

  const failed = (story, detail) => {
    stats.failed++;
    log.warn('funds.ai.failed', { story: story.storyId || null, status: null, detail });
    return null;
  };

  /**
   * @param story {storyId, headline, excerpt, sourceName, publishedAt}
   * @param funds published tracked funds {id, name, manager}
   * @returns the checked extraction (cleanExtraction()), or null
   */
  async function extract(story, funds) {
    if (stopped || stats.requested >= cfg.maxPerRun) return null;
    if (clock() - startedAt > RUN_BUDGET_MS) {
      if (!stats.outOfTime) log.warn('funds.ai.out-of-time', { budgetMinutes: RUN_BUDGET_MS / 60_000, requested: stats.requested });
      stats.outOfTime = true;
      return null;
    }
    stats.requested++;
    const fallback = FALLBACK_MODELS.has(cfg.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {};
    try {
      const response = await client.beta.messages.create({
        model: cfg.model,
        max_tokens: 16000,
        ...fallback,
        output_config: { effort: cfg.effort, format: { type: 'json_schema', schema: FUND_SCHEMA } },
        system: FUND_SYSTEM,
        messages: [{ role: 'user', content: fundPrompt(story, funds) }]
      });
      if (response.stop_reason === 'refusal') {
        stats.refused++;
        log.warn('funds.ai.refused', { story: story.storyId || null, category: response.stop_details?.category || null });
        return null;
      }
      if (response.stop_reason === 'max_tokens') return failed(story, 'the answer was cut off (max_tokens)');
      const textOut = (response.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      let raw;
      try { raw = JSON.parse(textOut); } catch { return failed(story, 'the answer was not valid JSON'); }
      if (raw?.result === 'not_a_fund_event') {
        stats.notFundEvents++;
        return null;
      }
      const extraction = cleanExtraction(raw, story);
      if (!extraction) return failed(story, 'the answer named no fund and manager');
      stats.proposals++;
      return extraction;
    } catch (err) {
      stats.failed++;
      log.warn('funds.ai.failed', { story: story.storyId || null, status: err?.status || null, detail: String(err?.message || err).slice(0, 200) });
      if (err?.status === 401 || err?.status === 403) stopped = true;
      return null;
    }
  }

  return { extract, stats, model: cfg.model };
}

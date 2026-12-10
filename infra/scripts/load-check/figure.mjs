#!/usr/bin/env node

/**
 * The capacity figure of one load-check run, read from the summary `voter-journey.js` or `candidate-journey.js` writes. A summary whose `load_check.kind` is `candidate` is read by the candidate rules at the end of this comment; any other by the voter rules.
 *
 * Usage: node infra/scripts/load-check/figure.mjs <summary.json>
 *
 * It prints one line per step:
 *
 *   ```text
 *   step=<i> rate_per_min=<r> page_p95_ms=<x> relay_p95_ms=<y> error_rate=<e> dropped=<n> met=yes|no
 *   ```
 *
 * and then the figure, in journeys per minute: the arrival rate of the highest step that met every threshold with every step below it, so the first step that did not meet them ends the figure:
 *
 *   ```text
 *   figure_journeys_per_minute=<r, or 0 when no step met>
 *   figure_step=<i, or none>
 *   ```
 *
 * and last the egress of one journey, in bytes: every byte k6 received (`data_received`) and the `Content-Length` of the Storage responses (the script's `storage_bytes` counter), each over the journeys the run made (`iterations`), rounded, or `none` when the summary does not hold the counter or holds no journey:
 *
 *   ```text
 *   bytes_received_per_journey=<n, or none>
 *   storage_bytes_per_journey=<n, or none>
 *   ```
 *
 * A step meets the thresholds when its page p95 is under 1000 ms, its relay p95 under 300 ms, its error rate under 1 % and it dropped no iteration. A dropped iteration is a journey the arrival rate called for that k6 did not start, because every virtual user was busy: it fails no request, so without this count a step short of users would pass at a lower real rate than its label. A p95 or error rate the summary does not hold, as for a step the run was aborted before, prints as `none` and the step is not met; an absent dropped count counts as none dropped. The values are read from the per-step sub-metrics the script defines thresholds on:
 *
 *   ```js
 *   metrics["http_req_duration{kind:page,step:<i>}"].values["p(95)"]
 *   metrics["http_req_duration{kind:relay,step:<i>}"].values["p(95)"]
 *   metrics["http_req_failed{step:<i>}"].values.rate
 *   metrics["dropped_iterations{scenario:step_<i>}"].values.count
 *   ```
 *
 * and the step rates from `load_check.steps`, which must rise strictly.
 *
 * A candidate summary prints one line per step:
 *
 *   ```text
 *   step=<i> rate_per_min=<r> signed_in_sessions=<n> signin_p95_ms=<x> save_p95_ms=<y> page_p95_ms=<z> signin_success=<s> signin_attempts=<n> signin_refused=<n> error_rate=<e> save_changed=<n> journey_failed=<n> dropped=<n> met=yes|no
 *   ```
 *
 * then the figure in sessions per minute, by the same rule as above, whether it reaches the assumed peak minute, and the assumptions and session parameters the run was made with:
 *
 *   ```text
 *   figure_sessions_per_minute=<r, or 0>
 *   figure_step=<i, or none>
 *   figure_meets_assumed_peak=yes|no
 *   assumed_candidates=<n>  assumed_first_hour_share=<f>  assumed_peak_factor=<n>  assumed_peak_per_minute=<n>   (one line each)
 *   session_questions=<n>  session_think_seconds=<n>  session_autosaves=<n>  session_first_sign_in=yes|no     (one line each)
 *   ```
 *
 * A candidate step meets the thresholds when its sign-in p95 is under 2000 ms, its save p95 and its page p95 under 1000 ms, at least 99 % of its sign-ins succeeded, its error rate is under 1 %, no save was refused as changed, no signed-in session ended without a failed request to show for it (`journey_failed`) and it dropped no session. The save and page p95 are those of the signed-in sessions: a session whose sign-in failed sends nothing after it. The values are read from `http_req_duration{kind:signin|save|page,step:<i>}`, `signin_success{step:<i>}`, `http_req_failed{step:<i>}`, `save_changed{step:<i>}`, `journey_failed{step:<i>}`, `signed_in_sessions{step:<i>}` and `dropped_iterations{scenario:step_<i>}`; an absent count reads as 0.
 *
 * `signin_attempts` and `signin_refused` are the passes plus the fails, and the fails, of `signin_success{step:<i>}`: k6's own count of the step's sign-ins and of those not answered with a session. They are the count of record for refused sign-ins; the frontend's log lines of a refusal are a lower bound. They do not enter the thresholds.
 *
 * Exit codes: 0 when the lines were printed; 1 when the summary is unreadable, holds no step or holds steps that do not rise strictly; 2 on a usage error.
 */

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The page p95, in milliseconds, a step must stay under. */
export const PAGE_P95_MS = 1000;
/** The relay p95, in milliseconds, a step must stay under. */
export const RELAY_P95_MS = 300;
/** The error rate a step must stay under. */
export const STEP_ERROR_RATE = 0.01;
/** The sign-in p95, in milliseconds, a candidate step must stay under. */
export const SIGNIN_P95_MS = 2000;
/** The save p95, in milliseconds, a candidate step must stay under. */
export const SAVE_P95_MS = 1000;
/** The share of sign-ins a candidate step must complete. */
export const SIGNIN_SUCCESS_RATE = 0.99;

/**
 * A number of a metric's values, or `undefined` when the summary does not hold it.
 *
 * @param {Record<string, unknown>} metrics - The summary's `metrics`.
 * @param {string} name - The metric name with its tag set.
 * @param {string} field - The member of `values`.
 * @returns {number | undefined}
 */
function valueOf(metrics, name, field) {
  const value = metrics?.[name]?.values?.[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * The bytes one journey received, and its share from Storage, each a counter's count over the run's journeys.
 *
 * @param {{ metrics?: Record<string, unknown> }} summary - The parsed summary.
 * @returns {{ bytesReceived: number | undefined, storageBytes: number | undefined }}
 */
export function bytesPerJourney(summary) {
  const metrics = summary?.metrics ?? {};
  const journeys = valueOf(metrics, 'iterations', 'count');
  function perJourney(name) {
    const total = valueOf(metrics, name, 'count');
    return total === undefined || journeys === undefined || journeys <= 0 ? undefined : Math.round(total / journeys);
  }
  return { bytesReceived: perJourney('data_received'), storageBytes: perJourney('storage_bytes') };
}

/**
 * The per-step results, the figure and the bytes per journey of one summary.
 *
 * @param {{ metrics?: Record<string, unknown>, load_check?: { steps?: Array<number> } }} summary - The parsed summary.
 * @returns {{ steps: Array<{ step: number, rate: number, pageP95?: number, relayP95?: number, errorRate?: number, dropped: number, met: boolean }>, figure: number, figureStep: number | undefined, perJourney: ReturnType<typeof bytesPerJourney> }}
 */
export function computeFigure(summary) {
  const rates = stepRates(summary);
  const metrics = summary.metrics ?? {};
  const steps = rates.map((rate, index) => {
    const step = index + 1;
    const pageP95 = valueOf(metrics, `http_req_duration{kind:page,step:${step}}`, 'p(95)');
    const relayP95 = valueOf(metrics, `http_req_duration{kind:relay,step:${step}}`, 'p(95)');
    const errorRate = valueOf(metrics, `http_req_failed{step:${step}}`, 'rate');
    const dropped = valueOf(metrics, `dropped_iterations{scenario:step_${step}}`, 'count') ?? 0;
    const met =
      pageP95 !== undefined &&
      relayP95 !== undefined &&
      errorRate !== undefined &&
      pageP95 < PAGE_P95_MS &&
      relayP95 < RELAY_P95_MS &&
      errorRate < STEP_ERROR_RATE &&
      dropped === 0;
    return { step, rate, pageP95, relayP95, errorRate, dropped, met };
  });
  const highest = highestMet(steps);
  return { steps, figure: highest?.rate ?? 0, figureStep: highest?.step, perJourney: bytesPerJourney(summary) };
}

/**
 * The step rates of a summary, checked to rise strictly.
 *
 * @param {{ load_check?: { steps?: Array<number> } }} summary - The parsed summary.
 * @returns {Array<number>}
 */
function stepRates(summary) {
  const rates = summary?.load_check?.steps;
  if (!Array.isArray(rates) || rates.length === 0) throw new Error('the summary holds no load_check.steps');
  rates.forEach((rate, index) => {
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0)
      throw new Error(`load_check.steps holds ${String(rate)}, not a positive rate`);
    if (index > 0 && rate <= rates[index - 1]) throw new Error('load_check.steps do not rise strictly');
  });
  return rates;
}

/**
 * The highest step that met the thresholds with every step below it.
 *
 * @template {{ met: boolean }} T
 * @param {Array<T>} steps
 * @returns {T | undefined}
 */
function highestMet(steps) {
  const firstUnmet = steps.findIndex((entry) => !entry.met);
  return (firstUnmet === -1 ? steps : steps.slice(0, firstUnmet)).at(-1);
}

/**
 * The per-step results and the figure, in sessions per minute, of one candidate summary.
 *
 * @param {{ metrics?: Record<string, unknown>, load_check?: Record<string, any> }} summary - The parsed summary.
 */
export function computeCandidateFigure(summary) {
  const rates = stepRates(summary);
  const metrics = summary.metrics ?? {};
  const steps = rates.map((rate, index) => {
    const step = index + 1;
    const signinP95 = valueOf(metrics, `http_req_duration{kind:signin,step:${step}}`, 'p(95)');
    const saveP95 = valueOf(metrics, `http_req_duration{kind:save,step:${step}}`, 'p(95)');
    const pageP95 = valueOf(metrics, `http_req_duration{kind:page,step:${step}}`, 'p(95)');
    const signinSuccess = valueOf(metrics, `signin_success{step:${step}}`, 'rate');
    const signinSucceeded = valueOf(metrics, `signin_success{step:${step}}`, 'passes') ?? 0;
    const signinRefused = valueOf(metrics, `signin_success{step:${step}}`, 'fails') ?? 0;
    const errorRate = valueOf(metrics, `http_req_failed{step:${step}}`, 'rate');
    const sessions = valueOf(metrics, `signed_in_sessions{step:${step}}`, 'count') ?? 0;
    const changed = valueOf(metrics, `save_changed{step:${step}}`, 'count') ?? 0;
    const journeyFailed = valueOf(metrics, `journey_failed{step:${step}}`, 'count') ?? 0;
    const dropped = valueOf(metrics, `dropped_iterations{scenario:step_${step}}`, 'count') ?? 0;
    const met =
      signinP95 !== undefined &&
      saveP95 !== undefined &&
      pageP95 !== undefined &&
      signinSuccess !== undefined &&
      errorRate !== undefined &&
      signinP95 < SIGNIN_P95_MS &&
      saveP95 < SAVE_P95_MS &&
      pageP95 < PAGE_P95_MS &&
      signinSuccess >= SIGNIN_SUCCESS_RATE &&
      errorRate < STEP_ERROR_RATE &&
      changed === 0 &&
      journeyFailed === 0 &&
      dropped === 0;
    return {
      step,
      rate,
      sessions,
      signinP95,
      saveP95,
      pageP95,
      signinSuccess,
      signinAttempts: signinSucceeded + signinRefused,
      signinRefused,
      errorRate,
      changed,
      journeyFailed,
      dropped,
      met
    };
  });
  const highest = highestMet(steps);
  const check = summary.load_check;
  const assumptions = check.assumptions ?? {};
  return {
    steps,
    figure: highest?.rate ?? 0,
    figureStep: highest?.step,
    assumptions,
    session: {
      questions: check.questions,
      thinkSeconds: check.think_seconds,
      autosaves: check.autosaves,
      firstSignIn: check.first_sign_in === true
    }
  };
}

/**
 * The lines a candidate figure is recorded with.
 *
 * @param {ReturnType<typeof computeCandidateFigure>} result
 * @returns {Array<string>}
 */
export function candidateFigureLines(result) {
  const lines = result.steps.map(
    (entry) =>
      `step=${entry.step} rate_per_min=${entry.rate} signed_in_sessions=${entry.sessions} ` +
      `signin_p95_ms=${show(entry.signinP95, 1)} save_p95_ms=${show(entry.saveP95, 1)} ` +
      `page_p95_ms=${show(entry.pageP95, 1)} signin_success=${show(entry.signinSuccess, 4)} ` +
      `signin_attempts=${entry.signinAttempts} signin_refused=${entry.signinRefused} ` +
      `error_rate=${show(entry.errorRate, 4)} save_changed=${entry.changed} ` +
      `journey_failed=${entry.journeyFailed} dropped=${entry.dropped} ` +
      `met=${entry.met ? 'yes' : 'no'}`
  );
  const peak = result.assumptions.peak_per_minute;
  lines.push(`figure_sessions_per_minute=${result.figure}`);
  lines.push(`figure_step=${result.figureStep ?? 'none'}`);
  lines.push(`figure_meets_assumed_peak=${typeof peak === 'number' && result.figure >= peak ? 'yes' : 'no'}`);
  lines.push(`assumed_candidates=${result.assumptions.candidates ?? 'none'}`);
  lines.push(`assumed_first_hour_share=${result.assumptions.first_hour_share ?? 'none'}`);
  lines.push(`assumed_peak_factor=${result.assumptions.peak_factor ?? 'none'}`);
  lines.push(`assumed_peak_per_minute=${peak ?? 'none'}`);
  lines.push(`session_questions=${result.session.questions ?? 'none'}`);
  lines.push(`session_think_seconds=${result.session.thinkSeconds ?? 'none'}`);
  lines.push(`session_autosaves=${result.session.autosaves ?? 'none'}`);
  lines.push(`session_first_sign_in=${result.session.firstSignIn ? 'yes' : 'no'}`);
  return lines;
}

function show(value, digits) {
  return value === undefined ? 'none' : value.toFixed(digits);
}

/**
 * The lines the figure is recorded with.
 *
 * @param {ReturnType<typeof computeFigure>} result
 * @returns {Array<string>}
 */
export function figureLines(result) {
  const lines = result.steps.map(
    (entry) =>
      `step=${entry.step} rate_per_min=${entry.rate} page_p95_ms=${show(entry.pageP95, 1)} ` +
      `relay_p95_ms=${show(entry.relayP95, 1)} error_rate=${show(entry.errorRate, 4)} dropped=${entry.dropped} ` +
      `met=${entry.met ? 'yes' : 'no'}`
  );
  lines.push(`figure_journeys_per_minute=${result.figure}`);
  lines.push(`figure_step=${result.figureStep ?? 'none'}`);
  lines.push(`bytes_received_per_journey=${result.perJourney?.bytesReceived ?? 'none'}`);
  lines.push(`storage_bytes_per_journey=${result.perJourney?.storageBytes ?? 'none'}`);
  return lines;
}

function main(args) {
  if (args.length !== 1) {
    process.stderr.write('usage: figure.mjs <summary.json>\n');
    process.exit(2);
  }
  let lines;
  try {
    const summary = JSON.parse(readFileSync(args[0], 'utf8'));
    lines =
      summary?.load_check?.kind === 'candidate'
        ? candidateFigureLines(computeCandidateFigure(summary))
        : figureLines(computeFigure(summary));
  } catch (error) {
    process.stderr.write(`figure.mjs: ${error instanceof Error ? error.message : 'the summary is unreadable'}\n`);
    process.exit(1);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2));

/**
 * The voter-journey load script, for k6 2.4.0. It is run by `infra/scripts/load-check.sh`, never by Node: `k6/http` resolves only inside k6.
 *
 * One iteration is one journey: every request of the journey file in its order, and after each page request, a document navigation, one relay post of a valid batch. An asset request (a font, a stylesheet, an `/api/` read) is sent with no relay post and counts toward no page threshold. The run is a series of steps, one `constant-arrival-rate` scenario each, started one after the other and tagged `step: <index from 1>`, so every request carries the step it was made in and the thresholds below can be read per step. The method, and how the figure is read from the summary, are in `README.md` beside this file.
 *
 * Inputs, from the environment only:
 *   STEPS              Comma-separated arrival rates, in journeys per minute, one per step, rising strictly, e.g.
 *                      `5,10,20`.
 *   STEP_SECONDS       The length of every step, in seconds.
 *   BASE_URL           The origin the pages and the relay posts are requested from.
 *   JOURNEY            The path of the journey file inside the container.
 *   SUPABASE_PUBLISHABLE_KEY  The publishable key, or a legacy anon JWT, sent as `apikey` and `Authorization: Bearer` to the journey's Supabase host only.
 *                             Required only when the journey holds a data request.
 *   SUPABASE_ORIGIN    The one Supabase origin a data request may have, set by `load-check.sh` for the base: https://<staging ref>.supabase.co for the staging base, http://host.docker.internal:54321 for a local base. Empty admits any one `<ref>.supabase.co` host.
 *   RELAY              `off` sends no relay post; anything else, or nothing, sends one after every page request.
 *   JOURNEYS           Set instead of BASE_URL, JOURNEY and SUPABASE_ORIGIN for a run of several journeys: a JSON array of `{ file, weight, host, base, supabaseOrigin }`, each journey's path inside the container, its weight, the host its requests are tagged with, its base and the Supabase origin admitted for it, or `null` for any one `<ref>.supabase.co` host.
 *
 * A run of several journeys, the multi-project scenario, shares each step's rate among the journeys by weight and runs one scenario per journey and step, each tagged with its step and its journey's host (`scenarios.js`). Every journey is checked against its own base and the Supabase origin admitted for it, and each posts its relay batches to its own base. The per-step thresholds are the same as for one journey, over every journey's requests.
 *
 * Every response whose path starts with `/storage/v1/` adds its `Content-Length` to the `storage_bytes` counter; no header and no body is kept or logged.
 *
 * The summary is written to `/out/summary.json`: k6's own summary data with one added member, `load_check`, which holds its kind, `voter`, the step rates, the step length the figure is computed with, whether relay batches were posted and, for a run of several journeys, each host with its rate per step.
 */

import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { journeyProblem, parseSteps } from './journey.js';
import { multiJourneyScenarios, vusForJourney } from './scenarios.js';
import { PAGE_P95_MS, RELAY_P95_MS, STEP_ERROR_RATE } from './thresholds.js';

/** The error rate over the whole run that aborts it, once it has held for `ABORT_DELAY`. */
const ABORT_ERROR_RATE = 0.05;
const ABORT_DELAY = '1m';
/**
 * The bound of the data requests' per-step p95, in milliseconds: never reached, so it fails no step. It makes k6 keep that sub-metric in the summary, where it shows whether the Supabase project slowed at a step.
 */
const DATA_P95_OBSERVED_MS = 3600000;
/** The relay path, the same as `RELAY_PATH` of the frontend. */
const RELAY_PATH = '/api/usage';

function fail(message) {
  throw new Error(`voter-journey: ${message}`);
}

/** The path of an absolute URL journeyProblem has accepted. */
function pathOf(url) {
  return /^https?:\/\/[^/?#]+([^?#]*)/.exec(url)[1] || '/';
}

function stepsOf(text) {
  try {
    return parseSteps(text);
  } catch (error) {
    return fail(error.message);
  }
}

const MULTI = String(__ENV.JOURNEYS ?? '') !== '';
const STEPS = stepsOf(__ENV.STEPS);
const STEP_SECONDS = Number(__ENV.STEP_SECONDS);
if (!Number.isInteger(STEP_SECONDS) || STEP_SECONDS < 1) fail('STEP_SECONDS is not a positive whole number');
const BASE_URL = String(__ENV.BASE_URL ?? '').replace(/\/$/, '');
const PUBLISHABLE_KEY = __ENV.SUPABASE_PUBLISHABLE_KEY ?? '';
const RELAY = __ENV.RELAY !== 'off';
const SUPABASE_ORIGIN = String(__ENV.SUPABASE_ORIGIN ?? '') || null;
const storageBytes = new Counter('storage_bytes');

/** The requests of an accepted journey, in its order. */
function requestsOf(journey) {
  return journey.requests.map((entry) => ({
    method: entry.method,
    url: entry.url,
    kind: entry.kind,
    body: entry.body ?? null,
    storage: pathOf(entry.url).startsWith('/storage/v1/')
  }));
}

/** The journeys of JOURNEYS, each read from its file and checked against its own base. That they ask one Supabase host between them is checked by `load-check.sh` before k6 runs. */
function journeysOf(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return fail('JOURNEYS is not JSON');
  }
  if (!Array.isArray(list) || list.length === 0) fail('JOURNEYS holds no journey');
  return list.map((entry) => {
    if (!Number.isInteger(entry?.weight) || entry.weight < 1) fail('a journey weight is not a positive whole number');
    const journey = JSON.parse(open(entry.file));
    const problem = journeyProblem(journey, entry.base, PUBLISHABLE_KEY !== '', entry.supabaseOrigin ?? null);
    if (problem !== null) fail(`${entry.host}: ${problem}`);
    const requests = requestsOf(journey);
    return {
      host: entry.host,
      base: entry.base,
      weight: entry.weight,
      routeId: journey.routeId,
      locale: journey.locale,
      requests,
      pageCount: requests.filter((request) => request.kind === 'page').length
    };
  });
}

const JOURNEY = MULTI ? null : JSON.parse(open(__ENV.JOURNEY));
if (!MULTI) {
  const problem = journeyProblem(JOURNEY, BASE_URL, PUBLISHABLE_KEY !== '', SUPABASE_ORIGIN);
  if (problem !== null) fail(problem);
}
const JOURNEYS = MULTI ? journeysOf(__ENV.JOURNEYS) : [];

const REQUESTS = MULTI ? [] : requestsOf(JOURNEY);
const PAGE_COUNT = REQUESTS.filter((entry) => entry.kind === 'page').length;

/** Enough virtual users for each step's rate, by the rule of `scenarios.js`. */
function vusFor(rate) {
  return vusForJourney(rate, REQUESTS.length, PAGE_COUNT);
}

let HOSTS = [];
const scenarios = {};
const thresholds = {
  http_req_failed: [{ threshold: `rate<${ABORT_ERROR_RATE}`, abortOnFail: true, delayAbortEval: ABORT_DELAY }]
};
STEPS.forEach((rate, index) => {
  const step = index + 1;
  if (!MULTI) {
    scenarios[`step_${step}`] = {
      executor: 'constant-arrival-rate',
      rate,
      timeUnit: '1m',
      duration: `${STEP_SECONDS}s`,
      startTime: `${index * STEP_SECONDS}s`,
      gracefulStop: '10s',
      tags: { step: String(step) },
      ...vusFor(rate)
    };
    // k6 tags a dropped iteration with its scenario, not with the scenario's own tags.
    thresholds[`dropped_iterations{scenario:step_${step}}`] = ['count<1'];
  }
  thresholds[`http_req_duration{kind:page,step:${step}}`] = [`p(95)<${PAGE_P95_MS}`];
  if (RELAY) thresholds[`http_req_duration{kind:relay,step:${step}}`] = [`p(95)<${RELAY_P95_MS}`];
  thresholds[`http_req_failed{step:${step}}`] = [`rate<${STEP_ERROR_RATE}`];
  thresholds[`http_req_duration{kind:data,step:${step}}`] = [`p(95)<${DATA_P95_OBSERVED_MS}`];
});
if (MULTI) {
  const built = multiJourneyScenarios({
    steps: STEPS,
    stepSeconds: STEP_SECONDS,
    observedP95Ms: DATA_P95_OBSERVED_MS,
    journeys: JOURNEYS.map((journey) => ({
      host: journey.host,
      weight: journey.weight,
      requestCount: journey.requests.length,
      pageCount: journey.pageCount
    }))
  });
  Object.assign(scenarios, built.scenarios);
  Object.assign(thresholds, built.thresholds);
  HOSTS = built.hosts;
}

export const options = {
  discardResponseBodies: true,
  // A single client reaches few of the edge's addresses; a random pick per lookup spreads the requests over them.
  dns: { ttl: '1m', select: 'random', policy: 'preferIPv4' },
  scenarios,
  thresholds
};

/** A UUIDv7 stamped with the current time, the form the relay requires of a visit id. */
function visitId() {
  let remaining = Date.now();
  const bytes = new Array(16);
  for (let i = 5; i >= 0; i--) {
    bytes[i] = remaining % 256;
    remaining = Math.floor(remaining / 256);
  }
  for (let i = 6; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = 0x70 | (bytes[6] & 0x0f);
  bytes[8] = 0x80 | (bytes[8] & 0x3f);
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function relayBody(id, journey = JOURNEY) {
  return JSON.stringify({
    routeId: journey.routeId,
    locale: journey.locale,
    events: [{ name: 'question_next', ago: 0, visitId: id, attributes: { questionIndex: 0 } }]
  });
}

function send(entry) {
  const headers = {};
  if (entry.kind === 'data') {
    headers.apikey = PUBLISHABLE_KEY;
    headers.Authorization = `Bearer ${PUBLISHABLE_KEY}`;
    if (entry.body !== null) headers['Content-Type'] = 'application/json';
  }
  const response = http.request(entry.method, entry.url, entry.body, { headers, tags: { kind: entry.kind } });
  if (entry.storage) {
    const length = Number(response.headers['Content-Length']);
    if (Number.isFinite(length) && length > 0) storageBytes.add(length);
  }
}

/** One journey of a run of several journeys: its requests, and its relay posts to its own base. */
function walk(entry) {
  const id = visitId();
  for (const request of entry.requests) {
    send(request);
    if (RELAY && request.kind === 'page') {
      http.post(`${entry.base}${RELAY_PATH}`, relayBody(id, entry), {
        headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin' },
        tags: { kind: 'relay' }
      });
    }
  }
}

export default function () {
  if (MULTI) return walk(JOURNEYS[Number(__ENV.JOURNEY_INDEX)]);
  const id = visitId();
  for (const entry of REQUESTS) {
    send(entry);
    if (RELAY && entry.kind === 'page') {
      http.post(`${BASE_URL}${RELAY_PATH}`, relayBody(id), {
        headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin' },
        tags: { kind: 'relay' }
      });
    }
  }
}

export function handleSummary(data) {
  const summary = {
    ...data,
    load_check: {
      kind: 'voter',
      steps: STEPS,
      step_seconds: STEP_SECONDS,
      relay: RELAY,
      ...(MULTI ? { hosts: HOSTS } : {})
    }
  };
  return { '/out/summary.json': JSON.stringify(summary, null, 2) };
}

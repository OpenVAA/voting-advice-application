/**
 * The voter-journey load script, for k6 2.4.0. It is run by `infra/scripts/load-check.sh`, never by Node: `k6/http` resolves only inside k6.
 *
 * One iteration is one journey: every request of its journey file in its order, and after each page request, a document navigation, one relay post of a valid batch to the journey's own base. An asset request (a font, a stylesheet, an `/api/` read) is sent with no relay post and counts toward no page threshold. The run is a series of steps, started one after the other, each sharing its rate among the journeys by weight: one `constant-arrival-rate` scenario per journey and step (`scenarios.js`), tagged `step: <index from 1>` and with its journey's host, so every request carries the step it was made in and the thresholds below can be read per step. The method, and how the figure is read from the summary, are in `README.md` beside this file.
 *
 * Inputs, from the environment only:
 *   STEPS              Comma-separated arrival rates, in journeys per minute, one per step, rising strictly, e.g.
 *                      `5,10,20`.
 *   STEP_SECONDS       The length of every step, in seconds.
 *   SUPABASE_PUBLISHABLE_KEY  The publishable key, or a legacy anon JWT, sent as `apikey` and `Authorization: Bearer` to the journeys' Supabase host only.
 *                             Required only when a journey holds a data request.
 *   RELAY              `off` sends no relay post; anything else, or nothing, sends one after every page request.
 *   JOURNEYS           A JSON array of `{ file, weight, host, base, supabaseOrigin }`, one per journey: its path inside the container, its weight, the host its requests are tagged with, the origin its pages and relay posts are requested from and the one Supabase origin a data request may have, set by `load-check.sh` for the base, or `null` for any one `<ref>.supabase.co` host.
 *
 * Every journey is checked against its own base and the Supabase origin admitted for it. The per-step thresholds are over every journey's requests.
 *
 * Every response whose path starts with `/storage/v1/` adds its `Content-Length` to the `storage_bytes` counter; no header and no body is kept or logged.
 *
 * The summary is written to `/out/summary.json`: k6's own summary data with one added member, `load_check`, which holds its kind, `voter`, the step rates, the step length the figure is computed with, whether relay batches were posted and, for a run of more than one journey, each host with its rate per step.
 */

import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { journeyProblem, parseSteps } from './journey.js';
import { multiJourneyScenarios } from './scenarios.js';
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

const STEPS = stepsOf(__ENV.STEPS);
const STEP_SECONDS = Number(__ENV.STEP_SECONDS);
if (!Number.isInteger(STEP_SECONDS) || STEP_SECONDS < 1) fail('STEP_SECONDS is not a positive whole number');
const PUBLISHABLE_KEY = __ENV.SUPABASE_PUBLISHABLE_KEY ?? '';
const RELAY = __ENV.RELAY !== 'off';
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

const JOURNEYS = journeysOf(__ENV.JOURNEYS);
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

const thresholds = {
  http_req_failed: [{ threshold: `rate<${ABORT_ERROR_RATE}`, abortOnFail: true, delayAbortEval: ABORT_DELAY }],
  ...built.thresholds
};
STEPS.forEach((_rate, index) => {
  const step = index + 1;
  thresholds[`http_req_duration{kind:page,step:${step}}`] = [`p(95)<${PAGE_P95_MS}`];
  if (RELAY) thresholds[`http_req_duration{kind:relay,step:${step}}`] = [`p(95)<${RELAY_P95_MS}`];
  thresholds[`http_req_failed{step:${step}}`] = [`rate<${STEP_ERROR_RATE}`];
  thresholds[`http_req_duration{kind:data,step:${step}}`] = [`p(95)<${DATA_P95_OBSERVED_MS}`];
});

export const options = {
  discardResponseBodies: true,
  // A single client reaches few of the edge's addresses; a random pick per lookup spreads the requests over them.
  dns: { ttl: '1m', select: 'random', policy: 'preferIPv4' },
  scenarios: built.scenarios,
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

function relayBody(id, journey) {
  return JSON.stringify({
    routeId: journey.routeId,
    locale: journey.locale,
    usage: 'public',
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

/** One iteration of a journey: its requests, and its relay posts to its own base. */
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
  walk(JOURNEYS[Number(__ENV.JOURNEY_INDEX)]);
}

export function handleSummary(data) {
  const summary = {
    ...data,
    load_check: {
      kind: 'voter',
      steps: STEPS,
      step_seconds: STEP_SECONDS,
      relay: RELAY,
      ...(JOURNEYS.length > 1 ? { hosts: built.hosts } : {})
    }
  };
  return { '/out/summary.json': JSON.stringify(summary, null, 2) };
}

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
 *
 * Every response whose path starts with `/storage/v1/` adds its `Content-Length` to the `storage_bytes` counter; no header and no body is kept or logged.
 *
 * The summary is written to `/out/summary.json`: k6's own summary data with one added member, `load_check`, which holds the step rates, the step length the figure is computed with, and whether relay batches were posted.
 */

import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { journeyProblem, parseSteps } from './journey.js';

/** The page p95, in milliseconds, a step must stay under. */
const PAGE_P95_MS = 1000;
/** The relay p95, in milliseconds, a step must stay under. */
const RELAY_P95_MS = 300;
/** The error rate a step must stay under. */
const STEP_ERROR_RATE = 0.01;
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
const BASE_URL = String(__ENV.BASE_URL ?? '').replace(/\/$/, '');
const PUBLISHABLE_KEY = __ENV.SUPABASE_PUBLISHABLE_KEY ?? '';
const RELAY = __ENV.RELAY !== 'off';
const SUPABASE_ORIGIN = String(__ENV.SUPABASE_ORIGIN ?? '') || null;
const storageBytes = new Counter('storage_bytes');

const JOURNEY = JSON.parse(open(__ENV.JOURNEY));
const problem = journeyProblem(JOURNEY, BASE_URL, PUBLISHABLE_KEY !== '', SUPABASE_ORIGIN);
if (problem !== null) fail(problem);

const REQUESTS = JOURNEY.requests.map((entry) => ({
  method: entry.method,
  url: entry.url,
  kind: entry.kind,
  body: entry.body ?? null,
  storage: pathOf(entry.url).startsWith('/storage/v1/')
}));
const PAGE_COUNT = REQUESTS.filter((entry) => entry.kind === 'page').length;

/**
 * Enough virtual users for each step's rate: the journeys that start in one minute, times a journey's request count at an assumed second each, doubled, so a slower answer does not leave the executor short of users.
 */
function vusFor(rate) {
  const perJourneySeconds = REQUESTS.length + PAGE_COUNT;
  const preAllocated = Math.max(2, Math.ceil(((rate * perJourneySeconds) / 60) * 2));
  return { preAllocatedVUs: preAllocated, maxVUs: preAllocated * 4 };
}

const scenarios = {};
const thresholds = {
  http_req_failed: [{ threshold: `rate<${ABORT_ERROR_RATE}`, abortOnFail: true, delayAbortEval: ABORT_DELAY }]
};
STEPS.forEach((rate, index) => {
  const step = index + 1;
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
  thresholds[`http_req_duration{kind:page,step:${step}}`] = [`p(95)<${PAGE_P95_MS}`];
  if (RELAY) thresholds[`http_req_duration{kind:relay,step:${step}}`] = [`p(95)<${RELAY_P95_MS}`];
  thresholds[`http_req_failed{step:${step}}`] = [`rate<${STEP_ERROR_RATE}`];
  // k6 tags a dropped iteration with its scenario, not with the scenario's own tags.
  thresholds[`dropped_iterations{scenario:step_${step}}`] = ['count<1'];
  thresholds[`http_req_duration{kind:data,step:${step}}`] = [`p(95)<${DATA_P95_OBSERVED_MS}`];
});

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

function relayBody(id) {
  return JSON.stringify({
    routeId: JOURNEY.routeId,
    locale: JOURNEY.locale,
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

export default function () {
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
  const summary = { ...data, load_check: { steps: STEPS, step_seconds: STEP_SECONDS, relay: RELAY } };
  return { '/out/summary.json': JSON.stringify(summary, null, 2) };
}

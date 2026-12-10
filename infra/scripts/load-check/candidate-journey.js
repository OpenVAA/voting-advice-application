/**
 * The candidate load script, for k6 2.4.0. It is run by `candidate-load-check.sh` beside it, never by Node: `k6/http` resolves only inside k6.
 *
 * One iteration is one synthetic candidate session, in the order `candidate-journey-shape.json` records from a browser:
 *   1. the sign-in page and its anonymous Supabase reads, then the sign-in: a form post of email and password to `/contestant/login/email` with `Origin: BASE_URL` and no redirect followed, 303 expected; with `FIRST_SIGN_IN=1`, a post of the account's link token to `/auth/confirm` instead;
 *   2. the access token, decoded in memory from the session cookie the sign-in set;
 *   3. the protected home's `__data.json` requests and its Supabase reads, as the user;
 *   4. the entity's version, read once with `get_entity_user_data` (the browser receives it inside a `__data.json`);
 *   5. the profile's requests, then `AUTOSAVES` writes of a growing long text 1 to 3 s apart, then the profile's Save, the shape's `profileSaves` writes (the short info answer, then the long text);
 *   6. the questions overview, then `QUESTIONS` question moves: each the shape's per-move requests, the think time, and one `upsert_answers` of a Likert answer.
 * Every write carries the version the previous reply returned, so a correct run has no `changed` refusal (OV007).
 *
 * A signed-in session that cannot go on although no request failed counts once in `journey_failed`, whose per-step threshold is that none does: the version read answers 200 without a version, a save answers 200 without a readable version, or a protected `__data.json` answers 200 with a redirect node, as it does once the session was lost. Without it such a session would end silently and a step could meet its thresholds on the few that finished.
 *
 * The run is a series of steps, one `constant-arrival-rate` scenario each, in sessions per minute, started one after the other and tagged `step: <index from 1>`. A session lasts minutes, so the sessions a step started run on into the next one; each request keeps the tag of the step its session started in. A session whose sign-in failed sends nothing after it, so the save and page figures of a step are those of its signed-in sessions.
 *
 * Inputs, from the environment only:
 *   STEPS                     Comma-separated arrival rates in sessions per minute, rising strictly.
 *   STEP_SECONDS              The length of every step, in seconds.
 *   BASE_URL                  The frontend's origin.
 *   SUPABASE_URL              The Supabase origin: http://host.docker.internal:54321 for a local base, https://<STAGING_SUPABASE_REF>.supabase.co otherwise.
 *   STAGING_SUPABASE_REF      The staging Supabase project ref.
 *   ACCOUNTS                  The path of the accounts file inside the container.
 *   QUESTIONS                 Question moves per session.
 *   THINK_SECONDS             Seconds between two question moves.
 *   AUTOSAVES                 Autosave writes of the long text on the profile.
 *   FIRST_SIGN_IN             `1` signs in with each account's link token instead of the password.
 *   SUPABASE_PUBLISHABLE_KEY  The publishable key, sent as `apikey` with every Supabase request.
 *   LOAD_CANDIDATE_PASSWORD   The synthetic accounts' password.
 *
 * No response body is kept but the text of `get_entity_user_data` and `upsert_answers` replies, read for the version, and that of a protected `__data.json`, read for a redirect node. The token, the password, the key and the link tokens are never logged or written. Requests carry a `name` tag of their path template, so no id or token reaches the summary.
 *
 * The summary is written to `/out/summary.json`: k6's own summary with one added member, `load_check`, holding the steps, the session parameters, the launch-day assumptions and the shape's per-move counts.
 */

import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import encoding from 'k6/encoding';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter, Rate } from 'k6/metrics';

/** The sign-in p95, in milliseconds, a step must stay under. */
const SIGNIN_P95_MS = 2000;
/** The save p95, in milliseconds, a step must stay under. */
const SAVE_P95_MS = 1000;
/** The page and `__data.json` p95, in milliseconds, a step must stay under. */
const PAGE_P95_MS = 1000;
/** The error rate a step must stay under. */
const STEP_ERROR_RATE = 0.01;
/** The share of sign-ins a step must complete. */
const SIGNIN_SUCCESS_RATE = 0.99;
/** The error rate of pages and saves over the whole run that aborts it, once it has held for `ABORT_DELAY`. A refused sign-in does not count toward it. */
const ABORT_ERROR_RATE = 0.05;
const ABORT_DELAY = '1m';
/** A bound no step reaches: it keeps the Supabase reads' p95 in the summary. */
const OBSERVED_P95_MS = 3600000;

/** The launch-day assumptions: the candidates of the election, the share who sign in in the first hour, and the peak minute over that hour's mean. */
const ASSUMED_CANDIDATES = 5000;
const FIRST_HOUR_SHARE = 0.2;
const PEAK_FACTOR = 3;
const ASSUMED_PEAK_PER_MINUTE = Math.round(((ASSUMED_CANDIDATES * FIRST_HOUR_SHARE) / 60) * PEAK_FACTOR);

/** Paths no request may have: Supabase Auth, Edge Functions, Storage and the relay. */
const REFUSED_PATHS = ['/auth/v1/', '/functions/v1/', '/storage/v1/', '/api/usage'];
/** The only frontend paths a request posts to. */
const FORM_POSTS = ['/contestant/login/email', '/auth/confirm'];
/** The only RPC that writes. */
const WRITE_RPCS = ['upsert_answers'];
/** The only RPCs that read. */
const READ_RPCS = ['get_entity_user_data', 'get_entity_notices'];
const LOCAL_SUPABASE_ORIGIN = 'http://host.docker.internal:54321';
const LOCAL_BASE = /^http:\/\/host\.docker\.internal:[1-9][0-9]{0,4}$/;
const AUTH_COOKIE = /^sb-[a-z0-9]+-auth-token(?:\.([0-9]+))?$/;
const LINK_TYPES = ['magiclink', 'recovery', 'email_change'];

function fail(message) {
  throw new Error(`candidate-journey: ${message}`);
}

function parseSteps(value) {
  const steps = String(value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
  if (steps.length === 0) fail('STEPS is empty');
  const rates = steps.map((entry) => {
    if (!/^[1-9][0-9]*$/.test(entry)) fail(`STEPS holds ${entry}, not a positive whole number`);
    return Number(entry);
  });
  rates.forEach((rate, index) => {
    if (index > 0 && rate <= rates[index - 1]) fail('STEPS does not rise strictly');
  });
  return rates;
}

function wholeNumber(name, value, minimum) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum) fail(`${name} is not a whole number of at least ${minimum}`);
  return number;
}

function parseOrigin(url) {
  const match = /^(https?):\/\/([^/?#:]+)(:[0-9]+)?(\/[^?#]*)?/.exec(url);
  if (match === null) fail(`not an absolute http(s) URL: ${url}`);
  return { origin: `${match[1]}://${match[2]}${match[3] ?? ''}`, path: match[4] ?? '/' };
}

const STEPS = parseSteps(__ENV.STEPS);
const STEP_SECONDS = wholeNumber('STEP_SECONDS', __ENV.STEP_SECONDS, 1);
const QUESTIONS = wholeNumber('QUESTIONS', __ENV.QUESTIONS, 1);
const THINK_SECONDS = wholeNumber('THINK_SECONDS', __ENV.THINK_SECONDS, 0);
const AUTOSAVES = wholeNumber('AUTOSAVES', __ENV.AUTOSAVES, 0);
const FIRST_SIGN_IN = __ENV.FIRST_SIGN_IN === '1';
const BASE_URL = String(__ENV.BASE_URL ?? '').replace(/\/$/, '');
if (parseOrigin(BASE_URL).origin !== BASE_URL) fail('BASE_URL is not an origin');
const BASE_IS_LOCAL = LOCAL_BASE.test(BASE_URL);
const STAGING_SUPABASE_REF = String(__ENV.STAGING_SUPABASE_REF ?? '');
if (!BASE_IS_LOCAL && !/^[a-z0-9]+$/.test(STAGING_SUPABASE_REF)) fail('STAGING_SUPABASE_REF is not a project ref');
const SUPABASE_URL = String(__ENV.SUPABASE_URL ?? '').replace(/\/$/, '');
if (SUPABASE_URL !== (BASE_IS_LOCAL ? LOCAL_SUPABASE_ORIGIN : `https://${STAGING_SUPABASE_REF}.supabase.co`))
  fail('SUPABASE_URL is not the Supabase origin admitted for BASE_URL');
const PUBLISHABLE_KEY = __ENV.SUPABASE_PUBLISHABLE_KEY ?? '';
if (PUBLISHABLE_KEY === '') fail('SUPABASE_PUBLISHABLE_KEY is empty');
const PASSWORD = __ENV.LOAD_CANDIDATE_PASSWORD ?? '';
if (!FIRST_SIGN_IN && PASSWORD === '') fail('LOAD_CANDIDATE_PASSWORD is empty');

const SHAPE = JSON.parse(open('./candidate-journey-shape.json'));
// Every VU reads the accounts through shared read-only arrays: parsed once, not once per VU.
const ACCOUNT_LIST = new SharedArray('accounts', () => {
  const file = JSON.parse(open(__ENV.ACCOUNTS));
  return Array.isArray(file.accounts) ? file.accounts : [];
});
const ACCOUNTS_META = new SharedArray('accounts-meta', () => {
  const file = JSON.parse(open(__ENV.ACCOUNTS));
  return [{ projectId: file.projectId, questions: file.questions ?? {} }];
})[0];
if (ACCOUNT_LIST.length === 0) fail('the accounts file holds no account');
const OPINION_IDS = ACCOUNTS_META.questions.opinion ?? [];
const LONG_TEXT_ID = ACCOUNTS_META.questions.infoLongText?.[0];
const INFO_ID = ACCOUNTS_META.questions.info?.[0];
if (OPINION_IDS.length < QUESTIONS) fail('QUESTIONS is more than the opinion questions of the accounts file');
if (LONG_TEXT_ID === undefined || INFO_ID === undefined) fail('the accounts file names no long-text or info question');
/** Whether an account lacks a link token of a mailed type (a shared array has no `some`). */
function hasAccountWithoutLink() {
  for (let i = 0; i < ACCOUNT_LIST.length; i++) {
    const entry = ACCOUNT_LIST[i];
    if (!entry.tokenHash || !LINK_TYPES.includes(entry.linkType)) return true;
  }
  return false;
}
if (FIRST_SIGN_IN && hasAccountWithoutLink())
  fail('FIRST_SIGN_IN needs a link token of a mailed type for every account');

/** Checks one shape entry against the refusals; returns it. */
function checked(entry, where) {
  const { origin, path } = parseOrigin(`${entry.origin === 'base' ? BASE_URL : SUPABASE_URL}${entry.path}`);
  if (REFUSED_PATHS.some((refused) => path.startsWith(refused))) fail(`${where} asks a refused path`);
  if (entry.origin !== 'base' && entry.origin !== 'supabase') fail(`${where} has origin ${entry.origin}`);
  if (!['GET', 'POST'].includes(entry.method)) fail(`${where} has method ${entry.method}`);
  if (entry.method === 'POST') {
    if (entry.origin === 'base' && !FORM_POSTS.includes(path)) fail(`${where} posts to a frontend path off the list`);
    if (entry.origin === 'supabase') {
      const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(path)?.[1];
      if (rpc === undefined || !READ_RPCS.includes(rpc)) fail(`${where} posts to Supabase off the read RPC list`);
    }
  }
  if (!['page', 'read', 'signin'].includes(entry.kind)) fail(`${where} has kind ${entry.kind}`);
  if (entry.kind === 'page' && origin !== BASE_URL) fail(`${where} is a page off the base origin`);
  return entry;
}

function checkedList(name, list) {
  if (!Array.isArray(list)) fail(`the shape has no ${name} list`);
  return list.map((entry, index) => checked(entry, `${name}[${index}]`));
}

const SIGN_IN = checkedList('signIn', SHAPE.signIn);
const HOME = checkedList('home', SHAPE.home);
const PROFILE = checkedList('profile', SHAPE.profile);
const QUESTIONS_LIST = checkedList('questionsList', SHAPE.questionsList);
const PER_MOVE = checkedList('perMove.requests', SHAPE.perMove.requests);
const PROFILE_SAVES = wholeNumber('profileSaves', SHAPE.profileSaves, 1);
if (SIGN_IN.filter((entry) => entry.kind === 'signin').length !== 1)
  fail('the shape signIn list holds no single sign-in');

/** Seconds one session takes at the least: its pauses, and a second for each request. */
const SESSION_SECONDS =
  AUTOSAVES * 2 +
  QUESTIONS * THINK_SECONDS +
  SIGN_IN.length +
  HOME.length +
  PROFILE.length +
  AUTOSAVES +
  PROFILE_SAVES +
  QUESTIONS_LIST.length +
  QUESTIONS * (PER_MOVE.length + 1) +
  2;

/** Sessions started in the steps before each step, so that each session takes an account no running session holds. */
const ACCOUNT_OFFSETS = STEPS.map((_, index) =>
  STEPS.slice(0, index).reduce((sum, rate) => sum + Math.ceil((rate * STEP_SECONDS) / 60) + 1, 0)
);

const signinSuccess = new Rate('signin_success');
const signedInSessions = new Counter('signed_in_sessions');
const saveChanged = new Counter('save_changed');
const journeyFailed = new Counter('journey_failed');

/**
 * Enough virtual users for the sessions running at once at each step's rate: the rate times a session's length, with half again for slower answers.
 */
function vusFor(rate) {
  const preAllocated = Math.max(2, Math.ceil(((rate * SESSION_SECONDS) / 60) * 1.5));
  return { preAllocatedVUs: preAllocated, maxVUs: preAllocated * 2 };
}

const scenarios = {};
const thresholds = {
  'http_req_failed{kind:save}': [
    { threshold: `rate<${ABORT_ERROR_RATE}`, abortOnFail: true, delayAbortEval: ABORT_DELAY }
  ],
  'http_req_failed{kind:page}': [
    { threshold: `rate<${ABORT_ERROR_RATE}`, abortOnFail: true, delayAbortEval: ABORT_DELAY }
  ]
};
STEPS.forEach((rate, index) => {
  const step = index + 1;
  scenarios[`step_${step}`] = {
    executor: 'constant-arrival-rate',
    rate,
    timeUnit: '1m',
    duration: `${STEP_SECONDS}s`,
    startTime: `${index * STEP_SECONDS}s`,
    gracefulStop: `${SESSION_SECONDS * 2}s`,
    tags: { step: String(step) },
    ...vusFor(rate)
  };
  thresholds[`http_req_duration{kind:signin,step:${step}}`] = [`p(95)<${SIGNIN_P95_MS}`];
  thresholds[`http_req_duration{kind:save,step:${step}}`] = [`p(95)<${SAVE_P95_MS}`];
  thresholds[`http_req_duration{kind:page,step:${step}}`] = [`p(95)<${PAGE_P95_MS}`];
  thresholds[`http_req_failed{step:${step}}`] = [`rate<${STEP_ERROR_RATE}`];
  thresholds[`signin_success{step:${step}}`] = [`rate>=${SIGNIN_SUCCESS_RATE}`];
  thresholds[`save_changed{step:${step}}`] = ['count<1'];
  thresholds[`journey_failed{step:${step}}`] = ['count<1'];
  thresholds[`signed_in_sessions{step:${step}}`] = ['count>=0'];
  // k6 tags a dropped iteration with its scenario, not with the scenario's own tags.
  thresholds[`dropped_iterations{scenario:step_${step}}`] = ['count<1'];
  thresholds[`http_req_duration{kind:read,step:${step}}`] = [`p(95)<${OBSERVED_P95_MS}`];
  thresholds[`http_req_duration{kind:entry,step:${step}}`] = [`p(95)<${OBSERVED_P95_MS}`];
});

export const options = {
  discardResponseBodies: true,
  // `count` puts the number of requests of each kind and step in the summary beside its percentiles.
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'count'],
  dns: { ttl: '1m', select: 'random', policy: 'preferIPv4' },
  scenarios,
  thresholds
};

/** The session's account: a distinct one for every session the run starts, while the file holds enough. */
function account() {
  const step = Number(exec.scenario.name.replace('step_', ''));
  const index = ACCOUNT_OFFSETS[step - 1] + exec.scenario.iterationInTest;
  return ACCOUNT_LIST[index % ACCOUNT_LIST.length];
}

function fill(text, ids) {
  return text
    .replace(/\{entityType\}/g, 'candidate')
    .replace(/\{entityId\}/g, ids.entityId)
    .replace(/\{projectId\}/g, ACCOUNTS_META.projectId)
    .replace(/\{questionId\}/g, ids.questionId ?? '');
}

function supabaseHeaders(token, json) {
  const headers = { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${token ?? PUBLISHABLE_KEY}` };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

/** SvelteKit's reply to a `__data.json` request whose load redirected, as its first node. */
const REDIRECT_NODE = /^\s*\{\s*"type"\s*:\s*"redirect"/;

/**
 * Sends one shape entry other than the sign-in. Returns false when the session cannot go on: a protected `__data.json`, sent with a session, answered 200 with a redirect node, which counts once in `journey_failed`.
 */
function send(entry, ids, token) {
  const tags = { kind: entry.kind, name: `${entry.path}${entry.search}` };
  if (entry.origin === 'base') {
    const protectedData = token !== null && entry.path.endsWith('/__data.json');
    const response = http.request(entry.method, `${BASE_URL}${fill(entry.path, ids)}${entry.search}`, null, {
      tags,
      ...(protectedData ? { responseType: 'text' } : {})
    });
    if (protectedData && response.status === 200 && REDIRECT_NODE.test(String(response.body ?? ''))) {
      journeyFailed.add(1);
      return false;
    }
    return true;
  }
  const body = entry.body === undefined ? null : fill(JSON.stringify(entry.body), ids);
  http.request(entry.method, `${SUPABASE_URL}${fill(entry.path, ids)}${fill(entry.search, ids)}`, body, {
    headers: supabaseHeaders(entry.auth === 'user' ? token : null, body !== null),
    tags
  });
  return true;
}

/** Sends a list of shape entries in order; false as soon as one says the session cannot go on. */
function sendAll(entries, ids, token) {
  for (const entry of entries) if (!send(entry, ids, token)) return false;
  return true;
}

/** The version of a reply, or null; a 200 without one counts once in `journey_failed`, since no request failed. */
function versionOrFailure(response) {
  const version = versionOf(response);
  if (version === null && response.status === 200) journeyFailed.add(1);
  return version;
}

/** The access token of the session cookie the frontend set: its chunks joined in order, the `base64-` prefix removed, decoded. */
function accessToken() {
  const cookies = http.cookieJar().cookiesForURL(BASE_URL);
  const chunks = [];
  for (const [name, values] of Object.entries(cookies)) {
    const match = AUTH_COOKIE.exec(name);
    if (match === null || values.length === 0) continue;
    chunks.push({ order: match[1] === undefined ? -1 : Number(match[1]), value: values[0] });
  }
  if (chunks.length === 0) return null;
  chunks.sort((a, b) => a.order - b.order);
  let value = chunks.map((chunk) => chunk.value).join('');
  if (value.startsWith('base64-')) value = encoding.b64decode(value.slice('base64-'.length), 'rawurl', 's');
  try {
    const token = JSON.parse(value).access_token;
    return typeof token === 'string' && token !== '' ? token : null;
  } catch {
    return null;
  }
}

/**
 * Signs in through the frontend as a form post of a browser without script: `Accept: text/html`, which SvelteKit answers with the action's 303 rather than the JSON an enhanced form receives. True when it answered 303; the caller then reads the session cookie.
 */
function signIn(entry, candidate) {
  const params = {
    headers: { Origin: BASE_URL, Accept: 'text/html' },
    redirects: 0,
    tags: { kind: 'signin', name: entry.path }
  };
  const response = FIRST_SIGN_IN
    ? http.post(
        `${BASE_URL}/auth/confirm`,
        { token_hash: candidate.tokenHash, type: candidate.linkType },
        {
          ...params,
          tags: { kind: 'signin', name: '/auth/confirm' }
        }
      )
    : http.post(`${BASE_URL}${entry.path}`, { email: candidate.email, password: PASSWORD }, params);
  return response.status === 303;
}

/** The version a reply holds, or null. */
function versionOf(response) {
  if (response.status !== 200 || typeof response.body !== 'string') return null;
  try {
    const reply = JSON.parse(response.body);
    const row = Array.isArray(reply) ? reply[0] : reply;
    return typeof row?.updated_at === 'string' && row.updated_at !== '' ? row.updated_at : null;
  } catch {
    return null;
  }
}

/** The PostgREST error code of a refused request, or null. */
function errorCode(response) {
  try {
    return typeof response.body === 'string' ? (JSON.parse(response.body).code ?? null) : null;
  } catch {
    return null;
  }
}

function readVersion(ids, token) {
  const response = http.post(
    `${SUPABASE_URL}/rest/v1/rpc/get_entity_user_data`,
    JSON.stringify({ p_project_id: ACCOUNTS_META.projectId, p_entity_type: 'candidate', p_entity_id: ids.entityId }),
    {
      headers: supabaseHeaders(token, true),
      responseType: 'text',
      tags: { kind: 'read', name: '/rest/v1/rpc/get_entity_user_data' }
    }
  );
  return versionOrFailure(response);
}

/** Writes answers with the version the previous reply returned; returns the new version, or null when the write was refused or its reply holds no version. */
function save(ids, token, version, answers) {
  const response = http.post(
    `${SUPABASE_URL}/rest/v1/rpc/${WRITE_RPCS[0]}`,
    JSON.stringify({
      p_entity_type: 'candidate',
      p_entity_id: ids.entityId,
      p_answers: answers,
      p_expected_version: version,
      p_overwrite: false
    }),
    {
      headers: supabaseHeaders(token, true),
      responseType: 'text',
      tags: { kind: 'save', name: '/rest/v1/rpc/upsert_answers' }
    }
  );
  if (response.status !== 200) {
    if (errorCode(response) === 'OV007') saveChanged.add(1);
    return null;
  }
  return versionOrFailure(response);
}

function pause(minimum, maximum) {
  sleep(minimum + Math.random() * (maximum - minimum));
}

export default function () {
  const candidate = account();
  const ids = { entityId: candidate.entityId, questionId: null };
  http.cookieJar().clear(BASE_URL);

  let token = null;
  for (const entry of SIGN_IN) {
    if (entry.kind !== 'signin') {
      send(entry.kind === 'page' ? { ...entry, kind: 'entry' } : entry, ids, null);
      continue;
    }
    token = signIn(entry, candidate) ? accessToken() : null;
  }
  signinSuccess.add(token !== null);
  if (token === null) return;
  signedInSessions.add(1);

  if (!sendAll(HOME, ids, token)) return;
  let version = readVersion(ids, token);
  if (version === null) return;

  if (!sendAll(PROFILE, ids, token)) return;
  let text = `Load test ${exec.vu.idInTest}.`;
  for (let i = 0; i < AUTOSAVES && version !== null; i++) {
    pause(1, 3);
    text += ' A sentence typed after a pause.';
    version = save(ids, token, version, { [LONG_TEXT_ID]: { value: { en: text } } });
  }
  if (version === null) return;
  pause(1, 3);
  version = save(ids, token, version, { [INFO_ID]: { value: { en: `Motto ${exec.vu.idInTest}` } } });
  for (let i = 1; i < PROFILE_SAVES && version !== null; i++)
    version = save(ids, token, version, { [LONG_TEXT_ID]: { value: { en: text } } });
  if (version === null) return;

  if (!sendAll(QUESTIONS_LIST, ids, token)) return;
  for (let move = 0; move < QUESTIONS && version !== null; move++) {
    ids.questionId = OPINION_IDS[move];
    if (!sendAll(PER_MOVE, ids, token)) return;
    sleep(THINK_SECONDS);
    version = save(ids, token, version, { [ids.questionId]: { value: String(1 + Math.floor(Math.random() * 5)) } });
  }
}

export function handleSummary(data) {
  const summary = {
    ...data,
    load_check: {
      kind: 'candidate',
      steps: STEPS,
      step_seconds: STEP_SECONDS,
      questions: QUESTIONS,
      think_seconds: THINK_SECONDS,
      autosaves: AUTOSAVES,
      first_sign_in: FIRST_SIGN_IN,
      assumptions: {
        candidates: ASSUMED_CANDIDATES,
        first_hour_share: FIRST_HOUR_SHARE,
        peak_factor: PEAK_FACTOR,
        peak_per_minute: ASSUMED_PEAK_PER_MINUTE
      },
      shape: {
        measured_at: SHAPE.measuredAt,
        commit: SHAPE.commit,
        data_json_per_move: SHAPE.perMove.dataJsonPerMove,
        invalidated_data_json_per_move: SHAPE.perMove.invalidatedDataJsonPerMove
      }
    }
  };
  return { '/out/summary.json': JSON.stringify(summary, null, 2) };
}

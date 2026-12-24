/**
 * Client error reporting, end to end: an error thrown in the browser and an unhandled rejection, in the Voter App and in the Contestant App, each reach the server's log as one `Client error` line carrying the build id and the route id, and nothing personal leaves the browser or reaches the log.
 *
 * ## How the log is read
 *
 * The wrapper (`tests/scripts/e2e-run.sh`) hands the specs the dev server log's path in `E2E_DEVSERVER_LOG`. Each line the endpoint writes is one JSON record; in watch mode a prefix may precede it, so a line is parsed from its first `{`. Without the variable the spec fails by name: run it through the wrapper.
 *
 * ## How an error is raised
 *
 * The reporter's listeners exist only once the client `init` hook has run, and a resolved `page.goto` does not mean it has, so each test first waits for hydration with the test's own budget. It then throws from a timer or rejects a promise inside the page, which is how an error that no hook sees reaches the window. Each report is found by a nonce of twelve lowercase letters: a `TypeError` keeps its message, so `probe <nonce>` arrives verbatim; an application error class keeps only its type, so its nonce travels in the class name. The endpoint's rate limit is shared by the whole suite, so a 429 is retried with a fresh nonce; any other status fails at once.
 *
 * Every test runs with the candidate's stored session, the voter tests included; the voter pages and their route ids are the same either way.
 */

import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { buildEntityLessRoute } from '../../utils/contestantEntityUrl';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

/** The path the browser posts reports to. */
const CLIENT_ERROR_PATH = '/api/client-error';

/** The route id of the voter page the tests open. */
const VOTER_ROUTE_ID = '/(voters)/elections';

/** The route id of the contestant entity home, `ROUTE.ContestantAppEntityHome` of `apps/frontend/src/lib/routes/route.ts`. */
const CONTESTANT_ROUTE_ID = '/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]';

/** The marker every report line of the log carries. */
const CLIENT_ERROR_LINE_MARKER = '"msg":"Client error"';

/** The personal data the privacy test plants. */
const PII = {
  name: 'Matti Meikäläinen',
  address: 'Mannerheimintie 1',
  email: 'matti.meikalainen@example.org',
  answer: '"Täysin samaa mieltä"',
  jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
  url: 'https://vaa.example/x?token=abcdef#frag'
};

/** Strings none of which may appear in a report body or a report line. */
const FORBIDDEN = [
  'Matti',
  'Meikäläinen',
  'Mannerheimintie',
  'meikalainen',
  'Täysin',
  'eyJ',
  'token=',
  '#frag',
  'email=',
  'name='
];

/** One report line of the log. */
type ClientErrorRecord = {
  level: number;
  msg: string;
  time: number;
  err: { type: string; message: string; stack?: string };
  attributes: {
    kind: string;
    app: string | null;
    routeId: string | null;
    status?: number;
    build: string;
    clientBuild: string | null;
  };
};

/** What one sent report left behind. */
type Probe = { nonce: string; body: string };

/** Twelve random lowercase letters: no digit run, shorter than a redacted token. */
function newNonce(): string {
  return Array.from({ length: 12 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
}

/** The dev server log's path, which the wrapper provides. */
function devServerLogPath(): string {
  const logPath = process.env.E2E_DEVSERVER_LOG;
  expect(logPath, 'E2E_DEVSERVER_LOG is unset: run this spec through tests/scripts/e2e-run.sh').toBeTruthy();
  return logPath as string;
}

/** Every report line of the dev server log, as raw text. */
function clientErrorLines(): Array<string> {
  return fs
    .readFileSync(devServerLogPath(), 'utf8')
    .split('\n')
    .filter((line) => line.includes(CLIENT_ERROR_LINE_MARKER));
}

/**
 * The report records of the log whose line holds the given text.
 *
 * @param text - A nonce or another distinctive value.
 */
function recordsHolding(text: string): Array<ClientErrorRecord> {
  return clientErrorLines()
    .filter((line) => line.includes(text))
    .map((line) => JSON.parse(line.slice(line.indexOf('{'))) as ClientErrorRecord);
}

/**
 * Wait for the one record whose line holds the given text.
 *
 * @param text - A nonce or another distinctive value.
 */
async function recordHolding(text: string): Promise<ClientErrorRecord> {
  await expect.poll(() => recordsHolding(text).length, { timeout: TIMEOUTS.slowPage }).toBe(1);
  return recordsHolding(text)[0];
}

/**
 * The server's own build id, as its health endpoint answers it.
 *
 * @param page - The page whose request context is used.
 */
async function serverBuild(page: Page): Promise<string> {
  const response = await page.request.get('/api/health');
  expect(response.status()).toBe(200);
  const { build } = (await response.json()) as { build: string };
  expect(build).toBeTruthy();
  return build;
}

/**
 * Open the voter elections page and wait until it has hydrated.
 *
 * @param page - The page.
 * @param url - The URL to open.
 */
async function openVoterPage(page: Page, url = '/en/elections'): Promise<void> {
  await page.goto(url);
  await expect(page.getByTestId(testIds.voter.elections.list)).toBeVisible({ timeout: TIMEOUTS.testMax });
  await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.testMax });
}

/**
 * Open the Contestant App, which lands on the entity home, and wait until it has hydrated.
 *
 * @param page - The page.
 */
async function openContestantPage(page: Page): Promise<void> {
  await page.goto(buildEntityLessRoute({ route: 'ContestantAppHome', locale: 'en' }));
  await expect(page.getByTestId(testIds.contestant.home.tasks)).toBeVisible({ timeout: TIMEOUTS.testMax });
  await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.testMax });
}

/**
 * Raise one error in the page and wait for its report to be answered 204, retrying a 429 with a fresh nonce.
 *
 * @param page - The page.
 * @param raise - Raises the error; it receives the attempt's nonce.
 * @param isReport - Whether a report body is this attempt's; it receives the body and the nonce.
 * @returns The 204 attempt's nonce and report body.
 */
async function sendProbe(
  page: Page,
  raise: (page: Page, nonce: string) => Promise<void>,
  isReport: (body: string, nonce: string) => boolean = (body, nonce) => body.includes(nonce)
): Promise<Probe> {
  let probe: Probe | undefined;
  let unexpectedStatus: number | undefined;
  await expect(async () => {
    const nonce = newNonce();
    const start = Date.now();
    const answered = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === CLIENT_ERROR_PATH &&
        response.request().method() === 'POST' &&
        isReport(response.request().postData() ?? '', nonce),
      { timeout: TIMEOUTS.slowPage }
    );
    await raise(page, nonce);
    const response = await answered;
    test.info().annotations.push({
      type: 'client-error-probe',
      description: JSON.stringify({ nonce, start, end: Date.now() })
    });
    const status = response.status();
    if (status === 429) throw new Error('The client error endpoint answered 429; retrying with a fresh nonce.');
    if (status !== 204) {
      unexpectedStatus = status;
      return;
    }
    probe = { nonce, body: response.request().postData() ?? '' };
  }).toPass({ timeout: 3 * TIMEOUTS.slowPage, intervals: [2_000] });
  expect(unexpectedStatus, 'The client error endpoint answered a status other than 204 or 429').toBeUndefined();
  expect(probe).toBeDefined();
  return probe as Probe;
}

/**
 * Throw a `TypeError` from a timer, so that no hook sees it and it reaches the window.
 *
 * @param page - The page.
 * @param nonce - The attempt's nonce.
 */
async function throwInTimer(page: Page, nonce: string): Promise<void> {
  await page.evaluate((message) => {
    setTimeout(() => {
      throw new TypeError(message);
    });
  }, `probe ${nonce}`);
}

/**
 * Reject a promise nobody handles, with a `TypeError`.
 *
 * @param page - The page.
 * @param nonce - The attempt's nonce.
 */
async function rejectUnhandled(page: Page, nonce: string): Promise<void> {
  await page.evaluate((message) => {
    void Promise.reject(new TypeError(message));
  }, `probe ${nonce}`);
}

/**
 * Check the record of a probe: its kind, the probe message, the route id and app, and both build ids.
 *
 * @param record - The record.
 * @param expected - The expected kind, route id, app and build id, and the probe's nonce.
 */
function expectProbeRecord(
  record: ClientErrorRecord,
  expected: { kind: string; routeId: string; app: string; build: string; nonce: string }
): void {
  expect(record.err).toMatchObject({ type: 'TypeError', message: `probe ${expected.nonce}` });
  expect(record.attributes).toMatchObject({
    kind: expected.kind,
    routeId: expected.routeId,
    app: expected.app,
    build: expected.build,
    clientBuild: expected.build
  });
}

test.describe('client-error-reporting', () => {
  test('voter app: a thrown error reaches the server log with the build id and route id', async ({ page }) => {
    await openVoterPage(page);
    const build = await serverBuild(page);
    const { nonce } = await sendProbe(page, throwInTimer);
    const record = await recordHolding(nonce);
    expectProbeRecord(record, { kind: 'error', routeId: VOTER_ROUTE_ID, app: 'voter', build, nonce });
  });

  test('voter app: an unhandled rejection reaches the server log with the build id and route id', async ({ page }) => {
    await openVoterPage(page);
    const build = await serverBuild(page);
    const { nonce } = await sendProbe(page, rejectUnhandled);
    const record = await recordHolding(nonce);
    expectProbeRecord(record, { kind: 'rejection', routeId: VOTER_ROUTE_ID, app: 'voter', build, nonce });
  });

  test('contestant app: a thrown error reaches the server log with the build id and route id', async ({ page }) => {
    await openContestantPage(page);
    const build = await serverBuild(page);
    const { nonce } = await sendProbe(page, throwInTimer);
    const record = await recordHolding(nonce);
    expectProbeRecord(record, { kind: 'error', routeId: CONTESTANT_ROUTE_ID, app: 'contestant', build, nonce });
  });

  test('contestant app: an unhandled rejection reaches the server log with the build id and route id', async ({
    page
  }) => {
    await openContestantPage(page);
    const build = await serverBuild(page);
    const { nonce } = await sendProbe(page, rejectUnhandled);
    const record = await recordHolding(nonce);
    expectProbeRecord(record, { kind: 'rejection', routeId: CONTESTANT_ROUTE_ID, app: 'contestant', build, nonce });
  });

  test('the record holds no answer, address, name, token or query string', async ({ page }) => {
    await openVoterPage(page, `/en/elections?email=${encodeURIComponent(PII.email)}&name=Matti`);

    const applicationError = await sendProbe(page, async (page, nonce) => {
      await page.evaluate(
        ({ nonce, message }) => {
          class ProbeError extends Error {
            name = `Probe${nonce}Error`;
          }
          setTimeout(() => {
            throw new ProbeError(message);
          });
        },
        { nonce, message: `${PII.name}, ${PII.address}, ${PII.email}, answer: ${PII.answer}` }
      );
    });

    const engineError = await sendProbe(page, async (page, nonce) => {
      await page.evaluate((message) => {
        setTimeout(() => {
          throw new TypeError(message);
        });
      }, `probe ${nonce} "${PII.name}" ${PII.email} ${PII.jwt} ${PII.url}`);
    });

    const stringReason = await sendProbe(
      page,
      async (page) => {
        await page.evaluate((reason) => {
          void Promise.reject(reason);
        }, `${PII.name}, ${PII.address}, ${PII.email}, ${PII.jwt}, ${PII.url}`);
      },
      (body) => body.includes('"type":"NonError"')
    );

    for (const { body } of [applicationError, engineError, stringReason])
      for (const value of FORBIDDEN) expect(body, `A report body holds ${value}`).not.toContain(value);
    expect(JSON.parse(stringReason.body).error).not.toHaveProperty('message');

    const applicationRecord = await recordHolding(`Probe${applicationError.nonce}Error`);
    expect(applicationRecord.err).toMatchObject({ type: `Probe${applicationError.nonce}Error`, message: '' });

    const engineRecord = await recordHolding(engineError.nonce);
    for (const placeholder of ['[value]', '[email]', '[token]', '[url]'])
      expect(engineRecord.err.message).toContain(placeholder);
    expect(engineRecord.err.message).not.toContain('?');

    for (const line of clientErrorLines())
      for (const value of FORBIDDEN) expect(line, `A Client error line holds ${value}`).not.toContain(value);
  });
});

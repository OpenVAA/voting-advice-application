/**
 * @file voter-prefs-tracking.spec.ts.
 *
 * The voter app's usage events in the default (consent-gated) mode, and the round trip of the stored user preferences. Hosted under the `voter-prefs-tracking` Playwright project, which depends on `data-setup-perm-analytics-tracking`.
 *
 * ## Why this is a perm-hosted spec (NOT a base leaf)
 *
 * The `perm-analytics-tracking` dataset turns `analytics.trackEvents` on in the shared `app_settings` row. A base leaf on `data-setup-base` could not depend on that row-writing perm node, so the spec is hosted under the perm project. The consent choice is made at run time through the voter app's consent popup; it is not seeded.
 *
 * ## How events are observed
 *
 * The browser sends its events as `POST` requests to the application's own relay path (`RELAY_PATH`), one JSON batch `{ routeId, locale, events }` per flush. `createRelayCapture` listens on the browser context before the first navigation and records every such request body; the spec asserts on the captured batches. Nothing is stubbed: the relay answers as it does for any visitor.
 *
 * The relay only forwards when the server has an analytics provider configured. The tests below need `ANALYTICS_PROVIDER=log`, as `.env.example` sets it; with provider `none` the browser sends nothing, and the first test, which grants consent and waits for a batch, fails with a message that says so.
 *
 * What the default mode promises, and what the tests assert:
 *  - Before a choice and after a decline the browser sends nothing to the relay. The pageview is counted by the server as it answers the page request, never by the browser.
 *  - After a grant, each view sends one `view` with its visible duration, and every event is sent with the visit id, a UUIDv7 that lives in memory for one document and is stored nowhere.
 *  - Events buffered before the grant are dropped at the grant; they are never sent.
 *
 * ## Flushing
 *
 * A batch is sent at the next flush point: a client navigation, the page becoming hidden, or the page being left. `flushTrackingBuffer` reaches the hidden flush point on the same document by overriding `document.visibilityState` and dispatching `visibilitychange`, then restores the real value. Where a test needs a batch to have arrived, it flushes again until the batch is captured, which also covers a first flush made before the page has hydrated.
 *
 * ## The consent prompt
 *
 * The prompt is a modal dialog driven through `consentPrompt.fixture.ts`: it covers the page under it, and over a results drawer one Escape closes only the topmost of the two. Its text is built from the server's live configuration: it names the controller and the retention period the server's environment sets (`ANALYTICS_CONTROLLER_NAME`, `ANALYTICS_RETENTION_DAYS`, read here from the same `.env` the wrapper starts the server from) and claims no anonymity, and its agree and decline buttons are drawn the same. Its axe scan, in both themes, and the scan of the privacy page with its consent control run here too, because this is the dataset on which both are shown.
 *
 * ## Persisted-prefs scope
 *
 * In the voter app, `userPreferences` (userPreferences.type.ts) persists exactly: `dataCollection.consent` + `feedback.status` + `survey.status` (the Contestant App and the Admin App keep their own consent apart, in `contestantConsent` and `adminConsent`) — there is NO theme field (dark mode is OS-media-driven, not a persisted preference). The round-trip writes all three through the app's real `localStorageState` versioned envelope (`appContext-userPreferences`), reloads, and re-reads them back THROUGH the version check (proving persistence, not a raw blob echo).
 *
 * Rigidity contract (project E2E Hard Rule): every assertion is HARD — no expect.soft, no try/catch around expect(), no .catch fallback. No one-shot `isVisible({timeout})` as a wait.
 */

import { expect, test } from '@playwright/test';
import { RELAY_PATH } from '../../../../apps/frontend/src/lib/analytics/constants';
import { isUuidV7 } from '../../../../apps/frontend/src/lib/analytics/uuidv7';
import { ROUTE } from '../../../../apps/frontend/src/lib/routes/route';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import {
  CONSENT_PROMPT,
  createRelayCapture,
  expectNoRelayRequest,
  flushTrackingBuffer,
  flushUntil,
  GRANTED_BUTTON,
  hasVisitId,
  PREFS_KEY,
  visitIdOf
} from '../../fixtures/shared/relayCapture.fixture';
import { createConsentPrompt, DECLINED_BUTTON } from '../../fixtures/voter/consentPrompt.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults } from '../../fixtures/voter/voter-journey.fixture';
import { createVoterHomePage } from '../../fixtures/voter/voterHomePage.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { testIds } from '../../utils/testIds';
import { walkVoterStages } from '../../utils/voterNavigation';
import type { BrowserContext, Page } from '@playwright/test';
import type { CapturedRelayEvent, RelayCaptureFixture } from '../../fixtures/shared/relayCapture.fixture';
import type { ConsentPromptFixture } from '../../fixtures/voter/consentPrompt.fixture';
import type { RawAxeRoute } from '../../utils/axeScan';

/** The message of the first assertion, which fails when the relay forwards nothing. */
const RELAY_INACTIVE_MESSAGE = `no request to the relay path ${RELAY_PATH} was captured: the server must run with ANALYTICS_PROVIDER=log, as .env.example sets it`;

/** True when a `view` was captured for a route whose id `matches` accepts. */
function hasView(capture: RelayCaptureFixture, matches: (routeId: string) => boolean): boolean {
  return capture.getEvents().some((event) => event.name === 'view' && matches(event.routeId));
}

/** True for the route id of any results page. */
const isResultsRoute = (routeId: string): boolean => routeId.startsWith(ROUTE.Results);

/** The distinct visit ids the captured events carry, in the order first seen. */
function visitIds(capture: RelayCaptureFixture): Array<string> {
  return [...new Set(capture.getEvents().flatMap((event) => visitIdOf(event) ?? []))];
}

/** A short description of a captured event, for failure messages. */
function describeEvent(event: CapturedRelayEvent): string {
  return `${event.name} on ${event.routeId}${hasVisitId(event) ? ` with visit id ${String(visitIdOf(event))}` : ''}`;
}

/** Open the voter app's front page and wait for its content. */
async function openVoterHome(page: Page): Promise<void> {
  await page.goto('/en/');
  await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** From the front page, start and walk to the first question, whose choices must show. */
async function startToFirstQuestion(page: Page): Promise<void> {
  await createVoterHomePage(page).clickStart();
  await walkVoterStages(page, ['question']);
  await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({
    timeout: TIMEOUTS.slowPage
  });
}

/** Open the menu, which buffers a `menu_open` event, and close it again. */
async function openAndCloseMenu(page: Page): Promise<void> {
  const navMenu = createNavMenu(page);
  await navMenu.openMobileNav();
  await navMenu.closeNav();
}

/**
 * Everything the device holds for `context` as one string: the cookies, the localStorage and the IndexedDB databases with their records from the storage state, and the sessionStorage entries of `page`, keys and values alike.
 */
async function readStoredText(context: BrowserContext, page: Page): Promise<string> {
  const storage = await context.storageState({ indexedDB: true });
  const session = await page.evaluate(() => Object.entries(window.sessionStorage));
  return JSON.stringify({ storage, session });
}

/**
 * Grant data-collection consent via the in-app DataConsent control (NOT seeded).
 *
 * When consent is `indetermined` the voter layout auto-opens the DataConsentPopup, a modal dialog that carries its OWN DataConsent — the canonical consent surface a voter sees. While it is open the page under it is inert. We drive the dialog's granted button (scoped to `getByRole('dialog')` to avoid the strict-mode clash with an inline copy). Clicking it runs `setDataConsent('granted')` → `track('dataConsent_granted')` and closes the dialog (`onChange` → `closeModal()`), which records nothing more.
 */
async function grantConsentViaPopup(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  const grantedButton = dialog.getByRole('button', { name: GRANTED_BUTTON });
  await expect(grantedButton).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await grantedButton.click();
  // The popup closes once consent is set (Modal.closeModal via onChange).
  await expect(dialog).toBeHidden({ timeout: TIMEOUTS.slowPage });
}

/**
 * Whether the server runs in consent-free mode, read from the variable that sets the mode, as the server reads it (trimmed, any case). The wrapper starts the dev server and Playwright from one environment, so a run under the `ANALYTICS_CONSENT_MODE=free` prefix sets it for both. Unset, or any other value, is the default mode.
 */
const CONSENT_FREE_MODE = process.env.ANALYTICS_CONSENT_MODE?.trim().toLowerCase() === 'free';

/**
 * Close the voter app's consent prompt with Escape, which declines, and assert that the decline is stored.
 *
 * In the default mode the prompt opens on its own while no choice is stored. It is a modal dialog: while it is open the page under it is inert, so a walk cannot go on until it is closed. Every close without a choice, Escape included, is a decline, recorded as the decline button records it, and a stored decline keeps the prompt from opening again.
 *
 * In consent-free mode no prompt is shown, so there is nothing to close: after the page has hydrated, the prompt must be absent and no choice stored. Only in that mode is its absence accepted.
 *
 * @param page - A voter page opened by its URL, with no consent choice stored.
 */
async function dismissConsentPrompt(page: Page): Promise<void> {
  const prompt = page.getByRole('dialog', { name: CONSENT_PROMPT });
  if (CONSENT_FREE_MODE) {
    // The consent prompt is queued when the voter layout mounts, so its absence counts only once the page has hydrated.
    await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
    await expect(
      prompt,
      'the consent prompt is shown although ANALYTICS_CONSENT_MODE=free: the server is not in consent-free mode'
    ).toHaveCount(0);
    await expectNoConsentChoiceStored(page);
    return;
  }
  await expect(
    prompt,
    'the consent prompt did not open: the server must run in the default mode, with ANALYTICS_CONSENT_MODE unset or gated'
  ).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await page.keyboard.press('Escape');
  await expect(prompt).toBeHidden({ timeout: TIMEOUTS.slowPage });
  await expectStoredConsent(page, 'denied');
}

/** Assert that the stored user preferences hold no consent choice: no consent at all, or `indetermined`. */
async function expectNoConsentChoiceStored(page: Page): Promise<void> {
  const consent = (await readPersistedPrefs(page))?.dataCollection?.consent;
  expect([undefined, 'indetermined'], `a consent choice is stored: ${String(consent)}`).toContain(consent);
}

/** Assert that the stored user preferences hold `consent` as the voter app's consent choice. */
async function expectStoredConsent(page: Page, consent: string): Promise<void> {
  await expect
    .poll(async () => (await readPersistedPrefs(page))?.dataCollection?.consent, {
      message: `the stored consent choice is not ${consent}`,
      timeout: TIMEOUTS.slowPage
    })
    .toBe(consent);
}

/**
 * The persisted `userPreferences` shape we round-trip. Mirrors userPreferences.type.ts (consent + feedback.status + survey.status). `date` fields are persisted alongside but the round-trip assertion targets the status/consent values.
 */
interface PersistedPrefs {
  dataCollection?: { consent: string; date: string };
  feedback?: { status: string; date: string };
  survey?: { status: string; date: string };
}

/**
 * Read the `data` payload of the app's versioned localStorage envelope (`{ version, data }`, written by persistedState.svelte.ts). Returns `null` when the key is absent. Reads through `JSON.parse` exactly as the app would.
 */
async function readPersistedPrefs(page: Page): Promise<PersistedPrefs | null> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const env = JSON.parse(raw) as { version: number; data: unknown };
    return (env.data as PersistedPrefs) ?? null;
  }, PREFS_KEY);
}

/** Remove the stored user preferences, and with them the consent choice, so the voter layout opens the consent prompt again on the next document. */
async function forgetStoredPreferences(page: Page): Promise<void> {
  await page.evaluate((key) => window.localStorage.removeItem(key), PREFS_KEY);
}

/**
 * Merge `patch` into the app's versioned localStorage envelope, PRESERVING the existing version number (so the app's `getItemFromStorage` version gate accepts it on reload). Requires the envelope to already exist (consent granted via UI first), so we never fabricate a version.
 */
async function patchPersistedPrefs(page: Page, patch: PersistedPrefs): Promise<void> {
  await page.evaluate(
    ({ key, patch }) => {
      const raw = window.localStorage.getItem(key);
      if (!raw) throw new Error(`patchPersistedPrefs: ${key} not present — grant consent via UI first`);
      const env = JSON.parse(raw) as { version: number; data: Record<string, unknown> };
      env.data = { ...env.data, ...patch };
      window.localStorage.setItem(key, JSON.stringify(env));
    },
    { key: PREFS_KEY, patch }
  );
}

/** The voter app's consent prompt on `page`, with the slow-page wait budget, telling the entity drawer apart from other dialogs. */
function consentPromptOn(page: Page): ConsentPromptFixture {
  return createConsentPrompt(page, { timeout: TIMEOUTS.slowPage, drawerTestId: testIds.voter.results.entityDetails });
}

/** The front page with the consent prompt open over it, as the axe scan reaches it: a fresh context stores no consent choice, so the voter layout opens the prompt as it mounts. */
const CONSENT_PROMPT_SCAN: RawAxeRoute = {
  name: 'voter-consent-prompt',
  fixture: 'raw',
  routeId: 'Home',
  contentTestId: testIds.voter.consentPrompt
};

/** The privacy page as the axe scan reaches it on this dataset: with the notice of a collecting configuration and the consent control, after the prompt over it was declined. */
const PRIVACY_CONTROL_SCAN: RawAxeRoute = {
  name: 'voter-privacy-consent-control',
  fixture: 'raw',
  routeId: 'Privacy',
  contentTestId: testIds.voter.privacy.content
};

/** The stored consent choice of the voter app, `none` when no choice is stored (absent or `indetermined`). */
async function consentChoice(page: Page): Promise<string> {
  const consent = (await readPersistedPrefs(page))?.dataCollection?.consent;
  return consent === undefined || consent === 'indetermined' ? 'none' : consent;
}

test.describe('voter-prefs-tracking (EFLOW-08)', () => {
  test.describe.configure({ mode: 'serial' });

  test('the relay is active', async ({ context, page }) => {
    const capture = createRelayCapture(context);

    await openVoterHome(page);
    await grantConsentViaPopup(page);
    // A bounded poll, so that an inactive relay fails with a message that names the cause rather than with a bare timeout. Each poll flushes again: a flush made before the page has hydrated reaches no listener.
    await expect
      .poll(
        async () => {
          await flushTrackingBuffer(page);
          return capture.getBatches().length;
        },
        { message: RELAY_INACTIVE_MESSAGE, timeout: TIMEOUTS.slowPage }
      )
      .toBeGreaterThan(0);
  });

  test('before a choice and after a decline nothing is sent, and the declined prompt does not open again', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);

    // The front page with the prompt open and no choice stored: the prompt shows once the page has hydrated, so every flush point reaches the layout, and nothing is sent.
    await openVoterHome(page);
    await expect(page.getByRole('dialog', { name: CONSENT_PROMPT })).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expectNoRelayRequest(page, capture, 'the front page sent a batch before a choice');
    await expectNoConsentChoiceStored(page);

    // Escape declines, and the walk goes on under the decline: its client navigations and the results page's flush points send nothing.
    await dismissConsentPrompt(page);
    await startToFirstQuestion(page);
    await answerAndAdvanceToResults(page, 'max');
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expectStoredConsent(page, 'denied');
    await expectNoRelayRequest(page, capture, 'a batch was sent after a decline');

    // The stored decline keeps the prompt from opening again on a new document.
    await page.reload();
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    // The prompt is queued when the voter layout mounts, so its absence counts only once the page has hydrated.
    await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
    await expect(page.getByRole('dialog', { name: CONSENT_PROMPT }), 'the declined prompt opened again').toHaveCount(0);
    await expectStoredConsent(page, 'denied');
  });

  test('after a grant the events are sent with the visit id, and nothing buffered before the grant is sent', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);

    // A decline on the privacy page, then a menu opening, which is buffered while consent is declined and stays buffered until the next flush.
    await page.goto('/en/privacy');
    await expect(page.getByTestId(testIds.voter.privacy.content)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await dismissConsentPrompt(page);
    await openAndCloseMenu(page);
    // The grant on the same document, through the page's own consent control; the grant must drop the buffered `menu_open`.
    await page.getByTestId(testIds.voter.privacy.content).getByRole('button', { name: GRANTED_BUTTON }).click();
    await expectStoredConsent(page, 'granted');
    await flushUntil(
      page,
      () => capture.getEventNames().includes('dataConsent_granted'),
      'the grant was not sent from the privacy page'
    );
    await openVoterHome(page);
    await startToFirstQuestion(page);
    await answerAndAdvanceToResults(page, 'max');
    await flushUntil(page, () => hasView(capture, isResultsRoute), 'the results page sent no view');

    const events = capture.getEvents();
    const names = events.map((event) => event.name);
    expect(names, 'the grant was sent as its own event').toContain('dataConsent_granted');
    expect(names, 'the answer was sent as its own event').toContain('answer');
    expect(names, 'the menu_open buffered before the grant was not sent').not.toContain('menu_open');

    const [answerVisitId] = events.filter((event) => event.name === 'answer').map(visitIdOf);
    expect(isUuidV7(answerVisitId), `the answer event carries a UUIDv7 visit id, got ${String(answerVisitId)}`).toBe(
      true
    );

    expect(names, 'a pageview was sent from the browser').not.toContain('pageview');
    const views = events.filter(
      (event): event is Extract<CapturedRelayEvent, { name: 'view' }> => event.name === 'view'
    );
    expect(views.length, 'no view was sent after the grant').toBeGreaterThan(0);
    const malformedViews = views
      .filter((event) => typeof event.attributes.duration !== 'number' || !isUuidV7(visitIdOf(event)))
      .map(describeEvent);
    expect(
      malformedViews,
      `views without a numeric duration or without a UUIDv7 visit id: ${malformedViews.join(', ')}`
    ).toStrictEqual([]);
  });

  test('the visit id lives for one document', async ({ context, page }) => {
    const capture = createRelayCapture(context);

    // The first batch after the grant: the front page's view and the grant, both with the visit id.
    await openVoterHome(page);
    await grantConsentViaPopup(page);
    await flushUntil(page, () => visitIds(capture).length > 0, 'no event with a visit id was sent after the grant');
    const firstIds = visitIds(capture);
    expect(firstIds, 'the first batch carries one visit id').toHaveLength(1);
    const [firstId] = firstIds;
    expect(isUuidV7(firstId), `the visit id is a UUIDv7, got ${firstId}`).toBe(true);

    // A second batch of the same document.
    capture.clear();
    await openAndCloseMenu(page);
    await flushUntil(page, () => capture.getEventNames().includes('menu_open'), 'the menu_open event was not sent');
    expect(visitIds(capture), 'the second batch of the document carries the same visit id').toStrictEqual([firstId]);

    // A reload starts a new document, and with it a new visit id; the stored consent keeps the events flowing.
    capture.clear();
    await page.reload();
    await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await openAndCloseMenu(page);
    await flushUntil(
      page,
      () => capture.getEventNames().includes('menu_open'),
      'the menu_open event was not sent after the reload'
    );
    const reloadIds = visitIds(capture);
    expect(reloadIds, 'the batch after the reload carries one visit id').toHaveLength(1);
    const [reloadId] = reloadIds;
    expect(isUuidV7(reloadId), `the visit id after the reload is a UUIDv7, got ${reloadId}`).toBe(true);
    expect(reloadId, 'the visit id after the reload differs from the one before it').not.toBe(firstId);

    // Neither id is stored on the device, under any key or in any value.
    const stored = await readStoredText(context, page);
    expect(stored.includes(firstId), `the device stores the first visit id ${firstId}`).toBe(false);
    expect(stored.includes(reloadId), `the device stores the visit id after the reload ${reloadId}`).toBe(false);
  });

  test('user-preferences round-trip: consent + feedback + survey survive a reload', async ({ page }) => {
    // Grant consent via the in-app DataConsent control so the app writes the real versioned localStorage envelope (NOT a fabricated blob).
    await page.goto('/en/privacy');
    await expect(page.getByTestId('voter-privacy-return')).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await grantConsentViaPopup(page);

    // The other two persisted fields (feedback.status / survey.status) are written through the app's own versioned envelope (version preserved from the consent write), so the reload read passes the version gate.
    await patchPersistedPrefs(page, {
      feedback: { status: 'received', date: new Date().toISOString() },
      survey: { status: 'dismissed', date: new Date().toISOString() }
    });

    // Reload — forces the app to re-read userPreferences THROUGH the version check.
    await page.reload();
    await expect(page).toHaveURL(/\/en\/privacy/, { timeout: TIMEOUTS.slowPage });

    // Re-read every persisted field after the reload and assert each round-trips.
    const prefs = await readPersistedPrefs(page);
    expect(prefs, 'persisted userPreferences present after reload').not.toBeNull();
    expect(prefs?.dataCollection?.consent, 'dataCollection.consent round-trips').toBe('granted');
    expect(prefs?.feedback?.status, 'feedback.status round-trips').toBe('received');
    expect(prefs?.survey?.status, 'survey.status round-trips').toBe('dismissed');

    // The reloaded app must still reflect the persisted consent (granted button disabled) — proves the round-trip is consumed by the app, not just storage.
    const grantedAfterReload = page.getByRole('button', { name: GRANTED_BUTTON });
    await expect(grantedAfterReload).toBeDisabled({ timeout: TIMEOUTS.slowPage });
  });
});

test.describe('the consent prompt over a question', () => {
  test('the consent prompt is a modal: the answer choices under it cannot be reached, and Escape declines', async ({
    page
  }) => {
    const consentPrompt = consentPromptOn(page);

    // The prompt opens on the front page as the one modal dialog, and Escape declines it, so the walk can reach a question.
    await openVoterHome(page);
    await consentPrompt.expectOpen();
    await consentPrompt.expectModalCount(1, 'the consent prompt is not shown as a modal dialog (dialog:modal)');
    await consentPrompt.declineWithEscape();
    await expectStoredConsent(page, 'denied');
    await startToFirstQuestion(page);

    // With no stored choice, the voter layout queues the prompt again as it mounts, now over the question.
    await forgetStoredPreferences(page);
    await page.reload();
    await consentPrompt.expectOpen();
    await consentPrompt.expectModalCount(
      1,
      'the consent prompt over the question is not a modal dialog (dialog:modal)'
    );

    // The last answer choice, which the prompt covers, can be neither focused nor clicked.
    const choice = page.getByTestId(testIds.voter.questions.answerOption).last();
    await consentPrompt.expectCovers(choice);

    // Escape declines, and the page under the prompt is reachable again.
    await consentPrompt.declineWithEscape();
    await expectStoredConsent(page, 'denied');
    await choice.focus();
    await expect(choice, 'the answer choice cannot take focus after the prompt closed').toBeFocused();
  });
});

test.describe('the text and the buttons of the consent prompt', () => {
  test('the prompt names the controller and the retention period of the server, claims no anonymity, and draws agree and decline the same', async ({
    page
  }) => {
    const controllerName = process.env.ANALYTICS_CONTROLLER_NAME?.trim();
    const retentionDays = process.env.ANALYTICS_RETENTION_DAYS?.trim();
    expect(
      controllerName,
      'ANALYTICS_CONTROLLER_NAME is not set in the environment the server starts from'
    ).toBeTruthy();
    expect(retentionDays, 'ANALYTICS_RETENTION_DAYS is not a whole number of days').toMatch(/^\d+$/);
    const consentPrompt = consentPromptOn(page);

    await openVoterHome(page);
    await consentPrompt.expectOpen();
    const prompt = consentPrompt.prompt;
    await expect(prompt, 'the prompt does not name the controller').toContainText(controllerName!);
    await expect(prompt, 'the prompt does not state the retention period').toContainText(
      new RegExp(`\\b${retentionDays} days?\\b`)
    );
    await expect(prompt, 'the prompt claims anonymity').not.toContainText(/anonym/i);

    const accept = prompt.getByRole('button', { name: GRANTED_BUTTON });
    const decline = prompt.getByRole('button', { name: DECLINED_BUTTON });
    await expect(accept).toBeVisible();
    await expect(decline).toBeVisible();
    const [acceptBox, declineBox] = [await accept.boundingBox(), await decline.boundingBox()];
    expect(acceptBox, 'the agree button has no box').not.toBeNull();
    expect(declineBox, 'the decline button has no box').not.toBeNull();
    expect(Math.abs(acceptBox!.width - declineBox!.width), 'agree and decline differ in width').toBeLessThanOrEqual(1);
    expect(Math.abs(acceptBox!.height - declineBox!.height), 'agree and decline differ in height').toBeLessThanOrEqual(
      1
    );
    const look = (button: typeof accept) =>
      button.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.backgroundColor, style.color, style.fontSize, style.fontWeight, style.borderColor].join(' | ');
      });
    expect(await look(decline), 'agree and decline are drawn differently').toBe(await look(accept));
  });
});

test.describe('the consent prompt over a results drawer', () => {
  test('on a cold entry to a results drawer, one Escape closes only the topmost of the prompt and the drawer', async ({
    page
  }) => {
    const consentPrompt = consentPromptOn(page);
    // The drawer is opened once under a stored decline, for its URL. Entering that URL with no choice stored opens the prompt and the drawer together.
    await openVoterHome(page);
    await dismissConsentPrompt(page);
    await startToFirstQuestion(page);
    await answerAndAdvanceToResults(page, 'max');
    const resultsPage = createResultsPage(page);
    // A party card's action is its header, inside the card; a candidate card without subcards is wrapped whole by its action.
    await resultsPage.selectEntityTab('orgs');
    await expect(resultsPage.getEntityCards().first()).toBeVisible({ timeout: TIMEOUTS.page });
    await resultsPage.openEntityDetailsForCard(() => 0);
    const drawerUrl = page.url();
    await forgetStoredPreferences(page);
    await page.goto(drawerUrl);
    await expect(page.getByTestId(testIds.voter.results.entityDetails)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect
      .poll(() => consentPrompt.openKinds(), {
        message: 'the consent prompt and the drawer did not both open',
        timeout: TIMEOUTS.slowPage
      })
      .toStrictEqual(['drawer', 'prompt']);

    // The voter layout queues the prompt as it mounts, and the drawer opens over it once the results have loaded.
    const topmost = await consentPrompt.topmostKind();
    test.info().annotations.push({ type: 'drawer-stack-topmost', description: topmost });
    expect(topmost, 'the topmost dialog on a cold drawer entry is not the one measured in phase 189.1.1').toBe(
      'drawer'
    );

    // One Escape closes the drawer alone and records nothing. A prompt that the same Escape closed would stay closed, so the poll cannot pass on a moment of a wrong outcome.
    await page.keyboard.press('Escape');
    await expect
      .poll(() => consentPrompt.openKinds(), {
        message: 'the dialogs left open after one Escape',
        timeout: TIMEOUTS.slowPage
      })
      .toStrictEqual(['prompt']);
    expect(await consentChoice(page), 'the Escape that closed the drawer stored a consent choice').toBe('none');

    // The next Escape declines the prompt.
    await page.keyboard.press('Escape');
    await expect
      .poll(() => consentPrompt.openKinds(), {
        message: 'the dialogs left open after the second Escape',
        timeout: TIMEOUTS.slowPage
      })
      .toStrictEqual([]);
    await expectStoredConsent(page, 'denied');
  });
});

test.describe('the accessibility of the consent prompt', () => {
  test('axe accessibility scan — the consent prompt over the front page', async ({ page }, testInfo) => {
    await page.goto(buildRoute({ route: CONSENT_PROMPT_SCAN.routeId, locale: 'en' }));
    await assertAxeScan(page, CONSENT_PROMPT_SCAN, testInfo, CONSENT_PROMPT_SCAN.name);
  });

  test('axe accessibility scan — the consent prompt over the front page (dark)', async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(buildRoute({ route: CONSENT_PROMPT_SCAN.routeId, locale: 'en' }));
    await consentPromptOn(page).expectOpen();
    await assertDarkThemeApplied(page);
    await assertAxeScan(page, CONSENT_PROMPT_SCAN, testInfo, `${CONSENT_PROMPT_SCAN.name}-dark`);
  });

  test('axe accessibility scan — the privacy page with its notice and consent control', async ({ page }, testInfo) => {
    await page.goto(buildRoute({ route: PRIVACY_CONTROL_SCAN.routeId, locale: 'en' }));
    await expect(page.getByTestId(testIds.voter.privacy.content)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    // The prompt opens over every voter page while no choice is stored; Escape declines it, and the page's own control shows the stored decline.
    await dismissConsentPrompt(page);
    await expect(
      page.getByTestId(testIds.voter.privacy.content).getByRole('button', { name: GRANTED_BUTTON }),
      'the privacy page does not offer the consent control'
    ).toBeVisible();
    await expect(page.getByTestId(testIds.voter.privacy.notice)).toBeVisible();
    await assertAxeScan(page, PRIVACY_CONTROL_SCAN, testInfo, PRIVACY_CONTROL_SCAN.name);
  });
});

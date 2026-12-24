/**
 * @file voter-research-hooks.spec.ts — the research hooks in the default (consent-gated) mode: test conditions, the research tracking id and the results preview's events.
 *
 * Runs on the `perm-analytics-tracking` dataset in the project `voter-research-hooks`, after `voter-prefs-tracking`, and in the stand-alone project `analytics-default-standalone`. The dataset has one Likert-5 opinion question and two candidates.
 *
 * The test condition `B` turns on the front page's steps, `frontPage.skipIntro` and the results preview, all off in the seeded settings. The start link's target is the variant's mark in the server-rendered HTML. The steps list renders only once the data root holds the elections, which happens in the browser, so it is the mark after hydration. The preview is the mark on the question page.
 *
 * What it pins:
 * - Without parameters the tab stores neither research key, no batch carries a research field and the device holds only allow-listed state.
 * - `?testCondition=B` applies the variant in the server-rendered HTML (the start link skips the intro) and after hydration (the steps show), keeps the condition for the tab, shows the variant's preview after a client navigation and puts `testCondition: 'B'` on every event batch after consent.
 * - `?trackingId=r_1` goes on every event batch after consent and never on a pageview-only batch, which before consent is the only kind sent.
 * - A consent given without a tracking id does not cover one: the same browser's next visit with `?trackingId=` asks again under the text that names the identifier, sends only the pageview until the answer, and puts the id on the event batches once accepted.
 * - Both survive a reload of the tab without parameters.
 * - An unknown condition keeps the stored one, and a malformed tracking id (`a b`, 65 characters) is ignored.
 * - The survey link carries the tracking id and the visit id.
 * - The privacy page names the condition and the tracking id, and passes axe.
 * - The results preview sends nothing while closed at the threshold, `resultsPreview_open {voter}` and one `resultsPreview_shown {answerCount}` when the voter opens it, `resultsPreview_close`, a `resultsPreview_entity` with exactly `entityType` and `score` from a chip, and `resultsPreview_open {auto}` once when it opens by itself.
 *
 * Batches are captured from before a test's first navigation and awaited with `flushUntil`.
 *
 * Restore: every test merges its settings into the seeded row and puts back, in `finally`, the whole row `beforeAll` read. `beforeAll` writes nothing, so a worker started after a failure reads the same state. The row is shared with the other files of the stand-alone project, so both projects run in one worker. Each test has a fresh browser context.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 */

import { expect, test } from '@playwright/test';
import { isUuidV7 } from '../../../../apps/frontend/src/lib/analytics/uuidv7';
import { expectOnlyAllowedDeviceState } from '../../fixtures/shared/deviceStores.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import {
  CONSENT_PROMPT,
  createRelayCapture,
  flushUntil,
  GRANTED_BUTTON,
  researchFields
} from '../../fixtures/shared/relayCapture.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { assertAxeScan } from '../../utils/axeScan';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { startToFirstQuestion } from '../../utils/voterNavigation';
import type { Locator, Page } from '@playwright/test';
import type { CapturedRelayEvent, RelayBatch, RelayCaptureFixture } from '../../fixtures/shared/relayCapture.fixture';
import type { RawAxeRoute } from '../../utils/axeScan';

const CONDITION_KEY = 'appContext-testCondition';
const TRACKING_KEY = 'appContext-trackingId';
const TRACKING_ID = 'r_1';
/** The consent prompt's question in a tab that holds a tracking id. */
const TRACKED_QUESTION = messageOf('dynamic', 'privacy.dataConsentIntro.popupTracked');
const SURVEY_TEMPLATE = 'https://survey.example/?s={sessionId}&t={trackingId}';

type Settings = Record<string, unknown>;

const PRIVACY_SCAN: RawAxeRoute = {
  name: 'privacy-research',
  fixture: 'raw',
  routeId: 'Privacy',
  contentTestId: testIds.voter.privacy.trackingId
};

/** The start link of the default front page, which leads to the intro; the variant's `frontPage.skipIntro` leads past it. */
const INTRO_HREF = /\/intro$/;

/** The `href` of the front page's start link in a server-rendered document. */
function startHrefIn(html: string): string | undefined {
  return new RegExp(`href="([^"]*)"[^>]*data-testid="${testIds.voter.home.startButton}"`).exec(html)?.[1];
}

/** The test conditions every test but the preview test writes. */
const CONDITIONS: Settings = {
  testConditions: {
    B: {
      frontPage: { showSteps: true, skipIntro: true },
      questions: { resultsPreview: { enabled: true, minimumAnswers: 1 } }
    }
  }
};

const strip = (page: Page): Locator => page.getByTestId(testIds.voter.questions.preview);
const toggle = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewToggle);
const chips = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewChip);

/** The raw sessionStorage value under `key`, or `null`. */
function sessionValue(page: Page, key: string): Promise<string | null> {
  return page.evaluate((k) => window.sessionStorage.getItem(k), key);
}

/** Wait until the tab stores `value` (raw JSON) under `key`. */
async function expectStored(page: Page, key: string, value: string): Promise<void> {
  await expect
    .poll(() => sessionValue(page, key), {
      message: `sessionStorage ${key} is not ${value}`,
      timeout: TIMEOUTS.slowPage
    })
    .toBe(value);
}

/** Open a voter page by its URL and grant consent in the prompt that opens on a fresh context. */
async function openAndGrant(page: Page, url: string): Promise<void> {
  await page.goto(url);
  const dialog = page.getByRole('dialog', { name: CONSENT_PROMPT });
  const granted = dialog.getByRole('button', { name: GRANTED_BUTTON });
  await expect(granted).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await granted.click();
  await expect(dialog).toBeHidden({ timeout: TIMEOUTS.slowPage });
}

/** True when the batch holds an event other than the pageview. */
function isEventBatch(batch: RelayBatch): boolean {
  return batch.events.some((event) => event.name !== 'pageview');
}

/** The batches holding an event other than the pageview. */
function eventBatches(capture: RelayCaptureFixture): Array<RelayBatch> {
  return capture.getBatches().filter(isEventBatch);
}

/** The batches holding only pageviews. */
function pageviewOnlyBatches(capture: RelayCaptureFixture): Array<RelayBatch> {
  return capture.getBatches().filter((batch) => !isEventBatch(batch));
}

/** The attributes of an event, `{}` when it has none. */
function attributesOf(event: CapturedRelayEvent): unknown {
  return (event as { attributes?: unknown }).attributes ?? {};
}

/** The preview events in the order sent, each as `name` plus its attributes. */
function previewEvents(capture: RelayCaptureFixture): Array<string> {
  return capture
    .getEvents()
    .filter((event) => event.name.startsWith('resultsPreview_'))
    .map((event) => `${event.name} ${JSON.stringify(attributesOf(event))}`);
}

test.describe('research hooks: test conditions, tracking id and preview events', () => {
  let client: SupabaseAdminClient;
  let seeded: Settings;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    seeded = await client.requireAppSettings();
  });

  /** Merge `overrides` into the stored settings. */
  async function write(overrides: Settings): Promise<void> {
    await client.updateAppSettings(overrides);
  }

  /** Put back the row `beforeAll` read. */
  async function restore(): Promise<void> {
    await client.replaceAppSettings(seeded);
  }

  test('without parameters nothing is stored and no batch carries a research field', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    try {
      await write(CONDITIONS);
      await openAndGrant(page, '/en/');
      await expect(page.getByTestId(testIds.voter.home.steps)).toHaveCount(0);
      await createNavMenu(page).openAndCloseNav();
      await startToFirstQuestion(page);
      await page.getByTestId(testIds.voter.questions.answerOption).first().click();
      await flushUntil(page, () => capture.hasEvent('answer'), 'the answer was not sent');

      expect(eventBatches(capture).length, 'no event batch was captured').toBeGreaterThan(0);
      const withFields = capture
        .getBatches()
        .map(researchFields)
        .filter((fields) => Object.keys(fields).length > 0);
      expect(withFields, 'a batch carried a research field').toStrictEqual([]);
      expect(await sessionValue(page, CONDITION_KEY)).toBeNull();
      expect(await sessionValue(page, TRACKING_KEY)).toBeNull();
      await expectOnlyAllowedDeviceState(context, page);
    } finally {
      await restore();
    }
  });

  test('a test condition applies its variant and goes on the event batches', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    try {
      await write(CONDITIONS);
      // The server-rendered HTML, before any script: the URL initializer applies the variant.
      const withCondition = await (await page.request.get('/en/?testCondition=B')).text();
      const without = await (await page.request.get('/en/')).text();
      expect(startHrefIn(without), 'the start link of the default front page does not lead to the intro').toMatch(
        INTRO_HREF
      );
      expect(
        startHrefIn(withCondition),
        'the variant is not in the server-rendered front page: its start link still leads to the intro'
      ).not.toMatch(INTRO_HREF);

      // The consent prompt opens on mount, so its close proves the page has hydrated.
      await openAndGrant(page, '/en/?testCondition=B');
      await expect(page.getByTestId(testIds.voter.home.steps)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.home.startButton)).not.toHaveAttribute('href', INTRO_HREF);
      await expectStored(page, CONDITION_KEY, '"B"');

      await startToFirstQuestion(page);
      await expect(strip(page), 'the variant preview is not shown after a client navigation').toBeVisible();
      await createNavMenu(page).openAndCloseNav();
      await page.getByTestId(testIds.voter.questions.answerOption).first().click();
      await flushUntil(
        page,
        () => capture.hasEvent('answer') && capture.hasEvent('menu_open'),
        'the answer and menu_open events were not sent'
      );

      const batches = eventBatches(capture);
      expect(batches.length, 'no event batch was captured').toBeGreaterThan(0);
      expect(batches.map((batch) => batch.testCondition)).toStrictEqual(batches.map(() => 'B'));
      expect(pageviewOnlyBatches(capture).map(researchFields)).toStrictEqual(
        pageviewOnlyBatches(capture).map(() => ({}))
      );
    } finally {
      await restore();
    }
  });

  test('a tracking id goes on the event batches and never on a pageview-only batch', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    try {
      await write(CONDITIONS);
      // Before consent only the pageview is sent.
      await page.goto(`/en/?trackingId=${TRACKING_ID}`);
      await expect(page.getByRole('dialog', { name: CONSENT_PROMPT })).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await flushUntil(page, () => capture.getBatches().length > 0, 'the front page sent no pageview');
      const beforeConsent = capture.getBatches();
      expect(beforeConsent.filter(isEventBatch), 'an event batch was sent before consent').toStrictEqual([]);
      expect(beforeConsent.map(researchFields), 'a pre-consent pageview batch carried a research field').toStrictEqual(
        beforeConsent.map(() => ({}))
      );

      const dialog = page.getByRole('dialog', { name: CONSENT_PROMPT });
      await dialog.getByRole('button', { name: GRANTED_BUTTON }).click();
      await expect(dialog).toBeHidden({ timeout: TIMEOUTS.slowPage });
      await createNavMenu(page).openAndCloseNav();
      await flushUntil(
        page,
        () => capture.hasEvent('dataConsent_granted') && capture.hasEvent('menu_open'),
        'the grant and menu_open events were not sent'
      );

      const batches = eventBatches(capture);
      expect(batches.length, 'no event batch was captured').toBeGreaterThan(0);
      expect(batches.map((batch) => batch.trackingId)).toStrictEqual(batches.map(() => TRACKING_ID));
      expect(batches.map((batch) => batch.testCondition)).toStrictEqual(batches.map(() => undefined));
      expect(pageviewOnlyBatches(capture).map(researchFields)).toStrictEqual(
        pageviewOnlyBatches(capture).map(() => ({}))
      );
      await expectStored(page, TRACKING_KEY, `"${TRACKING_ID}"`);
    } finally {
      await restore();
    }
  });

  test('a consent given without a tracking id is asked for again when one arrives', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    try {
      await write(CONDITIONS);
      await openAndGrant(page, '/en/');
      await createNavMenu(page).openAndCloseNav();
      await flushUntil(page, () => capture.hasEvent('menu_open'), 'the menu_open event was not sent after the grant');
      expect(eventBatches(capture).map(researchFields)).toStrictEqual(eventBatches(capture).map(() => ({})));

      // Everything of the first document is sent, so what is captured from here on is the second document's.
      capture.clear();
      await page.goto(`/en/?trackingId=${TRACKING_ID}`);
      const dialog = page.getByRole('dialog', { name: CONSENT_PROMPT });
      await expect(dialog, 'the voter is not asked again').toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(dialog).toContainText(TRACKED_QUESTION);
      await flushUntil(page, () => capture.getBatches().length > 0, 'the front page sent no pageview');
      expect(capture.getEventNames(), 'an event was sent before the new answer').toStrictEqual(['pageview']);
      expect(capture.getBatches().map(researchFields)).toStrictEqual([{}]);

      await dialog.getByRole('button', { name: GRANTED_BUTTON }).click();
      await expect(dialog).toBeHidden({ timeout: TIMEOUTS.slowPage });
      capture.clear();
      await createNavMenu(page).openAndCloseNav();
      await flushUntil(
        page,
        () => capture.hasEvent('dataConsent_granted') && capture.hasEvent('menu_open'),
        'the grant and menu_open events were not sent'
      );
      const batches = eventBatches(capture);
      expect(batches.map((batch) => batch.trackingId)).toStrictEqual(batches.map(() => TRACKING_ID));

      // The new answer covers the id: the next document does not ask.
      capture.clear();
      await page.goto('/en/');
      await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
      await createNavMenu(page).openAndCloseNav();
      await flushUntil(page, () => capture.hasEvent('menu_open'), 'the menu_open event was not sent after the reload');
      await expect(dialog).toBeHidden();
    } finally {
      await restore();
    }
  });

  test('the condition and the tracking id survive a reload in the tab', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    try {
      await write(CONDITIONS);
      await openAndGrant(page, `/en/?testCondition=B&trackingId=${TRACKING_ID}`);
      await expectStored(page, CONDITION_KEY, '"B"');
      await expectStored(page, TRACKING_KEY, `"${TRACKING_ID}"`);

      await page.goto('/en/');
      await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
      await expect(
        page.getByTestId(testIds.voter.home.steps),
        'the stored condition is not applied after the reload'
      ).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
      capture.clear();
      await createNavMenu(page).openAndCloseNav();
      await flushUntil(page, () => capture.hasEvent('menu_open'), 'the menu_open event was not sent after the reload');
      const batches = eventBatches(capture);
      expect(batches.map(researchFields)).toStrictEqual(
        batches.map(() => ({ testCondition: 'B', trackingId: TRACKING_ID }))
      );
      expect(await sessionValue(page, CONDITION_KEY)).toBe('"B"');
      expect(await sessionValue(page, TRACKING_KEY)).toBe(`"${TRACKING_ID}"`);
    } finally {
      await restore();
    }
  });

  test('an unknown condition keeps the stored one and a malformed tracking id is ignored', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);
    try {
      await write(CONDITIONS);
      await openAndGrant(page, `/en/?testCondition=B&trackingId=${TRACKING_ID}`);
      await expectStored(page, CONDITION_KEY, '"B"');
      await expectStored(page, TRACKING_KEY, `"${TRACKING_ID}"`);

      await page.goto('/en/?testCondition=Z&trackingId=a%20b');
      await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
      await page.goto(`/en/?trackingId=${'x'.repeat(65)}`);
      await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
      expect(await sessionValue(page, CONDITION_KEY)).toBe('"B"');
      expect(await sessionValue(page, TRACKING_KEY)).toBe(`"${TRACKING_ID}"`);
      await expect(page.getByTestId(testIds.voter.home.steps), 'the stored condition is not applied').toBeVisible({
        timeout: TIMEOUTS.slowPage
      });

      capture.clear();
      await createNavMenu(page).openAndCloseNav();
      await flushUntil(page, () => capture.hasEvent('menu_open'), 'the menu_open event was not sent');
      const batches = eventBatches(capture);
      expect(batches.map(researchFields)).toStrictEqual(
        batches.map(() => ({ testCondition: 'B', trackingId: TRACKING_ID }))
      );
    } finally {
      await restore();
    }
  });

  test('the survey link carries the tracking id and the visit id', async ({ page }) => {
    try {
      await write({ ...CONDITIONS, survey: { linkTemplate: SURVEY_TEMPLATE, showIn: ['frontpage'] } });
      await openAndGrant(page, `/en/?trackingId=${TRACKING_ID}`);
      const button = page.getByTestId(testIds.shared.surveyButton);
      await expect(button).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(button).toHaveAttribute('href', /&t=r_1$/, { timeout: TIMEOUTS.slowPage });
      const href = await button.getAttribute('href');
      const url = new URL(href ?? '');
      expect(`${url.origin}${url.pathname}`).toBe('https://survey.example/');
      expect(url.searchParams.get('t')).toBe(TRACKING_ID);
      expect(isUuidV7(url.searchParams.get('s')), `the survey link's visit id is not a UUIDv7: ${href}`).toBe(true);
    } finally {
      await restore();
    }
  });

  test('the privacy page names the condition and the tracking id', async ({ page }, testInfo) => {
    try {
      await write(CONDITIONS);
      await openAndGrant(page, `/en/privacy?testCondition=B&trackingId=${TRACKING_ID}`);
      await expect(page.getByTestId(testIds.voter.privacy.content)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(testIds.voter.privacy.testCondition)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(testIds.voter.privacy.trackingId)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await assertAxeScan(page, PRIVACY_SCAN, testInfo, PRIVACY_SCAN.name);
    } finally {
      await restore();
    }
  });

  test('the results preview sends shown, open, close and entity events', async ({ browser, context, page }) => {
    const capture = createRelayCapture(context);
    const preview = { enabled: true, minimumAnswers: 1, initiallyOpen: false };
    try {
      await write({ questions: { autoAdvance: false, resultsPreview: preview } });
      await openAndGrant(page, '/en/');
      await startToFirstQuestion(page);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');

      // At the threshold with the strip closed: nothing from the preview.
      await page.getByTestId(testIds.voter.questions.answerOption).first().click();
      await flushUntil(page, () => capture.hasEvent('answer'), 'the answer was not sent');
      expect(previewEvents(capture), 'the closed preview sent events').toStrictEqual([]);

      // Opened by the voter: open {voter}, then one shown once it lists matches.
      await toggle(page).click();
      await expect(chips(page).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await flushUntil(page, () => capture.hasEvent('resultsPreview_shown'), 'resultsPreview_shown was not sent');
      await toggle(page).click();
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await toggle(page).click();
      await expect(chips(page).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await chips(page).first().click();
      await flushUntil(page, () => capture.hasEvent('resultsPreview_entity'), 'resultsPreview_entity was not sent');

      const events = previewEvents(capture);
      expect(events.slice(0, 4)).toStrictEqual([
        'resultsPreview_open {"trigger":"voter"}',
        'resultsPreview_shown {"answerCount":1}',
        'resultsPreview_close {}',
        'resultsPreview_open {"trigger":"voter"}'
      ]);
      expect(events).toHaveLength(5);
      const [entity] = capture.getEventsNamed('resultsPreview_entity');
      const attributes = attributesOf(entity) as Record<string, unknown>;
      expect(Object.keys(attributes).sort()).toStrictEqual(['entityType', 'score']);
      expect(attributes.entityType).toBe('candidate');
      expect(Number.isInteger(attributes.score)).toBe(true);

      // Opened by itself, in a fresh context: open {auto} once, with one shown.
      await write({ questions: { autoAdvance: false, resultsPreview: { ...preview, initiallyOpen: true } } });
      const { baseURL, viewport } = test.info().project.use;
      const autoContext = await browser.newContext({ baseURL, viewport });
      try {
        const autoCapture = createRelayCapture(autoContext);
        const autoPage = await autoContext.newPage();
        await openAndGrant(autoPage, '/en/');
        await startToFirstQuestion(autoPage);
        await autoPage.getByTestId(testIds.voter.questions.answerOption).first().click();
        // The auto-open is decided when a question appears: a new document of the same question, with the threshold met.
        await autoPage.reload();
        await expect(toggle(autoPage)).toHaveAttribute('aria-expanded', 'true', { timeout: TIMEOUTS.slowPage });
        await flushUntil(
          autoPage,
          () => autoCapture.hasEvent('resultsPreview_open') && autoCapture.hasEvent('resultsPreview_shown'),
          'the auto-open did not send open and shown'
        );
        await createNavMenu(autoPage).openAndCloseNav();
        await flushUntil(autoPage, () => autoCapture.hasEvent('menu_open'), 'the menu_open event was not sent');
        const autoEvents = previewEvents(autoCapture);
        expect(autoEvents).toStrictEqual([
          'resultsPreview_open {"trigger":"auto"}',
          'resultsPreview_shown {"answerCount":1}'
        ]);
      } finally {
        await autoContext.close();
      }
    } finally {
      await restore();
    }
  });
});

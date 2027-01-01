/**
 * @file voter-research-hooks-free.spec.ts — the research tracking id in consent-free mode, where it is sent only once the voter has accepted the consent prompt, and then on a sensitive event too, which carries no visit id.
 *
 * Runs on the `perm-analytics-tracking` dataset in the opt-in project `analytics-consent-free`, with the dev server started under the prefix `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`. The first test checks the mode on the privacy page and fails with a message that names the variables when the server is in another mode.
 *
 * What it pins:
 * - A tab that holds a tracking id is shown the consent prompt, and after a refusal none of its events is sent; its pageviews still are, without a research field.
 * - After the prompt is accepted, a sensitive `answer` travels in a batch carrying the tracking id, and has no visit id. The log provider's record of it, in the dev server log, holds `openvaa.trackingId` and no `session.id`.
 * - After the prompt is accepted, a non-sensitive event carries the visit id and travels in a batch carrying the tracking id.
 * - A pageview-only batch carries neither research field.
 * - The preview's `resultsPreview_entity` travels in a batch carrying the tracking id, and has no visit id.
 *
 * Batches are captured from before a test's first navigation and awaited with `flushUntil`.
 *
 * Restore: the test that writes the settings puts back, in `finally`, the whole row `beforeAll` read. The row is shared with the project's other file, so the project runs in one worker. Each test has a fresh browser context.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 */

import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { isUuidV7 } from '../../../../apps/frontend/src/lib/analytics/uuidv7';
import { ROUTE } from '../../../../apps/frontend/src/lib/routes/route';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import {
  CONSENT_PROMPT,
  createRelayCapture,
  DECLINED_BUTTON,
  flushTrackingBuffer,
  flushUntil,
  GRANTED_BUTTON,
  hasVisitId,
  researchFields,
  visitIdOf
} from '../../fixtures/shared/relayCapture.fixture';
import { TIMEOUTS } from '../../helpers';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { startToFirstQuestion } from '../../utils/voterNavigation';
import type { Page } from '@playwright/test';
import type { RelayBatch, RelayCaptureFixture, RelayEvent } from '../../fixtures/shared/relayCapture.fixture';

type Settings = Record<string, unknown>;

const FREE_MODE_TEXT = messageOf('privacy', 'analytics.content.free');
const MODE_MESSAGE =
  'the server is not in consent-free mode: this spec needs the server started with ANALYTICS_CONSENT_MODE=free and ANALYTICS_PROVIDER=log';

/** A tracking id unique to this run, so the dev server log's records of it are this run's. */
const RUN_TRACKING_ID = `r_free_${Date.now()}`;

/** Open the voter app's front page with the run's tracking id, and answer the consent prompt it opens. */
async function openHome(page: Page, answer: RegExp = GRANTED_BUTTON): Promise<void> {
  await page.goto(`/en/?trackingId=${RUN_TRACKING_ID}`);
  const dialog = page.getByRole('dialog', { name: CONSENT_PROMPT });
  const button = dialog.getByRole('button', { name: answer });
  await expect(button).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await button.click();
  // The prompt opens on mount, so its close proves the page has hydrated.
  await expect(dialog).toBeHidden({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** The batches holding an event named `name`, each paired with that event. */
function batchesWith(capture: RelayCaptureFixture, name: string): Array<{ batch: RelayBatch; event: RelayEvent }> {
  return capture
    .getBatches()
    .flatMap((batch) => batch.events.filter((event) => event.name === name).map((event) => ({ batch, event })));
}

/** The log provider's records of `name` in the dev server log that hold the run's tracking id. */
function logRecords(name: string): Array<{ msg: string; attributes: Settings }> {
  const logPath = process.env.E2E_DEVSERVER_LOG;
  expect(logPath, 'E2E_DEVSERVER_LOG is unset: run this spec through tests/scripts/e2e-run.sh').toBeTruthy();
  return fs
    .readFileSync(logPath as string, 'utf8')
    .split('\n')
    .filter((line) => line.includes(RUN_TRACKING_ID) && line.includes(`"msg":"${name}"`))
    .map((line) => JSON.parse(line.slice(line.indexOf('{'))) as { msg: string; attributes: Settings });
}

test.describe('research hooks in consent-free mode', () => {
  let client: SupabaseAdminClient;
  let seeded: Settings;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    seeded = await client.requireAppSettings();
  });

  test('after the prompt is accepted, a sensitive event carries the tracking id and no visit id', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);
    // The mode precondition, before any click a consent prompt could cover.
    await page.goto('/en/privacy');
    await expect(page.getByTestId(testIds.voter.privacy.content), MODE_MESSAGE).toContainText(FREE_MODE_TEXT, {
      timeout: TIMEOUTS.slowPage
    });

    await openHome(page);
    await startToFirstQuestion(page);
    await page.getByTestId(testIds.voter.questions.answerOption).first().click();
    await flushUntil(page, () => capture.hasEvent('answer'), 'the answer was not sent');

    const answers = batchesWith(capture, 'answer');
    expect(answers.map(({ batch }) => batch.trackingId)).toStrictEqual(answers.map(() => RUN_TRACKING_ID));
    expect(answers.map(({ event }) => hasVisitId(event))).toStrictEqual(answers.map(() => false));

    // End to end: the relay's record of the answer, as the log provider writes it.
    await expect.poll(() => logRecords('answer').length, { timeout: TIMEOUTS.slowPage }).toBeGreaterThan(0);
    const records = logRecords('answer');
    expect(records.map((record) => record.attributes['openvaa.trackingId'])).toStrictEqual(
      records.map(() => RUN_TRACKING_ID)
    );
    expect(records.filter((record) => 'session.id' in record.attributes)).toStrictEqual([]);
  });

  test('after a refusal, no event is sent, and the pageview still is, without a research field', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);
    await openHome(page, DECLINED_BUTTON);
    await createNavMenu(page).openAndCloseNav();
    await flushTrackingBuffer(page);

    // The pageview of the next page is what proves that batches still arrive after the refusal.
    await page.goto('/en/privacy');
    await expect(page.getByTestId(testIds.voter.privacy.content)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await flushUntil(
      page,
      () => capture.getBatches().some((batch) => batch.routeId === ROUTE.Privacy),
      'no pageview of the privacy page was sent'
    );

    expect(batchesWith(capture, 'menu_open')).toStrictEqual([]);
    const afterRefusal = capture.getBatches().filter((batch) => batch.routeId === ROUTE.Privacy);
    expect(afterRefusal.flatMap((batch) => batch.events.map((event) => event.name))).toStrictEqual(
      afterRefusal.map(() => 'pageview')
    );
    expect(capture.getBatches().map(researchFields)).toStrictEqual(capture.getBatches().map(() => ({})));
  });

  test('after the prompt is accepted, a non-sensitive event carries the visit id and the tracking id', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);
    await openHome(page);
    await createNavMenu(page).openAndCloseNav();
    await flushUntil(page, () => capture.hasEvent('menu_open'), 'the menu_open event was not sent');

    const menus = batchesWith(capture, 'menu_open');
    expect(menus.map(({ batch }) => batch.trackingId)).toStrictEqual(menus.map(() => RUN_TRACKING_ID));
    expect(menus.map(({ event }) => isUuidV7(visitIdOf(event)))).toStrictEqual(menus.map(() => true));
  });

  test('a pageview-only batch carries neither research field', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    // The prompt stays unanswered: answering it is an event, which would travel with the pageview.
    await page.goto(`/en/?trackingId=${RUN_TRACKING_ID}`);
    await expect(page.getByRole('dialog', { name: CONSENT_PROMPT })).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await flushUntil(
      page,
      () => capture.getBatches().some((batch) => batch.events.every((event) => event.name === 'pageview')),
      'no pageview-only batch was sent'
    );
    const pageviewOnly = capture.getBatches().filter((batch) => batch.events.every((e) => e.name === 'pageview'));
    expect(pageviewOnly.map(researchFields)).toStrictEqual(pageviewOnly.map(() => ({})));
  });

  test('after the prompt is accepted, the preview entity event carries the tracking id and no visit id', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);
    try {
      await client.replaceAppSettings({
        ...seeded,
        questions: {
          ...(seeded.questions as Settings),
          autoAdvance: false,
          resultsPreview: { enabled: true, minimumAnswers: 1, initiallyOpen: false }
        }
      });
      await openHome(page);
      await startToFirstQuestion(page);
      await page.getByTestId(testIds.voter.questions.answerOption).first().click();
      await page.getByTestId(testIds.voter.questions.previewToggle).click();
      const chip = page.getByTestId(testIds.voter.questions.previewChip).first();
      await expect(chip).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await chip.click();
      await flushUntil(page, () => capture.hasEvent('resultsPreview_entity'), 'resultsPreview_entity was not sent');

      const entities = batchesWith(capture, 'resultsPreview_entity');
      expect(entities.map(({ batch }) => batch.trackingId)).toStrictEqual(entities.map(() => RUN_TRACKING_ID));
      expect(entities.map(({ event }) => hasVisitId(event))).toStrictEqual(entities.map(() => false));
    } finally {
      await client.replaceAppSettings(seeded);
    }
  });
});

/**
 * @file voter-research-hooks-free.spec.ts — the research tracking id in consent-free mode, where a sensitive event carries the tracking id although it carries no visit id.
 *
 * Runs on the `perm-analytics-tracking` dataset in the opt-in project `analytics-consent-free`, with the dev server started under the prefix `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`. The first test checks the mode on the privacy page and fails with a message that names the variables when the server is in another mode.
 *
 * What it pins:
 * - A sensitive `answer` travels in a batch carrying the tracking id, and has no visit id. The log provider's record of it, in the dev server log, holds `openvaa.trackingId` and no `session.id`.
 * - A non-sensitive event carries the visit id and travels in a batch carrying the tracking id.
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
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createRelayCapture, flushUntil, hasVisitId, visitIdOf } from '../../fixtures/shared/relayCapture.fixture';
import { createVoterHomePage } from '../../fixtures/voter/voterHomePage.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { walkVoterStages } from '../../utils/voterNavigation';
import type { Page } from '@playwright/test';
import type { RelayBatch, RelayCaptureFixture, RelayEvent } from '../../fixtures/shared/relayCapture.fixture';

type Settings = Record<string, unknown>;

const FREE_MODE_TEXT = messageOf('privacy', 'analytics.content.free');
const MODE_MESSAGE =
  'the server is not in consent-free mode: this spec needs the server started with ANALYTICS_CONSENT_MODE=free and ANALYTICS_PROVIDER=log';

/** A tracking id unique to this run, so the dev server log's records of it are this run's. */
const RUN_TRACKING_ID = `r_free_${Date.now()}`;

/** Open the voter app's front page with the run's tracking id and wait until it has hydrated. */
async function openHome(page: Page): Promise<void> {
  await page.goto(`/en/?trackingId=${RUN_TRACKING_ID}`);
  await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await waitForNavigationFocusReset(page, { timeout: TIMEOUTS.page });
}

/** From the front page, start and walk to the first question. */
async function startToQuestion(page: Page): Promise<void> {
  await createVoterHomePage(page).clickStart();
  await walkVoterStages(page, ['question']);
  await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({
    timeout: TIMEOUTS.slowPage
  });
}

/** The batches holding an event named `name`, each paired with that event. */
function batchesWith(capture: RelayCaptureFixture, name: string): Array<{ batch: RelayBatch; event: RelayEvent }> {
  return capture
    .getBatches()
    .flatMap((batch) => batch.events.filter((event) => event.name === name).map((event) => ({ batch, event })));
}

/** Whether an event named `name` was captured. */
function captured(capture: RelayCaptureFixture, name: string): boolean {
  return batchesWith(capture, name).length > 0;
}

/** The research fields of a batch, `undefined` members dropped. */
function researchFields(batch: RelayBatch): Settings {
  return JSON.parse(JSON.stringify({ testCondition: batch.testCondition, trackingId: batch.trackingId })) as Settings;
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
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('voter-research-hooks-free: the project has no settings row');
    seeded = settings;
  });

  test('a sensitive event carries the tracking id and no visit id', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    // The mode precondition, before any click a consent prompt could cover.
    await page.goto('/en/privacy');
    await expect(page.getByTestId(testIds.voter.privacy.content), MODE_MESSAGE).toContainText(FREE_MODE_TEXT, {
      timeout: TIMEOUTS.slowPage
    });

    await openHome(page);
    await startToQuestion(page);
    await page.getByTestId(testIds.voter.questions.answerOption).first().click();
    await flushUntil(page, () => captured(capture, 'answer'), 'the answer was not sent');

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

  test('a non-sensitive event carries the visit id and the tracking id', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    await openHome(page);
    const navMenu = createNavMenu(page);
    await navMenu.openMobileNav();
    await navMenu.closeNav();
    await flushUntil(page, () => captured(capture, 'menu_open'), 'the menu_open event was not sent');

    const menus = batchesWith(capture, 'menu_open');
    expect(menus.map(({ batch }) => batch.trackingId)).toStrictEqual(menus.map(() => RUN_TRACKING_ID));
    expect(menus.map(({ event }) => isUuidV7(visitIdOf(event)))).toStrictEqual(menus.map(() => true));
  });

  test('a pageview-only batch carries neither research field', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    await openHome(page);
    await flushUntil(
      page,
      () => capture.getBatches().some((batch) => batch.events.every((event) => event.name === 'pageview')),
      'no pageview-only batch was sent'
    );
    const pageviewOnly = capture.getBatches().filter((batch) => batch.events.every((e) => e.name === 'pageview'));
    expect(pageviewOnly.map(researchFields)).toStrictEqual(pageviewOnly.map(() => ({})));
  });

  test('the preview entity event carries the tracking id and no visit id', async ({ context, page }) => {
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
      await startToQuestion(page);
      await page.getByTestId(testIds.voter.questions.answerOption).first().click();
      await page.getByTestId(testIds.voter.questions.previewToggle).click();
      const chip = page.getByTestId(testIds.voter.questions.previewChip).first();
      await expect(chip).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await chip.click();
      await flushUntil(page, () => captured(capture, 'resultsPreview_entity'), 'resultsPreview_entity was not sent');

      const entities = batchesWith(capture, 'resultsPreview_entity');
      expect(entities.map(({ batch }) => batch.trackingId)).toStrictEqual(entities.map(() => RUN_TRACKING_ID));
      expect(entities.map(({ event }) => hasVisitId(event))).toStrictEqual(entities.map(() => false));
    } finally {
      await client.replaceAppSettings(seeded);
    }
  });
});

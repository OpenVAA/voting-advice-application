/**
 * @file 228-research-hooks-free.throwaway.spec.ts — a throwaway browser proof of the research tracking id in consent-free mode, the approved exception that a sensitive event carries the tracking id while it carries no visit id. Run once and parked for Phase 229 to adopt or discard.
 *
 * Runs under `analytics-consent-free` (dataset `perm-analytics-tracking`) through an uncommitted widening of that project's `testMatch` with `workers: 1`, with the run prefixed `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`. The last test writes its settings over the seeded row with the service client and restores the row `beforeAll` read, whole, in `finally`. Each test has a fresh browser context, whose relay batches are captured from before its first navigation.
 *
 * What it proves:
 * 1. A sensitive `answer` travels in a batch carrying the tracking id, and has no visit id. The log provider's record of it, in the dev server log, holds `openvaa.trackingId` and no `session.id`.
 * 2. A non-sensitive event carries the visit id and travels in a batch carrying the tracking id.
 * 3. A pageview-only batch carries neither research field (the control).
 * 4. The preview's `resultsPreview_entity` travels in a batch carrying the tracking id, and has no visit id.
 *
 * Rigidity contract: every assertion is HARD.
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

test.describe('228 throwaway: research hooks (consent-free)', () => {
  let client: SupabaseAdminClient;
  let seeded: Settings;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('228 throwaway: the project has no settings row');
    seeded = settings;
  });

  test('1. a sensitive event carries the tracking id and no visit id', async ({ context, page }) => {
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
    console.log(`228 throwaway log record (answer): ${JSON.stringify(records[0])}`);
    expect(records.map((record) => record.attributes['openvaa.trackingId'])).toStrictEqual(
      records.map(() => RUN_TRACKING_ID)
    );
    expect(records.filter((record) => 'session.id' in record.attributes)).toStrictEqual([]);
  });

  test('2. a non-sensitive event carries the visit id and the tracking id', async ({ context, page }) => {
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

  test('3. a pageview-only batch carries neither research field', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    await openHome(page);
    await flushUntil(
      page,
      () => capture.getBatches().some((batch) => batch.events.every((event) => event.name === 'pageview')),
      'no pageview-only batch was sent'
    );
    const pageviewOnly = capture.getBatches().filter((batch) => batch.events.every((e) => e.name === 'pageview'));
    console.log(`228 throwaway pageview-only batch: ${JSON.stringify(pageviewOnly[0])}`);
    expect(pageviewOnly.map(researchFields)).toStrictEqual(pageviewOnly.map(() => ({})));
  });

  test('4. the preview entity event carries the tracking id and no visit id', async ({ context, page }) => {
    const capture = createRelayCapture(context);
    try {
      await client.replaceAppSettings({
        ...seeded,
        questions: {
          ...(seeded.questions as Settings),
          autoAdvance: false,
          resultsPreview: { enabled: true, minAnswers: 1, initiallyOpen: false }
        }
      });
      await openHome(page);
      await startToQuestion(page);
      await page.getByTestId(testIds.voter.questions.answerOption).first().click();
      await page.getByTestId('voter-questions-preview-toggle').click();
      const chip = page.getByTestId('voter-questions-preview-chip').first();
      await expect(chip).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await chip.click();
      await flushUntil(page, () => captured(capture, 'resultsPreview_entity'), 'resultsPreview_entity was not sent');

      const entities = batchesWith(capture, 'resultsPreview_entity');
      console.log(`228 throwaway entity batch: ${JSON.stringify(entities[0].batch)}`);
      expect(entities.map(({ batch }) => batch.trackingId)).toStrictEqual(entities.map(() => RUN_TRACKING_ID));
      expect(entities.map(({ event }) => hasVisitId(event))).toStrictEqual(entities.map(() => false));
    } finally {
      await client.replaceAppSettings(seeded);
    }
  });
});

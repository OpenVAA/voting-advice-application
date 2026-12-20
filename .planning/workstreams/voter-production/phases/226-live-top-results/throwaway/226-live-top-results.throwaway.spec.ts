/**
 * @file 226-live-top-results.throwaway.spec.ts — a throwaway browser proof of the live top results on the question pages, run once on the `perm-org-matching` dataset and parked for Phase 229 to adopt or discard.
 *
 * Runs under `perm-org-matching` through an uncommitted widening of that project's `specMatch`, with `workers: 1` on its chain entry: this file and `perm-org-matching.spec.ts` share the project's one settings row. Each test writes the settings with the service client and restores the row `beforeAll` read in `finally`. Each test has a fresh browser context.
 *
 * The dataset has four Likert-5 questions and two candidates: `[CA1A]` answers 5, 1, 5, 5 and `[CA2A]` answers 3 everywhere. With the voter at Q1 = 5 they match 100 % and 50 %; with Q2 = 5 as well both match 50 %; with Q3 = 1 as well `[CA2A]` leads with 50 % against 33 %. With Q2 weighted 2× after Q1 = Q2 = 5, `[CA2A]` leads with 50 % against 33 %.
 *
 * What it proves:
 * 1. The preview is off by default.
 * 2. A stored `numResults: 0` leaves the preview off.
 * 3. The auto-open is latched to the question change; the chips show rank, name and score; the strip has no live region; an answer re-ranks the chips without remounting them. Logs the answer-to-re-render and Next-to-question intervals and the Event Timing durations.
 * 4. A weight change re-scores and re-ranks the chips without remounting them.
 * 5. `contents: []` shows no score.
 * 6. Opened below `minAnswers` the preview says how many answers are missing and lists the matches as soon as the threshold is met; the voter's closed choice lasts across questions and clearing the answers forgets it.
 * 7. A candidate chip opens the unrouted drawer: the URL, the heading node and the network stay as they are; Escape closes it and returns focus to the chip.
 * 8. An organization chip's drawer has no members tab.
 * 9. A question-to-question navigation runs a view transition naming `results-preview`; opening and closing the drawer runs none.
 * 10. A re-rank animates the chips, and does not under reduced motion.
 * 11. axe finds no WCAG 2.1 AA violation on a question page with the chips shown, in light and in dark.
 *
 * Rigidity contract: every assertion is HARD.
 */

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createViewTransitionLog } from '../../fixtures/voter/viewTransitionLog.fixture';
import { assertAxeGates, assertDarkThemeApplied, awaitAnimationsSettled, WCAG_TAGS } from '../../utils/axeScan';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion } from '../../utils/voterNavigation';
import type { Browser, BrowserContextOptions, Locator, Page, TestInfo } from '@playwright/test';

const OPEN_KEY = 'voterContext-resultsPreviewOpen';
const Q_NAMES = [/\[QU1\]/, /\[QU2\]/, /\[QU3\]/, /\[QU4\]/];
const CA1 = /\[CA1A\]/;
const CA2 = /\[CA2A\]/;
const OR1 = /\[OR1\]/;
const NO_ADVANCE = { autoAdvance: false };

declare global {
  interface Window {
    __eventTimings?: Array<{ name: string; duration: number; processing: number }>;
    __animateDurations?: Array<number>;
  }
}

const strip = (page: Page): Locator => page.getByTestId('voter-questions-preview');
const toggle = (page: Page): Locator => page.getByTestId('voter-questions-preview-toggle');
const items = (page: Page): Locator => page.getByTestId('voter-questions-preview-item');
const chips = (page: Page): Locator => page.getByTestId('voter-questions-preview-chip');
const drawer = (page: Page): Locator => page.getByTestId('voter-questions-preview-drawer');

/** The choices of the current question, in scale order: index 0 is `1`, index 4 is `5`. */
function choices(page: Page): Locator {
  return page.getByTestId(testIds.voter.questions.answerInput).getByTestId(testIds.voter.questions.answerOption);
}

/** Wait for the question numbered `n` (1-based). */
async function onQuestion(page: Page, n: number): Promise<void> {
  await expect(page.getByRole('radiogroup', { name: Q_NAMES[n - 1] })).toBeVisible();
}

/** Answer the current question with the choice at `index` and wait until it is checked. */
async function answer(page: Page, index: number): Promise<void> {
  await choices(page).nth(index).click();
  await expect(choices(page).nth(index)).toBeChecked();
}

/** Click Next and wait for question `n`. */
async function next(page: Page, n: number): Promise<void> {
  await page.getByTestId(testIds.voter.questions.nextButton).click();
  await onQuestion(page, n);
}

/** Tag the `li` of the chip whose text matches `name`, so a later read can tell whether it is the same node. */
async function markItem(page: Page, name: RegExp, mark: string): Promise<void> {
  await items(page)
    .filter({ hasText: name })
    .evaluate((el, m) => {
      (el as HTMLElement & { __mark?: string }).__mark = m;
    }, mark);
}

/** The mark on the `li` of the chip whose text matches `name`. */
function readMark(page: Page, name: RegExp): Promise<string | undefined> {
  return items(page)
    .filter({ hasText: name })
    .evaluate((el) => (el as HTMLElement & { __mark?: string }).__mark);
}

/** The stored open choice, whatever its envelope. */
function storedOpenChoice(page: Page): Promise<unknown> {
  return page.evaluate((key) => {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && 'data' in parsed ? (parsed as { data: unknown }).data : parsed;
  }, OPEN_KEY);
}

/** A fresh page in a context of its own, with the project's base URL and viewport and the given extra options. */
async function freshPage(browser: Browser, testInfo: TestInfo, options: BrowserContextOptions): Promise<Page> {
  const { baseURL, viewport } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, viewport, ...options });
  return context.newPage();
}

/** Record the duration of each Web Animation started on an element inside the preview list. */
async function recordListAnimations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__animateDurations = [];
    const native = Element.prototype.animate;
    Element.prototype.animate = function (
      this: Element,
      keyframes: Array<Keyframe> | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions
    ): Animation {
      const animation = native.call(this, keyframes, options);
      if (this.closest('[data-testid="voter-questions-preview-list"]')) {
        const fromOptions = typeof options === 'number' ? options : options?.duration;
        const duration =
          typeof fromOptions === 'number' ? fromOptions : Number(animation.effect?.getTiming().duration ?? 0);
        (window.__animateDurations ||= []).push(duration);
      }
      return animation;
    };
  });
}

/** Answer Q1 = 5 and Q2 = 5 through Next and land on Q3 with the preview open and both candidates at 50 %. */
async function answerTwoAndReachQ3(page: Page): Promise<void> {
  await navigateToFirstQuestion(page);
  await onQuestion(page, 1);
  await answer(page, 4);
  await next(page, 2);
  await answer(page, 4);
  await next(page, 3);
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(chips(page)).toHaveCount(2);
}

/** Reach Q2 with the chips shown, settle the animations and assert the axe gates. */
async function scanWithChips(
  page: Page,
  testInfo: TestInfo,
  label: string,
  beforeScan?: () => Promise<void>
): Promise<void> {
  await navigateToFirstQuestion(page);
  await onQuestion(page, 1);
  await answer(page, 4);
  await next(page, 2);
  await expect(chips(page)).toHaveCount(2);
  await expect(items(page).nth(0).getByTestId('match-score')).toBeVisible();
  await beforeScan?.();
  await awaitAnimationsSettled(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  await assertAxeGates(results, testInfo, `226-question-preview-${label}`);
}

/** The dark scan, on a page whose context was created dark. */
function assertDarkPreviewScan(page: Page, testInfo: TestInfo): Promise<void> {
  return scanWithChips(page, testInfo, 'dark', () => assertDarkThemeApplied(page));
}

test.describe.configure({ mode: 'serial' });

test.describe('226 throwaway: live top results', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('226 throwaway: the project has no settings row');
    seededSettings = settings;
  });

  test.beforeEach(async ({ page }) => {
    page.on('dialog', (dialog) => {
      throw new Error(`a dialog opened: ${dialog.message()}`);
    });
  });

  /** Put back the settings `beforeAll` read. */
  async function restore(): Promise<void> {
    await client.replaceAppSettings(seededSettings);
  }

  test('1. off by default', async ({ page }) => {
    try {
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await expect(strip(page)).toHaveCount(0);
      await answer(page, 4);
      await onQuestion(page, 2);
      await expect(strip(page)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('2. a stored numResults of 0 leaves the preview off', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { resultsPreview: { enabled: true, numResults: 0 } } });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await expect(strip(page)).toHaveCount(0);
      await answer(page, 4);
      await onQuestion(page, 2);
      await expect(strip(page)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('3. latched auto-open, chip contents, no live region, re-rank without remount', async ({ page }, testInfo) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, initiallyOpen: true } }
      });
      await page.addInitScript(() => {
        window.__eventTimings = [];
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as Array<PerformanceEventTiming>) {
            window.__eventTimings!.push({
              name: e.name,
              duration: e.duration,
              processing: e.processingEnd - e.processingStart
            });
          }
        }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');

      await answer(page, 4);
      await onQuestion(page, 1);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await expect(chips(page)).toHaveCount(0);

      await next(page, 2);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(chips(page)).toHaveCount(2);
      await expect(items(page).nth(0)).toContainText(CA1);
      await expect(items(page).nth(0).getByTestId('match-score')).toHaveText('100%');
      await expect(items(page).nth(1)).toContainText(CA2);
      await expect(items(page).nth(1).getByTestId('match-score')).toHaveText('50%');
      await expect(chips(page).nth(0)).toHaveAccessibleName(/^1\. .+, 100% match$/);
      await expect(chips(page).nth(1)).toHaveAccessibleName(/^2\. .+, 50% match$/);
      // reason: an attribute query is the only way to assert the absence of any live region
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(strip(page).locator('[aria-live], [role="status"], [role="alert"]')).toHaveCount(0);

      await markItem(page, CA2, 'ca2');
      await answer(page, 4);
      await next(page, 3);
      const clickAt = Date.now();
      await choices(page).nth(0).click();
      await expect(items(page).nth(0)).toContainText(CA2);
      const rerankMs = Date.now() - clickAt;
      await expect(items(page).nth(0).getByTestId('match-score')).toHaveText('50%');
      await expect(items(page).nth(1).getByTestId('match-score')).toHaveText('33%');
      const nextAt = Date.now();
      await next(page, 4);
      const nextMs = Date.now() - nextAt;
      await expect(items(page).nth(0)).toContainText(CA2);
      expect(await readMark(page, CA2)).toBe('ca2');

      const eventTimings = await page.evaluate(() => window.__eventTimings ?? []);
      const timings = { rerankMs, nextMs, eventTimings };
      console.log(`226 throwaway timings: ${JSON.stringify(timings)}`);
      await testInfo.attach('timings.json', {
        body: JSON.stringify(timings, null, 2),
        contentType: 'application/json'
      });
    } finally {
      await restore();
    }
  });

  test('4. a weight change re-scores and re-ranks without remounting', async ({ page }) => {
    try {
      await client.updateAppSettings({
        matching: { questionWeights: 'half-normal-double' },
        questions: { resultsPreview: { enabled: true } }
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await next(page, 2);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
      await answer(page, 4);
      await expect(items(page).filter({ hasText: CA1 }).getByTestId('match-score')).toHaveText('50%');
      await expect(items(page).filter({ hasText: CA2 }).getByTestId('match-score')).toHaveText('50%');
      await markItem(page, CA1, 'ca1');
      await markItem(page, CA2, 'ca2');

      // eslint-disable-next-line playwright/no-restricted-locators
      await page.getByRole('group', { name: 'Importance' }).getByText('2×', { exact: true }).click();
      await onQuestion(page, 2);
      await expect(items(page).nth(0)).toContainText(CA2);
      await expect(items(page).nth(0).getByTestId('match-score')).toHaveText('50%');
      await expect(items(page).nth(1)).toContainText(CA1);
      await expect(items(page).nth(1).getByTestId('match-score')).toHaveText('33%');
      expect(await readMark(page, CA1)).toBe('ca1');
      expect(await readMark(page, CA2)).toBe('ca2');
    } finally {
      await restore();
    }
  });

  test('5. contents [] shows no score', async ({ page }) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, contents: [] } }
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await next(page, 2);
      await expect(chips(page)).toHaveCount(2);
      await expect(strip(page).getByTestId('match-score')).toHaveCount(0);
      await expect(chips(page).nth(0)).toHaveAccessibleName(/^1\. [^,]+$/);
      await expect(chips(page).nth(1)).toHaveAccessibleName(/^2\. [^,]+$/);
    } finally {
      await restore();
    }
  });

  test('6. closed by default: the placeholder, the lasting choice, clearing the answers', async ({ page }) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, initiallyOpen: false, minAnswers: 2 } }
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await answer(page, 4);
      await next(page, 2);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');

      await toggle(page).click();
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByTestId('voter-questions-preview-placeholder')).toHaveText(
        'Answer 1 more question to preview your results'
      );
      await answer(page, 4);
      await expect(page.getByTestId('voter-questions-preview-placeholder')).toHaveCount(0);
      await expect(chips(page)).toHaveCount(2);

      await toggle(page).click();
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await next(page, 3);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      expect(await storedOpenChoice(page)).toBe(false);

      const navMenu = createNavMenu(page);
      await navMenu.openMobileNav();
      await navMenu.items().filter({ hasText: 'Clear your answers' }).click();
      await expect.poll(() => storedOpenChoice(page)).toBeNull();
    } finally {
      await restore();
    }
  });

  test('7. a candidate chip opens the unrouted drawer without a fetch or a remount', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await next(page, 2);
      await expect(chips(page)).toHaveCount(2);

      const url = page.url();
      await page.getByTestId('voter-questions-heading').evaluate((el) => {
        (el as HTMLElement & { __mark?: string }).__mark = 'heading';
      });
      const requests: Array<string> = [];
      page.on('request', (request) => {
        if (request.url().includes('/rest/v1/')) requests.push(request.url());
      });

      await chips(page).nth(0).click();
      await expect(drawer(page)).toBeVisible();
      await expect(drawer(page)).toContainText(CA1);
      expect(page.url()).toBe(url);

      await page.keyboard.press('Escape');
      await expect(drawer(page)).toBeHidden();
      await expect(chips(page).nth(0)).toBeFocused();
      expect(page.url()).toBe(url);
      expect(requests).toEqual([]);
      expect(
        await page
          .getByTestId('voter-questions-heading')
          .evaluate((el) => (el as HTMLElement & { __mark?: string }).__mark)
      ).toBe('heading');
    } finally {
      await restore();
    }
  });

  test('8. an organization chip opens a drawer with no members tab', async ({ page }) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, entityType: 'organization' } }
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await next(page, 2);
      await expect(chips(page)).toHaveCount(2);
      await expect(items(page).nth(0)).toContainText(OR1);

      await chips(page).nth(0).click();
      await expect(drawer(page)).toBeVisible();
      await expect(drawer(page)).toContainText(OR1);
      await expect(drawer(page).getByRole('tab', { name: 'Basic Info' })).toBeVisible();
      await expect(drawer(page).getByRole('tab', { name: 'Opinions' })).toBeVisible();
      await expect(drawer(page).getByRole('tab', { name: 'Members' })).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('9. view transitions: named on a question change, none for the drawer', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
      const vtLog = await createViewTransitionLog(page);
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      expect(await vtLog.isSupported()).toBe(true);
      await answer(page, 4);
      await vtLog.clear();
      await next(page, 2);
      await expect
        .poll(async () => (await vtLog.read()).some((call) => call.names.includes('results-preview')))
        .toBe(true);
      await expect(chips(page)).toHaveCount(2);
      await awaitAnimationsSettled(page);

      const before = (await vtLog.read()).length;
      await chips(page).nth(0).click();
      await expect(drawer(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toBeHidden();
      await awaitAnimationsSettled(page);
      const calls = await vtLog.read();
      expect(calls).toHaveLength(before);
      expect(calls.filter((call) => call.dialogOpen && call.names.length > 0)).toEqual([]);
    } finally {
      await restore();
    }
  });

  test('10. a re-rank animates the chips, and not under reduced motion', async ({ page, browser }, testInfo) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });

      await recordListAnimations(page);
      await answerTwoAndReachQ3(page);
      await page.evaluate(() => (window.__animateDurations = []));
      await answer(page, 0);
      await expect(items(page).nth(0)).toContainText(CA2);
      const withMotion = await page.evaluate(() => window.__animateDurations ?? []);
      expect(withMotion.some((d) => d > 0)).toBe(true);

      const reduced = await freshPage(browser, testInfo, { reducedMotion: 'reduce' });
      try {
        await recordListAnimations(reduced);
        await answerTwoAndReachQ3(reduced);
        expect(await reduced.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
        await reduced.evaluate(() => (window.__animateDurations = []));
        await answer(reduced, 0);
        await expect(items(reduced).nth(0)).toContainText(CA2);
        const withoutMotion = await reduced.evaluate(() => window.__animateDurations ?? []);
        expect(withoutMotion.filter((d) => d > 0)).toEqual([]);
        const durations = { withMotion, withoutMotion };
        console.log(`226 throwaway animate durations: ${JSON.stringify(durations)}`);
        await testInfo.attach('animate-durations.json', {
          body: JSON.stringify(durations, null, 2),
          contentType: 'application/json'
        });
      } finally {
        await reduced.context().close();
      }
    } finally {
      await restore();
    }
  });

  test('11. axe: no WCAG 2.1 AA violation with the chips shown, light and dark', async ({
    page,
    browser
  }, testInfo) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });

      await scanWithChips(page, testInfo, 'light');
      const dark = await freshPage(browser, testInfo, { colorScheme: 'dark' });
      try {
        await assertDarkPreviewScan(dark, testInfo);
      } finally {
        await dark.context().close();
      }
    } finally {
      await restore();
    }
  });
});

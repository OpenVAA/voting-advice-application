/**
 * @file perm-results-preview.spec.ts — the voter's live top results on the question pages (`questions.resultsPreview`).
 *
 * Runs in the project `perm-org-matching`, on the dataset its setup seeds, beside `perm-org-matching.spec.ts`. Both files write the project's one settings row, so the project runs with one worker.
 *
 * The dataset has four Likert-5 questions and two candidates: `[CA1A]` answers 5, 1, 5, 5 and `[CA2A]` answers 3 everywhere. With the voter at Q1 = 5 they match 100 % and 50 %; with Q2 = 5 as well both match 50 %; with Q3 = 1 as well `[CA2A]` leads with 50 % against 33 %. With Q2 weighted 2× after Q1 = Q2 = 5, `[CA2A]` leads with 50 % against 33 %.
 *
 * What it pins:
 * - The preview is off by default, and a stored `numResults: 0` leaves it off.
 * - Whether it opens by itself is decided when a question appears, so the answer that meets the threshold leaves it closed and the next question shows it open. The chips show rank, name and score, the strip has no live region, and an answer re-ranks the chips without remounting them.
 * - A weight change re-scores and re-ranks the chips without remounting them.
 * - `contents: []` shows no score, neither on a chip nor in its accessible name.
 * - With `initiallyOpen: false` it stays closed also when the threshold is met. Opened below `minimumAnswers` the preview says how many answers are missing and lists the matches as soon as the threshold is met; the voter's closed choice lasts across questions and clearing the answers forgets it.
 * - A candidate chip opens the unrouted drawer: the URL, the heading node and the network stay as they are; Escape closes it and returns focus to the chip.
 * - Back with the drawer open closes it and moves focus to the heading of the question it leads to.
 * - An organization chip's drawer has no Members tab.
 * - A question-to-question navigation runs a view transition naming `results-preview`; opening and closing the drawer runs none.
 * - A re-rank animates the chips, and does not under reduced motion.
 * - axe finds no WCAG 2.1 AA violation on a question page with the chips shown, in light and in dark.
 * - At 320 px neither the open preview nor the drawer of one of its entities scrolls sideways or cuts a text.
 * - By keyboard alone after the first answer: the toggle shows its focus outline and closes and opens the list, the first chip's row shows the chip's outline, and Enter opens the drawer that Escape closes with focus back on the chip.
 *
 * Restore: a test that writes the settings puts back, in `finally`, the whole row `beforeAll` read. `beforeAll` writes nothing, so a worker started after a failure reads the same state. Each test has a fresh browser context, so its storage starts empty.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 *
 * Every test is declared through one test type, so the tests run in the order they are declared, in one worker until a test fails.
 */

import { expect, test } from '@playwright/test';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { createViewTransitionLog } from '../../fixtures/voter/viewTransitionLog.fixture';
import { waitForNavigationFocusReset } from '../../helpers';
import { assertAxeScan, assertDarkThemeApplied, awaitAnimationsSettled } from '../../utils/axeScan';
import { expectFocusOutline, tabTo } from '../../utils/keyboardWalk';
import { attachFullPage } from '../../utils/pageScreenshot';
import { NARROW_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion } from '../../utils/voterNavigation';
import type { Locator, Page } from '@playwright/test';
import type { RawAxeRoute } from '../../utils/axeScan';

const OPEN_KEY = 'voterContext-resultsPreviewOpen';
const Q_NAMES = [/\[QU1\]/, /\[QU2\]/, /\[QU3\]/, /\[QU4\]/];
const CA1 = /\[CA1A\]/;
const CA2 = /\[CA2A\]/;
const OR1 = /\[OR1\]/;
const NO_ADVANCE = { autoAdvance: false };

declare global {
  interface Window {
    __animateDurations?: Array<number>;
  }
}

const strip = (page: Page): Locator => page.getByTestId(testIds.voter.questions.preview);
const toggle = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewToggle);
const items = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewItem);
const chips = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewChip);
const drawer = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewDrawer);
const placeholder = (page: Page): Locator => page.getByTestId(testIds.voter.questions.previewPlaceholder);
const heading = (page: Page): Locator => page.getByTestId(testIds.voter.questions.heading);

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

/** Record the duration of each Web Animation started on an element inside the preview list. */
async function recordListAnimations(page: Page): Promise<void> {
  await page.addInitScript((listTestId) => {
    window.__animateDurations = [];
    const native = Element.prototype.animate;
    Element.prototype.animate = function (
      this: Element,
      keyframes: Array<Keyframe> | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions
    ): Animation {
      const animation = native.call(this, keyframes, options);
      if (this.closest(`[data-testid="${listTestId}"]`)) {
        const fromOptions = typeof options === 'number' ? options : options?.duration;
        const duration =
          typeof fromOptions === 'number' ? fromOptions : Number(animation.effect?.getTiming().duration ?? 0);
        (window.__animateDurations ||= []).push(duration);
      }
      return animation;
    };
  }, testIds.voter.questions.previewList);
}

/** Answer Q1 = 5 and Q2 = 5 through Next and land on Q3. */
async function answerTwoAndReachQ3(page: Page): Promise<void> {
  await navigateToFirstQuestion(page);
  await onQuestion(page, 1);
  await answer(page, 4);
  await next(page, 2);
  await answer(page, 4);
  await next(page, 3);
}

/** Answer Q1 = 5 and Q2 = 5 and land on Q3 with the preview open and both candidates at 50 %. */
async function reachQ3WithChips(page: Page): Promise<void> {
  await answerTwoAndReachQ3(page);
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(chips(page)).toHaveCount(2);
}

/** Answer Q1 = 5 and reach Q2 with the preview open and the scores shown. The opened strip moves the page under the pointer that pressed Next, so the pointer is put back on Next and the scan always reads that button's hover state. */
async function reachQ2WithChips(page: Page): Promise<void> {
  await navigateToFirstQuestion(page);
  await onQuestion(page, 1);
  await answer(page, 4);
  await next(page, 2);
  await expect(chips(page)).toHaveCount(2);
  await expect(items(page).nth(0).getByTestId(testIds.voter.results.matchScore)).toBeVisible();
  await page.getByTestId(testIds.voter.questions.nextButton).hover();
}

const PREVIEW_SCAN: RawAxeRoute = {
  name: 'question-results-preview',
  fixture: 'raw',
  routeId: 'Question',
  contentTestId: testIds.voter.questions.previewChip,
  settle: reachQ2WithChips
};

const DARK_PREVIEW_SCAN: RawAxeRoute = {
  ...PREVIEW_SCAN,
  settle: async (page) => {
    await reachQ2WithChips(page);
    await assertDarkThemeApplied(page);
  }
};

test.describe('perm-org-matching: the live top results on the question pages', () => {
  let client: SupabaseAdminClient;
  let seededSettings: Record<string, unknown>;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('perm-results-preview: the project has no settings row');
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

  test('the preview is off by default', async ({ page }) => {
    await navigateToFirstQuestion(page);
    await onQuestion(page, 1);
    await expect(strip(page)).toHaveCount(0);
    await answer(page, 4);
    await onQuestion(page, 2);
    await expect(strip(page)).toHaveCount(0);
  });

  test('a stored numResults of 0 leaves the preview off', async ({ page }) => {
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

  test('it opens as the next question appears, names each chip, has no live region and re-ranks without a remount', async ({
    page
  }) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, initiallyOpen: true } }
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
      await expect(items(page).nth(0).getByTestId(testIds.voter.results.matchScore)).toHaveText('100%');
      await expect(items(page).nth(1)).toContainText(CA2);
      await expect(items(page).nth(1).getByTestId(testIds.voter.results.matchScore)).toHaveText('50%');
      await expect(chips(page).nth(0)).toHaveAccessibleName(/^1\. .+, 100% match$/);
      await expect(chips(page).nth(1)).toHaveAccessibleName(/^2\. .+, 50% match$/);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators -- an attribute query is the only way to assert the absence of any live region
      await expect(strip(page).locator('[aria-live], [role="status"], [role="alert"]')).toHaveCount(0);

      await markItem(page, CA2, 'ca2');
      await answer(page, 4);
      await next(page, 3);
      await choices(page).nth(0).click();
      await expect(items(page).nth(0)).toContainText(CA2);
      await expect(items(page).nth(0).getByTestId(testIds.voter.results.matchScore)).toHaveText('50%');
      await expect(items(page).nth(1).getByTestId(testIds.voter.results.matchScore)).toHaveText('33%');
      await next(page, 4);
      await expect(items(page).nth(0)).toContainText(CA2);
      expect(await readMark(page, CA2)).toBe('ca2');
    } finally {
      await restore();
    }
  });

  test('a weight change re-scores and re-ranks the chips without remounting them', async ({ page }) => {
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
      await expect(items(page).filter({ hasText: CA1 }).getByTestId(testIds.voter.results.matchScore)).toHaveText(
        '50%'
      );
      await expect(items(page).filter({ hasText: CA2 }).getByTestId(testIds.voter.results.matchScore)).toHaveText(
        '50%'
      );
      await markItem(page, CA1, 'ca1');
      await markItem(page, CA2, 'ca2');

      // eslint-disable-next-line playwright/no-restricted-locators
      await page.getByRole('group', { name: 'Importance' }).getByText('2×', { exact: true }).click();
      await onQuestion(page, 2);
      await expect(items(page).nth(0)).toContainText(CA2);
      await expect(items(page).nth(0).getByTestId(testIds.voter.results.matchScore)).toHaveText('50%');
      await expect(items(page).nth(1)).toContainText(CA1);
      await expect(items(page).nth(1).getByTestId(testIds.voter.results.matchScore)).toHaveText('33%');
      expect(await readMark(page, CA1)).toBe('ca1');
      expect(await readMark(page, CA2)).toBe('ca2');
    } finally {
      await restore();
    }
  });

  test('empty contents show no score', async ({ page }) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, contents: [] } }
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await next(page, 2);
      await expect(chips(page)).toHaveCount(2);
      await expect(strip(page).getByTestId(testIds.voter.results.matchScore)).toHaveCount(0);
      await expect(chips(page).nth(0)).toHaveAccessibleName(/^1\. [^,]+$/);
      await expect(chips(page).nth(1)).toHaveAccessibleName(/^2\. [^,]+$/);
    } finally {
      await restore();
    }
  });

  test('closed by default it counts the missing answers, keeps the choice of the voter and forgets it with the answers', async ({
    page
  }) => {
    try {
      await client.updateAppSettings({
        questions: { ...NO_ADVANCE, resultsPreview: { enabled: true, initiallyOpen: false, minimumAnswers: 2 } }
      });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await answer(page, 4);
      await next(page, 2);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');

      await toggle(page).click();
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(placeholder(page)).toHaveText('Answer 1 more question to preview your results');
      await answer(page, 4);
      await expect(placeholder(page)).toHaveCount(0);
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

      // The threshold is met before Q3 appears and the voter has chosen nothing, so the setting alone keeps the preview closed.
      await answerTwoAndReachQ3(page);
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      expect(await storedOpenChoice(page)).toBeNull();
    } finally {
      await restore();
    }
  });

  test('a candidate chip opens the unrouted drawer without a fetch or a remount', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await next(page, 2);
      await expect(chips(page)).toHaveCount(2);

      const url = page.url();
      await heading(page).evaluate((el) => {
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
      expect(await heading(page).evaluate((el) => (el as HTMLElement & { __mark?: string }).__mark)).toBe('heading');
    } finally {
      await restore();
    }
  });

  test('Back with the drawer open closes it and focuses the heading of the question', async ({ page }) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
      await reachQ2WithChips(page);
      await chips(page).nth(0).click();
      await expect(drawer(page)).toBeVisible();

      await page.goBack();
      await onQuestion(page, 1);
      await expect(drawer(page)).toBeHidden();
      await waitForNavigationFocusReset(page);
      await expect(heading(page).getByRole('heading', { level: 1 })).toBeFocused();
    } finally {
      await restore();
    }
  });

  test('an organization chip opens a drawer with no Members tab', async ({ page }) => {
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

  test('a question change runs a view transition naming the preview, and the drawer runs none', async ({ page }) => {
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

  test('a re-rank animates the chips, and not under reduced motion', async ({ page, browser }, testInfo) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });

      await recordListAnimations(page);
      await reachQ3WithChips(page);
      await page.evaluate(() => (window.__animateDurations = []));
      await answer(page, 0);
      await expect(items(page).nth(0)).toContainText(CA2);
      let withMotion = new Array<number>();
      await expect
        .poll(async () => {
          withMotion = await page.evaluate(() => window.__animateDurations ?? []);
          return withMotion.some((d) => d > 0);
        })
        .toBe(true);

      const { baseURL, viewport } = testInfo.project.use;
      const reducedContext = await browser.newContext({ baseURL, viewport, reducedMotion: 'reduce' });
      const reduced = await reducedContext.newPage();
      try {
        await recordListAnimations(reduced);
        await reachQ3WithChips(reduced);
        expect(await reduced.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
        await reduced.evaluate(() => (window.__animateDurations = []));
        await answer(reduced, 0);
        await expect(items(reduced).nth(0)).toContainText(CA2);
        // A moving item starts with an empty animation, and its real one starts when that has finished: the first wait ends with the empty ones, the second begins a frame later.
        await awaitAnimationsSettled(reduced);
        await awaitAnimationsSettled(reduced);
        const withoutMotion = await reduced.evaluate(() => window.__animateDurations ?? []);
        await testInfo.attach('animate-durations.json', {
          body: JSON.stringify({ withMotion, withoutMotion }, null, 2),
          contentType: 'application/json'
        });
        expect(withoutMotion.filter((d) => d > 0)).toEqual([]);
      } finally {
        await reducedContext.close();
      }
    } finally {
      await restore();
    }
  });

  test('axe accessibility scan — the chips on a question page, light', async ({ page }, testInfo) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
      await assertAxeScan(page, PREVIEW_SCAN, testInfo, PREVIEW_SCAN.name);
    } finally {
      await restore();
    }
  });

  test.describe('in a context created dark', () => {
    test.use({ colorScheme: 'dark' });

    test('axe accessibility scan — the chips on a question page, dark', async ({ page }, testInfo) => {
      try {
        await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
        await assertAxeScan(page, DARK_PREVIEW_SCAN, testInfo, `${DARK_PREVIEW_SCAN.name}-dark`);
      } finally {
        await restore();
      }
    });
  });

  test.describe('on a phone 320 px wide', () => {
    test.use(phoneUse(NARROW_PHONE));

    test('320 px: the open preview and the drawer of one of its entities fit the screen', async ({
      page
    }, testInfo) => {
      const geometry = createPageGeometry(page);
      try {
        await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
        await reachQ2WithChips(page);
        await attachFullPage(page, testInfo, 'preview-320');
        await geometry.expectNoHorizontalOverflow();
        await geometry.expectNothingClipped();
        await geometry.expectContentsWithinViewport(strip(page), 'the preview');
        await geometry.expectWordsUnbroken(
          page.getByTestId(testIds.voter.questions.answerInput),
          'the labels of the choices'
        );

        await chips(page).nth(0).click();
        await expect(drawer(page)).toBeVisible();
        await expect(drawer(page)).toContainText(CA1);
        await attachFullPage(page, testInfo, 'preview-drawer-320');
        await geometry.expectNoHorizontalOverflow();
        await geometry.expectNothingClipped();
        await geometry.expectContentsWithinViewport(drawer(page), "the entity's drawer");
      } finally {
        await restore();
      }
    });
  });

  test('keyboard: the toggle closes and opens the preview, and Enter on a chip opens a drawer that Escape returns from', async ({
    page
  }, testInfo) => {
    try {
      await client.updateAppSettings({ questions: { ...NO_ADVANCE, resultsPreview: { enabled: true } } });
      await navigateToFirstQuestion(page);
      await onQuestion(page, 1);
      await answer(page, 4);
      await tabTo(page, page.getByTestId(testIds.voter.questions.nextButton), 'the Next button');
      await page.keyboard.press('Enter');
      await onQuestion(page, 2);
      await expect(chips(page)).toHaveCount(2);
      await waitForNavigationFocusReset(page);

      // Focus is on the question's heading, and the preview stands above it.
      await tabTo(page, toggle(page), 'the toggle', { backwards: true });
      await expectFocusOutline(toggle(page), 'the toggle');
      await attachFullPage(page, testInfo, 'keyboard-preview-toggle');
      await page.keyboard.press('Enter');
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
      await expect(chips(page)).toHaveCount(0);
      await expect(toggle(page)).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(chips(page)).toHaveCount(2);

      await page.keyboard.press('Tab');
      await expect(chips(page).nth(0)).toBeFocused();
      await expectFocusOutline(items(page).nth(0), "the first chip's row");
      await attachFullPage(page, testInfo, 'keyboard-preview-chip');
      await page.keyboard.press('Enter');
      await expect(drawer(page)).toBeVisible();
      await expect(drawer(page)).toContainText(CA1);
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toBeHidden();
      await expect(chips(page).nth(0)).toBeFocused();
      await expectFocusOutline(items(page).nth(0), "the first chip's row after its drawer has closed");
    } finally {
      await restore();
    }
  });
});

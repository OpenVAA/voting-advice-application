/**
 * perm-question-video — question-media video toggles.
 *
 * Every test is served real media: a file-level `beforeEach` installs `serveVideoMedia` (video.fixture.ts), which answers the seed's `/e2e-placeholder/**` URLs from the generated files in `tests/tests/fixtures/media`.
 *
 * Slices:
 *
 *  1. VOTER visibility matrix (unauthenticated). The seed attaches `customData.video` (`VideoContent`) to the QUESTIONS q1/q3/q5 ONLY — NEVER on the category intros. The voter walks all 3 opinion categories and asserts the per-surface placement:
 *       q-cat 1 intro → no video; q1 → video; q2 → no video; q3 → video
 *       q-cat 2 intro → no video; q4 → no video
 *       q-cat 3 intro → no video; q5 → video
 *     The question video is rendered by the standalone `Video` component (NOT the hero <figure>); its root carries `class:hidden={!hasContent}`, so the reader asserts VISIBILITY-not-churn (toBeVisible/toBeHidden, never attach/detach — see `expectVideo` in video.fixture.ts).
 *     A second voter test walks to q1 and asserts that its main video loads the metadata of the served 320x180 clip, which proves the media is decoded and not only requested.
 *
 *  2. MOBILE viewport smoke: the q1 question video renders at a phone viewport.
 *
 *  3. CANDIDATE hideVideo slice (authenticated via the storage state minted in setup). With `contestantApp.questions.hideVideo=false` (template default) the q1 question video shows in the candidate editor; re-seeding `hideVideo=true` (perm-singleton re-seed via updateAppSettings) suppresses it for the contestant app — while voters still see it (the voter slice runs under the default hideVideo=false posture).
 *
 *  4. CLICK start mode (unauthenticated). With the project's `video.startMode` set to `'click'`, q1 shows its poster and the play button, and pressing it plays the video with sound. The setting is restored to `'autoplay'` afterwards.
 *
 *  5. WAITING LOOP (unauthenticated). The q3 loop's own pause toggle works by keyboard and its choice outlasts a reload. The loop gives way to the poster and the play button under reduced motion, under data saving and when a phone refuses its `play()`, and the project's `video.waitingLoop: false` removes it, so q3 starts like a video without one.
 *
 * ## Navigation note (reactive churn).
 * The questions-intro start and the category-intro start <a> re-render reactively from `voterCtx.selectedQuestionBlocks` (a post-hydration `$state`), so a plain `.click()` detaches mid-click. The category-intro <a> is followed via `dispatchEvent('click')` (churn-robust client-side nav — NOT page.goto, which is a cold/direct entry racing the dataRoot #version-bridge repopulation). The in-question `question-next` button is stable once the question paints.
 *
 * Rigidity contract: every assertion is HARD (no expect.soft, no try/catch, no .catch fallback); locators are testid-anchored via `testIds`.
 */

import { expect, test } from '@playwright/test';
import path from 'path';
import { createContestantQuestionsOverviewPage } from '../../fixtures/contestant/contestantQuestionsOverviewPage.fixture';
import { createVideoReader, serveVideoMedia } from '../../fixtures/shared/video.fixture';
import { walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { messageOf } from '../../utils/messages';
import { COMMON_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { TESTS_DIR } from '../../utils/testsDir';
import type { Locator, Page, TestInfo } from '@playwright/test';

/** The path the browser posts client error reports to. */
const CLIENT_ERROR_PATH = '/api/client-error';

const STORAGE_STATE_PATH = path.join(TESTS_DIR, '../playwright/.auth/perm-question-video.json');

test.beforeEach(async ({ page }) => {
  await serveVideoMedia(page);
});

test.describe('perm-question-video (voter visibility matrix — unauthenticated)', () => {
  test('video on q1/q3/q5 only; none on q2/q4 or any category intro', async ({ page }) => {
    const video = createVideoReader(page);
    const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
    const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();
    const nextButton = page.getByTestId(testIds.voter.questions.nextButton);

    // walkUntilQuestionsIntro is bypass-tolerant: with questionsIntro.show=false (MINIMAL_BASE_APP_SETTINGS) the intro auto-redirects to the first category intro (categoryIntros.show=true here).
    await walkUntilQuestionsIntro(page);

    // --- q-cat 1 intro: no question video (seeded on questions only). ---
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await video.expectVideo(false);

    // Advance to q1 via churn-robust client-side nav (preserves the warm voter context so customData.video is present when the +layout loads it).
    await categoryStart.dispatchEvent('click');
    await expect(page).toHaveURL(/\/questions\/[^/]+(\?|$)/, { timeout: 15_000 });

    // --- q1: video present. ---
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(true);

    // --- q2: no video. ---
    await nextButton.click();
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(false);

    // --- q3: video present. ---
    await nextButton.click();
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(true);

    // --- q-cat 2 intro: no video. Advancing past the last question of cat 1 surfaces the next category intro start link. ---
    await nextButton.click();
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await video.expectVideo(false);

    // --- q4: no video. ---
    await categoryStart.dispatchEvent('click');
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(false);

    // --- q-cat 3 intro: no video. ---
    await nextButton.click();
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await video.expectVideo(false);

    // --- q5: video present. ---
    await categoryStart.dispatchEvent('click');
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(true);
  });

  test('q1 main video loads its metadata from the served media', async ({ page }) => {
    const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
    const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();
    // reason: the main <video> has no role and no testid of its own; a tag sub-locator scoped to the testid'd Video root is locale-stable, and the main element comes first.
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    const mainVideo = page.getByTestId(testIds.shared.video).locator('video').first();

    await walkUntilQuestionsIntro(page);
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await categoryStart.dispatchEvent('click');
    await expect(page).toHaveURL(/\/questions\/[^/]+(\?|$)/, { timeout: 15_000 });
    await expect(answerOption).toBeVisible({ timeout: 15_000 });

    // q1 is served the 320x180 clip, so its dimensions prove the media was decoded rather than only requested.
    await expect
      .poll(
        () =>
          mainVideo.evaluate(
            (element: HTMLVideoElement) =>
              element.readyState >= 1 && element.videoWidth === 320 && element.videoHeight === 180
          ),
        { timeout: 15_000 }
      )
      .toBe(true);
  });
});

/** The `DOMException` names the play stub rejects with. */
type PlayRejection = 'NotAllowedError' | 'NotSupportedError';

/** The window fields the play stub keeps. */
interface PlayStubWindow {
  __allowPlay: boolean;
  __playAttempts: Array<{ allowed: boolean }>;
}

/** The first-category questions a voter walk can stop at, by the number of `question-next` presses after q1. */
const QUESTION_STEPS = { q1: 0, q3: 2 } as const;

/**
 * Replace `HTMLMediaElement.prototype.play` in every document of the page with a stub that rejects with `rejection`.
 *
 * A `NotAllowedError` stub rejects until the voter presses the player's play button, which it detects by a capture-phase `pointerdown` or `keydown` inside `[data-testid="video-play-button"]`, and then calls the original `play`. A `NotSupportedError` stub always rejects. Each call is recorded in `window.__playAttempts` with whether it was allowed. The gate is an explicit flag, not the browser's user activation: the walk to a question leaves activation set when the player's first `play()` runs.
 */
async function installPlayStub(page: Page, rejection: PlayRejection): Promise<void> {
  await page.addInitScript((name: PlayRejection) => {
    const stubWindow = window as unknown as Window & PlayStubWindow;
    stubWindow.__allowPlay = false;
    stubWindow.__playAttempts = [];
    const allowOnPress = (event: Event): void => {
      if (event.target instanceof Element && event.target.closest('[data-testid="video-play-button"]')) {
        stubWindow.__allowPlay = true;
      }
    };
    document.addEventListener('pointerdown', allowOnPress, true);
    document.addEventListener('keydown', allowOnPress, true);
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement): Promise<void> {
      const allowed = stubWindow.__allowPlay && name !== 'NotSupportedError';
      stubWindow.__playAttempts.push({ allowed: stubWindow.__allowPlay });
      return allowed ? originalPlay.call(this) : Promise.reject(new DOMException('stubbed', name));
    };
  }, rejection);
}

/** Whether the page's first `play()` call happened and the stub rejected it. */
async function firstPlayWasRejected(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const attempts = (window as unknown as Window & PlayStubWindow).__playAttempts;
    return attempts.length >= 1 && attempts[0].allowed === false;
  });
}

/**
 * Collect the bodies of the client error reports the page posts from now on.
 *
 * @returns The live list of parsed report bodies.
 */
function collectClientErrorReports(page: Page): Array<{ kind?: string; error?: { type?: string } }> {
  const reports: Array<{ kind?: string; error?: { type?: string } }> = [];
  page.on('request', (request) => {
    if (request.method() !== 'POST' || new URL(request.url()).pathname !== CLIENT_ERROR_PATH) return;
    reports.push(JSON.parse(request.postData() ?? '{}'));
  });
  return reports;
}

/** Options of {@link walkToQuestion}. */
interface WalkOptions {
  /** Wait for the data consent popup to close before leaving the category intro, as a phone shows it as a full-width modal. */
  awaitConsentClosed?: boolean;
}

/**
 * Walk the voter from the home page to a first-category question with a video and wait for it to paint.
 */
async function walkToQuestion(
  page: Page,
  label: keyof typeof QUESTION_STEPS,
  { awaitConsentClosed = false }: WalkOptions = {}
): Promise<void> {
  const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
  const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();
  const nextButton = page.getByTestId(testIds.voter.questions.nextButton);
  await walkUntilQuestionsIntro(page);
  // The click below is dispatched, which bypasses actionability, so a modal still open would swallow it.
  if (awaitConsentClosed) await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15_000 });
  await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
  await categoryStart.dispatchEvent('click');
  await expect(page).toHaveURL(/\/questions\/[^/]+(\?|$)/, { timeout: 15_000 });
  await expect(answerOption).toBeVisible({ timeout: 15_000 });
  for (let step = 0; step < QUESTION_STEPS[label]; step++) {
    await nextButton.click();
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
  }
}

/** The main `<video>` of the player: the element that is not the waiting loop. */
function mainVideoOf(page: Page): Locator {
  // reason: the main <video> has no role and no testid of its own; a tag sub-locator scoped to the testid'd Video root is locale-stable, and excluding the loop's testid leaves the main element.
  // eslint-disable-next-line playwright/no-restricted-locators
  return page.getByTestId(testIds.shared.video).locator(`video:not([data-testid="${testIds.shared.videoLoop}"])`);
}

/** Whether a media element plays with sound. */
async function playsWithSound(media: Locator): Promise<boolean> {
  return media.evaluate((element: HTMLMediaElement) => !element.paused && !element.muted);
}

/** Whether a media element is paused. */
async function isPaused(media: Locator): Promise<boolean> {
  return media.evaluate((element: HTMLMediaElement) => element.paused);
}

/**
 * Move keyboard focus to a control in the player once the player is open and the page's own post-navigation focus reset has run.
 *
 * Until a question's video has loaded, the layout keeps the player's container collapsed and `inert`, where `focus()` does nothing, while the clipped controls still count as visible; `toBeInViewport` sees the clipping. After a navigation the root layout also moves focus to the page's `[data-focus-on-nav]` element or its first `<h1>` in a `requestAnimationFrame` callback, which can land after a test's own `focus()`. Waiting for both makes the key press reach `target`.
 */
async function focusAfterNavigationFocus(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeInViewport({ timeout: 15_000 });
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document.activeElement?.hasAttribute('data-focus-on-nav') === true ||
            document.activeElement?.tagName === 'H1'
        ),
      { timeout: 15_000 }
    )
    .toBe(true);
  await target.focus();
  await expect(target).toBeFocused();
}

/** Attach a PNG of the player root, for the UI review of the player's states, once the layout has opened the player: until then its clipped root still counts as visible. */
async function attachPlayer(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const player = page.getByTestId(testIds.shared.video);
  await expect(player).toBeInViewport({ timeout: 15_000 });
  await testInfo.attach(name, {
    body: await player.screenshot(),
    contentType: 'image/png'
  });
}

/** Make every document of the page report that the browser asks to save data. */
async function emulateSaveData(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
  });
}

/** Whether the page reports that the browser asks to save data, read inside the page. */
async function savesData(page: Page): Promise<boolean> {
  return page.evaluate(
    () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  );
}

/** Whether the page's `matchMedia` reports a preference for reduced motion, read inside the page. */
async function prefersReducedMotionInPage(page: Page): Promise<boolean> {
  return page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// Each test walks its own fresh page and installs its own stubs, so the tests share no state and a failure in one does not skip the others.
test.describe('perm-question-video (playback — unauthenticated)', () => {
  test('play() blocked by the autoplay policy: the poster shows a labelled play button and nothing is reported', async ({
    page
  }, testInfo) => {
    const video = createVideoReader(page);
    const reports = collectClientErrorReports(page);
    await installPlayStub(page, 'NotAllowedError');

    await walkToQuestion(page, 'q1');

    await expect(video.playButton).toBeVisible({ timeout: 15_000 });
    await expect(video.playButton).toHaveAccessibleName(/\S/);
    await expect.poll(() => firstPlayWasRejected(page), { timeout: 15_000 }).toBe(true);

    await video.playButton.click();
    await expect.poll(() => playsWithSound(mainVideoOf(page)), { timeout: 5_000 }).toBe(true);
    expect(reports).toHaveLength(0);

    await testInfo.attach('poster-pressed', {
      body: await page.getByTestId(testIds.shared.video).screenshot(),
      contentType: 'image/png'
    });
  });

  test('a non-policy play() rejection shows the play button and is reported', async ({ page }, testInfo) => {
    const video = createVideoReader(page);
    const reports = collectClientErrorReports(page);
    await installPlayStub(page, 'NotSupportedError');

    await walkToQuestion(page, 'q1');

    await expect.poll(() => firstPlayWasRejected(page), { timeout: 15_000 }).toBe(true);
    await expect(video.playButton).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() => reports.filter((r) => r.kind === 'rejection' && r.error?.type === 'NotSupportedError').length, {
        timeout: 15_000
      })
      .toBe(1);

    await testInfo.attach('poster-rejected', {
      body: await page.getByTestId(testIds.shared.video).screenshot(),
      contentType: 'image/png'
    });
  });

  test('q3 waiting loop plays muted and hidden from assistive tech; pressing play starts the main video from 0 with sound and removes the loop', async ({
    page
  }, testInfo) => {
    const video = createVideoReader(page);
    const mainVideo = mainVideoOf(page);

    await walkToQuestion(page, 'q3');

    await expect(video.loop).toBeVisible({ timeout: 15_000 });
    await expect(video.loop).toHaveAttribute('aria-hidden', 'true');
    await expect
      .poll(
        () => video.loop.evaluate((element: HTMLVideoElement) => element.muted && element.loop && !element.paused),
        {
          timeout: 15_000
        }
      )
      .toBe(true);
    await expect.poll(() => mainVideo.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
    await expect(video.playButton).toBeVisible();
    await testInfo.attach('loop', {
      body: await page.getByTestId(testIds.shared.video).screenshot(),
      contentType: 'image/png'
    });

    await video.playButton.click();

    await expect
      .poll(
        () =>
          mainVideo.evaluate(
            (element: HTMLVideoElement) => !element.paused && !element.muted && element.currentTime < 1.5
          ),
        {
          timeout: 5_000
        }
      )
      .toBe(true);
    await expect(video.loop).toHaveCount(0);

    await testInfo.attach('loop-pressed', {
      body: await page.getByTestId(testIds.shared.video).screenshot(),
      contentType: 'image/png'
    });
  });
});

// The project's `video.startMode` is switched to `'click'` for this describe only and restored afterwards; the spec's tests run one at a time, so no other test sees the setting.
test.describe('perm-question-video (click start mode — unauthenticated)', () => {
  test.describe.configure({ mode: 'serial' });

  let client: SupabaseAdminClient;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    await client.updateAppSettings({ video: { startMode: 'click' } });
  });

  test.afterAll(async () => {
    await client.updateAppSettings({ video: { startMode: 'autoplay' } });
  });

  test('startMode click: the poster and a play button show, and pressing play starts the video with sound', async ({
    page
  }, testInfo) => {
    const video = createVideoReader(page);
    const mainVideo = mainVideoOf(page);

    await walkToQuestion(page, 'q1');

    await expect(video.playButton).toBeVisible({ timeout: 15_000 });
    await expect(video.playButton).toHaveAccessibleName(/\S/);
    await expect
      .poll(() => mainVideo.evaluate((element: HTMLVideoElement) => element.paused && element.currentTime === 0))
      .toBe(true);
    // The poster state is what the UI review looks at, so it is captured before the press.
    await testInfo.attach('click-mode-poster', {
      body: await page.getByTestId(testIds.shared.video).screenshot(),
      contentType: 'image/png'
    });

    await video.playButton.click();
    await expect.poll(() => playsWithSound(mainVideo), { timeout: 5_000 }).toBe(true);
  });
});

// Each test walks its own fresh page, so the tests share no state and a failure in one does not skip the others.
test.describe('perm-question-video (waiting loop — unauthenticated)', () => {
  test("the waiting loop's pause toggle works by keyboard and stays paused after a reload", async ({
    page
  }, testInfo) => {
    const video = createVideoReader(page);
    const pauseLoop = messageOf('components', 'video.pauseLoop');
    const resumeLoop = messageOf('components', 'video.resumeLoop');

    await walkToQuestion(page, 'q3');

    await expect(video.loopToggle).toBeVisible({ timeout: 15_000 });
    await expect(video.loopToggle).toHaveAccessibleName(pauseLoop);
    await expect.poll(() => isPaused(video.loop), { timeout: 15_000 }).toBe(false);

    await focusAfterNavigationFocus(page, video.loopToggle);
    await page.keyboard.press('Enter');
    await expect.poll(() => isPaused(video.loop)).toBe(true);
    await expect(video.loopToggle).toHaveAccessibleName(resumeLoop);

    await page.reload();
    await expect(video.video).toBeVisible({ timeout: 15_000 });
    await expect(video.loop).toBeVisible({ timeout: 15_000 });
    await expect(video.loopToggle).toHaveAccessibleName(resumeLoop);
    await expect.poll(() => isPaused(video.loop)).toBe(true);
    await attachPlayer(page, testInfo, 'loop-paused');

    await focusAfterNavigationFocus(page, video.loopToggle);
    await page.keyboard.press('Space');
    await expect.poll(() => isPaused(video.loop), { timeout: 15_000 }).toBe(false);
    await expect(video.loopToggle).toHaveAccessibleName(pauseLoop);
  });

  test('reduced motion: the poster and play button show instead of the waiting loop', async ({ page }, testInfo) => {
    const video = createVideoReader(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await walkToQuestion(page, 'q3');

    expect(await prefersReducedMotionInPage(page)).toBe(true);
    await expect(video.playButton).toBeVisible({ timeout: 15_000 });
    await expect(video.loop).toHaveCount(0);
    await expect(video.loopToggle).toHaveCount(0);
    await attachPlayer(page, testInfo, 'reduced-motion-poster');
  });

  test('data saving: the poster and play button show instead of the waiting loop', async ({ page }, testInfo) => {
    const video = createVideoReader(page);
    await emulateSaveData(page);

    await walkToQuestion(page, 'q3');

    expect(await savesData(page)).toBe(true);
    await expect(video.playButton).toBeVisible({ timeout: 15_000 });
    await expect(video.loop).toHaveCount(0);
    await expect(video.loopToggle).toHaveCount(0);
    await expect(mainVideoOf(page)).toHaveAttribute('preload', 'none');
    await attachPlayer(page, testInfo, 'save-data-poster');
  });
});

// The project's `video.waitingLoop` is switched off for this describe only and restored afterwards; the spec's tests run one at a time, so no other test sees the setting.
test.describe('perm-question-video (waiting loop off — unauthenticated)', () => {
  test.describe.configure({ mode: 'serial' });

  let client: SupabaseAdminClient;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    await client.updateAppSettings({ video: { waitingLoop: false } });
  });

  test.afterAll(async () => {
    await client.updateAppSettings({ video: { waitingLoop: true } });
  });

  test('waitingLoop off: q3 has no loop and starts like a video without one', async ({ page }, testInfo) => {
    const video = createVideoReader(page);
    const mainVideo = mainVideoOf(page);

    await walkToQuestion(page, 'q3');

    await expect(video.video).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() => mainVideo.evaluate((element: HTMLVideoElement) => !element.paused && element.muted), {
        timeout: 15_000
      })
      .toBe(true);
    await expect(video.loop).toHaveCount(0);
    await expect(video.playButton).toHaveCount(0);
    await attachPlayer(page, testInfo, 'waiting-loop-off');
  });
});

// A phone-sized, touch-capable viewport, scoped to its own describe so the emulation does not reach the desktop slices.
test.describe('perm-question-video (waiting loop on a phone — unauthenticated)', () => {
  test.use(phoneUse(COMMON_PHONE));

  test('phone: a rejected waiting loop falls back to the poster and play button', async ({ page }, testInfo) => {
    const video = createVideoReader(page);
    const mainVideo = mainVideoOf(page);
    await installPlayStub(page, 'NotAllowedError');

    await walkToQuestion(page, 'q3', { awaitConsentClosed: true });

    // The first autoplay attempt on the page is the loop's.
    await expect.poll(() => firstPlayWasRejected(page), { timeout: 15_000 }).toBe(true);
    await expect(video.playButton).toBeVisible({ timeout: 15_000 });
    await expect(video.loop).toHaveCount(0);
    await attachPlayer(page, testInfo, 'phone-loop-rejected');

    await video.playButton.click();
    await expect.poll(() => playsWithSound(mainVideo), { timeout: 5_000 }).toBe(true);
  });
});

// video renders on mobile.
//
// A SCOPED mobile-viewport sub-test — `test.use` is INSIDE its own describe so the 390×844 isMobile/hasTouch descriptor NEVER leaks to the sibling unauthenticated/authenticated slices above (a file-scope test.use would flip the whole spec to mobile). Asserts the per-question Video media still renders on the q1 question at the mobile viewport, reusing the voter visibility assertion adapted to mobile.
test.describe('mobile viewport smoke', () => {
  test.describe.configure({ mode: 'serial' });
  test.use(phoneUse(COMMON_PHONE));

  test('q1 question video renders on mobile', async ({ page }) => {
    const video = createVideoReader(page);
    const consentDialog = page.getByRole('dialog');
    const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
    const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();

    // walkUntilQuestionsIntro is bypass-tolerant; with questionsIntro.show=false it auto-redirects to the first category intro (categoryIntros.show=true).
    // The shared walk installs the DataConsentPopup auto-grant handler, so the mobile-only full-width consent modal is dismissed during the walk.
    await walkUntilQuestionsIntro(page);

    // The walk's consent handler has granted + closed the popup; assert it is gone BEFORE the churn-robust dispatchEvent nav (dispatchEvent bypasses actionability, so a lingering modal scrim would silently swallow the nav).
    await expect(consentDialog).toBeHidden({ timeout: 15_000 });

    // Advance from the q-cat 1 intro to q1 via churn-robust client-side nav.
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await categoryStart.dispatchEvent('click');
    await expect(page).toHaveURL(/\/questions\/[^/]+(\?|$)/, { timeout: 15_000 });

    // q1 carries customData.video — the Video element renders at mobile.
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(true);
  });
});

test.describe('perm-question-video (candidate hideVideo slice — authenticated)', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: STORAGE_STATE_PATH });

  let client: SupabaseAdminClient;

  test.afterAll(async () => {
    // Restore the default posture so the perm-singleton is not left mutated for any downstream consumer of this seed.
    if (client) {
      await client.updateAppSettings({
        contestantApp: { questions: { hideVideo: false } }
      });
    }
  });

  test('hideVideo=false: candidate editor shows q1 video, hides q2 video', async ({ page }) => {
    const questionsOverview = createContestantQuestionsOverviewPage(page);
    const video = createVideoReader(page);

    // q1 carries customData.video — the candidate editor shows it (hideVideo=false).
    await questionsOverview.goToPage();
    await questionsOverview.goToQuestion(/\[QU1-VIDEO\]/);
    await expect(page.getByTestId(testIds.contestant.questions.answerInput)).toBeVisible();
    await video.expectVideo(true);

    // q2 carries no video — the Video element is hidden (no content).
    await questionsOverview.goToPage();
    await questionsOverview.goToQuestion(/\[QU2-NOVIDEO\]/);
    await expect(page.getByTestId(testIds.contestant.questions.answerInput)).toBeVisible();
    await video.expectVideo(false);
  });

  test('hideVideo=true (re-seeded): q1 video suppressed for the contestant app', async ({ page }) => {
    // Perm-singleton re-seed: flip contestantApp.questions.hideVideo to true.
    client = new SupabaseAdminClient();
    await client.updateAppSettings({
      contestantApp: { questions: { hideVideo: true } }
    });

    const questionsOverview = createContestantQuestionsOverviewPage(page);
    const video = createVideoReader(page);

    // q1 still carries customData.video, but hideVideo=true suppresses the Video surface in the candidate editor. Voters still see it (the voter slice runs under the default hideVideo=false posture).
    await questionsOverview.goToPage();
    await questionsOverview.goToQuestion(/\[QU1-VIDEO\]/);
    await expect(page.getByTestId(testIds.contestant.questions.answerInput)).toBeVisible();
    await video.expectVideo(false);
  });
});

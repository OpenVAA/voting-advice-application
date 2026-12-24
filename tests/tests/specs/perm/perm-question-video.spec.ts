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
 *     The question video is rendered by the standalone `Video` component (NOT the hero <figure>), which stays attached across questions. The Layout hides the player by collapsing its `@container` wrapper and making it `inert`; the root's own `hidden` class applies only before the first load. So the reader asserts VISIBILITY-not-churn (the root in the viewport, or the wrapper collapsed and inert; never attach/detach — see `expectVideo` in video.fixture.ts). The walk ends by stepping back from q5, whose fitted player keeps its height inside the collapsed wrapper.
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
 *     LOAD ERROR (unauthenticated, phone). When the main video's `play()` never settles, the error panel shows and its close button takes a real press, above the tap zones of the controls.
 *
 *  6. SIZING (unauthenticated, desktop and phone). A box with a configured ratio keeps it when the metadata loads, also when the video's own ratio differs and is letterboxed inside it; q5, which has no configured ratio, fills the layout's container, covers it at the centre and keeps its size on load.
 *
 *  7. CAPTIONS (unauthenticated). q1 stores an English VTT and a Finnish SRT file. The player draws the captions itself, in the file's language: Finnish under `/fi/`, the default locale's English under `/sv/`, which has no file. A hostile cue is shown as text, the native track stays `hidden`, and the transcript is built from the same cues.
 *
 *  8. CAPTION SETTINGS (unauthenticated). The settings button in the controls opens the settings dialog by keyboard and returns focus on Escape; a chosen caption size, colour and background apply to the drawn cue at once, the colour and the playback speed outlast a reload and reach the next video but never the waiting loop, and under `prefers-contrast: more` the background is solid. At 2× an eight-second clip with one cue per second shows, at four paused points, the cue for the video's current time. axe finds nothing with the captions showing and with the dialog open, in light and in dark, the text contrast of the dialog included. On a phone with captions at 200% every control is drawn above the caption layer.
 *
 *  9. FULLSCREEN (unauthenticated). The fullscreen button puts the player box itself in fullscreen, where the app's captions stay drawn, and leaves it again. On an iPhone, emulated by an init script that removes the element Fullscreen API and stubs `webkitEnterFullscreen`, the native track is `showing` when native fullscreen starts and the app's caption layer hides; both return when it ends.
 *
 * 10. KEYBOARD AND TOUCH WALK (unauthenticated). The seek slider moves a paused video by its keys and speaks its value; Tab reaches every control and the slider in visual order; on a touch phone the settings, a settings option and the three tap zones respond to taps through the caption layer; at 320 CSS px every control is on screen with no horizontal scrolling.
 *
 * 11. PLAYER STATES (unauthenticated). axe finds nothing, in light and in dark, with the waiting loop showing, with the poster and the play button, with the transcript open and with the load-error panel up.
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
import { waitForNavigationFocusReset } from '../../helpers';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { messageOf } from '../../utils/messages';
import { attachFullPage } from '../../utils/pageScreenshot';
import { COMMON_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { TESTS_DIR } from '../../utils/testsDir';
import { walkVoterStages } from '../../utils/voterNavigation';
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
    await waitForNavigationFocusReset(page);

    // --- q2: no video. ---
    await pressNext(page);
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(false);

    // --- q3: video present. ---
    await pressNext(page);
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(true);

    // --- q-cat 2 intro: no video. Advancing past the last question of cat 1 surfaces the next category intro start link. ---
    await pressNext(page);
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await video.expectVideo(false);

    // --- q4: no video. ---
    await categoryStart.dispatchEvent('click');
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(false);

    // --- q-cat 3 intro: no video. ---
    await pressNext(page);
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    await video.expectVideo(false);

    // --- q5: video present. ---
    await categoryStart.dispatchEvent('click');
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
    await video.expectVideo(true);

    // --- Back from q5: the player that showed q5's fitted video is hidden again. ---
    const q5Url = page.url();
    await page.getByTestId(testIds.voter.questions.previousButton).click();
    await expect(page).not.toHaveURL(q5Url, { timeout: 15_000 });
    await video.expectVideo(false);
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

/** The tag the seed puts at the start of each walk target's text. */
const QUESTION_TAGS: Record<keyof typeof QUESTION_STEPS, string> = { q1: '[QU1-VIDEO]', q3: '[QU3-VIDEO]' };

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

/** Replace `HTMLMediaElement.prototype.play` in every document of the page with one whose promise never settles, so that a video asked to play never starts. */
async function stallPlayback(page: Page): Promise<void> {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => new Promise<void>(() => undefined);
  });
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
  /** The locale the walk starts in and stays in. Default `en`. */
  locale?: 'en' | 'fi' | 'sv';
}

/**
 * Open the home page in `locale` and walk to the questions, granting the data consent prompt in that locale whenever it shows.
 */
async function walkUntilQuestionsIntroIn(page: Page, locale: 'fi' | 'sv'): Promise<void> {
  const consentGrant = page
    .getByRole('dialog')
    .getByRole('button', { name: messageOf('privacy', 'dataConsentLabel.granted', locale), exact: true });
  await page.addLocatorHandler(consentGrant, async () => {
    await consentGrant.click();
  });
  await page.goto(`/${locale}${buildRoute({ route: 'Home', locale })}`);
  await walkVoterStages(page, ['questions-intro', 'category-intro', 'question']);
}

/**
 * Walk the voter from the home page to a first-category question with a video and wait for it to paint.
 */
async function walkToQuestion(
  page: Page,
  label: keyof typeof QUESTION_STEPS,
  { awaitConsentClosed = false, locale = 'en' }: WalkOptions = {}
): Promise<void> {
  const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
  const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();
  if (locale === 'en') await walkUntilQuestionsIntro(page);
  else await walkUntilQuestionsIntroIn(page, locale);
  // The click below is dispatched, which bypasses actionability, so a modal still open would swallow it.
  if (awaitConsentClosed) await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15_000 });
  await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
  await categoryStart.dispatchEvent('click');
  await expect(page).toHaveURL(/\/questions\/[^/]+(\?|$)/, { timeout: 15_000 });
  await expect(answerOption).toBeVisible({ timeout: 15_000 });
  // The server renders the question with its Next button, which does nothing until the page has hydrated: the start link may have loaded it as a new document.
  await waitForNavigationFocusReset(page);
  for (let step = 0; step < QUESTION_STEPS[label]; step++) {
    await pressNext(page);
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
  }
  await expect(page.getByTestId(testIds.voter.questions.heading)).toContainText(QUESTION_TAGS[label]);
}

/**
 * Press `question-next` and wait until the page shows where it leads.
 *
 * The outgoing question's options stay mounted until the navigation commits, and the URL changes before the page is redrawn, so neither a visible answer option nor a new URL shows that the page has moved. A press made before then acts on the question being left. The document title is drawn from the question or category the page shows, so a new title does.
 */
async function pressNext(page: Page): Promise<void> {
  const urlBefore = page.url();
  const titleBefore = await page.title();
  await page.getByTestId(testIds.voter.questions.nextButton).click();
  await expect(page).not.toHaveURL(urlBefore, { timeout: 15_000 });
  await expect(page).not.toHaveTitle(titleBefore, { timeout: 15_000 });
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

/** Wait until the play button is enabled and its fade from the disabled half opacity has finished, so a screenshot shows its resting look. */
async function expectPlayButtonAtRest(playButton: Locator): Promise<void> {
  await expect(playButton).toBeEnabled({ timeout: 15_000 });
  await expect(playButton).toHaveCSS('opacity', '1');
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
    await expectPlayButtonAtRest(video.playButton);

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
    await expectPlayButtonAtRest(video.playButton);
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
    await expectPlayButtonAtRest(video.playButton);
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
    await expectPlayButtonAtRest(video.playButton);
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
    await expectPlayButtonAtRest(video.playButton);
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
    await expectPlayButtonAtRest(video.playButton);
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
    await expectPlayButtonAtRest(video.playButton);
    await attachPlayer(page, testInfo, 'phone-loop-rejected');

    await video.playButton.click();
    await expect.poll(() => playsWithSound(mainVideo), { timeout: 5_000 }).toBe(true);
  });
});

test.describe('perm-question-video (load error on a phone — unauthenticated)', () => {
  test.use(phoneUse(COMMON_PHONE));

  test('phone: the panel of a video that never starts can be closed by a press', async ({ page }) => {
    const panel = page.getByTestId(testIds.shared.videoError);
    await stallPlayback(page);

    await walkToQuestion(page, 'q1', { awaitConsentClosed: true });

    await expect(panel).toContainText(messageOf('components', 'video.error'), { timeout: 15_000 });
    // A real click fails while another element, such as a tap zone of the controls, lies over the button.
    await panel.getByRole('button', { name: messageOf('common', 'close'), exact: true }).click();
    await expect(panel).toBeHidden();
  });
});

/** A rectangle's size, in CSS pixels. */
interface BoxSize {
  width: number;
  height: number;
}

/**
 * Walk the voter from the home page to q5, the third category's question, whose video has no configured ratio, and wait for it to paint.
 */
async function walkToFittedQuestion(page: Page, options: WalkOptions = {}): Promise<void> {
  const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
  const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();
  await walkToQuestion(page, 'q3', options);
  // q3 → the second category's intro → q4 → the third category's intro → q5.
  for (let category = 0; category < 2; category++) {
    await pressNext(page);
    await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
    const introUrl = page.url();
    await categoryStart.dispatchEvent('click');
    await expect(page).not.toHaveURL(introUrl, { timeout: 15_000 });
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
  }
  await expect(page.getByTestId(testIds.voter.questions.heading)).toContainText('[QU5-VIDEO]');
}

/**
 * Wait until the layout has fully opened the player and return the size of its root.
 *
 * The layout opens the player by lifting its container's `max-height` from zero, a CSS transition. While it runs, the container's single flex line is clamped to that height and the player, stretched to the line, is exactly as tall as the container, so the two heights agree long before the box has its own size. The size is therefore read only once neither the container nor the root has a transition running and the root's size held over two animation frames, so a resize that a test later detects is the player's own.
 */
async function openPlayerBox(page: Page): Promise<BoxSize> {
  const player = page.getByTestId(testIds.shared.video);
  await expect(player).toBeInViewport({ timeout: 15_000 });
  await expect
    .poll(
      () =>
        player.evaluate(async (element: HTMLElement) => {
          const container = element.parentElement!;
          const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
          const first = element.getBoundingClientRect();
          await nextFrame();
          await nextFrame();
          const second = element.getBoundingClientRect();
          const containerHeight = container.getBoundingClientRect().height;
          return (
            container.getAnimations().length === 0 &&
            element.getAnimations().length === 0 &&
            second.height > 0 &&
            Math.abs(second.width - first.width) < 0.5 &&
            Math.abs(second.height - first.height) < 0.5 &&
            Math.abs(containerHeight - second.height) < 0.5
          );
        }),
      { timeout: 15_000 }
    )
    .toBe(true);
  return playerBox(page);
}

/** The size of the player's root. */
async function playerBox(page: Page): Promise<BoxSize> {
  return page.getByTestId(testIds.shared.video).evaluate((element: HTMLElement) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });
}

/** The width of the layout's container around the player. */
async function playerContainerWidth(page: Page): Promise<number> {
  return page
    .getByTestId(testIds.shared.video)
    .evaluate((element: HTMLElement) => element.parentElement!.getBoundingClientRect().width);
}

/** The `readyState` of the main video. */
async function mainReadyState(page: Page): Promise<number> {
  return mainVideoOf(page).evaluate((element: HTMLVideoElement) => element.readyState);
}

/** The computed `object-fit` and `object-position` of the main video. */
async function mainObjectFit(page: Page): Promise<{ fit: string; position: string }> {
  return mainVideoOf(page).evaluate((element: HTMLVideoElement) => {
    const style = getComputedStyle(element);
    return { fit: style.objectFit, position: style.objectPosition };
  });
}

/** Expect two boxes to be the same size, within half a pixel. */
function expectSameBox(after: BoxSize, before: BoxSize): void {
  expect(Math.abs(after.width - before.width)).toBeLessThan(0.5);
  expect(Math.abs(after.height - before.height)).toBeLessThan(0.5);
}

/** Expect a box to have a ratio, within 0.01. */
function expectRatio(box: BoxSize, ratio: number): void {
  expect(Math.abs(box.width / box.height - ratio)).toBeLessThan(0.01);
}

/** The window field the resize counter keeps. */
interface ResizeCounterWindow {
  __playerResizes: number;
}

/** Count every resize of the player's root from now on, after the observer's initial callback. */
async function countPlayerResizes(page: Page): Promise<void> {
  await page.getByTestId(testIds.shared.video).evaluate((element: HTMLElement) => {
    const counterWindow = window as unknown as Window & ResizeCounterWindow;
    counterWindow.__playerResizes = 0;
    let initial = true;
    new ResizeObserver(() => {
      if (initial) initial = false;
      else counterWindow.__playerResizes++;
    }).observe(element);
  });
}

/** The number of resizes {@link countPlayerResizes} has counted. */
async function playerResizes(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as Window & ResizeCounterWindow).__playerResizes);
}

// Each test registers its own media route after the file's own, so its hold and overrides apply. Each walks its own fresh page, so the tests share no state and a failure in one does not skip the others.
test.describe('perm-question-video (sizing — unauthenticated)', () => {
  test("fitted q5: the box keeps its size when the video's metadata loads", async ({ page }, testInfo) => {
    const media = await serveVideoMedia(page, { hold: 'q5' });

    await walkToFittedQuestion(page);

    const before = await openPlayerBox(page);
    expect(await mainReadyState(page)).toBe(0);
    media.release();
    await expect.poll(() => mainReadyState(page), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);

    expectSameBox(await playerBox(page), before);
    expect(await mainObjectFit(page)).toEqual({ fit: 'cover', position: '50% 50%' });
    expect(Math.abs(before.width - (await playerContainerWidth(page)))).toBeLessThan(0.5);
    await attachPlayer(page, testInfo, 'fitted-desktop');
  });

  test('configured 16:9 q1 matching its video: the box keeps its size when metadata loads', async ({
    page
  }, testInfo) => {
    const media = await serveVideoMedia(page, { hold: 'q1' });

    await walkToQuestion(page, 'q1');

    const before = await openPlayerBox(page);
    expect(await mainReadyState(page)).toBe(0);
    media.release();
    await expect.poll(() => mainReadyState(page), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);

    const after = await playerBox(page);
    expectSameBox(after, before);
    expectRatio(after, 16 / 9);
    await attachPlayer(page, testInfo, 'ratio-16x9');
  });

  test('a configured ratio that differs from the video keeps its box and letterboxes the video', async ({
    page
  }, testInfo) => {
    const media = await serveVideoMedia(page, { overrides: { q1: 'main-0p8' }, hold: 'q1' });

    await walkToQuestion(page, 'q1');

    const before = await openPlayerBox(page);
    expectRatio(before, 16 / 9);
    expect(await mainReadyState(page)).toBe(0);
    await countPlayerResizes(page);
    media.release();
    // The 0.8 clip is 288 pixels wide, which proves the override was the clip that loaded.
    await expect
      .poll(
        () =>
          mainVideoOf(page).evaluate(
            (element: HTMLVideoElement) => element.readyState >= 1 && element.videoWidth === 288
          ),
        { timeout: 15_000 }
      )
      .toBe(true);

    const after = await playerBox(page);
    expectSameBox(after, before);
    expectRatio(after, 16 / 9);
    expect(await playerResizes(page)).toBe(0);
    expect((await mainObjectFit(page)).fit).toBe('contain');
    await attachPlayer(page, testInfo, 'ratio-16x9-letterboxed');
  });
});

// A phone-sized, touch-capable viewport, scoped to its own describe so the emulation does not reach the desktop slices.
test.describe('perm-question-video (sizing on a phone — unauthenticated)', () => {
  test.use(phoneUse(COMMON_PHONE));

  test('phone: the fitted box fills the container width and caps its height at that width', async ({
    page
  }, testInfo) => {
    await walkToFittedQuestion(page, { awaitConsentClosed: true });

    const box = await openPlayerBox(page);
    expect(Math.abs(box.width - (await playerContainerWidth(page)))).toBeLessThan(0.5);
    expect(Math.abs(box.height - Math.min(576, box.width))).toBeLessThan(0.5);
    await attachPlayer(page, testInfo, 'fitted-phone');
  });
});

/** The description the seed gives q5's `noSpeech` video, its text alternative. */
const Q5_DESCRIPTION = '[VIDEO-q5] A silent clip of moving shapes, with no speech or sound.';

/** Whether a request URL is for a caption file of q5. */
function isQ5CaptionRequest(url: string): boolean {
  return /\/q5\.(vtt|srt)$/.test(new URL(url).pathname);
}

test.describe('perm-question-video (no speech — unauthenticated)', () => {
  test('noSpeech q5: no caption button and no caption request, and the description describes the video', async ({
    page
  }) => {
    const captionRequests: Array<string> = [];
    page.on('request', (request) => {
      if (isQ5CaptionRequest(request.url())) captionRequests.push(request.url());
    });
    const video = createVideoReader(page);

    await walkToFittedQuestion(page);
    await video.expectVideo(true);

    await expect(mainVideoOf(page)).toHaveAccessibleDescription(Q5_DESCRIPTION);
    for (const key of ['video.showCaptions', 'video.hideCaptions']) {
      await expect(video.video.getByRole('button', { name: messageOf('components', key), exact: true })).toHaveCount(0);
    }
    expect(captionRequests).toEqual([]);
  });

  test('noSpeech q5: the transcript toggle shows the description', async ({ page }) => {
    const video = createVideoReader(page);

    await walkToFittedQuestion(page);
    await video.expectVideo(true);

    await page
      .getByRole('banner')
      .getByRole('button', { name: messageOf('components', 'video.showTranscript') })
      .click();
    const transcript = video.video.getByRole('region', { name: messageOf('components', 'video.transcript') });
    await expect(transcript).toBeVisible();
    await expect(transcript).toContainText(Q5_DESCRIPTION);
  });
});

/** The window field the hostile caption cue would set if any of its markup ran. */
interface CaptionInjectionWindow {
  __captionInjected?: number;
}

/** The `<track>` of the main video. */
function captionTrackOf(page: Page): Locator {
  // reason: the native <track> has no role and no testid; a tag sub-locator scoped to the main video is locale-stable.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  return mainVideoOf(page).locator('track');
}

/** The mode of the main video's first text track, or `undefined` when it has none. */
async function firstTextTrackMode(page: Page): Promise<string | undefined> {
  return mainVideoOf(page).evaluate((element: HTMLVideoElement) => element.textTracks[0]?.mode);
}

test.describe('perm-question-video (captions — unauthenticated)', () => {
  test('fi: q1 draws the Finnish SRT captions itself, in Finnish, with their markup as elements', async ({ page }) => {
    const video = createVideoReader(page);
    const captions = page.getByTestId(testIds.shared.videoCaptions);
    const bottomCue = captions
      .getByTestId(testIds.shared.videoCaptionsBottom)
      .getByTestId(testIds.shared.videoCaptionCue);

    await walkToQuestion(page, 'q1', { locale: 'fi' });
    await video.expectVideo(true);

    await expect(captions).toHaveAttribute('lang', 'fi', { timeout: 15_000 });
    await expect(captions).toHaveAttribute('aria-hidden', 'true');
    // reason: the cue's markup is asserted as elements by tag, which no role or testid names; the sub-locators are scoped to the testid'd cue.
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(bottomCue.locator('i')).toHaveText('Ensimmäinen');
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(bottomCue.locator('b')).toHaveText('suomenkielinen');
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(bottomCue.locator('u')).toHaveText('tekstitys');
    await expect(captions.getByTestId(testIds.shared.videoCaptionsTop)).toContainText('Ylätekstitys');
    await expect(captionTrackOf(page)).toHaveAttribute('srclang', 'fi');
    await expect.poll(() => firstTextTrackMode(page), { timeout: 15_000 }).toBe('hidden');
  });

  test("sv: q1 falls back to the default locale's captions and marks them with that file's language", async ({
    page
  }) => {
    const video = createVideoReader(page);
    const captions = page.getByTestId(testIds.shared.videoCaptions);

    await walkToQuestion(page, 'q1', { locale: 'sv' });
    await video.expectVideo(true);

    await expect(captions).toHaveAttribute('lang', 'en', { timeout: 15_000 });
    await expect(
      captions.getByTestId(testIds.shared.videoCaptionsBottom).getByTestId(testIds.shared.videoCaptionCue)
    ).toHaveText('First English caption');
    await expect(captionTrackOf(page)).toHaveAttribute('srclang', 'en');
  });

  test('a hostile caption cue is shown as text and adds no element to the page', async ({ page }) => {
    const video = createVideoReader(page);
    const captions = page.getByTestId(testIds.shared.videoCaptions);
    const top = captions.getByTestId(testIds.shared.videoCaptionsTop);

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);

    await expect(top).toContainText('<img src=x onerror=', { timeout: 15_000 });
    await expect(top).toContainText('Hostile cue');
    // reason: the assertion is that no element of these tags exists, which no role or testid can express.
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(captions.locator('img')).toHaveCount(0);
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(captions.locator('script')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as CaptionInjectionWindow).__captionInjected)).toBeUndefined();
  });

  test('the transcript is built from the parsed cues and the caption layer is hidden from assistive tech', async ({
    page
  }) => {
    const video = createVideoReader(page);
    const captions = page.getByTestId(testIds.shared.videoCaptions);
    const hideCaptions = video.video.getByRole('button', {
      name: messageOf('components', 'video.hideCaptions'),
      exact: true
    });
    const showCaptions = video.video.getByRole('button', {
      name: messageOf('components', 'video.showCaptions'),
      exact: true
    });

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(captions).toBeVisible({ timeout: 15_000 });
    await expect(captions).not.toHaveAttribute('aria-live');

    await hideCaptions.click();
    await expect(captions).toBeHidden();
    await showCaptions.click();
    await expect(captions).toBeVisible();

    await page
      .getByRole('banner')
      .getByRole('button', { name: messageOf('components', 'video.showTranscript') })
      .click();
    const transcript = video.video.getByRole('region', { name: messageOf('components', 'video.transcript') });
    await expect(transcript).toBeVisible();
    await expect(transcript.getByRole('paragraph').filter({ hasText: 'First English caption' })).toHaveCount(1);
    await expect(
      transcript.getByRole('paragraph').filter({ hasText: '<img src=x onerror="window.__captionInjected=1">' })
    ).toHaveCount(1);
    // reason: the assertion is that no element of these tags exists, which no role or testid can express.
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(transcript.locator('img')).toHaveCount(0);
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await expect(transcript.locator('script')).toHaveCount(0);
  });
});

/** The lowest media-time advance per wall-clock second accepted at 2×: a slow host drops frames, but it does not run the media clock slower than the rate. */
const MIN_OBSERVED_RATE = 1.5;

/** The wall-clock length of the uninterrupted play segment the rate is measured over, in milliseconds. */
const RATE_WINDOW_MS = 1_500;

/** The window field that records each playback rate the waiting loop changed to. */
interface LoopRateWindow {
  __loopRates?: Array<number>;
}

/** The computed style of the first drawn bottom cue and the font size of the caption stack it sits in. */
interface DrawnCueStyle {
  fontSize: number;
  stackFontSize: number;
  color: string;
  backgroundColor: string;
  textShadow: string;
}

/** One play segment of the rate measurement: media time and wall-clock time advanced, and whether anything broke the segment. */
interface RateSegment {
  mediaAdvance: number;
  wallAdvance: number;
  interrupted: boolean;
}

/** The player's settings dialog. */
function settingsDialogOf(page: Page): Locator {
  return page.getByTestId(testIds.shared.videoSettings);
}

/** About half the width of a settings slider's thumb, in CSS pixels. */
const SLIDER_THUMB_RADIUS = 12;

/** A slider of the settings dialog, named by its label's message key. */
function settingsSliderOf(page: Page, labelKey: string): Locator {
  return settingsDialogOf(page).getByRole('slider', { name: messageOf('components', labelKey), exact: true });
}

/**
 * Step a slider of the settings dialog by keyboard: focus it and press `key` `times` times, then check the step it speaks.
 */
async function stepByKeyboard(
  page: Page,
  labelKey: string,
  key: 'ArrowRight' | 'End',
  expectedValueText: string,
  times = 1
): Promise<void> {
  const slider = settingsSliderOf(page, labelKey);
  await slider.focus();
  for (let press = 0; press < times; press++) await page.keyboard.press(key);
  await expect(slider).toHaveAttribute('aria-valuetext', expectedValueText);
}

/**
 * Drag a slider's thumb to one of its steps with a press, a move and a release, as a finger drags it: a touch on a native range's track does not move it on iOS. The steps sit evenly along the track, inset at each end by about the thumb's radius; the slider snaps to the nearest step, so the estimate need only land within half a step.
 */
async function dragSliderTo(page: Page, slider: Locator, step: number): Promise<void> {
  const box = await slider.boundingBox();
  expect(box, 'the slider box').not.toBeNull();
  const steps = Number(await slider.getAttribute('max'));
  const current = Number(await slider.inputValue());
  const inset = SLIDER_THUMB_RADIUS;
  const xOf = (index: number) => box!.x + inset + (index / steps) * (box!.width - 2 * inset);
  const y = box!.y + box!.height / 2;
  await page.mouse.move(xOf(current), y);
  await page.mouse.down();
  await page.mouse.move(xOf(step), y, { steps: 8 });
  await page.mouse.up();
}

/** A radio group of the settings dialog, named by its legend's message key. */
function settingsGroupOf(page: Page, legendKey: string): Locator {
  return settingsDialogOf(page).getByRole('group', { name: messageOf('components', legendKey), exact: true });
}

/** Open the settings dialog with a pointer press on the settings button. */
async function openSettings(page: Page): Promise<void> {
  const button = page.getByTestId(testIds.shared.videoSettingsButton);
  await expect(button).toBeInViewport({ timeout: 15_000 });
  await button.click();
  await expect(settingsDialogOf(page)).toBeVisible();
}

/** Close the settings dialog with Escape. */
async function closeSettings(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(settingsDialogOf(page)).toBeHidden();
}

/**
 * Choose an option of a settings group by keyboard: focus the group's chosen radio and press `key` `times` times, then check which radio is chosen.
 */
async function chooseByKeyboard(
  page: Page,
  legendKey: string,
  key: 'ArrowDown' | 'End',
  expectedName: string,
  times = 1
): Promise<void> {
  const group = settingsGroupOf(page, legendKey);
  await group.getByRole('radio', { checked: true }).focus();
  for (let press = 0; press < times; press++) await page.keyboard.press(key);
  await expect(group.getByRole('radio', { checked: true })).toHaveAccessibleName(expectedName);
}

/** The first drawn bottom cue. */
function bottomCueOf(page: Page): Locator {
  return page
    .getByTestId(testIds.shared.videoCaptions)
    .getByTestId(testIds.shared.videoCaptionsBottom)
    .getByTestId(testIds.shared.videoCaptionCue)
    .first();
}

/** Read the computed style of the first drawn bottom cue. */
async function drawnCueStyle(page: Page): Promise<DrawnCueStyle> {
  return bottomCueOf(page).evaluate((cue: HTMLElement) => {
    const style = getComputedStyle(cue);
    return {
      fontSize: parseFloat(style.fontSize),
      stackFontSize: parseFloat(getComputedStyle(cue.parentElement!).fontSize),
      color: style.color,
      backgroundColor: style.backgroundColor,
      textShadow: style.textShadow
    };
  });
}

/** The alpha of a computed CSS colour: `transparent` is 0, an `rgb()` colour with no alpha is 1. */
function alphaOf(color: string): number {
  if (color === 'transparent') return 0;
  const channels =
    /^rgba?\(([^)]*)\)$/
      .exec(color)?.[1]
      .split(/[\s,/]+/)
      .filter(Boolean) ?? [];
  return channels.length === 4 ? parseFloat(channels[3]) : 1;
}

/** The main video's playback rate and default playback rate. */
async function mainRates(page: Page): Promise<{ rate: number; defaultRate: number }> {
  return mainVideoOf(page).evaluate((element: HTMLVideoElement) => ({
    rate: element.playbackRate,
    defaultRate: element.defaultPlaybackRate
  }));
}

/** Record in `window.__loopRates`, in every document of the page, each playback rate the waiting loop changes to. */
async function recordLoopRateChanges(page: Page): Promise<void> {
  await page.addInitScript((loopTestId: string) => {
    const target = window as unknown as LoopRateWindow;
    target.__loopRates = [];
    document.addEventListener(
      'ratechange',
      (event) => {
        const media = event.target;
        if (media instanceof HTMLMediaElement && media.dataset.testid === loopTestId) {
          target.__loopRates!.push(media.playbackRate);
        }
      },
      true
    );
  }, testIds.shared.videoLoop);
}

/** The rates other than 1 the waiting loop changed to. */
async function loopRatesOtherThanOne(page: Page): Promise<Array<number>> {
  return page.evaluate(() => ((window as unknown as LoopRateWindow).__loopRates ?? []).filter((rate) => rate !== 1));
}

/**
 * Play the main video muted from 0.5 s for `RATE_WINDOW_MS` of wall clock with no pause or seek, recording its `currentTime` and `performance.now()` at the `playing` event and at the end. A `waiting`, `stalled`, `pause`, `seeking`, `emptied` or `ended` event during the segment marks it interrupted.
 */
async function measureRateSegment(page: Page): Promise<RateSegment> {
  return mainVideoOf(page).evaluate(async (element: HTMLVideoElement, windowMs: number) => {
    element.pause();
    element.muted = true;
    const seeked = new Promise((resolve) => element.addEventListener('seeked', resolve, { once: true }));
    element.currentTime = 0.5;
    await seeked;
    let interrupted = false;
    const markInterrupted = (): void => {
      interrupted = true;
    };
    const breaks = ['waiting', 'stalled', 'pause', 'seeking', 'emptied', 'ended'];
    // WebKit on Linux can hold play()'s promise and its `playing` event until the media ends while playback runs, so the segment starts once currentTime moves.
    void element.play().catch(() => undefined);
    const startDeadline = performance.now() + 5_000;
    while (element.currentTime <= 0.5 && performance.now() < startDeadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (element.currentTime <= 0.5) return { mediaAdvance: 0, wallAdvance: 0, interrupted: true };
    for (const type of breaks) element.addEventListener(type, markInterrupted);
    const mediaStart = element.currentTime;
    const wallStart = performance.now();
    await new Promise((resolve) => setTimeout(resolve, windowMs));
    const mediaAdvance = element.currentTime - mediaStart;
    const wallAdvance = (performance.now() - wallStart) / 1_000;
    for (const type of breaks) element.removeEventListener(type, markInterrupted);
    return { mediaAdvance, wallAdvance, interrupted };
  }, RATE_WINDOW_MS);
}

/** Measure one uninterrupted play segment, measuring a second, separate segment once if a stall or any other break interrupted the first. */
async function measureUninterruptedRate(page: Page): Promise<RateSegment> {
  const first = await measureRateSegment(page);
  return first.interrupted ? measureRateSegment(page) : first;
}

/**
 * Let the main video play past `threshold` seconds, pause it, and wait until the drawn bottom cue is the one for the video's current time, `Cue <floor(currentTime) + 1>`, both read in one evaluation. Resumes playback afterwards.
 */
async function expectCueAtCurrentTimeAfter(page: Page, threshold: number): Promise<void> {
  const mainVideo = mainVideoOf(page);
  await expect
    .poll(() => mainVideo.evaluate((element: HTMLVideoElement) => element.currentTime), {
      intervals: [50],
      timeout: 15_000
    })
    .toBeGreaterThan(threshold);
  await mainVideo.evaluate((element: HTMLVideoElement) => element.pause());
  await expect
    .poll(
      () =>
        page.evaluate(
          ({ videoTestId, loopTestId, bottomTestId, cueTestId }) => {
            const root = document.querySelector(`[data-testid="${videoTestId}"]`);
            const media = root?.querySelector<HTMLVideoElement>(`video:not([data-testid="${loopTestId}"])`);
            const drawn = root
              ?.querySelector(`[data-testid="${bottomTestId}"] [data-testid="${cueTestId}"]`)
              ?.textContent?.trim();
            const expected = `Cue ${Math.floor(media?.currentTime ?? -1) + 1}`;
            return drawn === expected ? 'match' : `drawn "${drawn}", expected "${expected}" at ${media?.currentTime}`;
          },
          {
            videoTestId: testIds.shared.video,
            loopTestId: testIds.shared.videoLoop,
            bottomTestId: testIds.shared.videoCaptionsBottom,
            cueTestId: testIds.shared.videoCaptionCue
          }
        ),
      { timeout: 5_000 }
    )
    .toBe('match');
  await mainVideo.evaluate(startPlayback);
}

/**
 * Start a media element playing without waiting for `play()`'s promise, which WebKit on Linux can hold until the media ends while playback runs. Callers follow playback through `currentTime`, so a rejected `play()` fails their next poll.
 */
function startPlayback(element: HTMLMediaElement): void {
  void element.play().catch(() => undefined);
}

/** Seek the main video to the start and play it muted. */
async function restartMuted(page: Page): Promise<void> {
  await mainVideoOf(page).evaluate(async (element: HTMLVideoElement) => {
    element.muted = true;
    const seeked = new Promise((resolve) => element.addEventListener('seeked', resolve, { once: true }));
    element.currentTime = 0;
    await seeked;
    void element.play().catch(() => undefined);
  });
}

/** Press `question-next` `steps` times, waiting for each question to paint. */
async function stepForward(page: Page, steps: number): Promise<void> {
  const answerOption = page.getByTestId(testIds.voter.questions.answerOption).first();
  for (let step = 0; step < steps; step++) {
    await pressNext(page);
    await expect(answerOption).toBeVisible({ timeout: 15_000 });
  }
}

/** Walk to q1 and scan the question page with a caption drawn, and again with the settings dialog open. `onQuestion` runs before the first scan, and `suffix` tells the attachments of one colour scheme from those of the other. */
async function assertCaptionsAndSettingsScan(
  page: Page,
  testInfo: TestInfo,
  suffix: string,
  onQuestion: () => Promise<void> = async () => {}
): Promise<void> {
  const video = createVideoReader(page);

  await walkToQuestion(page, 'q1');
  await video.expectVideo(true);
  await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId(testIds.shared.videoSettingsButton)).toBeInViewport({ timeout: 15_000 });
  await onQuestion();
  await attachFullPage(page, testInfo, `video-captions${suffix}`);
  await assertAxeScan(
    page,
    { name: 'video-captions', contentTestId: testIds.shared.videoCaptionCue, fixture: 'located' },
    testInfo,
    `video-captions${suffix}`
  );

  await openSettings(page);
  await attachFullPage(page, testInfo, `video-settings${suffix}`);
  await assertAxeScan(
    page,
    { name: 'video-settings', contentTestId: testIds.shared.videoSettings, fixture: 'located' },
    testInfo,
    `video-settings${suffix}`
  );
}

/** A state of the player that the axe scans cover, with the steps that reach it. */
interface ScannedPlayerState {
  /** The scan's name, which its attachments carry. */
  name: string;
  /** The state in words, for the test title. */
  title: string;
  /** An element that only this state shows. */
  contentTestId: string;
  /** Walk to the state and wait until it is at rest. */
  open: (page: Page) => Promise<void>;
}

const SCANNED_PLAYER_STATES: ReadonlyArray<ScannedPlayerState> = [
  {
    name: 'video-waiting-loop',
    title: 'the waiting loop, its toggle and the play button',
    contentTestId: testIds.shared.videoLoopToggle,
    open: async (page) => {
      const video = createVideoReader(page);
      await walkToQuestion(page, 'q3');
      await expect(video.loop).toBeVisible({ timeout: 15_000 });
      await expect(video.loopToggle).toBeInViewport({ timeout: 15_000 });
      await expectPlayButtonAtRest(video.playButton);
    }
  },
  {
    name: 'video-poster',
    title: 'the poster and the play button under reduced motion',
    contentTestId: testIds.shared.videoPlayButton,
    open: async (page) => {
      const video = createVideoReader(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await walkToQuestion(page, 'q3');
      await expect(video.playButton).toBeInViewport({ timeout: 15_000 });
      await expectPlayButtonAtRest(video.playButton);
      await expect(video.loop).toHaveCount(0);
    }
  },
  {
    name: 'video-transcript',
    title: 'the transcript',
    contentTestId: testIds.shared.videoTranscript,
    open: async (page) => {
      await walkToQuestion(page, 'q1');
      await createVideoReader(page).expectVideo(true);
      await page
        .getByRole('banner')
        .getByRole('button', { name: messageOf('components', 'video.showTranscript') })
        .click();
      await expect(page.getByTestId(testIds.shared.videoTranscript)).toContainText(/\S/, { timeout: 15_000 });
    }
  },
  {
    name: 'video-load-error',
    title: 'the load-error panel',
    contentTestId: testIds.shared.videoError,
    open: async (page) => {
      await stallPlayback(page);
      await walkToQuestion(page, 'q1');
      await expect(page.getByTestId(testIds.shared.videoError)).toBeInViewport({ timeout: 15_000 });
    }
  }
];

/** Open a state of the player and scan the question page in it. `onQuestion` runs before the scan, and `suffix` tells the attachments of one colour scheme from those of the other. */
async function assertPlayerStateScan(
  page: Page,
  testInfo: TestInfo,
  { name, contentTestId, open }: ScannedPlayerState,
  suffix: string,
  onQuestion: () => Promise<void> = async () => {}
): Promise<void> {
  await open(page);
  await onQuestion();
  await attachFullPage(page, testInfo, `${name}${suffix}`);
  await assertAxeScan(page, { name, contentTestId, fixture: 'located' }, testInfo, `${name}${suffix}`);
}

test.describe('perm-question-video (axe scans of the player states — unauthenticated)', () => {
  for (const state of SCANNED_PLAYER_STATES) {
    test(`axe finds no violations with ${state.title}`, async ({ page }, testInfo) => {
      await assertPlayerStateScan(page, testInfo, state, '');
    });
  }

  test.describe('in a context created dark', () => {
    test.use({ colorScheme: 'dark' });

    for (const state of SCANNED_PLAYER_STATES) {
      test(`axe finds no violations in dark with ${state.title}`, async ({ page }, testInfo) => {
        await assertPlayerStateScan(page, testInfo, state, '-dark', () => assertDarkThemeApplied(page));
      });
    }
  });
});

// Each test walks its own fresh page, so the stored preferences start from the defaults in every test and a failure in one does not skip the others.
test.describe('perm-question-video (caption settings — unauthenticated)', () => {
  test('the settings dialog opens from the controls by keyboard, applies size, colour and background at once and returns focus', async ({
    page
  }) => {
    const video = createVideoReader(page);
    const settingsButton = page.getByTestId(testIds.shared.videoSettingsButton);

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });

    await focusAfterNavigationFocus(page, settingsButton);
    await page.keyboard.press('Enter');
    await expect(settingsDialogOf(page)).toBeVisible();

    await stepByKeyboard(page, 'video.captionSize', 'End', '200%');
    await chooseByKeyboard(
      page,
      'video.captionColor',
      'ArrowDown',
      messageOf('components', 'video.captionColors.yellow')
    );
    await chooseByKeyboard(
      page,
      'video.captionBackground',
      'ArrowDown',
      messageOf('components', 'video.captionBackgrounds.none')
    );

    await expect(settingsDialogOf(page)).toBeVisible();
    await expect.poll(async () => (await drawnCueStyle(page)).color).toBe('rgb(255, 255, 0)');
    const style = await drawnCueStyle(page);
    expect(style.fontSize / style.stackFontSize).toBeCloseTo(2, 2);
    expect(alphaOf(style.backgroundColor)).toBe(0);
    expect(style.textShadow).not.toBe('none');

    await page.keyboard.press('Escape');
    await expect(settingsDialogOf(page)).toBeHidden();
    await expect(settingsButton).toBeFocused();
  });

  test('caption style and speed are still applied after a reload and on the next video', async ({ page }) => {
    const video = createVideoReader(page);
    await recordLoopRateChanges(page);

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });

    await openSettings(page);
    await chooseByKeyboard(
      page,
      'video.captionColor',
      'ArrowDown',
      messageOf('components', 'video.captionColors.yellow')
    );
    await stepByKeyboard(page, 'video.playbackSpeed', 'ArrowRight', '1.5×', 2);
    await closeSettings(page);

    await page.reload();
    await video.expectVideo(true);
    await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await drawnCueStyle(page)).color).toBe('rgb(255, 255, 0)');
    await expect.poll(() => mainRates(page), { timeout: 15_000 }).toEqual({ rate: 1.5, defaultRate: 1.5 });

    await stepForward(page, QUESTION_STEPS.q3);
    await expect(video.loop).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() =>
        video.loop.evaluate((element: HTMLVideoElement) => [element.playbackRate, element.defaultPlaybackRate])
      )
      .toEqual([1, 1]);
    await expectPlayButtonAtRest(video.playButton);
    await video.playButton.click();
    await expect
      .poll(() => mainVideoOf(page).evaluate((element: HTMLVideoElement) => !element.paused), { timeout: 15_000 })
      .toBe(true);
    await expect.poll(() => mainRates(page)).toEqual({ rate: 1.5, defaultRate: 1.5 });
    expect(await loopRatesOtherThanOne(page)).toEqual([]);
  });

  test("at 2× the drawn caption matches the cue at the video's current time", async ({ page }) => {
    const video = createVideoReader(page);
    await serveVideoMedia(page, {
      overrides: { q1: 'main-16x9-8s' },
      captionOverrides: { 'q1-en.vtt': 'eight-cues.vtt' }
    });

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(bottomCueOf(page)).toHaveText(/^Cue [1-8]$/, { timeout: 15_000 });

    await openSettings(page);
    await stepByKeyboard(page, 'video.playbackSpeed', 'End', '2×');
    await closeSettings(page);
    await expect.poll(() => mainRates(page)).toEqual({ rate: 2, defaultRate: 2 });

    const segment = await measureUninterruptedRate(page);
    expect(segment.interrupted, 'a stall or a break interrupted both play segments').toBe(false);
    expect(segment.mediaAdvance / segment.wallAdvance).toBeGreaterThanOrEqual(MIN_OBSERVED_RATE);

    await restartMuted(page);
    await expectCueAtCurrentTimeAfter(page, 1.2);
    await expectCueAtCurrentTimeAfter(page, 2.7);
    await expectCueAtCurrentTimeAfter(page, 4.2);
    await expectCueAtCurrentTimeAfter(page, 5.7);
  });

  test('prefers-contrast more: the caption background is solid whatever the stored choice', async ({ page }) => {
    const video = createVideoReader(page);

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });

    await openSettings(page);
    await chooseByKeyboard(
      page,
      'video.captionBackground',
      'ArrowDown',
      messageOf('components', 'video.captionBackgrounds.none')
    );
    await closeSettings(page);
    await expect.poll(async () => alphaOf((await drawnCueStyle(page)).backgroundColor)).toBe(0);

    // The dialog does not offer the background while more contrast is preferred, so the choice above comes first.
    await page.emulateMedia({ contrast: 'more' });
    expect(await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches)).toBe(true);
    await expect.poll(async () => alphaOf((await drawnCueStyle(page)).backgroundColor)).toBe(1);
    expect((await drawnCueStyle(page)).textShadow).toBe('none');
  });

  test('axe finds no violations with captions showing and with the settings dialog open', async ({
    page
  }, testInfo) => {
    await assertCaptionsAndSettingsScan(page, testInfo, '');
  });

  test.describe('in a context created dark', () => {
    test.use({ colorScheme: 'dark' });

    test('axe finds no violations in dark with captions showing and with the settings dialog open', async ({
      page
    }, testInfo) => {
      await assertCaptionsAndSettingsScan(page, testInfo, '-dark', () => assertDarkThemeApplied(page));
    });
  });

  test.describe('on a phone', () => {
    test.use(phoneUse(COMMON_PHONE));

    test('phone: with captions at 200% every video control is drawn above the captions', async ({ page }, testInfo) => {
      const video = createVideoReader(page);
      const layer = page.getByTestId(testIds.shared.videoCaptions);
      await serveVideoMedia(page, { overrides: { q1: 'main-16x9-8s' } });

      await walkToQuestion(page, 'q1', { awaitConsentClosed: true });
      await video.expectVideo(true);
      await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });
      await pauseFromControls(page);
      await openSettings(page);
      await stepByKeyboard(page, 'video.captionSize', 'End', '200%');
      await closeSettings(page);
      const style = await drawnCueStyle(page);
      expect(style.fontSize / style.stackFontSize).toBeCloseTo(2, 2);
      await attachPlayer(page, testInfo, 'captions-200-phone.png');

      // The caption layer takes no pointer events, so a hit test would pass through it wherever it is drawn. Made to take them, it is what a hit test finds at every point where it lies above a control.
      await layer.evaluate((element: HTMLElement) => element.style.setProperty('pointer-events', 'auto', 'important'));
      const layerBox = await layer.boundingBox();
      expect(layerBox, 'the caption layer has a box').not.toBeNull();
      const controls = await controlsInVisualOrder(page);
      expect(controls.length, 'the visible controls').toBeGreaterThanOrEqual(6);
      for (const { name, locator, box } of controls) {
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        expect(y, `the caption layer reaches over ${name}`).toBeGreaterThan(layerBox!.y);
        expect(y, `the caption layer reaches over ${name}`).toBeLessThan(layerBox!.y + layerBox!.height);
        expect(
          await locator.evaluate((control, point) => control.contains(document.elementFromPoint(point.x, point.y)), {
            x,
            y
          }),
          `${name} is drawn above the captions`
        ).toBe(true);
      }
    });
  });
});

/** The window fields the stubbed iPhone fullscreen records. */
interface NativeFullscreenWindow {
  __modeAtEnter?: string;
}

/**
 * Make the page look like an iPhone's Safari to the player: no element Fullscreen API, and a `webkitEnterFullscreen` on every video that records the mode of its first text track when called and then announces native fullscreen as iOS does.
 */
async function emulateIphoneFullscreen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false });
    Object.defineProperty(HTMLVideoElement.prototype, 'webkitEnterFullscreen', {
      configurable: true,
      writable: true,
      value(this: HTMLVideoElement) {
        (window as unknown as { __modeAtEnter?: string }).__modeAtEnter = this.textTracks[0]?.mode;
        this.dispatchEvent(new Event('webkitbeginfullscreen'));
      }
    });
  });
}

/** The `data-testid` of the document's fullscreen element, or `null` when nothing is fullscreen. */
async function fullscreenTestId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.fullscreenElement?.getAttribute('data-testid') ?? null);
}

test.describe('perm-question-video (fullscreen — unauthenticated)', () => {
  test('the fullscreen button puts the player box in fullscreen with the app captions and leaves it from the same button', async ({
    page
  }) => {
    const video = createVideoReader(page);
    const captions = page.getByTestId(testIds.shared.videoCaptions);
    const button = page.getByTestId(testIds.shared.videoFullscreenButton);

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(captions).toBeVisible({ timeout: 15_000 });
    await expect(button).toBeInViewport({ timeout: 15_000 });
    await expect(button).toHaveAccessibleName(messageOf('components', 'video.fullscreen'));

    await button.click();
    await expect.poll(() => fullscreenTestId(page), { timeout: 15_000 }).toBe(testIds.shared.video);
    await expect(captions).toBeVisible();
    await expect(button).toHaveAccessibleName(messageOf('components', 'video.exitFullscreen'));

    await button.click();
    await expect.poll(() => fullscreenTestId(page), { timeout: 15_000 }).toBeNull();
    await expect(button).toHaveAccessibleName(messageOf('components', 'video.fullscreen'));
  });

  test('iOS native fullscreen: the native track shows and the app layer hides, and both return on exit', async ({
    page
  }) => {
    const video = createVideoReader(page);
    const captions = page.getByTestId(testIds.shared.videoCaptions);
    const button = page.getByTestId(testIds.shared.videoFullscreenButton);

    await emulateIphoneFullscreen(page);
    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await expect(captions).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => firstTextTrackMode(page), { timeout: 15_000 }).toBe('hidden');
    await expect(button).toBeInViewport({ timeout: 15_000 });

    await button.click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as NativeFullscreenWindow).__modeAtEnter), {
        timeout: 15_000
      })
      .toBe('showing');
    await expect(captions).toBeHidden();
    expect(await firstTextTrackMode(page)).toBe('showing');

    await mainVideoOf(page).dispatchEvent('webkitendfullscreen');
    await expect.poll(() => firstTextTrackMode(page), { timeout: 15_000 }).toBe('hidden');
    await expect(captions).toBeVisible();
  });
});

/** The player's `END_EPS`: how close to the duration a position counts as the end, in seconds. */
const END_EPS = 0.05;

/** The window field that records the position the main video seeks to, at each `seeking` event. */
interface SeekWindow {
  __seekTargets?: Array<number>;
}

/** A keyboard-operable control of the player: its accessible name, its locator and its box. */
interface PlayerControl {
  name: string;
  locator: Locator;
  box: { x: number; y: number; width: number; height: number };
}

/** The `progressValue` text of the seek slider for the given `m:ss` times. */
function progressValueText(current: string, total: string): string {
  return messageOf('components', 'video.progressValue').replace('{current}', current).replace('{total}', total);
}

/**
 * Pause the main video with the controls' own pause button, pressed by keyboard once the page's post-navigation focus has run, so the player knows the video should stay paused.
 */
async function pauseFromControls(page: Page): Promise<void> {
  const pauseButton = page
    .getByTestId(testIds.shared.video)
    .getByRole('button', { name: messageOf('components', 'video.pause'), exact: true });
  await focusAfterNavigationFocus(page, pauseButton);
  await page.keyboard.press('Enter');
  await expect.poll(() => isPaused(mainVideoOf(page)), { timeout: 15_000 }).toBe(true);
}

/** The main video's playback position. */
async function mainCurrentTime(page: Page): Promise<number> {
  return mainVideoOf(page).evaluate((element: HTMLVideoElement) => element.currentTime);
}

/** Press `key` on the focused seek slider and wait for the paused main video to reach `expected` seconds. */
async function seekByKey(page: Page, key: string, expected: number): Promise<void> {
  await page.keyboard.press(key);
  await expect
    .poll(async () => Math.abs((await mainCurrentTime(page)) - expected), {
      message: `${key} seeks to ${expected} s`,
      timeout: 5_000
    })
    .toBeLessThanOrEqual(END_EPS);
  expect(await isPaused(mainVideoOf(page))).toBe(true);
}

/**
 * The player's visible buttons and its seek slider, whatever their tab index, in visual order: top to bottom by row, then left to right. The tap zones are hidden from assistive technology and left out.
 */
async function controlsInVisualOrder(page: Page): Promise<Array<PlayerControl>> {
  const player = page.getByTestId(testIds.shared.video);
  const controls = new Array<PlayerControl>();
  for (const locator of await player.getByRole('button').or(player.getByRole('slider')).all()) {
    if (!(await locator.isVisible())) continue;
    const box = await locator.boundingBox();
    if (!box) continue;
    controls.push({ name: (await locator.getAttribute('aria-label')) ?? '', locator, box });
  }
  const centreY = ({ box }: PlayerControl): number => box.y + box.height / 2;
  return controls.sort((a, b) =>
    Math.abs(centreY(a) - centreY(b)) > Math.min(a.box.height, b.box.height) / 2
      ? centreY(a) - centreY(b)
      : a.box.x - b.box.x
  );
}

/** Record in `window.__seekTargets` the position the main video seeks to, from now on. */
async function recordSeekTargets(page: Page): Promise<void> {
  await mainVideoOf(page).evaluate((element: HTMLVideoElement) => {
    const target = window as unknown as SeekWindow;
    target.__seekTargets = [];
    element.addEventListener('seeking', () => target.__seekTargets!.push(element.currentTime));
  });
}

/** The positions the main video has sought to since {@link recordSeekTargets}. */
async function seekTargets(page: Page): Promise<Array<number>> {
  return page.evaluate(() => (window as unknown as SeekWindow).__seekTargets ?? []);
}

/**
 * Tap the player at the height of the drawn bottom cue: in the left, middle or right third, the middle tap on the cue itself. The caption layer lies over the tap zones there.
 */
async function tapAtCueHeight(page: Page, zone: -1 | 0 | 1): Promise<void> {
  const cue = await bottomCueOf(page).boundingBox();
  const player = await page.getByTestId(testIds.shared.video).boundingBox();
  expect(cue, 'a drawn cue').not.toBeNull();
  expect(player, 'the player box').not.toBeNull();
  const x = zone === 0 ? cue!.x + cue!.width / 2 : player!.x + player!.width * (zone < 0 ? 1 / 6 : 5 / 6);
  await page.touchscreen.tap(x, cue!.y + cue!.height / 2);
}

/**
 * Wait until the player counts its video as playing, which it shows by naming its play button Pause. Until then, as just after a restart or a jump, a tap zone takes the Play action: a side tap plays instead of jumping, and a central tap plays instead of pausing.
 */
async function expectPlayerShowsPause(page: Page): Promise<void> {
  await expect(
    page
      .getByTestId(testIds.shared.video)
      .getByRole('button', { name: messageOf('components', 'video.pause'), exact: true })
  ).toBeVisible({ timeout: 5_000 });
}

/** Tap a side zone of the playing video and check that the video seeks forward (`1`) or back (`-1`) from where it was. */
async function expectSideTapSeeks(page: Page, zone: -1 | 1): Promise<void> {
  await expectPlayerShowsPause(page);
  const seeksBefore = (await seekTargets(page)).length;
  const timeBefore = await mainCurrentTime(page);
  await tapAtCueHeight(page, zone);
  await expect.poll(async () => (await seekTargets(page)).length, { timeout: 5_000 }).toBeGreaterThan(seeksBefore);
  const target = (await seekTargets(page)).at(-1)!;
  if (zone > 0) expect(target).toBeGreaterThan(timeBefore);
  else expect(target).toBeLessThan(timeBefore);
}

// Each test walks its own fresh page, so the tests share no state and a failure in one does not skip the others.
test.describe('perm-question-video (keyboard and touch walk — unauthenticated)', () => {
  test('the seek slider moves the video by arrow, page, Home and End keys and speaks its value', async ({ page }) => {
    const video = createVideoReader(page);
    const slider = page.getByTestId(testIds.shared.videoSeek);
    await serveVideoMedia(page, { overrides: { q1: 'main-16x9-8s' } });

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await pauseFromControls(page);
    await expect(slider).toBeEnabled({ timeout: 15_000 });
    const duration = await mainVideoOf(page).evaluate((element: HTMLVideoElement) => element.duration);
    expect(Math.floor(duration)).toBe(8);
    await slider.focus();
    await expect(slider).toBeFocused();

    await seekByKey(page, 'End', duration);
    await seekByKey(page, 'Home', 0);
    await expect(slider).toHaveAttribute('aria-valuetext', progressValueText('0:00', '0:08'));
    await seekByKey(page, 'ArrowRight', 5);
    await seekByKey(page, 'ArrowLeft', 0);
    await seekByKey(page, 'PageUp', duration / 10);
    await expect(slider).toBeFocused();
  });

  test('keyboard: Tab reaches every video control and the seek slider in order, none skipped', async ({ page }) => {
    const video = createVideoReader(page);
    await serveVideoMedia(page, { overrides: { q1: 'main-16x9-8s' } });

    await walkToQuestion(page, 'q1');
    await video.expectVideo(true);
    await pauseFromControls(page);

    const controls = await controlsInVisualOrder(page);
    const names = controls.map(({ name }) => name);
    expect(names).toContain(messageOf('components', 'video.progressLabel'));
    expect(new Set(names).size, `every control has its own name: ${names.join(', ')}`).toBe(names.length);

    await controls[0].locator.focus();
    const focused = [await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')];
    for (let press = 1; press < controls.length; press++) {
      await page.keyboard.press('Tab');
      focused.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''));
    }
    expect(focused).toEqual(names);
  });

  test('320 px: every video control is reachable without horizontal scrolling', async ({ page }) => {
    const video = createVideoReader(page);
    await page.setViewportSize({ width: 320, height: 640 });

    await walkToQuestion(page, 'q1', { awaitConsentClosed: true });
    await video.expectVideo(true);
    await expect(page.getByTestId(testIds.shared.videoFullscreenButton)).toBeInViewport({ timeout: 15_000 });

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const controls = await controlsInVisualOrder(page);
    expect(controls.map(({ name }) => name)).toContain(messageOf('components', 'video.progressLabel'));
    for (const { name, locator, box } of controls) {
      await expect(locator, name).toBeVisible();
      expect(box.x, `${name} starts on screen`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} ends on screen`).toBeLessThanOrEqual(320);
    }
  });

  test.describe('on a phone', () => {
    test.use(phoneUse(COMMON_PHONE));

    test("phone: each control's icon sits at the centre of its round button", async ({ page }) => {
      const video = createVideoReader(page);
      await walkToQuestion(page, 'q1', { awaitConsentClosed: true });
      await video.expectVideo(true);
      await expect(page.getByTestId(testIds.shared.videoSettingsButton)).toBeInViewport({ timeout: 15_000 });

      const offsets = await page.getByTestId(testIds.shared.video).evaluate((root) =>
        [...root.querySelectorAll<HTMLButtonElement>('button[aria-label]')]
          .filter((button) => button.offsetParent !== null && button.querySelector('svg'))
          .map((button) => {
            const box = button.getBoundingClientRect();
            const icon = button.querySelector('svg')!.getBoundingClientRect();
            return {
              name: button.getAttribute('aria-label'),
              dx: Math.abs(icon.x + icon.width / 2 - (box.x + box.width / 2)),
              dy: Math.abs(icon.y + icon.height / 2 - (box.y + box.height / 2))
            };
          })
      );
      expect(offsets.length, 'the visible control buttons').toBeGreaterThanOrEqual(5);
      for (const { name, dx, dy } of offsets) {
        expect(dx, `${name}: horizontal offset of the icon`).toBeLessThanOrEqual(0.5);
        expect(dy, `${name}: vertical offset of the icon`).toBeLessThanOrEqual(0.5);
      }
    });

    test('phone touch: the settings, an option and the tap zones respond, and the caption layer does not block the taps', async ({
      page
    }) => {
      const video = createVideoReader(page);
      const settingsButton = page.getByTestId(testIds.shared.videoSettingsButton);
      await serveVideoMedia(page, {
        overrides: { q1: 'main-16x9-8s' },
        captionOverrides: { 'q1-en.vtt': 'eight-cues.vtt' }
      });

      await walkToQuestion(page, 'q1', { awaitConsentClosed: true });
      await video.expectVideo(true);
      await expect(bottomCueOf(page)).toBeVisible({ timeout: 15_000 });
      const sizeBefore = (await drawnCueStyle(page)).fontSize;

      await expect(settingsButton).toBeInViewport({ timeout: 15_000 });
      await settingsButton.tap();
      await expect(settingsDialogOf(page)).toBeVisible();
      const sizeSlider = settingsSliderOf(page, 'video.captionSize');
      await dragSliderTo(page, sizeSlider, 2);
      await expect(sizeSlider).toHaveAttribute('aria-valuetext', '150%');
      await closeSettings(page);
      await expect
        .poll(async () => {
          const style = await drawnCueStyle(page);
          return style.fontSize / style.stackFontSize;
        })
        .toBeCloseTo(1.5, 2);
      expect((await drawnCueStyle(page)).fontSize).not.toBe(sizeBefore);

      await restartMuted(page);
      await recordSeekTargets(page);
      await expect(bottomCueOf(page)).toBeVisible();
      await expectSideTapSeeks(page, 1);
      await expectSideTapSeeks(page, -1);

      await expectPlayerShowsPause(page);
      expect(await isPaused(mainVideoOf(page))).toBe(false);
      await tapAtCueHeight(page, 0);
      await expect.poll(() => isPaused(mainVideoOf(page)), { timeout: 5_000 }).toBe(true);
    });
  });
});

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

    // q2 carries no video — the Layout collapses the player's container.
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

/**
 * Make every document of the page start each View Transition 1.5 s late, while the page stays interactive and the navigation that asked for it stays pending.
 *
 * A real transition starts within a frame of the click; the delay stretches that window so a walk that presses `question-next` again before the previous navigation has committed is caught every time.
 */
async function delayViewTransitions(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = ((callback: ViewTransitionUpdateCallback) => {
      let settle: () => void = () => undefined;
      const finished = new Promise<void>((resolve) => (settle = resolve));
      setTimeout(() => original(callback).finished.then(settle, settle), 1_500);
      return { finished, ready: finished, updateCallbackDone: finished, skipTransition: () => undefined };
    }) as typeof document.startViewTransition;
  });
}

test.describe('perm-question-video (walk — unauthenticated)', () => {
  test('a page transition that starts late does not make the walk to q5 stop short', async ({ page }) => {
    await delayViewTransitions(page);

    await walkToFittedQuestion(page);

    await expect(page.getByTestId(testIds.voter.questions.heading)).toContainText('[QU5-VIDEO]');
  });
});

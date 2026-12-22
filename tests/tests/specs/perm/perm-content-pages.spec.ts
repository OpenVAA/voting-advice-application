/**
 * @file perm-content-pages.spec.ts — the page heroes and the trimmed sections of the voter's content pages: About, Info, Intro and the results.
 *
 * Runs on `perm-content-pages`, whose setup seeds the `perm-content-pages` template: a customization with the voter and the Admin App poster, a light and a dark file each, and no page hero.
 *
 * What it pins:
 * - An About image hero shows the default files and the English alt under `en`, and the Finnish replacement file with the Finnish alt under `fi`.
 * - `about.showOrganizationMatching: false` and `about.showSource: false` trim About, and a translation override with raw HTML and a `javascript:` link renders inert, with `rel="noopener noreferrer"` on a normal link.
 * - A `none` hero on Info shows no hero, and `info.showElectionDate: false` hides the date line.
 * - An intro video hero is loaded in the layout's player with its caption track while the steps stay listed; `intro.showSteps: false` hides them.
 * - A results image hero shows on the results beside the ingress.
 * - A results video hero keeps playing across an entity-tab switch, is paused but still shown when an entity's drawer opens, stays loaded after the drawer closes, and is hidden after leaving the results.
 *
 * Image addresses are derived from the customization the writer stored, read with the service client.
 *
 * Restore: every test writes the stored customization or settings with the service client and puts back, in `finally`, the whole values `beforeAll` read. `beforeAll` writes nothing, so a worker started after a failure reads the same state. The teardown project empties the customization and removes the branding objects.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 *
 * Every test is declared through one test type, so the tests run in the order they are declared, in one worker until a test fails.
 */

import { expect, test } from '@playwright/test';
import { createVideoReader, serveVideoMedia } from '../../fixtures/shared/video.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults, walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { expectPoster, storedImageUrlsOf } from '../../utils/branding';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';
import type { ImageUrls } from '../../utils/branding';

const HERO_ALT = { en: 'E2E page hero', fi: 'E2E-sivun kuva' };
const RESULTS_HERO_ALT = { en: 'E2E results hero' };
const DATE_LINE = /The election date is/;
/** The text of the link the last test adds to leave the results by. */
const LEAVE_LINK = 'Leave the results';

/** A stored video hero on the fixture media: `q1` is served as the eight-second clip with its one-cue track. */
const VIDEO_HERO = {
  type: 'video',
  video: {
    title: { en: 'E2E page video' },
    sources: ['/e2e-placeholder/q1.webm', '/e2e-placeholder/q1.mp4'],
    poster: '/e2e-placeholder/q1-poster.jpg',
    captions: { en: '/e2e-placeholder/q1.vtt' },
    transcript: { en: 'E2E transcript.' },
    aspectRatio: 0.8
  }
};

// reason: the test walks to the results, waits for the clip to advance twice and opens and closes a drawer, so it needs more than the local per-test ceiling.
const RESULTS_VIDEO_TEST_MAX = 180_000;

/** A stored image, as the customization holds it. */
interface StoredImage {
  path: string;
  pathDark?: string;
}

/** The main `<video>` of the layout's player, not its waiting loop. */
function mainVideoOf(page: Page): Locator {
  // eslint-disable-next-line playwright/no-restricted-locators
  return page.getByTestId(testIds.shared.video).locator(`video:not([data-testid="${testIds.shared.videoLoop}"])`);
}

/** The main video's `currentTime`. */
function currentTimeOf(video: Locator): Promise<number> {
  return video.evaluate((element: HTMLVideoElement) => element.currentTime);
}

/** Whether the main video is paused. */
function pausedOf(video: Locator): Promise<boolean> {
  return video.evaluate((element: HTMLVideoElement) => element.paused);
}

/** Wait until the main video's time moves past `after`. */
async function expectAdvancing(video: Locator, after: number): Promise<void> {
  await expect.poll(() => currentTimeOf(video), { timeout: 10_000 }).toBeGreaterThan(after);
}

test.describe('perm-content-pages: page heroes and trimmed sections', () => {
  let client: SupabaseAdminClient;
  let stored: Record<string, unknown>;
  let seededSettings: Record<string, unknown>;
  let poster: StoredImage;
  let adminPoster: StoredImage;
  let posterUrls: ImageUrls;
  let adminPosterUrls: ImageUrls;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    stored = await client.getAppCustomization();
    const settings = await client.getAppSettings();
    if (!settings) throw new Error('perm-content-pages: the project has no settings row');
    seededSettings = settings;
    poster = stored.poster as StoredImage;
    adminPoster = stored.adminPoster as StoredImage;
    const urls = storedImageUrlsOf(stored);
    if (!urls.poster || !urls.adminPoster) throw new Error('perm-content-pages: the dataset stores no poster pair');
    posterUrls = urls.poster;
    adminPosterUrls = urls.adminPoster;
  });

  test.beforeEach(async ({ page }) => {
    page.on('dialog', (dialog) => {
      throw new Error(`a dialog opened: ${dialog.message()}`);
    });
    await serveVideoMedia(page, { overrides: { q1: 'main-16x9-8s' } });
  });

  /** Write `pages` beside the stored customization. */
  async function writePages(pages: Record<string, unknown>, extra: Record<string, unknown> = {}): Promise<void> {
    await client.replaceAppCustomization({ ...stored, ...extra, pages });
  }

  /** Put back the customization and the settings `beforeAll` read. */
  async function restore(): Promise<void> {
    await client.replaceAppCustomization(stored);
    await client.replaceAppSettings(seededSettings);
  }

  test('an About image hero takes the Finnish replacement under fi', async ({ page }) => {
    try {
      await writePages({
        about: {
          hero: {
            type: 'image',
            image: {
              path: poster.path,
              pathDark: poster.pathDark,
              alt: HERO_ALT,
              byLocale: { fi: { path: adminPoster.path } }
            }
          }
        }
      });
      await page.goto(buildRoute({ route: 'About', locale: 'en' }));
      const hero = page.getByTestId(testIds.voter.about.hero);
      await expect(hero).toHaveAttribute('data-hero-type', 'image');
      await expectPoster(page, posterUrls, posterUrls.light, HERO_ALT.en);

      await page.goto(`${localePath('fi')}${buildRoute({ route: 'About', locale: 'fi' })}`);
      await expect(page.getByTestId(testIds.voter.about.hero)).toHaveAttribute('data-hero-type', 'image');
      await expectPoster(page, { light: adminPosterUrls.light }, adminPosterUrls.light, HERO_ALT.fi);
    } finally {
      await restore();
    }
  });

  test('About trims its sections, and a translation override renders inert', async ({ page }) => {
    try {
      await page.goto(buildRoute({ route: 'About', locale: 'en' }));
      await expect(page.getByTestId(testIds.voter.about.organizationMatching)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.about.sourceLink)).toBeVisible();

      await client.updateAppSettings({ about: { showOrganizationMatching: false, showSource: false } });
      const overrides = (stored.translationOverrides ?? {}) as Record<string, unknown>;
      await client.replaceAppCustomization({
        ...stored,
        translationOverrides: {
          ...overrides,
          'about.content': {
            en: 'Hi <strong>s</strong> <img src=x onerror=alert(1)> [bad](javascript:alert(1)) [ok](https://example.org)'
          }
        }
      });
      await page.goto(buildRoute({ route: 'About', locale: 'en' }));
      const content = page.getByTestId(testIds.voter.about.content);
      await expect(content).toContainText('Hi');
      await expect(page.getByTestId(testIds.voter.about.organizationMatching)).toHaveCount(0);
      await expect(page.getByTestId(testIds.voter.about.sourceLink)).toHaveCount(0);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(content.locator('strong')).toHaveCount(1);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(content.locator('img')).toHaveCount(0);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(page.locator('[onerror]')).toHaveCount(0);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(content.locator('a[href^="javascript:"]')).toHaveCount(0);
      const ok = content.getByRole('link', { name: 'ok' });
      await expect(ok).toHaveAttribute('href', 'https://example.org');
      await expect(ok).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(ok).toHaveAttribute('target', '_blank');
    } finally {
      await restore();
    }
  });

  test('Info shows no hero and no election date when both are off', async ({ page }) => {
    try {
      await page.goto(buildRoute({ route: 'Info', locale: 'en' }));
      const list = page.getByTestId(testIds.voter.info.electionList);
      await expect(list).toContainText(DATE_LINE);
      await expect(page.getByTestId(testIds.voter.info.hero)).toBeVisible();

      await writePages({ info: { hero: { type: 'none' } } });
      await client.updateAppSettings({ info: { showElectionDate: false } });
      await page.goto(buildRoute({ route: 'Info', locale: 'en' }));
      // The list renders one paragraph per election for its info text, which this dataset's election leaves empty, and one more for the date. The count shows that the election has loaded: before that the list is empty, and the absence of a date would prove nothing.
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(list.locator('p')).toHaveCount(1);
      await expect(list).not.toContainText(DATE_LINE);
      await expect(page.getByTestId(testIds.voter.info.hero)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('an intro video hero loads beside the steps, and intro.showSteps hides the steps', async ({ page }) => {
    const video = createVideoReader(page);
    try {
      await writePages({ intro: { hero: VIDEO_HERO } });
      await page.goto(buildRoute({ route: 'Intro', locale: 'en' }));
      await video.expectVideo(true);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(mainVideoOf(page).locator('track')).toHaveCount(1);
      await expect(page.getByTestId(testIds.voter.intro.hero)).toHaveCount(0);
      await expect(page.getByTestId(testIds.voter.intro.steps)).toBeVisible();
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      expect(await page.getByTestId(testIds.voter.intro.steps).locator('li').count()).toBeGreaterThan(0);

      await client.updateAppSettings({ intro: { showSteps: false } });
      await page.goto(buildRoute({ route: 'Intro', locale: 'en' }));
      await video.expectVideo(true);
      await expect(page.getByTestId(testIds.voter.intro.page)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.intro.steps)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('the results show an image hero', async ({ page }) => {
    try {
      await writePages({
        results: {
          hero: { type: 'image', image: { path: poster.path, pathDark: poster.pathDark, alt: RESULTS_HERO_ALT } }
        }
      });
      await walkUntilQuestionsIntro(page);
      await answerAndAdvanceToResults(page, 'max');
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.results.hero)).toHaveAttribute('data-hero-type', 'image');
      await expectPoster(page, posterUrls, posterUrls.light, RESULTS_HERO_ALT.en);
      await expect(page.getByTestId(testIds.voter.results.ingress)).not.toBeEmpty();
    } finally {
      await restore();
    }
  });

  test('a results video hero survives tab switches, pauses under the drawer and stops on leaving the results', async ({
    page
  }) => {
    test.setTimeout(RESULTS_VIDEO_TEST_MAX);
    const video = createVideoReader(page);
    const results = createResultsPage(page);
    const main = mainVideoOf(page);
    try {
      await writePages({ results: { hero: VIDEO_HERO } });
      await walkUntilQuestionsIntro(page);
      await answerAndAdvanceToResults(page, 'max');
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.results.hero)).toHaveCount(0);
      await video.expectVideo(true);
      await expectAdvancing(main, 0.3);

      const beforeSwitch = await currentTimeOf(main);
      await results.selectEntityTab('orgs');
      await video.expectVideo(true);
      expect(await pausedOf(main)).toBe(false);
      await expectAdvancing(main, beforeSwitch);

      await results.openEntityDetailsForCard(() => 0);
      await expect.poll(() => pausedOf(main)).toBe(true);
      expect(await main.evaluate((element: HTMLVideoElement) => element.ended)).toBe(false);
      await expect(video.video).toBeVisible();
      await expect(video.container).toBeVisible();
      const pausedAt = await currentTimeOf(main);
      expect(pausedAt).toBeGreaterThan(0);

      await page.keyboard.press('Escape');
      await expect(page.getByTestId(testIds.voter.results.entityDetails)).toBeHidden();
      await expect(video.container).toBeVisible();
      expect(await main.evaluate((element: HTMLVideoElement) => element.currentSrc)).not.toBe('');
      expect(await currentTimeOf(main)).toBeGreaterThanOrEqual(pausedAt);

      // Leave the results by a client-side navigation: SvelteKit handles a click on any same-origin anchor.
      const aboutPath = buildRoute({ route: 'About', locale: 'en' });
      await page.evaluate(
        ({ href, text }) => {
          const link = document.createElement('a');
          link.href = href;
          link.textContent = text;
          (document.getElementById('mainContent') ?? document.body).append(link);
        },
        { href: aboutPath, text: LEAVE_LINK }
      );
      await page.getByRole('link', { name: LEAVE_LINK, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${aboutPath}$`));
      await video.expectVideo(false);
    } finally {
      await restore();
    }
  });
});

/**
 * @file 224-content-pages.throwaway.spec.ts — a throwaway browser proof of the content pages, run once on the `perm-front-page` dataset and parked for Phase 229 to adopt or discard.
 *
 * Runs under `perm-front-page` through an uncommitted widening of that project's `specMatch`. Each test writes the stored customization or settings with the service client and restores the values `beforeAll` read in `finally`. Both this file and `perm-front-page.spec.ts` write the one settings row, so the project must run them in one worker (`workers: 1` on its chain entry): run side by side, this file's restore undoes a setting the other file's test has just written.
 *
 * What it proves:
 * 1. An About image hero shows the default files and the English alt under `en`, and the Finnish replacement file with the Finnish alt under `fi`.
 * 2. `about.showOrganizationMatching: false` and `about.showSource: false` trim About, and an override with raw HTML and a `javascript:` link renders inert, with `rel="noopener noreferrer"` on a normal link.
 * 3. A `none` hero on Info shows no hero, and `info.showElectionDate: false` hides the date lines.
 * 4. An intro video hero plays in the layout's player with its caption track while the steps stay listed; `intro.showSteps: false` hides them.
 * 5. A results image hero shows in the results hero figure above the ingress.
 * 6. A results video hero keeps playing across an entity-tab switch, is paused but still shown when an entity's drawer opens, stays loaded after the drawer closes, and is hidden after leaving the results.
 *
 * Rigidity contract: every assertion is HARD.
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

const HERO_ALT = { en: 'Throwaway hero in English', fi: 'Throwaway hero suomeksi' };
const RESULTS_HERO_ALT = { en: 'Throwaway results hero' };
const DATE_LINE = /The election date is/;

/** A stored video hero on the fixture media: `q1` is served as the eight-second clip with its one-cue track. */
const VIDEO_HERO = {
  type: 'video',
  video: {
    title: { en: 'Throwaway page video' },
    sources: ['/e2e-placeholder/q1.webm', '/e2e-placeholder/q1.mp4'],
    poster: '/e2e-placeholder/q1-poster.jpg',
    captions: { en: '/e2e-placeholder/q1.vtt' },
    transcript: { en: 'Throwaway transcript.' },
    aspectRatio: 0.8
  }
};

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

test.describe.configure({ mode: 'serial' });

test.describe('224 throwaway: content pages', () => {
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
    if (!settings) throw new Error('224 throwaway: the project has no settings row');
    seededSettings = settings;
    poster = stored.poster as StoredImage;
    adminPoster = stored.adminPoster as StoredImage;
    const urls = storedImageUrlsOf(stored);
    if (!urls.poster || !urls.adminPoster) throw new Error('224 throwaway: the dataset stores no poster pair');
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

  test('1. an About image hero takes the Finnish replacement under fi', async ({ page }) => {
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
      const hero = page.getByTestId('voter-about-hero');
      await expect(hero).toHaveAttribute('data-hero-type', 'image');
      await expectPoster(page, posterUrls, posterUrls.light, HERO_ALT.en);

      await page.goto(`${localePath('fi')}${buildRoute({ route: 'About', locale: 'fi' })}`);
      await expect(page.getByTestId('voter-about-hero')).toHaveAttribute('data-hero-type', 'image');
      await expectPoster(page, { light: adminPosterUrls.light }, adminPosterUrls.light, HERO_ALT.fi);
    } finally {
      await restore();
    }
  });

  test('2. About trims its sections, and an override renders inert', async ({ page }) => {
    try {
      await page.goto(buildRoute({ route: 'About', locale: 'en' }));
      await expect(page.getByTestId(testIds.voter.about.organizationMatching)).toBeVisible();
      await expect(page.getByTestId('voter-about-source-link')).toBeVisible();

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
      await expect(page.getByTestId('voter-about-source-link')).toHaveCount(0);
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

  test('3. Info with no hero and no date lines', async ({ page }) => {
    try {
      await page.goto(buildRoute({ route: 'Info', locale: 'en' }));
      const list = page.getByTestId(testIds.voter.info.electionList);
      await expect(list).toContainText(DATE_LINE);
      await expect(page.getByTestId('voter-info-hero')).toBeVisible();

      await writePages({ info: { hero: { type: 'none' } } });
      await client.updateAppSettings({ info: { showElectionDate: false } });
      await page.goto(buildRoute({ route: 'Info', locale: 'en' }));
      // The dataset's election has no info text, so without its date line the list renders no visible text.
      await expect(list).toBeAttached();
      await expect(list).not.toContainText(DATE_LINE);
      await expect(page.getByTestId('voter-info-hero')).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test('4. an intro video hero plays with the steps listed, and intro.showSteps hides them', async ({ page }) => {
    const video = createVideoReader(page);
    try {
      await writePages({ intro: { hero: VIDEO_HERO } });
      await page.goto(buildRoute({ route: 'Intro', locale: 'en' }));
      await video.expectVideo(true);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await expect(mainVideoOf(page).locator('track')).toHaveCount(1);
      await expect(page.getByTestId('voter-intro-hero')).toHaveCount(0);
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

  test('5. a results image hero', async ({ page }) => {
    try {
      await writePages({
        results: {
          hero: { type: 'image', image: { path: poster.path, pathDark: poster.pathDark, alt: RESULTS_HERO_ALT } }
        }
      });
      await walkUntilQuestionsIntro(page);
      await answerAndAdvanceToResults(page, 'max');
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId('voter-results-hero')).toHaveAttribute('data-hero-type', 'image');
      await expectPoster(page, posterUrls, posterUrls.light, RESULTS_HERO_ALT.en);
      await expect(page.getByTestId('voter-results-ingress')).not.toBeEmpty();
    } finally {
      await restore();
    }
  });

  test('6. a results video hero survives tab switches and pauses under the drawer', async ({ page }) => {
    test.setTimeout(180_000);
    const video = createVideoReader(page);
    const results = createResultsPage(page);
    const main = mainVideoOf(page);
    try {
      await writePages({ results: { hero: VIDEO_HERO } });
      await walkUntilQuestionsIntro(page);
      await answerAndAdvanceToResults(page, 'max');
      await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible();
      await expect(page.getByTestId('voter-results-hero')).toHaveCount(0);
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
      await page.evaluate((href) => {
        const link = document.createElement('a');
        link.href = href;
        link.id = 'throwaway-leave-results';
        link.textContent = 'leave';
        (document.getElementById('mainContent') ?? document.body).append(link);
      }, aboutPath);
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      await page.locator('#throwaway-leave-results').click();
      await expect(page).toHaveURL(new RegExp(`${aboutPath}$`));
      await video.expectVideo(false);
    } finally {
      await restore();
    }
  });
});

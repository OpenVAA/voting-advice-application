/**
 * @file perm-front-page.spec.ts — the Voter App front page, its link preview and sharing, and the login posters.
 *
 * Runs on `perm-front-page`, whose setup seeds the `perm-front-page` template: the front page lists the steps of `/intro` and Start skips `/intro` (`frontPage.showSteps`, `frontPage.skipIntro`), the header shows the share action (`header.showShare`), and the customization stores the logo, the voter poster pair with its alt, a share image with its alt, the Contestant App poster, the Admin App poster pair, two partner logos and overrides of the ingress and the share texts.
 *
 * What it pins:
 * - With no script, the front page shows the poster with its alt, the title, the overridden ingress, its test-id contract and the partner logos; after hydration it lists the same steps as `/intro`, item for item.
 * - At desktop width the front page draws its poster no wider than the file it shows.
 * - Start leads where `/intro`'s Continue leads, and `/intro` stays reachable by its URL.
 * - Under `fi`, the partner with a Finnish replacement shows the replacement file, and every partner link opens a new tab with `rel="noopener noreferrer"`.
 * - With no script, the front page and a deep page carry the overridden share title and description, the stored share image as an absolute address with its alt, the localized front page as `og:url` and a large-image Twitter card; with no share image stored the preview takes the poster, and with neither the shipped 1200 × 630 default.
 * - The share button hands the front page's address to `navigator.share` when there is one, and otherwise copies it and announces it for 4 s; `header.showShare: false` hides it.
 * - At 320 px the toast that shows the copied link is painted above the page.
 * - With no script, the Contestant App and Admin App logins show their stored posters, the Admin App's dark file in the dark scheme, the header logo and the partner logos.
 * - axe finds no violation on the front page in light and in a born-dark context.
 * - At 320 px the front page with its steps, its partner logos and a publisher logo twelve times as wide as high does not scroll sideways or cut a text, and the logo stays clear of the share button.
 * - By keyboard: the Tab key passes the top bar's controls in their visual order, each with a visible focus outline, and Enter on Share copies the link and announces it.
 *
 * Expected values are derived, never copied: texts from the template's exported inputs and the message catalogue, addresses from the customization the writer stored, read with the service client.
 *
 * Restore layers: the tests that write restore what they changed in `finally`; the last describe's `afterAll` puts back the seeded settings and empties the `customization` column; the teardown project empties it and removes the branding objects; and the next setup replaces the settings row and empties the column. The hook sits on the last describe, which holds the last test, so it runs once that test has run; a worker started after a failure re-reads the seeded state in `beforeAll`, which writes nothing.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise. The one soft assertion that can fire here is not this file's: `assertAxeScan` reports its raw-i18n-key verdict softly on its own account.
 *
 * Every test is declared through one test type, so the tests run in the order they are declared, in one worker until a test fails.
 */

import {
  PERM_FRONT_PAGE_CUSTOMIZATION,
  PERM_FRONT_PAGE_OVERRIDES,
  PERM_FRONT_PAGE_PARTNERS,
  PERM_FRONT_PAGE_SHARE_ALT
} from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { waitForNavigationFocusReset } from '../../helpers';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import { expectHeaderLogo, expectPoster, publicAssetUrl, storedImageUrlsOf } from '../../utils/branding';
import { buildRoute } from '../../utils/buildRoute';
import {
  homePath,
  partnerImageUrl,
  readPreviewTags,
  readSharedData,
  removeNativeShare,
  stepTexts,
  stubNativeShare,
  withoutMembers
} from '../../utils/frontPage';
import { expectFocusOutline, tabTo } from '../../utils/keyboardWalk';
import { messageOf } from '../../utils/messages';
import { attachFullPage } from '../../utils/pageScreenshot';
import { NARROW_PHONE, phoneUse } from '../../utils/phoneViewports';
import { shareToastOnTop } from '../../utils/shareToast';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';
import type { RawAxeRoute } from '../../utils/axeScan';
import type { ImageUrls } from '../../utils/branding';

const HOME_ROUTE = homePath('en');
const FI_HOME_ROUTE = homePath('fi');
const INTRO_ROUTE = buildRoute({ route: 'Intro', locale: 'en' });
const CONTESTANT_LOGIN_ROUTE = buildRoute({ route: 'ContestantAppLogin', locale: 'en' });
const ADMIN_LOGIN_ROUTE = buildRoute({ route: 'AdminAppLogin', locale: 'en' });

const TITLE = messageOf('dynamic', 'appName');
const INGRESS = PERM_FRONT_PAGE_OVERRIDES['dynamic.frontPage.ingress'].en;
const SHARE_TITLE = PERM_FRONT_PAGE_OVERRIDES['dynamic.share.title'].en;
const SHARE_DESCRIPTION = PERM_FRONT_PAGE_OVERRIDES['dynamic.share.description'].en;
const LINK_COPIED = messageOf('components', 'share.linkCopied');
const POSTER_ALT = PERM_FRONT_PAGE_CUSTOMIZATION.poster?.alt?.en ?? '';
const CONTESTANT_POSTER_ALT = PERM_FRONT_PAGE_CUSTOMIZATION.contestantPoster?.alt?.en ?? '';
const ADMIN_POSTER_ALT = PERM_FRONT_PAGE_CUSTOMIZATION.adminPoster?.alt?.en ?? '';

/** The partner logos that link somewhere, in display order. */
const LINKED_PARTNERS = PERM_FRONT_PAGE_PARTNERS.filter((partner) => partner.href);
/** The partner logo with a Finnish replacement image. */
const REPLACED_PARTNER = PERM_FRONT_PAGE_PARTNERS.findIndex((partner) => partner.byLocale?.fi);

/** The shipped link preview image and its size. */
const SHARE_DEFAULT_PATH = '/images/share-default.png';
const SHARE_DEFAULT_SIZE = { width: '1200', height: '630' };

/** How long the copy status stays shown, and the margin a check that it has cleared allows on top. */
const SHARE_STATUS_MS = 4000;
const SHARE_STATUS_MARGIN_MS = 2000;

/** A publisher logo twelve times as wide as high, a name in block letters as many publishers have. */
const WIDE_LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 100" width="1200" height="100"><rect width="100" height="100" fill="#c2185b"/><text x="130" y="78" font-family="sans-serif" font-size="80" font-weight="700" textLength="1060" lengthAdjust="spacingAndGlyphs" fill="#333">The National Broadcasting Daily</text></svg>';

const FRONT_PAGE_SCAN: RawAxeRoute = {
  name: 'front-page',
  fixture: 'raw',
  routeId: 'Home',
  contentTestId: testIds.voter.home.steps
};

/** The stored images the tests read, each required to be stored. */
interface FrontPageImages {
  logo: ImageUrls;
  poster: ImageUrls;
  contestantPoster: ImageUrls;
  adminPoster: ImageUrls;
  shareImage: ImageUrls;
}

/**
 * Read the stored images off the customization, failing by name when one is missing.
 */
function frontPageImagesOf(stored: Record<string, unknown>): FrontPageImages {
  const urls = storedImageUrlsOf(stored);
  const required = (image: ImageUrls | undefined, member: string): ImageUrls => {
    if (!image) throw new Error(`perm-front-page: the stored customization has no ${member}`);
    return image;
  };
  return {
    logo: required(urls.logo, 'publisherLogo'),
    poster: required(urls.poster, 'poster'),
    contestantPoster: required(urls.contestantPoster, 'contestantPoster'),
    adminPoster: required(urls.adminPoster, 'adminPoster'),
    shareImage: required(urls.shareImage, 'shareImage')
  };
}

/**
 * Open the front page with script and wait until it has its election data, which the steps render from.
 */
async function openHydratedHome(page: Page): Promise<void> {
  await page.goto(HOME_ROUTE);
  await expect(page.getByTestId(testIds.voter.home.steps)).toBeVisible();
}

/**
 * Wait until the first question is shown and return the page's path. The dataset hides the questions intro, so `/questions` replaces itself with the first question's address once it mounts; the path is read only after that.
 */
async function questionPagePath(page: Page): Promise<string> {
  await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible();
  return new URL(page.url()).pathname;
}

/**
 * The absolute address of the front page in a locale, on the origin the page was served from.
 */
function frontPageUrl(page: Page, locale: string): string {
  return new URL(homePath(locale), new URL(page.url()).origin).href;
}

/**
 * The top bar's visible buttons and links, from left to right as they are drawn.
 */
async function topBarControlsInVisualOrder(page: Page): Promise<Array<Locator>> {
  const bar = page.getByRole('banner');
  const boxes = new Array<{ control: Locator; x: number }>();
  for (const control of await bar.getByRole('button').or(bar.getByRole('link')).all()) {
    const box = await control.boundingBox();
    if (box) boxes.push({ control, x: box.x });
  }
  return boxes.sort((a, b) => a.x - b.x).map(({ control }) => control);
}

test.describe('perm-front-page: the front page, its link preview and sharing', () => {
  let client: SupabaseAdminClient;
  let stored: Record<string, unknown>;
  let seededSettings: Record<string, unknown>;
  let images: FrontPageImages;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    stored = await client.getAppCustomization();
    seededSettings = await client.requireAppSettings();
    images = frontPageImagesOf(stored);
  });

  test.describe('with no script', () => {
    test.use({ javaScriptEnabled: false });

    test('the front page renders its content with no script', async ({ page }) => {
      await page.goto(HOME_ROUTE);
      await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible();
      await expectPoster(page, images.poster, images.poster.light, POSTER_ALT);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
      await expect(page.getByTestId(testIds.voter.home.page)).toContainText(INGRESS);
      await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.home.infoLink)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.home.aboutLink)).toBeVisible();
      await expect(page.getByTestId(testIds.voter.home.partnerLogo)).toHaveCount(PERM_FRONT_PAGE_PARTNERS.length);
    });
  });

  test('the front page poster is drawn no wider than its file at desktop width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(HOME_ROUTE);
    const poster = page.getByRole('img', { name: POSTER_ALT });
    const naturalWidth = () => poster.evaluate((image: HTMLImageElement) => image.naturalWidth);
    await expect.poll(naturalWidth, { message: 'the poster did not load' }).toBeGreaterThan(0);

    const drawnWidth = (await poster.boundingBox())?.width ?? 0;
    expect(drawnWidth, 'the poster is not drawn').toBeGreaterThan(0);
    expect(drawnWidth, 'the poster is drawn wider than its file').toBeLessThanOrEqual(await naturalWidth());
  });

  test('the front page steps equal the intro steps', async ({ page }) => {
    await openHydratedHome(page);
    const homeSteps = await stepTexts(page, testIds.voter.home.steps);

    await page.goto(INTRO_ROUTE);
    await expect(page.getByTestId(testIds.voter.intro.steps)).toBeVisible();
    const introSteps = await stepTexts(page, testIds.voter.intro.steps);

    expect(homeSteps.length).toBeGreaterThanOrEqual(3);
    expect(homeSteps).toEqual(introSteps);
  });

  test('Start skips the intro and lands where Continue leads', async ({ page }) => {
    await page.goto(INTRO_ROUTE);
    await expect(page.getByTestId(testIds.voter.intro.steps)).toBeVisible();
    const introPath = new URL(page.url()).pathname;
    const continueButton = page.getByTestId(testIds.voter.intro.startButton);
    const continueHref = await continueButton.getAttribute('href');
    await continueButton.click();
    await page.waitForURL((url) => url.pathname !== introPath);
    const continuePath = await questionPagePath(page);

    await openHydratedHome(page);
    const startButton = page.getByTestId(testIds.voter.home.startButton);
    await expect(startButton).toHaveAttribute('href', continueHref ?? '');
    await startButton.click();
    expect(await questionPagePath(page)).toBe(continuePath);

    await page.goto(INTRO_ROUTE);
    await expect(page.getByTestId(testIds.voter.intro.steps)).toBeVisible();
  });

  test('partner logos use the locale replacement and safe links', async ({ page }) => {
    await page.goto(FI_HOME_ROUTE);
    const logos = page.getByTestId(testIds.voter.home.partnerLogo);
    await expect(logos).toHaveCount(PERM_FRONT_PAGE_PARTNERS.length);

    const replaced = PERM_FRONT_PAGE_PARTNERS[REPLACED_PARTNER];
    await expect(logos.nth(REPLACED_PARTNER).getByRole('img')).toHaveAttribute(
      'src',
      partnerImageUrl(stored, replaced.id, 'fi')
    );
    await expect(logos.first().getByRole('img')).toHaveAttribute('alt', PERM_FRONT_PAGE_PARTNERS[0].alt?.fi ?? '');

    const links = page.getByTestId(testIds.voter.home.partnerLogos).getByRole('link');
    await expect(links).toHaveCount(LINKED_PARTNERS.length);
    for (const [index, partner] of LINKED_PARTNERS.entries()) {
      const link = links.nth(index);
      await expect(link).toHaveAttribute('href', partner.href ?? '');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
      await expect(link).toHaveAttribute('rel', /\bnoreferrer\b/);
    }
  });

  test.describe('link preview with no script', () => {
    test.use({ javaScriptEnabled: false });

    test('link-preview tags are server-rendered on the front page and a deep page', async ({ page }) => {
      for (const route of [HOME_ROUTE, INTRO_ROUTE]) {
        await page.goto(route);
        await expect(page.getByTestId(testIds.shared.navigation.menuToggle)).toBeVisible();
        const tags = await readPreviewTags(page);
        expect(tags, route).toMatchObject({
          'og:title': SHARE_TITLE,
          'og:description': SHARE_DESCRIPTION,
          'og:image': images.shareImage.light,
          'og:image:alt': PERM_FRONT_PAGE_SHARE_ALT.en,
          'og:url': frontPageUrl(page, 'en'),
          'twitter:card': 'summary_large_image',
          'twitter:title': SHARE_TITLE
        });
        expect(new URL(tags['og:image']).protocol, route).toMatch(/^https?:$/);
        expect(tags['og:image:width'], route).toBeUndefined();
      }
    });
  });

  test('share uses the native share sheet when it exists', async ({ page }) => {
    await stubNativeShare(page);
    await openHydratedHome(page);
    await page.getByTestId(testIds.shared.header.share).click();

    await expect
      .poll(() => readSharedData(page))
      .toEqual({
        title: SHARE_TITLE,
        text: SHARE_DESCRIPTION,
        url: frontPageUrl(page, 'en')
      });
    await expect(page.getByTestId(testIds.shared.header.shareStatus)).toHaveText('');
  });

  test.describe('without a share sheet', () => {
    test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

    test('share copies the link when there is no share sheet', async ({ page }) => {
      await removeNativeShare(page);
      await openHydratedHome(page);
      const status = page.getByTestId(testIds.shared.header.shareStatus);
      await page.getByTestId(testIds.shared.header.share).click();

      await expect(status).toHaveText(LINK_COPIED);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(frontPageUrl(page, 'en'));
      await expect.poll(() => status.textContent(), { timeout: SHARE_STATUS_MS + SHARE_STATUS_MARGIN_MS }).toBe('');
    });

    test('keyboard: Tab walks the top bar in visual order, and Enter on Share copies the link and says so', async ({
      page
    }, testInfo) => {
      await removeNativeShare(page);
      await openHydratedHome(page);
      await waitForNavigationFocusReset(page);
      const share = page.getByTestId(testIds.shared.header.share);
      const status = page.getByTestId(testIds.shared.header.shareStatus);
      const menuToggle = page.getByTestId(testIds.shared.navigation.menuToggle);
      const controls = await topBarControlsInVisualOrder(page);
      expect(controls.length).toBeGreaterThanOrEqual(2);

      // Focus is on the page's heading, below the bar, so the walk goes back to the bar's first control and then forward through it.
      await tabTo(page, menuToggle, 'the menu button', { backwards: true });
      for (const [index, control] of controls.entries()) {
        await expect(control, `control ${index + 1} of the top bar`).toBeFocused();
        await expectFocusOutline(control, `control ${index + 1} of the top bar`);
        await page.keyboard.press('Tab');
      }

      await tabTo(page, share, 'the share button', { backwards: true });
      await page.keyboard.press('Enter');
      await expect(status).toHaveText(LINK_COPIED);
      await expect(status).toHaveAttribute('role', 'status');
      await expect(share).toBeFocused();
      await attachFullPage(page, testInfo, 'keyboard-front-page-share');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(frontPageUrl(page, 'en'));
    });
  });

  test.describe('without a share sheet, on a phone 320 px wide', () => {
    test.use({ ...phoneUse(NARROW_PHONE), permissions: ['clipboard-read', 'clipboard-write'] });

    test('320 px: the toast of a copied link is painted above the page', async ({ page }) => {
      await removeNativeShare(page);
      await openHydratedHome(page);
      await page.getByTestId(testIds.shared.header.share).click();
      await expect.poll(() => shareToastOnTop(page)).toBe(true);
    });
  });

  test.describe('login posters with no script', () => {
    test.use({ javaScriptEnabled: false });

    test('the login pages show their posters, the logo and the partner logos', async ({ page }) => {
      await page.goto(CONTESTANT_LOGIN_ROUTE);
      await expect(page.getByTestId(testIds.contestant.login.page)).toBeVisible();
      await expectPoster(page, images.contestantPoster, images.contestantPoster.light, CONTESTANT_POSTER_ALT);
      await expectHeaderLogo(page, images.logo.light);
      await expect(page.getByTestId(testIds.voter.home.partnerLogo)).toHaveCount(PERM_FRONT_PAGE_PARTNERS.length);

      await page.goto(ADMIN_LOGIN_ROUTE);
      await expect(page.getByTestId(testIds.shared.account.password.field)).toBeVisible();
      await expectPoster(page, images.adminPoster, images.adminPoster.light, ADMIN_POSTER_ALT);
      await expectHeaderLogo(page, images.logo.light);
      await expect(page.getByTestId(testIds.voter.home.partnerLogo)).toHaveCount(PERM_FRONT_PAGE_PARTNERS.length);

      await page.emulateMedia({ colorScheme: 'dark' });
      await page.reload();
      await expect(page.getByTestId(testIds.shared.account.password.field)).toBeVisible();
      await expectPoster(page, images.adminPoster, images.adminPoster.dark ?? '', ADMIN_POSTER_ALT);
      await expectHeaderLogo(page, images.logo.dark ?? '');
    });
  });

  test('showShare off hides the share button', async ({ page }) => {
    await openHydratedHome(page);
    await expect(page.getByTestId(testIds.shared.header.share)).toBeVisible();

    try {
      await client.updateAppSettings({ header: { showShare: false } });
      await openHydratedHome(page);
      await expect(page.getByTestId(testIds.shared.header.share)).toHaveCount(0);
    } finally {
      await client.updateAppSettings({ header: { showShare: true } });
    }
  });

  test.describe('preview image fallbacks with no script', () => {
    test.use({ javaScriptEnabled: false });

    test('the preview image falls back to the poster, then to the default', async ({ page }) => {
      try {
        await client.replaceAppCustomization(withoutMembers(stored, ['shareImage']));
        await page.goto(HOME_ROUTE);
        await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible();
        expect(await readPreviewTags(page)).toMatchObject({
          'og:image': images.poster.light,
          'og:image:alt': POSTER_ALT
        });

        await client.replaceAppCustomization(withoutMembers(stored, ['shareImage', 'poster']));
        await page.goto(HOME_ROUTE);
        await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible();
        const tags = await readPreviewTags(page);
        expect(tags).toMatchObject({
          'og:image': new URL(SHARE_DEFAULT_PATH, new URL(page.url()).origin).href,
          'og:image:width': SHARE_DEFAULT_SIZE.width,
          'og:image:height': SHARE_DEFAULT_SIZE.height
        });
        expect(tags['og:image:alt']).toBeUndefined();
      } finally {
        await client.replaceAppCustomization(stored);
      }
      expect(await client.getAppCustomization()).toEqual(stored);
    });
  });

  test.describe('on a phone 320 px wide', () => {
    test.use(phoneUse(NARROW_PHONE));

    test('320 px: the steps, the partner logos and a wide publisher logo fit the screen', async ({
      page
    }, testInfo) => {
      const geometry = createPageGeometry(page);
      const logoPath = await client.uploadBrandingAsset(new TextEncoder().encode(WIDE_LOGO), 'svg');
      try {
        await client.replaceAppCustomization({ ...stored, publisherLogo: { path: logoPath } });
        await openHydratedHome(page);
        await expectHeaderLogo(page, publicAssetUrl(logoPath));
        await expect(page.getByTestId(testIds.voter.home.partnerLogo)).toHaveCount(PERM_FRONT_PAGE_PARTNERS.length);
        const share = page.getByTestId(testIds.shared.header.share);
        await expect(share).toBeVisible();
        await attachFullPage(page, testInfo, 'front-page-320');

        await geometry.expectNoHorizontalOverflow();
        await geometry.expectNothingClipped();
        await geometry.expectContentsWithinViewport(page.getByRole('banner'), 'the top bar');
        await geometry.expectNoOverlap(
          page.getByTestId(testIds.shared.navigation.menuToggle),
          share,
          'the menu button with the logo, and the share button'
        );
      } finally {
        await client.replaceAppCustomization(stored);
        await client.removeStorageObjects([logoPath]);
      }
    });
  });

  test('axe accessibility scan — front page, light', async ({ page }, testInfo) => {
    await page.goto(HOME_ROUTE);
    await assertAxeScan(page, FRONT_PAGE_SCAN, testInfo, FRONT_PAGE_SCAN.name);
  });

  test.describe('the front page in a born-dark context', () => {
    test.use({ colorScheme: 'dark' });

    test.afterAll(async () => {
      await client.replaceAppSettings(seededSettings);
      await client.replaceAppCustomization({});
    });

    test('axe accessibility scan — front page, dark', async ({ page }, testInfo) => {
      await page.goto(HOME_ROUTE);
      await assertDarkThemeApplied(page);
      await assertAxeScan(page, FRONT_PAGE_SCAN, testInfo, `${FRONT_PAGE_SCAN.name}-dark`);
    });
  });
});

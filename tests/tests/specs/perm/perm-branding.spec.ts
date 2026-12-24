/**
 * @file perm-branding.spec.ts — a project's branding on the voter app, from the first server-rendered paint.
 *
 * Runs on `perm-branding`, whose setup writes the brand of the `perm-branding` template: a theme for each scheme, an uploaded font, and a logo, favicon and poster with a dark file each, the header on `base-200`.
 *
 * What it pins:
 * - With no script, in a light and in a born-dark context, the voter home's root sets every theme variable to the derived brand theme, `--font-base` leads with the brand family, the header bar is the brand's `base-200`, both `theme-color` metas carry the brand's `base-200` of their scheme, and the header logo shows the light or the dark file. The default theme never paints.
 * - With script, the same after hydration and after one client navigation, with exactly one `#project-theme` element.
 * - The brand font is loaded from storage, its preloaded face requested once, and no request goes to a host other than the app and Supabase.
 * - The favicon links and the home poster name the uploaded light and dark files, the browser picks the poster's file by scheme, and the poster carries its English alt text.
 * - axe finds no violation on the branded home, first question and results, in light and in a born-dark context, through the shared scan core.
 * - A stored theme that fails contrast is dropped alone: the page has no project colour block, and the brand font and logo still apply.
 *
 * Expected values are derived, never copied: colours from `deriveTheme(PERM_BRANDING_THEME)`, addresses from the customization the writer stored, read with the service client.
 *
 * Restore layers: the last describe's `afterAll` empties the `customization` column, the teardown project empties it and removes the branding objects, and `setupFromTemplate` empties it for every later dataset that declares no customization. The hook sits on the last describe, which holds the last test, so it runs once that test has run; a worker started after a failure re-reads the brand in `beforeAll`, which writes nothing.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise. The one soft assertion that can fire here is not this file's: `assertAxeScan` reports its raw-i18n-key verdict softly on its own account.
 *
 * Every test is declared through one test type, so the tests run in the order they are declared, in one worker until a test fails.
 */

import { deriveTheme, ThemeContrastError } from '@openvaa/app-shared';
import { PERM_BRANDING_POSTER_ALT, PERM_BRANDING_THEME } from '@openvaa/dev-seed';
import { expect, minimalVoterResultsTest as test } from '../../fixtures/voter/minimalVoterResultsPage.fixture';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import {
  brandingUrlsOf,
  expectBrandFavicon,
  expectBrandFont,
  expectHeaderBackground,
  expectHeaderLogo,
  expectPalettePainted,
  expectPoster,
  expectProjectThemeCount,
  expectThemeColors
} from '../../utils/branding';
import { buildRoute } from '../../utils/buildRoute';
import { COLOR_SCHEMES } from '../../utils/nonTextContrast';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { browserSupabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion } from '../../utils/voterNavigation';
import type { ThemeInput } from '@openvaa/app-shared';
import type { Page } from '@playwright/test';
import type { AxeRoute } from '../../utils/axeScan';
import type { BrandingUrls } from '../../utils/branding';
import type { ColorScheme } from '../../utils/nonTextContrast';

const THEME = deriveTheme(PERM_BRANDING_THEME);
const HOME_ROUTE = buildRoute({ route: 'Home', locale: 'en' });

/** The brand's inputs with the light primary set to the light base, which no palette can pass. */
const FAILING_THEME: ThemeInput = {
  ...PERM_BRANDING_THEME,
  light: { ...PERM_BRANDING_THEME.light, primary: PERM_BRANDING_THEME.light['base-100'] }
};

/** The voter surfaces scanned by axe that the runner opens itself. */
const OPENED_SCANS: ReadonlyArray<{ route: AxeRoute; open: (page: Page) => Promise<void> }> = [
  {
    route: { name: 'branded-home', fixture: 'raw', routeId: 'Home', contentTestId: testIds.voter.home.startButton },
    open: async (page) => {
      await page.goto(HOME_ROUTE);
    }
  },
  {
    route: {
      name: 'branded-question',
      fixture: 'raw',
      routeId: 'Question',
      contentTestId: testIds.voter.questions.answerOption
    },
    open: navigateToFirstQuestion
  }
];

/** The results surface, which the minimal results fixture walks to. */
const RESULTS_SCAN: AxeRoute = {
  name: 'branded-results',
  fixture: 'answered',
  contentTestId: testIds.voter.results.card
};

/**
 * Assert the brand's paint of one scheme on the page: every theme variable, the font, the header bar and the header logo.
 */
async function expectBrandedPaint(page: Page, scheme: ColorScheme, urls: BrandingUrls): Promise<void> {
  await expectPalettePainted(page, THEME[scheme]);
  await expectBrandFont(page, urls.fontFamily);
  await expectHeaderBackground(page, THEME[scheme]['base-200']);
  await expectHeaderLogo(page, urls.logo[scheme]);
}

/**
 * The origins of the page's network requests other than the allowed ones. Data and blob addresses are not requests to a host.
 */
function foreignOrigins(requested: ReadonlyArray<string>, allowed: ReadonlyArray<string>): Array<string> {
  return requested
    .map((url) => new URL(url))
    .filter((url) => url.protocol === 'http:' || url.protocol === 'https:')
    .map((url) => url.origin)
    .filter((origin) => !allowed.includes(origin));
}

test.describe('perm-branding: the project brand on the voter app', () => {
  let client: SupabaseAdminClient;
  let stored: Record<string, unknown>;
  let urls: BrandingUrls;

  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    stored = await client.getAppCustomization();
    urls = brandingUrlsOf(stored);
  });

  for (const scheme of COLOR_SCHEMES) {
    test.describe(`first paint with no script, ${scheme}`, () => {
      test.use({ javaScriptEnabled: false, colorScheme: scheme });

      test(`the voter home paints the brand with no script (${scheme})`, async ({ page }) => {
        await page.goto(HOME_ROUTE);
        await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();
        await expectBrandedPaint(page, scheme, urls);
        await expectThemeColors(page, { light: THEME.light['base-200'], dark: THEME.dark['base-200'] });
      });
    });

    test.describe(`after hydration and one client navigation, ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test(`the brand holds after hydration and a client navigation (${scheme})`, async ({ page }) => {
        await page.goto(HOME_ROUTE);
        const startButton = page.getByTestId(testIds.voter.home.startButton);
        await expect(startButton).toBeVisible();
        await expectBrandedPaint(page, scheme, urls);
        await expectProjectThemeCount(page, 1);

        await startButton.click();
        await expect(page.getByTestId(testIds.voter.intro.page)).toBeVisible();
        await expectBrandedPaint(page, scheme, urls);
        await expectProjectThemeCount(page, 1);
      });
    });
  }

  test('the brand font comes from storage, and no request goes to another host', async ({ page }) => {
    const requested: Array<string> = [];
    page.on('request', (request) => requested.push(request.url()));
    await page.goto(HOME_ROUTE);
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();

    const fonts = await page.evaluate(async (family) => {
      await document.fonts.ready;
      return {
        check: document.fonts.check(`16px "${family}"`),
        loadedFaces: [...document.fonts].filter(
          (face) => face.family.replace(/^["']|["']$/g, '') === family && face.status === 'loaded'
        ).length
      };
    }, urls.fontFamily);
    expect(fonts.check).toBe(true);
    expect(fonts.loadedFaces).toBeGreaterThan(0);
    expect(requested.filter((url) => url === urls.preloadedFace)).toHaveLength(1);
    expect(foreignOrigins(requested, [new URL(page.url()).origin, new URL(browserSupabaseUrl()).origin])).toEqual([]);
  });

  test('the favicon links and the home poster name the uploaded files', async ({ page }) => {
    await page.goto(HOME_ROUTE);
    await expectBrandFavicon(page, urls.favicon);
    await expectPoster(page, urls.poster, urls.poster.light, PERM_BRANDING_POSTER_ALT.en);
  });

  test.describe('the poster in a born-dark context', () => {
    test.use({ colorScheme: 'dark' });

    test('the browser shows the dark poster in the dark scheme', async ({ page }) => {
      await page.goto(HOME_ROUTE);
      await expectPoster(page, urls.poster, urls.poster.dark, PERM_BRANDING_POSTER_ALT.en);
    });
  });

  for (const { route, open } of OPENED_SCANS) {
    test(`axe accessibility scan — ${route.name}`, async ({ page }, testInfo) => {
      await open(page);
      await assertAxeScan(page, route, testInfo, route.name);
    });

    test.describe(() => {
      test.use({ colorScheme: 'dark' });

      test(`axe accessibility scan — ${route.name} (dark)`, async ({ page }, testInfo) => {
        await open(page);
        await assertDarkThemeApplied(page);
        await assertAxeScan(page, route, testInfo, `${route.name}-dark`);
      });
    });
  }

  test(`axe accessibility scan — ${RESULTS_SCAN.name}`, async ({ minimalVoterResultsPage: page }, testInfo) => {
    await assertAxeScan(page, RESULTS_SCAN, testInfo, RESULTS_SCAN.name);
  });

  test.describe(() => {
    test.use({ colorScheme: 'dark' });

    test(`axe accessibility scan — ${RESULTS_SCAN.name} (dark)`, async ({
      minimalVoterResultsPage: page
    }, testInfo) => {
      await assertDarkThemeApplied(page);
      await assertAxeScan(page, RESULTS_SCAN, testInfo, `${RESULTS_SCAN.name}-dark`);
    });
  });

  test.describe('a stored theme that fails contrast is ignored', () => {
    test.use({ javaScriptEnabled: false });

    test.afterAll(async () => {
      await client.replaceAppCustomization({});
    });

    test('the theme alone is dropped: no project colours, the brand font and logo still apply', async ({ page }) => {
      expect(() => deriveTheme(FAILING_THEME)).toThrow(ThemeContrastError);
      await client.replaceAppCustomization({ ...stored, theme: FAILING_THEME });

      await page.goto(HOME_ROUTE);
      await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();
      const projectCss = await page.evaluate(() => document.getElementById('project-theme')?.textContent ?? '');
      expect(projectCss).not.toContain('--color-primary');
      await expectBrandFont(page, urls.fontFamily);
      await expectHeaderLogo(page, urls.logo.light);

      await client.replaceAppCustomization(stored);
      expect(await client.getAppCustomization()).toEqual(stored);
    });
  });
});

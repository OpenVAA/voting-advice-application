/**
 * @file What a branded page must show, derived from the project's stored customization, and the assertions that read it off a page.
 *
 * The expected colours come from `deriveTheme` over the template's own inputs and the expected addresses from the paths the writer stored, so nothing here copies a value the application computes.
 */

import { themeDeclarations, validateStoredCustomization } from '@openvaa/app-shared';
import { expect } from '@playwright/test';
import { COLOR_SCHEMES } from './nonTextContrast';
import { browserSupabaseUrl } from './supabaseUrl';
import { testIds } from './testIds';
import type { ResolvedPalette, StoredCustomization } from '@openvaa/app-shared';
import type { Locator, Page } from '@playwright/test';
import type { ColorScheme } from './nonTextContrast';

/** The addresses of an image with a light and a dark file. */
export interface SchemedUrls {
  light: string;
  dark: string;
}

/** The addresses of an image whose dark file is optional. */
export interface ImageUrls {
  light: string;
  dark?: string;
}

/**
 * The public addresses of the stored images a front page, a login page or a link preview shows, each absent when it is not stored.
 */
export interface StoredImageUrls {
  logo?: ImageUrls;
  poster?: ImageUrls;
  contestantPoster?: ImageUrls;
  adminPoster?: ImageUrls;
  shareImage?: ImageUrls;
}

/**
 * The public addresses of the branding assets a project's stored customization names.
 */
export interface BrandingUrls {
  logo: SchemedUrls;
  favicon: SchemedUrls;
  poster: SchemedUrls;
  /** The Contestant App poster, absent when none is stored. */
  contestantPoster?: ImageUrls;
  /** The Admin App poster, absent when none is stored. */
  adminPoster?: ImageUrls;
  /** The link preview image, absent when none is stored. */
  shareImage?: ImageUrls;
  /** The address of the regular face, the one the page preloads. */
  preloadedFace: string;
  /** The family the faces are declared under. */
  fontFamily: string;
}

/**
 * The public address of an object of the `public-assets` bucket.
 *
 * @param path - The object's path in the bucket.
 */
export function publicAssetUrl(path: string): string {
  return `${browserSupabaseUrl()}/storage/v1/object/public/public-assets/${path}`;
}

/**
 * Read the branding addresses off a stored customization.
 *
 * @param stored - The `customization` column as stored.
 * @returns Every asset's public address.
 * @throws When the customization is refused by the application's validator or lacks one of the branded members.
 */
export function brandingUrlsOf(stored: Record<string, unknown>): BrandingUrls {
  const customization: StoredCustomization = validateStoredCustomization(stored);
  const { font, publisherLogo, favicon, poster } = customization;
  if (font?.source !== 'upload') throw new Error('branding: the stored customization has no uploaded font');
  const regular = font.faces.find((face) => face.weight === 400 && !face.italic);
  if (!regular) throw new Error('branding: the stored font has no regular 400 face');
  const { contestantPoster, adminPoster, shareImage } = storedImageUrlsOf(stored);
  return {
    logo: schemedUrlsOf(publisherLogo, 'publisherLogo'),
    favicon: schemedUrlsOf(favicon, 'favicon'),
    poster: schemedUrlsOf(poster, 'poster'),
    contestantPoster,
    adminPoster,
    shareImage,
    preloadedFace: publicAssetUrl(regular.path),
    fontFamily: font.family
  };
}

/**
 * Read the addresses of the stored logo, posters and link preview image off a stored customization, which need not hold a font or a favicon.
 *
 * @param stored - The `customization` column as stored.
 * @returns The address of each image that is stored.
 * @throws When the customization is refused by the application's validator.
 */
export function storedImageUrlsOf(stored: Record<string, unknown>): StoredImageUrls {
  const { publisherLogo, poster, contestantPoster, adminPoster, shareImage } = validateStoredCustomization(stored);
  return {
    logo: imageUrlsOf(publisherLogo),
    poster: imageUrlsOf(poster),
    contestantPoster: imageUrlsOf(contestantPoster),
    adminPoster: imageUrlsOf(adminPoster),
    shareImage: imageUrlsOf(shareImage)
  };
}

/**
 * The addresses of a stored image whose dark file is optional.
 *
 * @param image - The stored image.
 * @returns Its addresses, or `undefined` when it is not stored.
 */
function imageUrlsOf(image: { path: string; pathDark?: string } | null | undefined): ImageUrls | undefined {
  if (!image) return undefined;
  return image.pathDark
    ? { light: publicAssetUrl(image.path), dark: publicAssetUrl(image.pathDark) }
    : { light: publicAssetUrl(image.path) };
}

/**
 * The light and dark addresses of a stored image.
 *
 * @param image - The stored image.
 * @param member - The member's name, for the error.
 * @throws When the image is not stored or has no dark file.
 */
export function schemedUrlsOf(
  image: { path: string; pathDark?: string } | null | undefined,
  member: string
): SchemedUrls {
  if (!image?.pathDark) throw new Error(`branding: the stored ${member} has no light and dark file`);
  return { light: publicAssetUrl(image.path), dark: publicAssetUrl(image.pathDark) };
}

/**
 * Read custom properties as the document's root resolves them.
 *
 * @param page - The page to read.
 * @param names - The custom properties, each with its leading `--`.
 * @returns Each property's computed value, trimmed.
 */
export async function readRootProperties(page: Page, names: ReadonlyArray<string>): Promise<Record<string, string>> {
  return page.evaluate((properties) => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(properties.map((name) => [name, style.getPropertyValue(name).trim()]));
  }, names);
}

/**
 * The `rgb()` form Chromium computes for a `#rrggbb` colour.
 *
 * @param hex - The colour as `#rrggbb`.
 */
function rgbOf(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Assert that the document's root sets every variable of a palette to its value.
 *
 * @param page - The page to read.
 * @param palette - The palette the page must paint.
 */
export async function expectPalettePainted(page: Page, palette: ResolvedPalette): Promise<void> {
  const expected = Object.fromEntries(themeDeclarations(palette));
  expect(await readRootProperties(page, Object.keys(expected))).toEqual(expected);
}

/**
 * Assert that the page holds this many pairs of a light and a dark box, elements with a `data-theme` of their own, and that each paints the palette of the scheme it names, whichever scheme the page is in.
 *
 * @param page - The page to read.
 * @param theme - The palettes of both schemes.
 * @param pairs - The number of pairs, each the light box and then the dark one.
 */
export async function expectSchemedBoxesPainted(
  page: Page,
  theme: Record<ColorScheme, ResolvedPalette>,
  pairs: number
): Promise<void> {
  const pair = COLOR_SCHEMES.map((scheme) => ({
    scheme,
    background: rgbOf(theme[scheme]['base-100']),
    variables: Object.fromEntries(themeDeclarations(theme[scheme]))
  }));
  const names = themeDeclarations(theme.light).map(([name]) => name);
  const painted = await page.evaluate(
    (properties) =>
      [...document.querySelectorAll('body [data-theme]')].map((box) => {
        const style = getComputedStyle(box);
        return {
          scheme: box.getAttribute('data-theme'),
          background: style.backgroundColor,
          variables: Object.fromEntries(properties.map((name) => [name, style.getPropertyValue(name).trim()]))
        };
      }),
    names
  );
  expect(painted).toEqual(Array.from({ length: pairs }, () => pair).flat());
}

/**
 * Assert that the document's base font is the brand's family, ahead of every fallback.
 *
 * @param page - The page to read.
 * @param family - The brand's font family.
 */
export async function expectBrandFont(page: Page, family: string): Promise<void> {
  const { '--font-base': fontBase } = await readRootProperties(page, ['--font-base']);
  expect(fontBase.startsWith(`'${family}'`), `--font-base is ${fontBase}`).toBe(true);
}

/**
 * Assert that the page has loaded a face of the family and that the family renders.
 *
 * @param page - The page to read.
 * @param family - The font family.
 */
export async function expectFontLoaded(page: Page, family: string): Promise<void> {
  const fonts = await page.evaluate(async (name) => {
    await document.fonts.ready;
    return {
      check: document.fonts.check(`16px "${name}"`),
      loadedFaces: [...document.fonts].filter(
        (face) => face.family.replace(/^["']|["']$/g, '') === name && face.status === 'loaded'
      ).length
    };
  }, family);
  expect(fonts.check).toBe(true);
  expect(fonts.loadedFaces).toBeGreaterThan(0);
}

/**
 * The element of the page head a selector names.
 *
 * @param page - The page to read.
 * @param selector - A selector of the head's elements by tag and attributes.
 */
function headElement(page: Page, selector: string): Locator {
  // reason: the head's `meta`, `link` and `style` elements have no role and carry no test id; a tag and attribute selector inside `head` is locale-stable and is how a browser itself finds them.
  // eslint-disable-next-line playwright/no-restricted-locators
  return page.locator(`head ${selector}`);
}

/**
 * The image of the header's logo, inside the menu toggle that holds it.
 *
 * @param page - The page to read.
 */
function headerLogoImage(page: Page): Locator {
  // reason: the logo is hidden from assistive technology inside the menu toggle, so it has no role; a tag sub-locator scoped to the toggle's test id is locale-stable, and the toggle holds one image.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  return page.getByTestId(testIds.shared.navigation.menuToggle).locator('img');
}

/**
 * The `<picture>` of a poster, found by the address of its light file.
 *
 * @param page - The page to read.
 * @param lightUrl - The address of the poster's light file.
 */
function posterPicture(page: Page, lightUrl: string): Locator {
  // reason: a poster without a stored alt is decorative, with an empty `alt` and so no role, and no poster carries a test id; its own `src` names it, locale-stably.
  // eslint-disable-next-line playwright/no-restricted-locators
  return page.locator(`picture:has(> img[src="${lightUrl}"])`);
}

/**
 * Assert that the header's logo shows the given file.
 *
 * @param page - The page to read.
 * @param url - The address the logo's current source must be.
 */
export async function expectHeaderLogo(page: Page, url: string): Promise<void> {
  await expect(headerLogoImage(page)).toHaveJSProperty('currentSrc', url);
}

/**
 * Assert that the header bar is painted in the given colour.
 *
 * @param page - The page to read.
 * @param hex - The colour as `#rrggbb`.
 */
export async function expectHeaderBackground(page: Page, hex: string): Promise<void> {
  const toggle = page.getByTestId(testIds.shared.navigation.menuToggle);
  await expect
    .poll(() =>
      toggle.evaluate((element) =>
        element.parentElement ? getComputedStyle(element.parentElement).backgroundColor : ''
      )
    )
    .toBe(rgbOf(hex));
}

/**
 * Assert that the page links the brand's favicon, with its dark file for the dark scheme.
 *
 * @param page - The page to read.
 * @param favicon - The favicon's addresses.
 */
export async function expectBrandFavicon(page: Page, favicon: SchemedUrls): Promise<void> {
  await expect(headElement(page, 'link[rel="icon"]:not([media])')).toHaveAttribute('href', favicon.light);
  await expect(headElement(page, 'link[rel="icon"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute(
    'href',
    favicon.dark
  );
}

/**
 * Assert that both `theme-color` metas carry the colour of their scheme.
 *
 * @param page - The page to read.
 * @param colours - The colour of each scheme as `#rrggbb`.
 */
export async function expectThemeColors(page: Page, colors: Record<ColorScheme, string>): Promise<void> {
  await expect(headElement(page, 'meta[name="theme-color"][media="(prefers-color-scheme: light)"]')).toHaveAttribute(
    'content',
    colors.light
  );
  await expect(headElement(page, 'meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute(
    'content',
    colors.dark
  );
}

/**
 * Assert how many `#project-theme` elements the page holds.
 *
 * @param page - The page to read.
 * @param count - The expected count.
 */
export async function expectProjectThemeCount(page: Page, count: number): Promise<void> {
  await expect(headElement(page, '#project-theme')).toHaveCount(count);
}

/**
 * The file of an image the browser shows in a colour scheme: the dark file in the dark scheme when there is one, else the light file.
 *
 * @param image - The image's addresses.
 * @param scheme - The page's colour scheme.
 */
export function shownUrl(image: ImageUrls, scheme: ColorScheme): string {
  return scheme === 'dark' && image.dark ? image.dark : image.light;
}

/**
 * Assert that a poster offers its dark file for the dark scheme, or no dark source when it has no dark file, that the browser shows the given one of its files, and that its image carries the given alt text.
 *
 * @param page - The page to read.
 * @param poster - The poster's addresses.
 * @param shown - The address the poster's current source must be.
 * @param alt - The poster image's `alt`; the empty default is a decorative poster.
 */
export async function expectPoster(page: Page, poster: ImageUrls, shown: string, alt = ''): Promise<void> {
  const picture = posterPicture(page, poster.light);
  // reason: a `<picture>`'s `source` has no role, its `img` has none when the poster is decorative and a localized name otherwise, and neither carries a test id; tag sub-locators scoped to the picture its own `src` names are locale-stable.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const darkSource = picture.locator('source[media="(prefers-color-scheme: dark)"]');
  if (poster.dark) await expect(darkSource).toHaveAttribute('srcset', poster.dark);
  else await expect(darkSource).toHaveCount(0);
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const image = picture.locator('img');
  await expect(image).toHaveJSProperty('currentSrc', shown);
  await expect(image).toHaveAttribute('alt', alt);
}

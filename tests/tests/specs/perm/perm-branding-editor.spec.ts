/**
 * @file perm-branding-editor.spec.ts — the Admin App's branding editor, and what the voter and Contestant apps show on their next load.
 *
 * Runs on `perm-branding-editor`, whose setup leaves the project with no customization and no branding objects.
 *
 * What it pins:
 * - A project admin cannot save a palette that fails contrast: Save colours is `aria-disabled` and described by the failing pairs, and pressing it stores nothing.
 * - A passing palette is saved, and a fresh voter page then paints the theme derived from it in the light and the dark scheme.
 * - With that palette stored, each light and dark image box of the editor paints the project's palette of the scheme it names, in a light and in a dark page, and axe finds no violation there.
 * - Uploaded woff2 faces are stored and a fresh voter page uses the brand font from storage, with no request to a third host; replacing the faces removes the replaced objects; a stylesheet font stores its address, removes the uploaded faces and is linked from a fresh voter page. Every browser context that loads the stylesheet answers it itself, so no request for it leaves the machine.
 * - Uploaded light and dark logos, favicons and the voter poster, with alt text per locale, and the Contestant App poster are shown by fresh voter and contestant pages; replacing the logo removes the replaced object.
 * - A poster of about 1.5 MB, larger than the cap on every other request body, is stored whole.
 * - An uploaded Admin App poster pair is shown by a fresh Admin App login in each scheme, and an uploaded link preview image with its alt is the voter front page's `og:image`; a WebP link preview image is refused by type and nothing is stored.
 * - A content page's hero image is saved with a Finnish replacement: a fresh visitor sees the replacement under `fi` and the default image under `en`.
 * - Partner logos are added with a dark file and a link, and with a Finnish replacement; a move keeps focus on the moved entry and a fresh voter front page shows the new order and, under `fi`, the replacement; a removed entry's files are deleted from storage.
 * - Each group's Reset removes its members from the stored customization and its objects from storage, and the voter page then paints the default theme.
 * - An SVG that references another host is refused and nothing is stored; an SVG with a script and an event handler is stored without them.
 * - A project editor can save colours; a candidate and a user with no project grant are refused by the editor's action, and the candidate's own session, through the REST and Storage APIs, changes neither the column nor storage.
 * - A stored member that does not validate is named on the page and blocks the colours' Save, and a crafted save is refused without writing it back; a save over a row changed since the page loaded is refused with the changed notice.
 * - axe finds no violation on the editor in light and in dark: with passing colours, with the dark colours set by hand and failing pairs, with a refused save that marks its field, with the logo's per-locale image inputs open and enabled, and with one partner logo listed and its form open; nor with the notices of an invalid stored member and of a changed row. The page does not overflow 320 px.
 *
 * Expected values are derived, never copied: colours from `deriveTheme` over the template's own inputs, addresses from the customization the editor stored, read with the service client, and every text from the message catalogue.
 *
 * Restore layers: each test's `beforeEach` empties the `customization` column and removes the branding objects; `afterAll` does the same, removes the spec's users and candidate and asserts that nothing is left; the teardown project empties the column and removes the objects again; and `setupFromTemplate` empties the column for every later dataset that declares no customization.
 *
 * The tests are independent: each starts from an empty customization and signs in on its own, so a failing test leaves the others to run.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise. The one soft assertion that can fire here is not this file's: `assertAxeScan` reports its raw-i18n-key verdict softly on its own account.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deriveTheme, staticSettings, validateStoredCustomization } from '@openvaa/app-shared';
import { readWoff2Metrics } from '@openvaa/app-shared/fonts';
import {
  createServiceRoleClient,
  PERM_BRANDING_ADMIN_POSTER_ALT,
  PERM_BRANDING_FONT_FAMILY,
  PERM_BRANDING_POSTER_ALT,
  PERM_BRANDING_THEME,
  PERM_FRONT_PAGE_PARTNERS,
  PERM_FRONT_PAGE_SHARE_ALT
} from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { IMAGE_SLOTS, PAGE_HERO_SLOTS } from '../../../../apps/frontend/src/lib/admin/branding/brandingGroups';
import { BODY_SIZE_CAP } from '../../../../apps/frontend/src/lib/server/http/bodySizeCap';
import {
  accessTokenOf,
  commandPost,
  restAs,
  sessionContextOf,
  sessionCookieNameOf,
  signInToAdminApp
} from '../../fixtures/admin/adminContestants.fixture';
import { createMultilingualTextField } from '../../fixtures/shared/multilingualTextFieldFixture.fixture';
import { foreignOrigins } from '../../fixtures/shared/requestOrigins.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { runEveryStep } from '../../setup/shared/runEveryStep';
import { brandingSteps } from '../../setup/shared/teardownBrandedDataset';
import { assertAxeScan, assertDarkThemeApplied } from '../../utils/axeScan';
import {
  expectBrandFavicon,
  expectBrandFont,
  expectFontLoaded,
  expectHeaderLogo,
  expectPalettePainted,
  expectPoster,
  expectSchemedBoxesPainted,
  publicAssetUrl,
  schemedUrlsOf
} from '../../utils/branding';
import { buildRoute } from '../../utils/buildRoute';
import { homePath, readPreviewTags } from '../../utils/frontPage';
import { BRANDING_EDITOR_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { COLOR_SCHEMES } from '../../utils/nonTextContrast';
import { attachFullPage } from '../../utils/pageScreenshot';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { browserSupabaseUrl, supabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import { TESTS_DIR } from '../../utils/testsDir';
import type { StoredCustomization, StoredPoster, ThemeInputKey } from '@openvaa/app-shared';
import type { Browser, BrowserContext, Locator, Page, TestInfo } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { RawAxeRoute } from '../../utils/axeScan';
import type { ColorScheme } from '../../utils/nonTextContrast';

/** This run's tag, in the candidate's name. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The password of every user the spec creates. */
const PASSWORD = `Branding-editor-${crypto.randomUUID()}`;

/** The last name of the candidate the spec creates; the cleanup finds it by the prefix. */
const CANDIDATE_LAST_NAME = `${BRANDING_EDITOR_ADDRESS_PREFIX}${RUN_TAG}`;

const EDITOR_ROUTE = buildRoute({ route: 'AdminAppBranding', locale: 'en' });
const HOME_ROUTE = buildRoute({ route: 'Home', locale: 'en' });
const CONTESTANT_LOGIN_ROUTE = buildRoute({ route: 'ContestantAppLogin', locale: 'en' });
const ADMIN_LOGIN_ROUTE = buildRoute({ route: 'AdminAppLogin', locale: 'en' });
const LOCALES = ['en', 'fi', 'sv'] as const;

/** The committed branding files the template seeds `perm-branding` with. */
const ASSETS_DIR = path.join(TESTS_DIR, '../../packages/dev-seed/src/assets/branding');

/** A colour the brand's inputs must hold. */
function definedColor(value: string | undefined, key: string): string {
  if (!value) throw new Error(`definedColor: the brand's light scheme has no ${key}`);
  return value;
}

/** The light colours the editor enters: the brand's own light scheme, its dark scheme derived. */
const LIGHT_INPUT: Record<ThemeInputKey | 'tint', string> = {
  primary: PERM_BRANDING_THEME.light.primary,
  secondary: PERM_BRANDING_THEME.light.secondary,
  accent: PERM_BRANDING_THEME.light.accent,
  neutral: PERM_BRANDING_THEME.light.neutral,
  'base-100': PERM_BRANDING_THEME.light['base-100'],
  warning: PERM_BRANDING_THEME.light.warning,
  tint: definedColor(PERM_BRANDING_THEME.light.tint, 'tint')
};

/** The brand's light colours with the primary set to the background, which no palette can pass. */
const FAILING_LIGHT_INPUT: Record<ThemeInputKey | 'tint', string> = {
  ...LIGHT_INPUT,
  primary: LIGHT_INPUT['base-100']
};

/** The catalogue key of each colour field's label. */
const COLOR_LABEL_KEYS: Record<ThemeInputKey | 'tint', string> = {
  primary: 'colors.keys.primary',
  secondary: 'colors.keys.secondary',
  accent: 'colors.keys.accent',
  neutral: 'colors.keys.neutral',
  'base-100': 'colors.keys.base100',
  warning: 'colors.keys.warning',
  tint: 'colors.keys.tint'
};

/** The editor's image slots, by their stored member, and the About page's hero slot, with the catalogue key of each one's name. */
const SLOT_NAME_KEYS = {
  publisherLogo: 'images.slots.logo',
  favicon: 'images.slots.favicon',
  poster: 'images.slots.poster',
  contestantPoster: 'images.slots.contestantPoster',
  adminPoster: 'images.slots.adminPoster',
  shareImage: 'images.slots.shareImage',
  aboutHero: 'pages.slots.aboutHero'
} as const;
type SlotName = keyof typeof SLOT_NAME_KEYS;

/** The size of the generated large poster: over {@link BODY_SIZE_CAP} and under the poster's own limit. */
const LARGE_POSTER_BYTES = 1.5 * 1024 * 1024;

/** The alt text of the About page's hero. */
const ABOUT_HERO_ALT: Record<'en' | 'fi', string> = { en: 'E2E Brand team', fi: 'E2E Brand -tiimi' };

/** The Contestant App poster's alt text, distinct from the voter poster's. */
const CONTESTANT_POSTER_ALT: Record<(typeof LOCALES)[number], string> = {
  en: 'E2E Brand candidates poster',
  fi: 'E2E Brand ehdokasjuliste',
  sv: 'E2E Brand kandidataffisch'
};

/** The two partner logos the editor adds: the first with a dark file and a link, the second with a Finnish replacement. */
const [PARTNER_A, PARTNER_B] = PERM_FRONT_PAGE_PARTNERS;

/** The light and dark image boxes of the editor with one partner logo: a pair per image slot and page hero slot, a pair per locale in every one of those slots but the favicon, and one of the logo. */
const EDITOR_BOX_PAIRS =
  IMAGE_SLOTS.length +
  PAGE_HERO_SLOTS.length +
  (IMAGE_SLOTS.length - 1 + PAGE_HERO_SLOTS.length) * staticSettings.supportedLocales.length +
  1;

/** The same with that logo's form open, which adds a pair per locale. */
const EDITOR_BOX_PAIRS_WITH_FORM = EDITOR_BOX_PAIRS + staticSettings.supportedLocales.length;

/** The partner logo test ids of the editor. */
const PARTNER_IDS = testIds.admin.branding.partnerLogos;

/** The address of the stylesheet font, answered by the browser context itself, so no request leaves the machine. */
const STYLESHEET_URL = 'https://fonts.example.org/e2e-brand.css';

/** A stylesheet address the address field accepts and the server refuses, for its parentheses. */
const REFUSED_STYLESHEET_URL = 'https://fonts.example.org/e2e-(brand).css';

/** The storage path of a font face in the suite's project. */
const FACE_PATH = new RegExp(`^${resolveE2eProjectId()}/project/branding/[0-9a-f-]{36}\\.woff2$`);

/** The editor, as a raw scan entry: the content anchor is the Colours group, rendered only once the editor's data has loaded. */
const EDITOR_SCAN: RawAxeRoute = {
  name: 'branding-editor',
  fixture: 'raw',
  routeId: 'AdminAppBranding',
  contentTestId: testIds.admin.branding.colors
};

/**
 * A message of the branding editor's catalogue in English, with its `{name}` parameters filled.
 *
 * @param key - The key under `adminApp.branding`.
 * @param params - The values of the message's parameters.
 */
function branding(key: string, params: Record<string, string> = {}): string {
  return Object.entries(params).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, value),
    messageOf('adminApp.branding', key)
  );
}

/** The path of a committed branding file. */
function asset(name: string): string {
  return path.join(ASSETS_DIR, name);
}

/** The spec's users, made in `beforeAll`. */
interface Personas {
  admin: Persona;
  editor: Persona;
  candidate: Persona;
  noGrant: Persona;
}

/** The service-role client, made in `beforeAll`: its constructor throws when `SUPABASE_URL` is unset, which at module load would fail `playwright test --list`. */
let client: SupabaseAdminClient;
const projectId = resolveE2eProjectId();
let service: SupabaseClient;
let personas: Personas;

/** The settings row's version, the `expectedVersion` a form loaded now would post. */
async function storedVersion(): Promise<string> {
  const { data, error } = await service.from('app_settings').select('updated_at').eq('project_id', projectId).single();
  if (error) throw new Error(`storedVersion: ${error.message}`);
  return String(data.updated_at);
}

/** The stored customization, validated by the application's own validator. */
async function storedBranding(): Promise<StoredCustomization> {
  return validateStoredCustomization(await client.getAppCustomization());
}

/** The paths of the stored upload font's faces, in their stored order. */
async function storedFacePaths(): Promise<Array<string>> {
  const { font } = await storedBranding();
  if (font?.source !== 'upload') throw new Error('storedFacePaths: the stored font is not an upload');
  return font.faces.map((face) => face.path);
}

/** The image of the About page's stored hero. */
async function storedAboutHeroImage(): Promise<StoredPoster> {
  const hero = (await storedBranding()).pages?.about?.hero;
  if (hero?.type !== 'image') throw new Error('storedAboutHeroImage: the stored hero is not an image');
  return hero.image;
}

/** The stored light path of an image member. */
function lightPathOf(image: { path: string } | null | undefined, member: string): string {
  if (!image) throw new Error(`lightPathOf: no ${member} is stored`);
  return image.path;
}

/** Remove the spec's users and its candidate, whatever run made them. */
async function removeEverything(): Promise<void> {
  await client.removeCandidatesByLastNamePrefix(BRANDING_EDITOR_ADDRESS_PREFIX);
  await client.removeUsersByEmailPrefix(BRANDING_EDITOR_ADDRESS_PREFIX);
}

/** A new persona's address and password. */
function newPersona(role: string): Persona {
  return { email: freshInvitationAddress(`${BRANDING_EDITOR_ADDRESS_PREFIX}${role}-`), password: PASSWORD };
}

/** Make the spec's four users: a project admin, a project editor, the editor of a candidate and a user with no grant. */
async function createPersonas(): Promise<Personas> {
  const made: Personas = {
    admin: newPersona('admin'),
    editor: newPersona('project-editor'),
    candidate: newPersona('candidate'),
    noGrant: newPersona('no-grant')
  };
  await client.forceRegisterAdmin(made.admin.email, made.admin.password);
  await client.forceRegisterProjectEditor(made.editor.email, made.editor.password);
  await client.forceRegisterUser(made.noGrant.email, made.noGrant.password);
  await client.forceRegisterUser(made.candidate.email, made.candidate.password);
  const candidateUser = await client.getAuthUserByEmail(made.candidate.email);
  if (!candidateUser) throw new Error('createPersonas: no user for the candidate');
  await client.createCandidateEditedBy(candidateUser.id, { firstName: 'Brand', lastName: CANDIDATE_LAST_NAME });
  return made;
}

/** Open the editor and wait until it has hydrated. */
async function openEditor(page: Page): Promise<void> {
  await page.goto(EDITOR_ROUTE);
  await expect(page.getByTestId(testIds.admin.branding.colors)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await waitForNavigationFocusReset(page);
}

/** Sign a persona in through the Admin App's login and open the editor. */
async function signInAndOpenEditor(page: Page, persona: Persona): Promise<void> {
  await signInToAdminApp(page, persona);
  await openEditor(page);
}

/** The editor's live region, which announces each save's notice or refusal. */
function statusLine(page: Page): Locator {
  return page.getByTestId(testIds.admin.branding.status);
}

/** The colours' Save button. */
function saveColorsButton(page: Page): Locator {
  return page.getByRole('button', { name: branding('colors.save'), exact: true });
}

/** Enter the light colours into the colour form, committing each field. */
async function fillLightColors(page: Page, colors: Record<ThemeInputKey | 'tint', string>): Promise<void> {
  const scheme = page.getByRole('group', { name: branding('colors.light.legend'), exact: true });
  for (const [key, value] of Object.entries(colors) as Array<[ThemeInputKey | 'tint', string]>) {
    const field = scheme.getByRole('textbox', { name: branding(COLOR_LABEL_KEYS[key]), exact: true });
    await field.fill(value);
    await field.press('Tab');
    await expect(field).toHaveValue(value);
  }
}

/**
 * Press a save and wait until it has landed: the stored customization differs from what it was, and the status line announces the notice. The stored value is read first so a previous save's notice is never taken for this one's.
 *
 * @param page - The editor.
 * @param button - The button that submits the save.
 * @param notice - The notice the save announces.
 */
async function saveAndAwait(page: Page, button: Locator, notice: string): Promise<void> {
  const before = JSON.stringify(await client.getAppCustomization());
  await button.click();
  await expect
    .poll(async () => JSON.stringify(await client.getAppCustomization()), { timeout: TIMEOUTS.slowPage })
    .not.toBe(before);
  await expect(statusLine(page)).toHaveText(notice, { timeout: TIMEOUTS.slowPage });
}

/** Save the light colours through the colour form. */
async function saveLightColors(page: Page): Promise<void> {
  await fillLightColors(page, LIGHT_INPUT);
  const save = saveColorsButton(page);
  await expect(save).not.toHaveAttribute('aria-disabled', 'true');
  await saveAndAwait(page, save, branding('notices.colorsSaved'));
}

/** An image slot's fieldset. */
function imageSlot(page: Page, slot: SlotName): Locator {
  return page.getByRole('group', { name: branding(SLOT_NAME_KEYS[slot]), exact: true });
}

/** The file input of an image slot's light or dark image. */
function imageFileInput(group: Locator, variant: 'light' | 'dark'): Locator {
  return fileInputIn(group, testIds.admin.branding.imageFile[variant]);
}

/** Open the disclosure of an image slot's per-locale replacement images. */
async function openImageLocales(group: Locator): Promise<void> {
  // reason: a `<summary>` has no role Playwright's role queries take and carries no test id; a tag sub-locator scoped to the disclosure's test id is locale-stable, and the disclosure holds one summary.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  await group.getByTestId(testIds.admin.branding.imageLocales).locator('summary').click();
}

/** The container of the image input of a locale's replacement in an image slot. */
function localeImageField(group: Locator, locale: string, variant: 'light' | 'dark'): Locator {
  return group.getByTestId(`${testIds.admin.branding.imageLocaleFilePrefix}-${locale}-${variant}`);
}

/** The file input of the image input whose container carries `testId`. */
function fileInputIn(owner: Locator, testId: string): Locator {
  return owner.getByTestId(testId).getByTestId(testIds.shared.inputImageFile);
}

/**
 * Upload an image slot's files, and its alt text for a poster, through the editor and wait until the save has landed.
 *
 * @param page - The editor.
 * @param slot - The slot.
 * @param files - The paths of the light file and, optionally, the dark one and the Finnish replacement's light one.
 * @param alt - The alt text by locale, for a poster or a page hero.
 */
async function uploadImage(
  page: Page,
  slot: SlotName,
  files: { light: string; dark?: string; fiLight?: string },
  alt: Partial<Record<(typeof LOCALES)[number], string>> = {}
): Promise<void> {
  const group = imageSlot(page, slot);
  const slotName = branding(SLOT_NAME_KEYS[slot]);
  await imageFileInput(group, 'light').setInputFiles(files.light);
  if (files.dark) await imageFileInput(group, 'dark').setInputFiles(files.dark);
  if (files.fiLight) {
    await openImageLocales(group);
    const fiInput = localeImageField(group, 'fi', 'light').getByTestId(testIds.shared.inputImageFile);
    await expect(fiInput).toBeEnabled();
    await fiInput.setInputFiles(files.fiLight);
  }
  const altEntries = Object.entries(alt) as Array<[(typeof LOCALES)[number], string]>;
  if (altEntries.length) {
    const multilingualTextField = createMultilingualTextField(page);
    const altInput = group.getByTestId(testIds.admin.branding.imageAlt);
    await multilingualTextField.openTranslations(altInput);
    for (const [locale, text] of altEntries) await multilingualTextField.setLocaleValue(altInput, locale, text);
  }
  await saveAndAwait(
    page,
    group.getByRole('button', { name: branding('images.save', { slot: slotName }), exact: true }),
    branding(slot === 'aboutHero' ? 'notices.pageHeroSaved' : 'notices.imageSaved', { slot: slotName })
  );
}

/**
 * Reset one group through its Reset button and the confirmation dialog, and wait until the reset has landed.
 *
 * @param page - The editor.
 * @param group - The group.
 */
async function resetGroup(page: Page, group: 'colors' | 'font' | 'images'): Promise<void> {
  const notices = { colors: 'notices.resetColors', font: 'notices.resetFont', images: 'notices.resetImages' };
  await page.getByRole('button', { name: branding(`${group}.reset`), exact: true }).click();
  const confirm = page
    .getByRole('dialog')
    .getByRole('button', { name: branding(`${group}.resetConfirmLabel`), exact: true });
  await saveAndAwait(page, confirm, branding(notices[group]));
}

/** Press a disclosure's button and assert that it is open. */
async function expand(page: Page, name: string): Promise<void> {
  const toggle = page.getByRole('button', { name, exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** Expand the contrast check's tables of the light and the dark scheme, which is derived or set by hand. */
async function expandContrastTables(page: Page, darkMode: 'derived' | 'custom' = 'derived'): Promise<void> {
  await expand(page, branding('contrast.showLight'));
  await expand(page, branding(darkMode === 'custom' ? 'contrast.showDark' : 'contrast.showDarkDerived'));
}

/** A fresh browser context in a colour scheme, with no session: the next load of a voter or a contestant. */
async function freshContext(
  browser: Browser,
  baseURL: string | undefined,
  colorScheme: ColorScheme
): Promise<BrowserContext> {
  return browser.newContext({ baseURL, colorScheme, storageState: { cookies: [], origins: [] } });
}

/** Open the voter home and wait for its start button. */
async function openVoterHome(page: Page): Promise<void> {
  await page.goto(HOME_ROUTE);
  await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** The head's links to a stylesheet address. */
function stylesheetLinks(page: Page, href: string): Locator {
  // reason: a `link` element in the head has no role and carries no test id; a tag and attribute selector inside `head` is locale-stable and is how a browser itself finds it.
  // eslint-disable-next-line playwright/no-restricted-locators
  return page.locator(`head link[rel="stylesheet"][href="${href}"]`);
}

/** The colour form's fields of a passing light palette, as a crafted save posts them. */
function colorsPayload(expectedVersion: string) {
  return { theme: { light: LIGHT_INPUT }, expectedVersion };
}

/** An SVG that references a file on another host, which the sanitiser refuses. */
const EXTERNAL_REFERENCE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><use href="https://evil.example.org/logo.svg#mark"/><rect width="10" height="10"/></svg>';

/** An SVG that carries a script and an event handler, which the sanitiser strips. */
const SCRIPTED_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="alert(1)"><script>alert(2)</script><rect width="10" height="10"/></svg>';

/** Write a file into the test's output directory and answer its path. */
function writeTestFile(filePath: string, content: string): string {
  writeFileSync(filePath, content);
  return filePath;
}

/** The text of a stored branding object, read with the service role. */
async function storedObjectText(objectPath: string): Promise<string> {
  const { data, error } = await service.storage.from('public-assets').download(objectPath);
  if (error) throw new Error(`storedObjectText: ${error.message}`);
  return data.text();
}

/**
 * Upload a file to the `public-assets` bucket through the Storage API as a persona, as the persona's own client would, and answer the status.
 *
 * @param persona - The persona.
 * @param objectPath - The object's path in the bucket.
 * @param bytes - The file's bytes, sent as a PNG.
 */
async function uploadAs(persona: Persona, objectPath: string, bytes: Uint8Array): Promise<number> {
  const response = await fetch(`${supabaseUrl()}/storage/v1/object/public-assets/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: supabasePublishableKey(),
      Authorization: `Bearer ${await accessTokenOf(persona)}`,
      'Content-Type': 'image/png',
      'x-upsert': 'false'
    },
    body: new Uint8Array(bytes)
  });
  await response.body?.cancel();
  return response.status;
}

/** Answer the stylesheet font's address in a browser context with an empty stylesheet, so no request for it leaves the machine. */
async function fulfilStylesheet(context: BrowserContext): Promise<void> {
  await context.route(STYLESHEET_URL, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
}

/** The customization the Reset test arranges, with its files uploaded by the service role. */
async function arrangeEveryGroup(): Promise<{
  customization: StoredCustomization;
  fontPaths: Array<string>;
  imagePaths: Array<string>;
}> {
  const regularBytes = new Uint8Array(readFileSync(asset('brand-400.woff2')));
  const regular = await client.uploadBrandingAsset(regularBytes, 'woff2');
  const bold = await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('brand-700.woff2'))), 'woff2');
  const logo = await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('logo.svg'))), 'svg');
  const favicon = await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('favicon.svg'))), 'svg');
  const poster = await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('poster.png'))), 'png');
  const { unitsPerEm, ascent, descent, lineGap, xWidthAvg } = readWoff2Metrics(regularBytes, 'brand-400.woff2');
  const customization = validateStoredCustomization({
    theme: { light: LIGHT_INPUT },
    font: {
      source: 'upload',
      family: PERM_BRANDING_FONT_FAMILY,
      style: 'sans',
      faces: [
        { path: regular, weight: 400 },
        { path: bold, weight: 700 }
      ],
      metrics: { unitsPerEm, ascent, descent, lineGap, xWidthAvg }
    },
    publisherLogo: { path: logo },
    favicon: { path: favicon },
    poster: { path: poster }
  });
  return { customization, fontPaths: [regular, bold], imagePaths: [logo, favicon, poster] };
}

/** The files, alt text and link of a partner logo the editor adds. */
interface PartnerInput {
  light: string;
  dark?: string;
  fiLight?: string;
  alt: Partial<Record<(typeof LOCALES)[number], string>>;
  href?: string;
}

/**
 * Add a partner logo through the editor's Add button and its form, and wait until the save has landed.
 *
 * @param page - The editor.
 * @param input - The logo's files, alt text and link.
 */
async function addPartnerLogo(page: Page, input: PartnerInput): Promise<void> {
  await page.getByTestId(PARTNER_IDS.add).click();
  const form = page.getByRole('group', { name: branding('partnerLogos.new'), exact: true });
  await fileInputIn(form, PARTNER_IDS.file.light).setInputFiles(input.light);
  if (input.dark) await fileInputIn(form, PARTNER_IDS.file.dark).setInputFiles(input.dark);
  if (input.fiLight) {
    // reason: a `<summary>` has no role Playwright's role queries take and carries no test id; a tag sub-locator scoped to the disclosure's test id is locale-stable, and the disclosure holds one summary.
    // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
    await form.getByTestId(PARTNER_IDS.locales).locator('summary').click();
    await fileInputIn(form, PARTNER_IDS.file.fiLight).setInputFiles(input.fiLight);
  }
  const multilingualTextField = createMultilingualTextField(page);
  const altInput = form.getByTestId(PARTNER_IDS.alt);
  await multilingualTextField.openTranslations(altInput);
  for (const [locale, text] of Object.entries(input.alt))
    await multilingualTextField.setLocaleValue(altInput, locale, text);
  if (input.href) await form.getByTestId(PARTNER_IDS.href).getByRole('textbox').fill(input.href);
  await saveAndAwait(page, page.getByTestId(PARTNER_IDS.save), branding('notices.partnerLogoSaved'));
}

/** The stored partner logos, in their stored order. */
async function storedPartnerLogos(): Promise<NonNullable<StoredCustomization['partnerLogos']>> {
  const { partnerLogos } = await storedBranding();
  if (!partnerLogos) throw new Error('storedPartnerLogos: no partner logos are stored');
  return partnerLogos;
}

/** A 1 x 1 lossless WebP image. */
const WEBP_BYTES = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x1e, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 0x11, 0x00, 0x00,
  0x00, 0x2f, 0x00, 0x00, 0x00, 0x00, 0x07, 0x50, 0x8f, 0x22, 0xd7, 0xa3, 0xff, 0x81, 0x88, 0xe8, 0x7f, 0x00, 0x00
]);

/** The types the link preview image takes, as the editor lists them in English. */
const SHARE_IMAGE_TYPES = new Intl.ListFormat('en', { type: 'disjunction' }).format(['PNG', 'JPEG']);

/**
 * Store one partner logo, with a light and a dark file, with the service role, and nothing else but the given members.
 *
 * @param others - Other members to store with it.
 * @returns The stored customization.
 */
async function arrangeOnePartnerLogo(others: StoredCustomization = {}): Promise<StoredCustomization> {
  const [logo, logoDark] = [
    await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('partner-b.png'))), 'png'),
    await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('partner-a-dark.svg'))), 'svg')
  ];
  const customization = validateStoredCustomization({
    ...others,
    partnerLogos: [{ id: crypto.randomUUID(), path: logo, pathDark: logoDark, alt: PARTNER_B.alt }]
  });
  await client.replaceAppCustomization(customization);
  return customization;
}

/**
 * Open the editor and scan it with everything the colour form can show open and failing: the dark colours set by hand, the Advanced section open, a primary colour equal to the background and the contrast tables expanded.
 *
 * @param page - A page signed in to the Admin App.
 * @param testInfo - The test's info.
 * @param label - The scan's label.
 */
async function scanFailingColors(page: Page, testInfo: TestInfo, label: string): Promise<void> {
  await openEditor(page);
  await page.getByRole('radio', { name: branding('colors.dark.custom'), exact: true }).check();
  await expand(page, branding('colors.advanced.title'));
  await fillLightColors(page, FAILING_LIGHT_INPUT);
  await expect(saveColorsButton(page)).toHaveAccessibleDescription(/primary on base-100/);
  await expandContrastTables(page, 'custom');
  await expect(page.getByRole('cell', { name: branding('contrast.fail') }).first()).toBeVisible();
  // The samples of failing pairs are decoration that shows the poor contrast itself, which axe would report as the page's own.
  // eslint-disable-next-line playwright/no-restricted-locators
  const samples = page.getByText(branding('contrast.sample'), { exact: true });
  await samples.evaluateAll((elements) => {
    for (const element of elements) element.style.visibility = 'hidden';
  });
  await assertAxeScan(page, EDITOR_SCAN, testInfo, label);
}

/**
 * Open the editor, have the server refuse a font's stylesheet address, and scan the refusal above Save and the field it marks.
 *
 * @param page - A page signed in to the Admin App.
 * @param testInfo - The test's info.
 * @param label - The scan's label.
 */
async function scanRefusedStylesheet(page: Page, testInfo: TestInfo, label: string): Promise<void> {
  await openEditor(page);
  await page.getByTestId(testIds.admin.branding.fontFamily).fill(PERM_BRANDING_FONT_FAMILY);
  await page.getByRole('radio', { name: branding('font.source.stylesheet'), exact: true }).check();
  const stylesheet = page.getByTestId(testIds.admin.branding.fontStylesheet);
  await stylesheet.fill(REFUSED_STYLESHEET_URL);
  await page.getByRole('button', { name: branding('font.save'), exact: true }).click();
  await expect(statusLine(page)).toHaveText(branding('refusals.stylesheetUrl'), { timeout: TIMEOUTS.slowPage });
  await expect(stylesheet).toHaveAttribute('aria-invalid', 'true');
  await expect(stylesheet).toBeFocused();
  await assertAxeScan(page, EDITOR_SCAN, testInfo, label);
}

/**
 * Open the editor with its one partner logo listed and scan it, then open the logo's form and scan it again.
 *
 * @param page - A page signed in to the Admin App.
 * @param testInfo - The test's info.
 * @param label - The label of the open form's scan; the list's adds `-listed`.
 */
async function scanOpenPartnerForm(page: Page, testInfo: TestInfo, label: string): Promise<void> {
  await openEditor(page);
  await expect(page.getByTestId(PARTNER_IDS.entry)).toHaveCount(1);
  await assertAxeScan(page, EDITOR_SCAN, testInfo, `${label}-listed`);
  await page.getByTestId(PARTNER_IDS.edit).click();
  await expect(page.getByTestId(PARTNER_IDS.save)).toBeVisible();
  await assertAxeScan(page, EDITOR_SCAN, testInfo, label);
}

/**
 * Open the editor with a stored light logo, open the logo's per-locale image inputs and scan them once they are enabled, because axe judges no disabled control's contrast.
 *
 * @param page - A page signed in to the Admin App.
 * @param testInfo - The test's info.
 * @param label - The scan's label.
 */
async function scanOpenImageLocales(page: Page, testInfo: TestInfo, label: string): Promise<void> {
  await openEditor(page);
  const group = imageSlot(page, 'publisherLogo');
  await openImageLocales(group);
  const field = localeImageField(group, LOCALES[0], 'light');
  await expect(field).toBeVisible();
  await expect(field.getByTestId(testIds.shared.inputImageFile)).toBeEnabled();
  await assertAxeScan(page, EDITOR_SCAN, testInfo, label);
}

test.describe('perm-branding-editor: the branding editor and the apps on their next load', () => {
  test.beforeAll(async () => {
    client = new SupabaseAdminClient();
    service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
    await removeEverything();
    personas = await createPersonas();
  });

  test.beforeEach(async () => {
    await runEveryStep('perm-branding-editor clearing', brandingSteps(client));
  });

  test.afterAll(async () => {
    await runEveryStep('perm-branding-editor clearing', brandingSteps(client));
    await removeEverything();
    expect(await client.countUsersByEmailPrefix(BRANDING_EDITOR_ADDRESS_PREFIX)).toBe(0);
    expect(await client.countCandidatesByLastNamePrefix(BRANDING_EDITOR_ADDRESS_PREFIX)).toBe(0);
    expect(await client.getAppCustomization()).toEqual({});
    expect(await client.listBrandingPaths()).toEqual([]);
  });

  test('a palette that fails contrast cannot be saved, and the failing pair is named', async ({ page }) => {
    await signInAndOpenEditor(page, personas.admin);
    await fillLightColors(page, FAILING_LIGHT_INPUT);

    const save = saveColorsButton(page);
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toHaveAccessibleDescription(/primary on base-100/);

    await save.press('Enter');
    await expect(save).not.toBeFocused();
    await expect(statusLine(page)).toHaveText('');
    expect(await client.getAppCustomization()).toEqual({});
  });

  test('a passing palette is saved, and a fresh voter page paints its derived theme in light and dark', async ({
    page,
    browser,
    baseURL
  }, testInfo) => {
    await signInAndOpenEditor(page, personas.admin);
    await saveLightColors(page);
    expect(await client.getAppCustomization()).toEqual({ theme: { light: LIGHT_INPUT } });

    const theme = deriveTheme({ light: LIGHT_INPUT });
    for (const scheme of COLOR_SCHEMES) {
      const context = await freshContext(browser, baseURL, scheme);
      const voter = await context.newPage();
      await openVoterHome(voter);
      await expectPalettePainted(voter, theme[scheme]);
      await context.close();
    }

    await arrangeOnePartnerLogo({ theme: { light: LIGHT_INPUT } });
    for (const scheme of COLOR_SCHEMES) {
      const context = await freshContext(browser, baseURL, scheme);
      const editor = await context.newPage();
      await signInAndOpenEditor(editor, personas.admin);
      await expectPalettePainted(editor, theme[scheme]);
      await expect(editor.getByTestId(PARTNER_IDS.entry)).toHaveCount(1);
      await attachFullPage(editor, testInfo, `branded-editor-${scheme}`);
      await expectSchemedBoxesPainted(editor, theme, EDITOR_BOX_PAIRS);
      await scanOpenPartnerForm(editor, testInfo, `${EDITOR_SCAN.name}-branded-${scheme}`);
      await attachFullPage(editor, testInfo, `branded-editor-form-${scheme}`);
      await expectSchemedBoxesPainted(editor, theme, EDITOR_BOX_PAIRS_WITH_FORM);
      await context.close();
    }
  });

  test('uploaded faces are the voter app font, replaced faces are deleted, and a stylesheet font is linked', async ({
    page,
    browser,
    baseURL
  }) => {
    await signInAndOpenEditor(page, personas.admin);
    const saveFont = page.getByRole('button', { name: branding('font.save'), exact: true });
    await page.getByTestId(testIds.admin.branding.fontFamily).fill(PERM_BRANDING_FONT_FAMILY);
    await page.getByTestId(testIds.admin.branding.fontFileRegular).setInputFiles(asset('brand-400.woff2'));
    await page.getByTestId(testIds.admin.branding.fontFileBold).setInputFiles(asset('brand-700.woff2'));
    await saveAndAwait(page, saveFont, branding('notices.fontSaved'));

    const firstFaces = await storedFacePaths();
    expect(firstFaces).toHaveLength(2);
    for (const facePath of firstFaces) expect(facePath).toMatch(FACE_PATH);

    const voterContext = await freshContext(browser, baseURL, 'light');
    const voter = await voterContext.newPage();
    const requested: Array<string> = [];
    voter.on('request', (request) => requested.push(request.url()));
    await openVoterHome(voter);
    await expectBrandFont(voter, PERM_BRANDING_FONT_FAMILY);
    await expectFontLoaded(voter, PERM_BRANDING_FONT_FAMILY);
    expect(foreignOrigins(requested, [new URL(voter.url()).origin, new URL(browserSupabaseUrl()).origin])).toEqual([]);
    await voterContext.close();

    await page.getByTestId(testIds.admin.branding.fontFileRegular).setInputFiles(asset('brand-700.woff2'));
    await page.getByTestId(testIds.admin.branding.fontFileBold).setInputFiles(asset('brand-400.woff2'));
    await saveAndAwait(page, saveFont, branding('notices.fontSaved'));

    const secondFaces = await storedFacePaths();
    expect(secondFaces).toHaveLength(2);
    const listed = await client.listBrandingPaths();
    expect(listed).toEqual(expect.arrayContaining(secondFaces));
    expect(listed.filter((listedPath) => firstFaces.includes(listedPath))).toEqual([]);

    await fulfilStylesheet(page.context());
    await page.getByRole('radio', { name: branding('font.source.stylesheet'), exact: true }).check();
    await page.getByTestId(testIds.admin.branding.fontStylesheet).fill(STYLESHEET_URL);
    await saveAndAwait(page, saveFont, branding('notices.fontSaved'));

    expect((await client.getAppCustomization()).font).toEqual({
      source: 'stylesheet',
      family: PERM_BRANDING_FONT_FAMILY,
      style: 'sans',
      stylesheetUrl: STYLESHEET_URL
    });
    expect((await client.listBrandingPaths()).filter((listedPath) => listedPath.endsWith('.woff2'))).toEqual([]);

    const stylesheetContext = await freshContext(browser, baseURL, 'light');
    await fulfilStylesheet(stylesheetContext);
    const stylesheetPage = await stylesheetContext.newPage();
    const stylesheetRequests: Array<string> = [];
    stylesheetPage.on('request', (request) => stylesheetRequests.push(request.url()));
    await openVoterHome(stylesheetPage);
    await expect(stylesheetLinks(stylesheetPage, STYLESHEET_URL)).toHaveCount(1);
    await expect
      .poll(() => stylesheetRequests.filter((url) => url === STYLESHEET_URL).length, { timeout: TIMEOUTS.page })
      .toBe(1);
    await stylesheetContext.close();
  });

  test('uploaded logos, favicons and posters are shown on the next load, and a replaced logo is deleted', async ({
    page,
    browser,
    baseURL
  }) => {
    await signInAndOpenEditor(page, personas.admin);
    await uploadImage(page, 'publisherLogo', { light: asset('logo.svg'), dark: asset('logo-dark.svg') });
    await uploadImage(page, 'favicon', { light: asset('favicon.svg'), dark: asset('favicon-dark.svg') });
    await uploadImage(
      page,
      'poster',
      { light: asset('poster.png'), dark: asset('poster-dark.png') },
      PERM_BRANDING_POSTER_ALT
    );
    await uploadImage(page, 'contestantPoster', { light: asset('poster.png') }, CONTESTANT_POSTER_ALT);

    const stored = await storedBranding();
    const logo = schemedUrlsOf(stored.publisherLogo, 'publisherLogo');
    const favicon = schemedUrlsOf(stored.favicon, 'favicon');
    const poster = schemedUrlsOf(stored.poster, 'poster');
    const contestantPoster = publicAssetUrl(lightPathOf(stored.contestantPoster, 'contestantPoster'));
    expect(await client.listBrandingPaths()).toHaveLength(7);

    for (const scheme of COLOR_SCHEMES) {
      const context = await freshContext(browser, baseURL, scheme);
      const voter = await context.newPage();
      await openVoterHome(voter);
      await expectHeaderLogo(voter, logo[scheme]);
      await expectBrandFavicon(voter, favicon);
      await expectPoster(voter, poster, poster[scheme], PERM_BRANDING_POSTER_ALT.en);
      await context.close();
    }

    const contestantContext = await freshContext(browser, baseURL, 'light');
    const contestant = await contestantContext.newPage();
    for (const locale of LOCALES) {
      await contestant.goto(`${localePath(locale)}${CONTESTANT_LOGIN_ROUTE}`);
      await expect(contestant.getByRole('img', { name: CONTESTANT_POSTER_ALT[locale], exact: true })).toHaveAttribute(
        'src',
        contestantPoster
      );
    }
    await contestantContext.close();

    const replacedLogo = lightPathOf(stored.publisherLogo, 'publisherLogo');
    await uploadImage(page, 'publisherLogo', { light: asset('logo-dark.svg') });
    const newLogo = lightPathOf((await storedBranding()).publisherLogo, 'publisherLogo');
    expect(newLogo).not.toBe(replacedLogo);
    const listed = await client.listBrandingPaths();
    expect(listed).toContain(newLogo);
    expect(listed).not.toContain(replacedLogo);
  });

  test('a poster larger than the cap on other request bodies is stored whole', async ({ page }, testInfo) => {
    // A PNG ends at its IEND chunk, and what follows is ignored, so the padding makes a valid file of the wanted size.
    const image = readFileSync(asset('poster.png'));
    const bytes = Buffer.concat([image, Buffer.alloc(LARGE_POSTER_BYTES - image.length)]);
    expect(bytes.length).toBeGreaterThan(BODY_SIZE_CAP);
    const file = testInfo.outputPath('large-poster.png');
    writeFileSync(file, bytes);

    await signInAndOpenEditor(page, personas.admin);
    await uploadImage(page, 'poster', { light: file }, PERM_BRANDING_POSTER_ALT);

    const posterPath = lightPathOf((await storedBranding()).poster, 'poster');
    expect(await client.listBrandingPaths()).toEqual([posterPath]);
    const object = await page.request.get(publicAssetUrl(posterPath));
    expect(object.ok()).toBe(true);
    expect((await object.body()).equals(bytes)).toBe(true);
    await attachFullPage(page, testInfo, 'branding-large-poster');
  });

  test('an admin poster and a link preview image are shown on the next load, and a WebP preview image is refused', async ({
    page,
    browser,
    baseURL
  }, testInfo) => {
    await signInAndOpenEditor(page, personas.admin);
    await uploadImage(
      page,
      'adminPoster',
      { light: asset('admin-poster.png'), dark: asset('admin-poster-dark.png') },
      PERM_BRANDING_ADMIN_POSTER_ALT
    );
    await uploadImage(page, 'shareImage', { light: asset('share.png') }, PERM_FRONT_PAGE_SHARE_ALT);

    const stored = await storedBranding();
    const adminPoster = schemedUrlsOf(stored.adminPoster, 'adminPoster');
    const shareImage = publicAssetUrl(lightPathOf(stored.shareImage, 'shareImage'));

    for (const scheme of COLOR_SCHEMES) {
      const context = await freshContext(browser, baseURL, scheme);
      const visitor = await context.newPage();
      await visitor.goto(ADMIN_LOGIN_ROUTE);
      await expect(visitor.getByTestId(testIds.shared.account.password.field)).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
      await expectPoster(visitor, adminPoster, adminPoster[scheme], PERM_BRANDING_ADMIN_POSTER_ALT.en);
      await context.close();
    }

    const voterContext = await freshContext(browser, baseURL, 'light');
    const voter = await voterContext.newPage();
    await openVoterHome(voter);
    expect(await readPreviewTags(voter)).toMatchObject({
      'og:image': shareImage,
      'og:image:alt': PERM_FRONT_PAGE_SHARE_ALT.en
    });
    await voterContext.close();

    const webp = testInfo.outputPath('preview.webp');
    writeFileSync(webp, WEBP_BYTES);
    const group = imageSlot(page, 'shareImage');
    const slotName = branding(SLOT_NAME_KEYS.shareImage);
    const pathsBefore = (await client.listBrandingPaths()).sort();
    await imageFileInput(group, 'light').setInputFiles(webp);
    await group.getByRole('button', { name: branding('images.save', { slot: slotName }), exact: true }).click();
    await expect(statusLine(page)).toHaveText(
      branding('refusals.fileType', { file: 'preview.webp', types: SHARE_IMAGE_TYPES }),
      { timeout: TIMEOUTS.slowPage }
    );
    expect((await storedBranding()).shareImage).toEqual(stored.shareImage);
    expect((await client.listBrandingPaths()).sort()).toEqual(pathsBefore);
  });

  test('a page hero saved with a Finnish image shows it to a Finnish visitor and the default image to an English one', async ({
    page,
    browser,
    baseURL
  }) => {
    await signInAndOpenEditor(page, personas.admin);
    await uploadImage(
      page,
      'aboutHero',
      { light: asset('poster.png'), fiLight: asset('admin-poster.png') },
      ABOUT_HERO_ALT
    );

    const image = await storedAboutHeroImage();
    const heroUrl = publicAssetUrl(image.path);
    const fiUrl = publicAssetUrl(lightPathOf(image.byLocale?.fi, 'About hero for fi'));
    expect(fiUrl).not.toBe(heroUrl);

    const context = await freshContext(browser, baseURL, 'light');
    const visitor = await context.newPage();
    await visitor.goto(`${localePath('fi')}${buildRoute({ route: 'About', locale: 'fi' })}`);
    await expect(visitor.getByTestId(testIds.voter.about.hero)).toHaveAttribute('data-hero-type', 'image');
    await expectPoster(visitor, { light: fiUrl }, fiUrl, ABOUT_HERO_ALT.fi);
    await visitor.goto(`${localePath('en')}${buildRoute({ route: 'About', locale: 'en' })}`);
    await expect(visitor.getByTestId(testIds.voter.about.hero)).toHaveAttribute('data-hero-type', 'image');
    await expectPoster(visitor, { light: heroUrl }, heroUrl, ABOUT_HERO_ALT.en);
    await context.close();
  });

  test('partner logos are added, reordered, localised and removed, and removed files are deleted', async ({
    page,
    browser,
    baseURL
  }) => {
    await signInAndOpenEditor(page, personas.admin);
    await addPartnerLogo(page, {
      light: asset('partner-a.svg'),
      dark: asset('partner-a-dark.svg'),
      alt: PARTNER_A.alt ?? {},
      href: PARTNER_A.href
    });
    await addPartnerLogo(page, {
      light: asset('partner-b.png'),
      fiLight: asset('partner-b-fi.png'),
      alt: PARTNER_B.alt ?? {}
    });

    const [storedA, storedB] = await storedPartnerLogos();
    expect(storedA.href).toBe(PARTNER_A.href);
    expect(storedA.pathDark).toBeDefined();
    expect(storedB.byLocale?.fi?.path).toBeDefined();

    const entries = page.getByTestId(PARTNER_IDS.entry);
    await saveAndAwait(page, entries.nth(1).getByTestId(PARTNER_IDS.up), branding('notices.partnerLogoMoved'));
    await expect(entries.nth(0)).toHaveAttribute('data-partner-id', storedB.id);
    await expect(entries.nth(1)).toHaveAttribute('data-partner-id', storedA.id);
    await expect(entries.nth(0).getByTestId(PARTNER_IDS.up)).toHaveCount(0);
    await expect(entries.nth(0).getByTestId(PARTNER_IDS.down)).toBeFocused();
    expect((await storedPartnerLogos()).map(({ id }) => id)).toEqual([storedB.id, storedA.id]);

    const voterContext = await freshContext(browser, baseURL, 'light');
    const voter = await voterContext.newPage();
    await openVoterHome(voter);
    const logos = voter.getByTestId(testIds.voter.home.partnerLogo);
    await expect(logos).toHaveCount(2);
    await expect(logos.nth(0).getByRole('img')).toHaveAttribute('src', publicAssetUrl(storedB.path));
    await expect(logos.nth(1).getByRole('img')).toHaveAttribute('src', publicAssetUrl(storedA.path));
    await expect(logos.nth(1).getByRole('link')).toHaveAttribute('href', PARTNER_A.href ?? '');
    await voter.goto(homePath('fi'));
    await expect(logos.nth(0).getByRole('img')).toHaveAttribute(
      'src',
      publicAssetUrl(storedB.byLocale?.fi?.path ?? '')
    );
    await voterContext.close();

    await entries.nth(1).getByTestId(PARTNER_IDS.remove).click();
    await saveAndAwait(
      page,
      entries.nth(1).getByTestId(PARTNER_IDS.removeConfirm),
      branding('notices.partnerLogoRemoved')
    );
    await expect(entries).toHaveCount(1);
    expect((await storedPartnerLogos()).map(({ id }) => id)).toEqual([storedB.id]);
    const listed = await client.listBrandingPaths();
    expect(listed).not.toContain(storedA.path);
    expect(listed).not.toContain(storedA.pathDark);
    expect(listed).toContain(storedB.path);
  });

  test('each Reset removes its group and its files, and the voter page then paints the default theme', async ({
    page,
    browser,
    baseURL
  }) => {
    const { customization, fontPaths, imagePaths } = await arrangeEveryGroup();
    await client.replaceAppCustomization(customization);
    await signInAndOpenEditor(page, personas.admin);

    await resetGroup(page, 'colors');
    expect(Object.keys(await client.getAppCustomization()).sort()).toEqual([
      'favicon',
      'font',
      'poster',
      'publisherLogo'
    ]);
    expect((await client.listBrandingPaths()).sort()).toEqual([...fontPaths, ...imagePaths].sort());

    await resetGroup(page, 'font');
    expect(Object.keys(await client.getAppCustomization()).sort()).toEqual(['favicon', 'poster', 'publisherLogo']);
    expect((await client.listBrandingPaths()).sort()).toEqual([...imagePaths].sort());

    await resetGroup(page, 'images');
    expect(await client.getAppCustomization()).toEqual({});
    expect(await client.listBrandingPaths()).toEqual([]);

    const theme = deriveTheme(staticSettings.colors);
    const context = await freshContext(browser, baseURL, 'light');
    const voter = await context.newPage();
    await openVoterHome(voter);
    await expectPalettePainted(voter, theme.light);
    await context.close();
  });

  test('an SVG with an external reference is refused and stores nothing, and a script is stripped from a stored SVG', async ({
    page
  }, testInfo) => {
    const external = writeTestFile(testInfo.outputPath('external-logo.svg'), EXTERNAL_REFERENCE_SVG);
    const scripted = writeTestFile(testInfo.outputPath('scripted-logo.svg'), SCRIPTED_SVG);
    await signInAndOpenEditor(page, personas.admin);
    const group = imageSlot(page, 'publisherLogo');
    const lightInput = imageFileInput(group, 'light');
    const slotName = branding(SLOT_NAME_KEYS.publisherLogo);
    const save = group.getByRole('button', { name: branding('images.save', { slot: slotName }), exact: true });

    await lightInput.setInputFiles(external);
    await save.click();
    await expect(statusLine(page)).toHaveText(branding('refusals.svgUnsafe', { file: 'external-logo.svg' }), {
      timeout: TIMEOUTS.slowPage
    });
    expect(await client.getAppCustomization()).toEqual({});
    expect(await client.listBrandingPaths()).toEqual([]);

    await lightInput.setInputFiles(scripted);
    await saveAndAwait(page, save, branding('notices.imageSaved', { slot: slotName }));
    const logoPath = lightPathOf((await storedBranding()).publisherLogo, 'publisherLogo');
    expect(await client.listBrandingPaths()).toEqual([logoPath]);
    const storedSvg = await storedObjectText(logoPath);
    expect(storedSvg).toContain('<rect');
    expect(storedSvg).not.toMatch(/<script|onload|alert/i);
  });

  test('a project editor saves the colours', async ({ page }) => {
    await signInAndOpenEditor(page, personas.editor);
    await saveLightColors(page);
    expect(await client.getAppCustomization()).toEqual({ theme: { light: LIGHT_INPUT } });
  });

  test('a candidate and a user with no project grant are refused by the editor’s Command', async ({
    page,
    browser
  }) => {
    await signInToAdminApp(page, personas.admin);
    const cookieName = await sessionCookieNameOf(page);

    for (const outsider of [personas.candidate, personas.noGrant]) {
      const context = await sessionContextOf(browser, outsider, cookieName);
      const outsiderPage = await context.newPage();
      const answer = await commandPost(outsiderPage, 'saveColors', colorsPayload(await storedVersion()));
      expect(await client.getAppCustomization()).toEqual({});
      expect(answer).toEqual({ httpStatus: 403, type: 'failure', status: 403 });
      await context.close();
    }
  });

  test('a candidate’s own session changes neither the customization nor the branding storage', async () => {
    const update = await restAs(personas.candidate, 'PATCH', `app_settings?project_id=eq.${projectId}`, {
      customization: { theme: { light: LIGHT_INPUT } }
    });
    expect(update.status).toBe(200);
    expect(update.body).toEqual([]);
    expect(await client.getAppCustomization()).toEqual({});

    const uploadStatus = await uploadAs(
      personas.candidate,
      `${projectId}/project/branding/${crypto.randomUUID()}.png`,
      readFileSync(asset('poster.png'))
    );
    expect(uploadStatus).toBeGreaterThanOrEqual(400);
    expect(uploadStatus).toBeLessThan(500);
    expect(await client.listBrandingPaths()).toEqual([]);
  });

  test('an invalid stored member outside the group is named and blocks the colours, and a crafted save is refused', async ({
    page
  }, testInfo) => {
    // The database keeps to the shape of a member; that no two logos share an id is the app's rule alone.
    const logo = { id: crypto.randomUUID(), path: 'missing.png' };
    const invalid = { partnerLogos: [logo, logo] };
    await client.replaceAppCustomization(invalid);
    await signInAndOpenEditor(page, personas.admin);

    await expect(page.getByTestId(testIds.admin.branding.invalidStored)).toContainText('partnerLogos');
    await assertAxeScan(page, EDITOR_SCAN, testInfo, `${EDITOR_SCAN.name}-invalid-stored`);
    await fillLightColors(page, LIGHT_INPUT);
    const save = saveColorsButton(page);
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toHaveAccessibleDescription(/partnerLogos/);

    const answer = await commandPost(page, 'saveColors', colorsPayload(await storedVersion()));
    expect(answer).toEqual({ httpStatus: 400, type: 'failure', status: 400 });
    expect(await client.getAppCustomization()).toEqual(invalid);

    await client.replaceAppCustomization({});
  });

  test('a save over a row changed since the page loaded is refused with the changed notice', async ({
    page
  }, testInfo) => {
    await signInAndOpenEditor(page, personas.admin);
    const elsewhere = { publisherName: { en: 'Changed elsewhere' } };
    await client.replaceAppCustomization(elsewhere);

    await fillLightColors(page, LIGHT_INPUT);
    await saveColorsButton(page).click();

    const changed = page.getByTestId(testIds.admin.branding.changed);
    await expect(changed).toHaveText(branding('changed'), { timeout: TIMEOUTS.slowPage });
    await expect(changed).toBeFocused();
    await assertAxeScan(page, EDITOR_SCAN, testInfo, `${EDITOR_SCAN.name}-changed`);
    expect(await client.getAppCustomization()).toEqual(elsewhere);
  });

  test('axe accessibility scan — branding-editor, in light and in dark', async ({
    page,
    browser,
    baseURL
  }, testInfo) => {
    await signInAndOpenEditor(page, personas.admin);
    await expandContrastTables(page);
    await assertAxeScan(page, EDITOR_SCAN, testInfo, EDITOR_SCAN.name);

    const darkContext = await freshContext(browser, baseURL, 'dark');
    const dark = await darkContext.newPage();
    await signInAndOpenEditor(dark, personas.admin);
    await expandContrastTables(dark);
    await assertDarkThemeApplied(dark);
    await assertAxeScan(dark, EDITOR_SCAN, testInfo, `${EDITOR_SCAN.name}-dark`);

    await scanFailingColors(page, testInfo, `${EDITOR_SCAN.name}-failing`);
    await scanFailingColors(dark, testInfo, `${EDITOR_SCAN.name}-dark-failing`);
    await darkContext.close();
  });

  test('axe accessibility scan — branding-editor with its image and partner forms open, in light and in dark', async ({
    page,
    browser,
    baseURL
  }, testInfo) => {
    await signInAndOpenEditor(page, personas.admin);
    const darkContext = await freshContext(browser, baseURL, 'dark');
    const dark = await darkContext.newPage();
    await signInAndOpenEditor(dark, personas.admin);
    await assertDarkThemeApplied(dark);

    const logo = await client.uploadBrandingAsset(new Uint8Array(readFileSync(asset('logo.svg'))), 'svg');
    await arrangeOnePartnerLogo({ publisherLogo: { path: logo } });
    await scanOpenImageLocales(page, testInfo, `${EDITOR_SCAN.name}-image-locales`);
    await scanOpenImageLocales(dark, testInfo, `${EDITOR_SCAN.name}-dark-image-locales`);
    await scanOpenPartnerForm(page, testInfo, `${EDITOR_SCAN.name}-partner-form`);
    await scanOpenPartnerForm(dark, testInfo, `${EDITOR_SCAN.name}-partner-form-dark`);
    await darkContext.close();
  });

  test('axe accessibility scan — branding-editor with a refused save, in light and in dark', async ({
    browser,
    baseURL
  }, testInfo) => {
    for (const scheme of COLOR_SCHEMES) {
      const context = await freshContext(browser, baseURL, scheme);
      const editor = await context.newPage();
      await signInToAdminApp(editor, personas.admin);
      await scanRefusedStylesheet(editor, testInfo, `${EDITOR_SCAN.name}-${scheme}-refused`);
      await context.close();
    }
    expect(await client.getAppCustomization()).toEqual({});
  });

  test('the editor does not overflow a 320 px wide viewport', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await signInAndOpenEditor(page, personas.admin);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

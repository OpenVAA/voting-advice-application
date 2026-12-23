/**
 * @file perm-branding-mail.spec.ts — the project's branding in the sign-in and recovery mails of `account-access`, read in the mail catcher.
 *
 * Runs on `perm-branding-mail`, whose dataset brands the project with the `perm-branding` theme, a raster light logo and an app name per supported locale.
 *
 * What it pins:
 * - In each supported locale, the sign-in mail of an invitation and the recovery mail of a candidate's editor are branded: the html starts with the logo, whose address is the browser-facing public address of the stored logo and whose `alt` is the app name in the mail's locale, and the link is a button whose cell is the light primary and whose text is the light `primary-content` that `deriveTheme` derives.
 * - The logo's address loads as a PNG from the browser-facing Supabase origin.
 * - With only an SVG light logo, the mail names the app in text in place of the image and keeps the button.
 * - With an empty customization, the mail is the plain html: no image, no background colour, no table.
 *
 * Expected values are derived, never copied: the colours from `deriveTheme` over the template's own theme, the logo's address from the path stored in the customization, the app names from the template.
 *
 * Restore layers: `beforeAll` removes the users and candidates under the spec's prefix and brands the project from the template's customization, uploading its logo again, so a worker that restarts after a failed test starts from the brand however the failed test left the column; the SVG and unbranded tests put that brand back once they have read their mail; `afterAll` restores `customization: {}`, removes the users and candidates and asserts that none is left; the teardown project empties the column and removes the branding objects again.
 *
 * The tests are independent: each sends its mail to an address of its own, so a failing test leaves the others to run.
 *
 * Rigidity contract: every assertion is HARD — no soft expectations, no try/catch wrapping an expectation, no catch fallbacks on a promise.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deriveTheme, validateStoredCustomization } from '@openvaa/app-shared';
import {
  createServiceRoleClient,
  PERM_BRANDING_MAIL_APP_NAMES,
  PERM_BRANDING_MAIL_CUSTOMIZATION,
  PERM_BRANDING_THEME
} from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { requestRecovery } from '../../utils/accountAccessClient';
import { browserSupabaseUrl, publicAssetUrl } from '../../utils/branding';
import { attributeOf, bodyElements, childElements, descendants, textOf } from '../../utils/htmlElements';
import { BRANDING_MAIL_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { TESTS_DIR } from '../../utils/testsDir';
import type { StoredCustomization } from '@openvaa/app-shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmailRecord } from '../../fixtures/shared/emailBucket.fixture';
import type { HtmlElement } from '../../utils/htmlElements';

/** This run's tag, in the names of the candidates the spec creates. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The password of every user the spec creates. */
const PASSWORD = `Branding-mail-${crypto.randomUUID()}`;

/** The last name of every candidate the spec creates; the cleanup finds them by the prefix. */
const CANDIDATE_LAST_NAME = `${BRANDING_MAIL_ADDRESS_PREFIX}${RUN_TAG}`;

/** The dataset's candidate the sign-in mails invite an editor for. */
const INVITED_CANDIDATE_EXTERNAL_ID = 'e2e-perm-brand-mail-cand-1';

/** The supported locales, each of which the mails are read in. */
const LOCALES = ['en', 'fi', 'sv'] as const;
type Locale = (typeof LOCALES)[number];

/** The committed branding files the template's assets are read from. */
const ASSETS_DIR = path.join(TESTS_DIR, '../../packages/dev-seed/src/assets/branding');

/** The light primary, as the mail writes it. */
const PRIMARY = PERM_BRANDING_THEME.light.primary.toLowerCase();

/** The light `primary-content` the application derives from the brand. */
const PRIMARY_CONTENT = deriveTheme(PERM_BRANDING_THEME).light['primary-content'].toLowerCase();

/** The app name in a locale. */
function appNameOf(locale: Locale): string {
  const name = PERM_BRANDING_MAIL_APP_NAMES[locale];
  if (!name) throw new Error(`appNameOf: the template has no app name in ${locale}`);
  return name;
}

/** What the html of a mail should show at its head. */
type ExpectedHeader = { logoUrl: string } | { appName: string };

/**
 * Assert that a mail's html is one `div` whose `lang` is the locale, and return that element.
 */
function localizedRootOf(html: string, locale: Locale): HtmlElement {
  const elements = bodyElements(html);
  expect(elements.map(({ tagName }) => tagName)).toEqual(['div']);
  expect(attributeOf(elements[0], 'lang')).toBe(locale);
  return elements[0];
}

/** The elements of a tag name inside an element, at any depth. */
function namedIn(element: HtmlElement, tagName: string): Array<HtmlElement> {
  return descendants(element).filter((descendant) => descendant.tagName === tagName);
}

/** The anchors with an address inside an element, at any depth. */
function linksIn(element: HtmlElement): Array<HtmlElement> {
  return namedIn(element, 'a').filter((link) => attributeOf(link, 'href') !== undefined);
}

/**
 * Assert that an account-access mail's html is the branded shape: one element whose `lang` is the mail's locale, headed by the logo or by the app name in text, with the one link the text part carries as a button in the light primary and its content colour.
 *
 * @param mail - The mail as the mail catcher holds it
 * @param locale - The locale the mail was requested in
 * @param header - The logo's address, or the app name the head shows in its place
 */
function expectBrandedHtml(mail: EmailRecord, locale: Locale, header: ExpectedHeader): void {
  expect(mail.text).not.toContain('<');
  const root = localizedRootOf(mail.html, locale);

  const [first] = childElements(root);
  expect(first?.tagName).toBe('p');
  if ('logoUrl' in header) {
    const images = childElements(first);
    expect(images.map(({ tagName }) => tagName)).toEqual(['img']);
    expect(attributeOf(images[0], 'src')).toBe(header.logoUrl);
    expect(attributeOf(images[0], 'alt')).toBe(appNameOf(locale));
    expect(attributeOf(images[0], 'height')).toBe('48');
  } else {
    expect(namedIn(root, 'img')).toHaveLength(0);
    expect(textOf(first)).toBe(header.appName);
  }

  const cells = namedIn(root, 'td').filter((cell) => attributeOf(cell, 'bgcolor') !== undefined);
  expect(cells).toHaveLength(1);
  expect(attributeOf(cells[0], 'bgcolor')).toBe(PRIMARY);
  expect(linksIn(root)).toHaveLength(1);
  const buttons = childElements(cells[0]).filter(({ tagName }) => tagName === 'a');
  expect(buttons).toHaveLength(1);
  expect(attributeOf(buttons[0], 'href')).toBe(mail.text.split(/\r?\n/)[1]);
  expect(attributeOf(buttons[0], 'style')).toContain(`background:${PRIMARY}`);
  expect(attributeOf(buttons[0], 'style')).toContain(`color:${PRIMARY_CONTENT}`);
}

/**
 * Assert that an account-access mail's html is the plain shape of an unbranded project: one element whose `lang` is the mail's locale, holding four paragraphs, the second holding only the link the text part carries, with no image, no button table and no background colour.
 *
 * @param mail - The mail as the mail catcher holds it
 * @param locale - The locale the mail was requested in
 */
function expectPlainHtml(mail: EmailRecord, locale: Locale): void {
  const root = localizedRootOf(mail.html, locale);
  expect(namedIn(root, 'img')).toHaveLength(0);
  expect([root, ...descendants(root)].filter((element) => attributeOf(element, 'bgcolor') !== undefined)).toHaveLength(
    0
  );
  expect(namedIn(root, 'table')).toHaveLength(0);
  const paragraphs = childElements(root);
  expect(paragraphs.map(({ tagName }) => tagName)).toEqual(['p', 'p', 'p', 'p']);
  expect(linksIn(root)).toHaveLength(1);
  const links = childElements(paragraphs[1]);
  expect(links.map(({ tagName }) => tagName)).toEqual(['a']);
  expect(attributeOf(links[0], 'href')).toBeDefined();
  expect(attributeOf(links[0], 'href')).toBe(mail.text.split(/\r?\n/)[1]);
}

test.describe('perm-branding-mail: the account mails in the project’s brand', () => {
  const projectId = resolveE2eProjectId();
  /** The service-role client, made in `beforeAll`: its constructor throws when `SUPABASE_URL` is unset, which in a describe body would fail `playwright test --list`. */
  let dataset: SupabaseAdminClient;
  let service: SupabaseClient;
  /** The branded customization as `beforeAll` stored it. */
  let branded: StoredCustomization;
  /** The public address of the stored light logo. */
  let logoUrl: string;

  /** Remove every user and candidate under the spec's prefix, whatever run made them. */
  async function removeEverything(): Promise<void> {
    const { error } = await service
      .from('candidates')
      .delete()
      .eq('project_id', projectId)
      .like('last_name', `${BRANDING_MAIL_ADDRESS_PREFIX}%`);
    if (error) throw new Error(`removeEverything: ${error.message}`);
    await dataset.removeUsersByEmailPrefix(BRANDING_MAIL_ADDRESS_PREFIX);
  }

  /** How many candidates under the spec's prefix exist. */
  async function candidatesLeft(): Promise<number> {
    const { count, error } = await service
      .from('candidates')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', projectId)
      .like('last_name', `${BRANDING_MAIL_ADDRESS_PREFIX}%`);
    if (error) throw new Error(`candidatesLeft: ${error.message}`);
    return count ?? 0;
  }

  /** Upload a committed branding file and return its storage path. */
  function uploadAsset(file: string, ext: 'png' | 'svg'): Promise<string> {
    return dataset.uploadBrandingAsset(new Uint8Array(readFileSync(path.join(ASSETS_DIR, file))), ext);
  }

  /** Invite a fresh address as the editor of the dataset's candidate and return the sign-in mail it was sent. */
  async function signInMail(locale: Locale): Promise<EmailRecord> {
    const email = freshInvitationAddress(BRANDING_MAIL_ADDRESS_PREFIX);
    await dataset.inviteByEmail({
      entityType: 'candidate',
      externalId: INVITED_CANDIDATE_EXTERNAL_ID,
      email,
      locale,
      confirmEntity: false
    });
    return createEmailBucket(null, email).getEmail(0);
  }

  /** Register a user with a password and make it the editor of a new candidate of the project, so that it may ask for a recovery mail. */
  async function registerCandidateEditor(email: string, firstName: string): Promise<void> {
    await dataset.forceRegisterUser(email, PASSWORD);
    const user = await dataset.getAuthUserByEmail(email);
    if (!user) throw new Error('registerCandidateEditor: no user for the registered address');
    await dataset.createCandidateEditedBy(user.id, { firstName, lastName: CANDIDATE_LAST_NAME });
  }

  /** Write a customization, after the application's validator accepts it, and read it back. */
  async function storeCustomization(customization: Record<string, unknown>): Promise<void> {
    const valid = validateStoredCustomization(customization);
    await dataset.replaceAppCustomization(valid);
    expect(await dataset.getAppCustomization()).toEqual(valid);
  }

  test.beforeAll(async () => {
    dataset = new SupabaseAdminClient();
    service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
    await removeEverything();
    await dataset.removeBrandingObjects();
    const { publisherLogo, ...rest } = PERM_BRANDING_MAIL_CUSTOMIZATION;
    if (!publisherLogo) throw new Error('beforeAll: the template names no light logo');
    const logoPath = await uploadAsset(publisherLogo.asset, 'png');
    branded = validateStoredCustomization({ ...rest, publisherLogo: { path: logoPath } });
    await storeCustomization(branded);
    logoUrl = publicAssetUrl(logoPath);
  });

  test.afterAll(async () => {
    await dataset.replaceAppCustomization({});
    await removeEverything();
    expect(await dataset.getAppCustomization()).toEqual({});
    expect(await dataset.countUsersByEmailPrefix(BRANDING_MAIL_ADDRESS_PREFIX)).toBe(0);
    expect(await candidatesLeft()).toBe(0);
  });

  for (const locale of LOCALES) {
    test(`the sign-in mail is branded in ${locale}`, async () => {
      expectBrandedHtml(await signInMail(locale), locale, { logoUrl });
    });

    test(`the recovery mail is branded in ${locale}`, async () => {
      const email = freshInvitationAddress(BRANDING_MAIL_ADDRESS_PREFIX);
      await registerCandidateEditor(email, `Recovery ${locale}`);

      const witness = await dataset.openLinkWitness();
      expect(await requestRecovery({ projectId, email, locale, witness })).toEqual({
        status: 200,
        body: { accepted: true }
      });
      expect(await dataset.awaitLinkWitness(witness)).toBe('sent');
      expectBrandedHtml(await createEmailBucket(null, email).getEmail(0), locale, { logoUrl });
    });
  }

  test('the mail’s logo loads from the browser-facing origin', async ({ request }) => {
    expect(new URL(logoUrl).origin).toBe(new URL(browserSupabaseUrl()).origin);
    const response = await request.get(logoUrl);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('image/png');
  });

  test('an SVG-only logo shows the app name instead', async () => {
    const svgPath = await uploadAsset('logo.svg', 'svg');
    await storeCustomization({ ...branded, publisherLogo: { path: svgPath } });

    expectBrandedHtml(await signInMail('en'), 'en', { appName: appNameOf('en') });

    await storeCustomization(branded);
  });

  test('an unbranded project’s mail is plain', async () => {
    await storeCustomization({});

    expectPlainHtml(await signInMail('en'), 'en');

    await storeCustomization(branded);
  });
});

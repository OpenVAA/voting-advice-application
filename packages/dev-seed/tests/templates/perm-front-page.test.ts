/**
 * `perm-front-page` template contract, and the contestant and admin posters of `perm-branding`.
 *
 * `perm-front-page` is the E2E dataset of the front pages and sharing: steps and skip on, sharing on, the voter poster pair, a share image, an admin and a contestant poster, two partner logos (one with a Finnish replacement and a link) and translation overrides for the ingress and the share texts.
 *
 * contract: pure shape assertions plus the shared validators. No Supabase imports.
 */

import { staticSettings, StoredSettingsSchema, validateStoredCustomization } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { settingsRow } from './fixedRows';
import { placeholderBrandingPath, resolveBrandingAssets } from '../../src/brandingAssets';
import {
  PERM_BRANDING_ADMIN_POSTER_ALT,
  PERM_BRANDING_CONTESTANT_POSTER_ALT,
  PERM_BRANDING_CUSTOMIZATION
} from '../../src/templates/e2e/perm/perm-branding';
import {
  PERM_FRONT_PAGE_CUSTOMIZATION,
  PERM_FRONT_PAGE_OVERRIDES,
  PERM_FRONT_PAGE_PARTNERS,
  PERM_FRONT_PAGE_SHARE_ALT,
  permFrontPageTemplate
} from '../../src/templates/e2e/perm/perm-front-page';

const LOCALES = staticSettings.supportedLocales.map(({ code }) => code);

/** Resolve a template customization against placeholder paths. */
async function resolved(customization: Parameters<typeof resolveBrandingAssets>[0]): Promise<Record<string, unknown>> {
  return resolveBrandingAssets(customization, placeholderBrandingPath());
}

describe('perm-front-page', () => {
  it('turns the steps, the skip and the share action on, in settings the stored schema accepts', () => {
    const result = StoredSettingsSchema.safeParse(settingsRow(permFrontPageTemplate).settings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.data?.frontPage).toEqual({ showSteps: true, skipIntro: true });
    expect(result.data?.header?.showShare).toBe(true);
  });

  it('carries its customization on the settings row', () => {
    expect(settingsRow(permFrontPageTemplate).customization).toEqual(PERM_FRONT_PAGE_CUSTOMIZATION);
  });

  it('resolves to a customization the write validator accepts, with every front-page member', async () => {
    const valid = validateStoredCustomization(await resolved(PERM_FRONT_PAGE_CUSTOMIZATION));
    expect(valid.poster?.pathDark).toBeDefined();
    expect(valid.shareImage?.alt).toEqual(PERM_FRONT_PAGE_SHARE_ALT);
    expect(valid.adminPoster?.path).toBeDefined();
    expect(valid.contestantPoster?.path).toBeDefined();
    expect(valid.publisherLogo?.path).toBeDefined();
    expect(valid.partnerLogos?.map(({ id }) => id)).toEqual(PERM_FRONT_PAGE_PARTNERS.map(({ id }) => id));
    expect(valid.partnerLogos?.[0].href).toBe('https://example.org/partner-a');
    expect(valid.partnerLogos?.[1].byLocale?.fi?.path).toBeDefined();
    expect(valid.translationOverrides).toEqual(PERM_FRONT_PAGE_OVERRIDES);
  });

  it('overrides the ingress and the share title and description in every supported locale', () => {
    expect(Object.keys(PERM_FRONT_PAGE_OVERRIDES).sort()).toEqual(
      ['dynamic.frontPage.ingress', 'dynamic.share.description', 'dynamic.share.title'].sort()
    );
    for (const texts of Object.values(PERM_FRONT_PAGE_OVERRIDES))
      for (const locale of LOCALES) expect(texts[locale]).toMatch(/\S/);
  });

  it('gives each partner logo and the share image an alt in every supported locale', () => {
    for (const locale of LOCALES) {
      expect(PERM_FRONT_PAGE_SHARE_ALT[locale]).toMatch(/\S/);
      for (const partner of PERM_FRONT_PAGE_PARTNERS) expect(partner.alt?.[locale]).toMatch(/\S/);
    }
  });
});

describe('perm-branding posters', () => {
  it('carries a contestant and an admin poster with an alt in every supported locale', async () => {
    expect(PERM_BRANDING_CUSTOMIZATION.contestantPoster?.alt).toBe(PERM_BRANDING_CONTESTANT_POSTER_ALT);
    expect(PERM_BRANDING_CUSTOMIZATION.adminPoster?.alt).toBe(PERM_BRANDING_ADMIN_POSTER_ALT);
    for (const locale of LOCALES) {
      expect(PERM_BRANDING_CONTESTANT_POSTER_ALT[locale]).toMatch(/\S/);
      expect(PERM_BRANDING_ADMIN_POSTER_ALT[locale]).toMatch(/\S/);
    }
    const valid = validateStoredCustomization(await resolved(PERM_BRANDING_CUSTOMIZATION));
    expect(valid.contestantPoster?.alt).toEqual(PERM_BRANDING_CONTESTANT_POSTER_ALT);
    expect(valid.adminPoster?.pathDark).toBeDefined();
  });
});

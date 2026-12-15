/**
 * `perm-branding` template contract, and `e2e/base`'s empty customization.
 *
 * `perm-branding` is the branded E2E dataset: a minimal open project with a non-default light and dark brand, both logo variants, a favicon and a voter poster with dark variants, the committed Inter bytes under the family `E2E Brand Sans`, and the header on `base-200`. `e2e/base` declares `customization: {}`, so the writer clears any brand a previous dataset left on the project.
 *
 * contract: pure shape assertions plus the shared validator. No Supabase imports.
 */

import { deriveTheme, staticSettings, validateStoredCustomization } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { resolveBrandingAssets } from '../../src/brandingAssets';
import { BUILT_IN_TEMPLATES } from '../../src/templates';
import { baseTemplate } from '../../src/templates/e2e/base';
import {
  PERM_BRANDING_CUSTOMIZATION,
  PERM_BRANDING_FONT_FAMILY,
  PERM_BRANDING_POSTER_ALT,
  PERM_BRANDING_THEME,
  permBrandingTemplate
} from '../../src/templates/e2e/perm/perm-branding';

const STATIC_THEME = deriveTheme(staticSettings.colors);

/** The first fixed `app_settings` row of a template. */
function settingsRow(template: unknown): Record<string, unknown> {
  const fragment = (template as { app_settings?: { fixed?: Array<Record<string, unknown>> } }).app_settings;
  const row = fragment?.fixed?.[0];
  if (!row) throw new Error('the template has no app_settings.fixed[0]');
  return row;
}

describe('perm-branding', () => {
  it('derives a theme from its brand input in both schemes, different from the static theme', () => {
    const theme = deriveTheme(PERM_BRANDING_THEME);
    expect(PERM_BRANDING_THEME.dark).toBeDefined();
    expect(theme.light.primary).not.toBe(STATIC_THEME.light.primary);
    expect(theme.dark.primary).not.toBe(STATIC_THEME.dark.primary);
  });

  it('passes validateStoredCustomization once its asset refs are stood in for by placeholder paths and the font metrics', async () => {
    let index = 0;
    const stored = await resolveBrandingAssets(
      PERM_BRANDING_CUSTOMIZATION,
      async (_bytes, ext) =>
        `00000000-0000-4000-8000-000000000000/project/branding/00000000-0000-4000-8000-${String(index++).padStart(12, '0')}.${ext}`
    );
    const valid = validateStoredCustomization(stored);
    expect(valid.font).toMatchObject({ source: 'upload', family: PERM_BRANDING_FONT_FAMILY, style: 'sans' });
    expect(valid.publisherLogo?.pathDark).toBeDefined();
    expect(valid.favicon?.pathDark).toBeDefined();
    expect(valid.poster?.pathDark).toBeDefined();
    expect(valid.poster?.alt).toEqual(PERM_BRANDING_POSTER_ALT);
  });

  it('gives the voter poster an alt text in every supported locale', () => {
    expect(PERM_BRANDING_CUSTOMIZATION.poster?.alt).toBe(PERM_BRANDING_POSTER_ALT);
    for (const { code } of staticSettings.supportedLocales) expect(PERM_BRANDING_POSTER_ALT[code]).toMatch(/\S/);
  });

  it('names the committed Inter faces of weights 400 and 700 under the family E2E Brand Sans', () => {
    expect(PERM_BRANDING_FONT_FAMILY).toBe('E2E Brand Sans');
    expect(PERM_BRANDING_CUSTOMIZATION.font).toEqual({
      source: 'upload',
      family: 'E2E Brand Sans',
      style: 'sans',
      faces: [
        { asset: 'brand-400.woff2', weight: 400 },
        { asset: 'brand-700.woff2', weight: 700 }
      ]
    });
  });

  it('carries the customization on its settings row, with the header on base-200', () => {
    const row = settingsRow(permBrandingTemplate);
    expect(row.customization).toEqual(PERM_BRANDING_CUSTOMIZATION);
    expect((row.settings as { header?: { background?: string } }).header?.background).toBe('base-200');
  });

  it('uses its own prefix and leaves the project open', () => {
    expect(permBrandingTemplate.externalIdPrefix).toBe('e2e-perm-branding-');
    expect(permBrandingTemplate.openForVoters).not.toBe(false);
  });

  it('is registered as perm-branding', () => {
    expect(BUILT_IN_TEMPLATES['perm-branding']).toBe(permBrandingTemplate);
  });
});

describe('e2e/base customization', () => {
  it('declares an empty customization, so the default-brand datasets stay unbranded', () => {
    expect(settingsRow(baseTemplate).customization).toEqual({});
  });
});

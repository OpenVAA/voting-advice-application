/**
 * `perm-content-pages` template contract: the two poster pairs a spec points page heroes at, no page hero of its own, and an `/intro` page the voter meets.
 *
 * contract: pure shape assertions plus the shared validators. No Supabase imports.
 */

import { StoredSettingsSchema, validateStoredCustomization } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { settingsRow } from './fixedRows';
import { placeholderBrandingPath, resolveBrandingAssets } from '../../src/brandingAssets';
import {
  PERM_CONTENT_PAGES_CUSTOMIZATION,
  permContentPagesTemplate
} from '../../src/templates/e2e/perm/perm-content-pages';

describe('perm-content-pages', () => {
  it('leaves the intro page and its steps on, in settings the stored schema accepts', () => {
    const result = StoredSettingsSchema.safeParse(settingsRow(permContentPagesTemplate).settings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.data?.frontPage?.skipIntro).not.toBe(true);
    expect(result.data?.intro?.showSteps).not.toBe(false);
  });

  it('stores a light and dark file of both posters and no page hero, in a customization the write validator accepts', async () => {
    expect(settingsRow(permContentPagesTemplate).customization).toEqual(PERM_CONTENT_PAGES_CUSTOMIZATION);
    const valid = validateStoredCustomization(
      await resolveBrandingAssets(PERM_CONTENT_PAGES_CUSTOMIZATION, placeholderBrandingPath())
    );
    const paths = [valid.poster?.path, valid.poster?.pathDark, valid.adminPoster?.path, valid.adminPoster?.pathDark];
    for (const path of paths) expect(path).toBeDefined();
    expect(new Set(paths).size).toBe(paths.length);
    expect(valid.pages).toBeUndefined();
  });
});

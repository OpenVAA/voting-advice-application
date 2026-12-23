/**
 * `perm-content-pages` template contract: the two poster pairs a spec points page heroes at, no page hero of its own, and an `/intro` page the voter meets.
 *
 * contract: pure shape assertions plus the shared validators. No Supabase imports.
 */

import { StoredSettingsSchema, validateStoredCustomization } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { resolveBrandingAssets } from '../../src/brandingAssets';
import { BUILT_IN_TEMPLATES } from '../../src/templates';
import {
  PERM_CONTENT_PAGES_CUSTOMIZATION,
  PERM_CONTENT_PAGES_PREFIX,
  permContentPagesTemplate
} from '../../src/templates/e2e/perm/perm-content-pages';

/** The first fixed row of a table of the template. */
function firstRow(table: string): Record<string, unknown> {
  const fragment = (permContentPagesTemplate as Record<string, { fixed?: Array<Record<string, unknown>> }>)[table];
  const row = fragment?.fixed?.[0];
  if (!row) throw new Error(`the template has no ${table}.fixed[0]`);
  return row;
}

describe('perm-content-pages', () => {
  it('uses its own prefix and leaves the project open', () => {
    expect(PERM_CONTENT_PAGES_PREFIX).toBe('e2e-perm-content-');
    expect(permContentPagesTemplate.externalIdPrefix).toBe(PERM_CONTENT_PAGES_PREFIX);
    expect(permContentPagesTemplate.openForVoters).not.toBe(false);
  });

  it('leaves the intro page and its steps on, in settings the stored schema accepts', () => {
    const result = StoredSettingsSchema.safeParse(firstRow('app_settings').settings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.data?.frontPage?.skipIntro).not.toBe(true);
    expect(result.data?.intro?.showSteps).not.toBe(false);
  });

  it('stores a light and dark file of both posters and no page hero, in a customization the write validator accepts', async () => {
    expect(firstRow('app_settings').customization).toEqual(PERM_CONTENT_PAGES_CUSTOMIZATION);
    let index = 0;
    const valid = validateStoredCustomization(
      await resolveBrandingAssets(
        PERM_CONTENT_PAGES_CUSTOMIZATION,
        async (_bytes, ext) =>
          `00000000-0000-4000-8000-000000000000/project/branding/00000000-0000-4000-8000-${String(index++).padStart(12, '0')}.${ext}`
      )
    );
    const paths = [valid.poster?.path, valid.poster?.pathDark, valid.adminPoster?.path, valid.adminPoster?.pathDark];
    for (const path of paths) expect(path).toBeDefined();
    expect(new Set(paths).size).toBe(paths.length);
    expect(valid.pages).toBeUndefined();
  });

  it('is registered as perm-content-pages', () => {
    expect(BUILT_IN_TEMPLATES['perm-content-pages']).toBe(permContentPagesTemplate);
  });
});

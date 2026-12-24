/**
 * perm-content-pages minimal-data template: the E2E dataset of the content pages, which are About, Info, Intro and the results page with its hero.
 *
 * Topology: `buildMinimal`'s default shape with 2 candidates and 2 opinion (Likert-5) questions in 1 election, 1 CG with 1 CO, and 2 organisations. The project stays open for voters.
 *
 * Settings: the minimal ones, which leave the voter's `/intro` page and its steps on.
 *
 * The customization stores two images a spec can point a page hero at, the voter poster and the Admin App poster, each a light and a dark file. It sets no page hero itself: the spec writes one per test and restores the stored customization. The writer uploads the assets under `<project>/project/branding/`.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-content-'`.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { TemplateCustomization } from '../../../brandingAssets';
import type { Template } from '../../../template/types';

/**
 * The external-id prefix of the dataset.
 */
export const PERM_CONTENT_PAGES_PREFIX = 'e2e-perm-content-';

/**
 * The customization the template writes, its assets named by file.
 */
export const PERM_CONTENT_PAGES_CUSTOMIZATION: TemplateCustomization = {
  poster: { asset: 'poster.png', assetDark: 'poster-dark.png' },
  adminPoster: { asset: 'admin-poster.png', assetDark: 'admin-poster-dark.png' }
};

export const permContentPagesTemplate: Template = buildMinimal({
  externalIdPrefix: PERM_CONTENT_PAGES_PREFIX,
  candidates: 2,
  opinionQuestions: 2,
  customization: PERM_CONTENT_PAGES_CUSTOMIZATION
});

export default permContentPagesTemplate;

/**
 * perm-front-page minimal-data template: the E2E dataset of the front pages and sharing.
 *
 * Topology: `buildMinimal`'s default shape with 2 candidates and 2 opinion (Likert-5) questions in 1 election, 1 CG with 1 CO, and 2 organisations. The project stays open for voters.
 *
 * Settings: the front page shows the steps of `/intro` and Start skips `/intro` (`frontPage.showSteps`, `frontPage.skipIntro`), and the header shows the share action (`header.showShare`).
 *
 * The brand covers every member the front pages and the link preview read: the publisher logo, the voter poster pair, the share image with an alt per locale ({@link PERM_FRONT_PAGE_SHARE_ALT}), the Contestant App poster, the Admin App poster pair, two partner logos ({@link PERM_FRONT_PAGE_PARTNERS}: an SVG pair with a link, and a raster logo with a Finnish replacement and no link), and translation overrides of the front-page ingress and the share title and description in every supported locale ({@link PERM_FRONT_PAGE_OVERRIDES}). The assets are named by their files in `src/assets/branding/`; the writer uploads them under `<project>/project/branding/` and writes the customization whole.
 *
 * The E2E spec restores `customization: {}` in its `afterAll`, and the teardown removes the project's branding objects, so no later dataset inherits the brand.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-front-page-'`.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { TemplateCustomization, TemplatePartnerLogoRef } from '../../../brandingAssets';
import type { Template } from '../../../template/types';

/**
 * The external-id prefix of the dataset.
 */
export const PERM_FRONT_PAGE_PREFIX = 'e2e-perm-front-page-';

/**
 * The translation overrides the dataset writes: the front-page ingress and the share title and description, each a marker text per supported locale.
 */
export const PERM_FRONT_PAGE_OVERRIDES: Record<string, Record<string, string>> = {
  'dynamic.frontPage.ingress': {
    en: 'E2E front ingress',
    fi: 'E2E-etusivun johdanto',
    sv: 'E2E-framsidans ingress'
  },
  'dynamic.share.title': {
    en: 'E2E share title',
    fi: 'E2E-jakootsikko',
    sv: 'E2E-delningsrubrik'
  },
  'dynamic.share.description': {
    en: 'E2E share description',
    fi: 'E2E-jakokuvaus',
    sv: 'E2E-delningsbeskrivning'
  }
};

/**
 * The share image's alt text, one per supported locale.
 */
export const PERM_FRONT_PAGE_SHARE_ALT: Record<string, string> = {
  en: 'E2E share image',
  fi: 'E2E-jakokuva',
  sv: 'E2E-delningsbild'
};

/**
 * The two partner logos, in their display order.
 */
export const PERM_FRONT_PAGE_PARTNERS: Array<TemplatePartnerLogoRef> = [
  {
    id: '3f1c9a52-7d4e-4b8a-9c21-5e6f7a8b9c01',
    asset: 'partner-a.svg',
    assetDark: 'partner-a-dark.svg',
    alt: { en: 'Partner A', fi: 'Kumppani A', sv: 'Partner A' },
    href: 'https://example.org/partner-a'
  },
  {
    id: '8b2d4e6f-1a3c-4d5e-8f7a-9b0c1d2e3f02',
    asset: 'partner-b.png',
    byLocale: { fi: { asset: 'partner-b-fi.png' } },
    alt: { en: 'Partner B', fi: 'Kumppani B', sv: 'Partner B' }
  }
];

/**
 * The customization the template writes, its assets named by file.
 */
export const PERM_FRONT_PAGE_CUSTOMIZATION: TemplateCustomization = {
  publisherLogo: { asset: 'logo.svg', assetDark: 'logo-dark.svg' },
  poster: {
    asset: 'poster.png',
    assetDark: 'poster-dark.png',
    alt: { en: 'E2E front poster', fi: 'E2E-etusivun juliste', sv: 'E2E-framsidans affisch' }
  },
  shareImage: { asset: 'share.png', alt: PERM_FRONT_PAGE_SHARE_ALT },
  contestantPoster: { asset: 'contestant-poster.png' },
  adminPoster: { asset: 'admin-poster.png', assetDark: 'admin-poster-dark.png' },
  partnerLogos: PERM_FRONT_PAGE_PARTNERS,
  translationOverrides: PERM_FRONT_PAGE_OVERRIDES,
  publisherName: { en: 'E2E Front Page' }
};

export const permFrontPageTemplate: Template = buildMinimal({
  externalIdPrefix: PERM_FRONT_PAGE_PREFIX,
  candidates: 2,
  opinionQuestions: 2,
  settingsOverlay: {
    frontPage: { showSteps: true, skipIntro: true },
    header: { showShare: true }
  },
  customization: PERM_FRONT_PAGE_CUSTOMIZATION
});

export default permFrontPageTemplate;

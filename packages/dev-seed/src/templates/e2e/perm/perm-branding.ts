/**
 * perm-branding minimal-data template: the branded E2E dataset.
 *
 * Topology: `buildMinimal`'s default shape with 2 candidates and 2 opinion (Likert-5) questions in 1 election, 1 CG with 1 CO, and 2 organisations. The project stays open for voters.
 *
 * The brand covers every branding member the application reads: a non-default theme for the light and the dark scheme ({@link PERM_BRANDING_THEME}), the committed Inter faces of weights 400 and 700 uploaded under the family {@link PERM_BRANDING_FONT_FAMILY}, the publisher logo, the favicon and the voter poster, each with a dark variant, the voter poster's alt text in every supported locale ({@link PERM_BRANDING_POSTER_ALT}), the Contestant App poster and the Admin App poster (with a dark variant), each with an alt text in every supported locale ({@link PERM_BRANDING_CONTESTANT_POSTER_ALT}, {@link PERM_BRANDING_ADMIN_POSTER_ALT}), and the publisher name. `perm-closed-project` carries the same customization, so its entry screens prove the posters a closed project answers publicly. The header sits on `base-200`, so the header background follows the project theme. The assets are named by their files in `src/assets/branding/`; the writer uploads them under `<project>/project/branding/` and writes the customization whole.
 *
 * The E2E spec restores `customization: {}` in its `afterAll`, and the teardown removes the project's branding objects, so no later dataset inherits the brand. `e2e/base` declares `customization: {}` for the same reason.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-branding-'`.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { ThemeInput } from '@openvaa/app-shared';
import type { TemplateCustomization } from '../../../brandingAssets';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-branding-';

/**
 * The family name the brand's uploaded faces are declared under.
 */
export const PERM_BRANDING_FONT_FAMILY = 'E2E Brand Sans';

/**
 * The brand's colour inputs: a plum primary with a warm accent on an off-white base, and its counterpart on a near-black base.
 */
export const PERM_BRANDING_THEME: ThemeInput = {
  light: {
    primary: '#6b2d7a',
    secondary: '#5f5a66',
    accent: '#a3431f',
    neutral: '#2e2633',
    'base-100': '#fbf8f4',
    warning: '#a82525',
    tint: '#efe3f2'
  },
  dark: {
    primary: '#c99ad6',
    secondary: '#a49fab',
    accent: '#e8945f',
    neutral: '#e6dfe9',
    'base-100': '#141016',
    warning: '#ef7d7d',
    tint: '#2a2130'
  }
};

/**
 * The voter poster's alt text, one per supported locale.
 */
export const PERM_BRANDING_POSTER_ALT: Record<string, string> = {
  en: 'E2E Brand poster',
  fi: 'E2E Brand -juliste',
  sv: 'E2E Brand-affisch'
};

/**
 * The Contestant App poster's alt text, one per supported locale.
 */
export const PERM_BRANDING_CONTESTANT_POSTER_ALT: Record<string, string> = {
  en: 'E2E Brand contestant poster',
  fi: 'E2E Brand -ehdokasjuliste',
  sv: 'E2E Brand-kandidataffisch'
};

/**
 * The Admin App poster's alt text, one per supported locale.
 */
export const PERM_BRANDING_ADMIN_POSTER_ALT: Record<string, string> = {
  en: 'E2E Brand admin poster',
  fi: 'E2E Brand -ylläpitojuliste',
  sv: 'E2E Brand-administratörsaffisch'
};

/**
 * The customization the template writes, its assets named by file.
 */
export const PERM_BRANDING_CUSTOMIZATION: TemplateCustomization = {
  theme: PERM_BRANDING_THEME,
  font: {
    source: 'upload',
    family: PERM_BRANDING_FONT_FAMILY,
    style: 'sans',
    faces: [
      { asset: 'brand-400.woff2', weight: 400 },
      { asset: 'brand-700.woff2', weight: 700 }
    ]
  },
  publisherLogo: { asset: 'logo.svg', assetDark: 'logo-dark.svg' },
  favicon: { asset: 'favicon.svg', assetDark: 'favicon-dark.svg' },
  poster: { asset: 'poster.png', assetDark: 'poster-dark.png', alt: PERM_BRANDING_POSTER_ALT },
  contestantPoster: { asset: 'contestant-poster.png', alt: PERM_BRANDING_CONTESTANT_POSTER_ALT },
  adminPoster: { asset: 'admin-poster.png', assetDark: 'admin-poster-dark.png', alt: PERM_BRANDING_ADMIN_POSTER_ALT },
  publisherName: { en: 'E2E Brand' }
};

export const permBrandingTemplate: Template = buildMinimal({
  externalIdPrefix: P,
  candidates: 2,
  opinionQuestions: 2,
  settingsOverlay: { header: { background: 'base-200' } },
  customization: PERM_BRANDING_CUSTOMIZATION
});

export default permBrandingTemplate;

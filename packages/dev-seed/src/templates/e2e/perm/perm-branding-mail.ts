/**
 * perm-branding-mail minimal-data template: the branded dataset whose sign-in and recovery mails the E2E spec reads in the mail catcher.
 *
 * Topology: `buildMinimal`'s default shape with 2 candidates and 2 opinion (Likert-5) questions in 1 election, 1 CG with 1 CO, and 2 organisations. The project stays open for voters.
 *
 * The brand is the `perm-branding` theme ({@link PERM_BRANDING_THEME}), a light publisher logo and an app name per supported locale ({@link PERM_BRANDING_MAIL_APP_NAMES}). The logo is `logo.png`, a raster rendering of `logo.svg`: the account mails show only a raster logo, because several mail clients do not render a linked SVG image, so an SVG logo would only ever show the app name in its place. The app name of the mail's locale is the logo's `alt` and the start of the mail's subject.
 *
 * The E2E spec restores `customization: {}` in its `afterAll`, and the teardown removes the project's branding objects, so no later dataset inherits the brand.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-brand-mail-'`, which no other dataset's prefix begins with: the `perm-branding` teardown's `'e2e-perm-branding-'` would match a `'e2e-perm-branding-mail-'` row.
 */

import { PERM_BRANDING_THEME } from './perm-branding';
import { buildMinimal } from '../../_helpers/buildMinimal';
import type { TemplateCustomization } from '../../../brandingAssets';
import type { LocaleCode } from '../../../locales';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-brand-mail-';

/**
 * The app name in each supported locale, stored as the `dynamic.appName` translation override.
 */
export const PERM_BRANDING_MAIL_APP_NAMES: Record<string, string> = {
  en: 'E2E Brand Mail',
  fi: 'E2E Brändiposti',
  sv: 'E2E Varumärkespost'
} satisfies Record<LocaleCode, string>;

/**
 * The customization the template writes, its logo named by file.
 */
export const PERM_BRANDING_MAIL_CUSTOMIZATION: TemplateCustomization = {
  theme: PERM_BRANDING_THEME,
  publisherLogo: { asset: 'logo.png' },
  translationOverrides: { 'dynamic.appName': PERM_BRANDING_MAIL_APP_NAMES }
};

export const permBrandingMailTemplate: Template = buildMinimal({
  externalIdPrefix: P,
  candidates: 2,
  opinionQuestions: 2,
  customization: PERM_BRANDING_MAIL_CUSTOMIZATION
});

export default permBrandingMailTemplate;

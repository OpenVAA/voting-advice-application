/**
 * What the branding page loads for its groups, and the results its form actions answer, read by the page to show a notice, a refusal or the fields at fault.
 */

import type { ContrastFailure, CustomizationValidationIssue } from '@openvaa/app-shared';
import type { ThemeFieldError } from './themeForm';

/**
 * The stored font, summarised for the page's current-state line and the font form.
 */
export type BrandingFontSummary =
  | { source: 'upload'; family: string; style: 'sans' | 'serif'; faces: number }
  | { source: 'stylesheet'; family: string; style: 'sans' | 'serif'; stylesheetUrl: string };

/**
 * One stored image slot for the page: the public URLs of its light and dark images, and a poster's alt text by locale.
 */
export type BrandingImageSummary = {
  url: string | null;
  urlDark: string | null;
  alt: Record<string, string> | null;
};

/**
 * One content page's hero for its image slot: the image's URLs and alt text when the hero is an image, and the stored hero's type, `undefined` when the page has no hero or it does not validate. An emoji, video or no hero is shown as a note; saving an image replaces it.
 */
export type BrandingPageHeroSummary = BrandingImageSummary & {
  heroType: 'emoji' | 'image' | 'video' | 'none' | undefined;
};

/**
 * One stored partner logo for the page: its id, the public URLs of its light and dark images and of each locale's replacements, its alt text by locale and its link.
 */
export type BrandingPartnerLogoSummary = {
  id: string;
  url: string;
  urlDark: string | null;
  byLocale: Record<string, { url: string; urlDark: string | null }>;
  alt: Record<string, string> | null;
  href: string | null;
};

/**
 * The notice a saved action shows in the page's status line.
 */
export type BrandingNotice =
  | 'coloursSaved'
  | 'fontSaved'
  | 'imageSaved'
  | 'imageRemoved'
  | 'partnerLogoSaved'
  | 'partnerLogoMoved'
  | 'partnerLogoRemoved'
  | 'pageHeroSaved'
  | 'pageHeroRemoved'
  | 'resetColours'
  | 'resetFont'
  | 'resetImages'
  | 'resetPartnerLogos'
  | 'resetPages';

/**
 * A saved action: the notice to show and the row's new version, which the page's forms carry from then on.
 */
export type BrandingActionSuccess = { type: 'saved'; notice: BrandingNotice; version: string };

/**
 * Why an uploaded file or a font source is refused: a type or a size the slot does not accept, an SVG that is unsafe once sanitised, a font file that is not a readable WOFF2, a set of font files without a regular face (or no files with no stored upload font), or a stylesheet URL that is not a safe `https:` URL.
 */
export type BrandingFileRefusal = 'fileType' | 'fileSize' | 'svgUnsafe' | 'fontFile' | 'fontWeights' | 'stylesheetUrl';

/**
 * A refused action.
 *
 * - `forbidden`: no session, or the caller may not edit the project's settings (401 or 403)
 * - `changed`: the row changed since the form was loaded (409)
 * - `error`: the read, an upload or the write failed (500)
 * - `invalid`: the form, or the customization it makes, does not validate; `fields` names colour fields, `issues` the customization's paths (400)
 * - `contrast`: the palette fails contrast; `failures` are the failing pairs, as the page's contrast check lists them (400)
 * - `invalidStored`: the stored row holds an invalid member outside the group being saved, so the save would write it back; `issues` names each (400)
 * - `file`: a file or the font source is refused; `file` names the font slot or the image variant, `slot` the image slot, `entry` the partner logo's id (400)
 */
export type BrandingActionFailure =
  | { type: 'forbidden' }
  | { type: 'changed' }
  | { type: 'error' }
  | { type: 'invalid'; fields?: Record<string, ThemeFieldError>; issues?: Array<CustomizationValidationIssue> }
  | { type: 'contrast'; failures: Array<ContrastFailure> }
  | { type: 'invalidStored'; issues: Array<CustomizationValidationIssue> }
  | { type: 'file'; reason: BrandingFileRefusal; file?: string; slot?: string; entry?: string };

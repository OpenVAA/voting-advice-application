/**
 * What the branding page loads for its groups, and the results its form actions answer, read by the page to show a notice, a refusal or the fields at fault.
 */

import type { CustomizationValidationIssue } from '@openvaa/app-shared';
import type { FontSlot, ImageSlot, PageHeroSlot } from './brandingGroups';
import type { ImageFileName } from './imageFileName';

/**
 * The stored font, summarised for the page's current-state line and the font form.
 */
export type BrandingFontSummary =
  | { source: 'upload'; family: string; style: 'sans' | 'serif'; faces: number }
  | { source: 'stylesheet'; family: string; style: 'sans' | 'serif'; stylesheetUrl: string };

/**
 * One stored image slot for the page: the public URLs of its light and dark images and of each locale's replacements (none for the favicon), and a poster's alt text by locale.
 */
export type BrandingImageSummary = {
  url: string | null;
  urlDark: string | null;
  byLocale: Record<string, { url: string; urlDark: string | null }>;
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
export type BrandingPartnerLogoSummary = BrandingImageSummary & {
  id: string;
  url: string;
  href: string | null;
};

/**
 * What a saved action reports, which the page announces and shows at the form or group it concerns.
 */
export type BrandingNotice =
  | 'colorsSaved'
  | 'fontSaved'
  | 'imageSaved'
  | 'imageRemoved'
  | 'partnerLogoSaved'
  | 'partnerLogoMoved'
  | 'partnerLogoRemoved'
  | 'pageHeroSaved'
  | 'pageHeroRemoved'
  | 'resetColors'
  | 'resetFont'
  | 'resetImages'
  | 'resetPartnerLogos'
  | 'resetPages';

/**
 * A saved action: the notice to show and the row's new version, which the page's forms carry from then on.
 */
export type BrandingActionSuccess = { type: 'saved'; notice: BrandingNotice; version: string };

/**
 * The file a refusal names, by the form it was posted in: a file of the font form, or a file of an image or page hero slot or of a partner logo by its input's name, e.g. `dark` or `locale.fi.light`.
 */
export type RefusedFile =
  | { kind: 'font'; file: FontSlot }
  | { kind: 'image'; slot: ImageSlot | PageHeroSlot; file: ImageFileName }
  | { kind: 'partnerLogo'; file: ImageFileName };

/**
 * A refused action.
 *
 * - `forbidden`: no session, or the caller may not edit the project's settings (401 or 403)
 * - `changed`: the row changed since the form was loaded (409)
 * - `error`: the read, an upload or the write failed (500)
 * - `invalid`: the form, or the customization it makes, does not validate; `issues` names the customization's paths at fault (400)
 * - `contrast`: the palette fails contrast (400)
 * - `invalidStored`: the stored row holds an invalid member outside the group being saved, so the save would write it back (400)
 * - `fontSource`: the font files lack a regular or a bold weight, or none was posted with no stored upload font, or the stylesheet URL is not a safe `https:` URL (400)
 * - `file`: the `target` file has a type or a size its input does not accept, is an SVG that is unsafe once sanitised, or is not a readable WOFF2 (400)
 * - `storageFull`: the project's account has no room for a file of the form (422)
 */
export type BrandingActionFailure =
  | { type: 'forbidden' }
  | { type: 'changed' }
  | { type: 'error' }
  | { type: 'invalid'; issues?: Array<CustomizationValidationIssue> }
  | { type: 'contrast' }
  | { type: 'invalidStored' }
  | { type: 'storageFull' }
  | { type: 'fontSource'; reason: 'fontWeights' | 'stylesheetUrl' }
  | { type: 'file'; reason: 'fileType' | 'fileSize' | 'svgUnsafe' | 'fontFile'; target: RefusedFile };

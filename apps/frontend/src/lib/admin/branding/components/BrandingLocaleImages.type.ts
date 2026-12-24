import type { BrandingImageSummary } from '../brandingAction.type';
import type { ImageFileName, ImageVariant } from '../imageFileName';
import type { BrandingImageFieldProps, BrandingImageRemoval } from './BrandingImageField.type';

export type BrandingLocaleImagesProps = Pick<
  BrandingImageFieldProps,
  'form' | 'accept' | 'maxFilesize' | 'sizeText' | 'blockedReasonId' | 'describedBy'
> & {
  /**
   * The addresses of the stored replacement images, by locale.
   */
  byLocale: BrandingImageSummary['byLocale'];
  /**
   * The text of the disclosure's summary.
   */
  summary: string;
  /**
   * A paragraph shown before the fields. @default undefined
   */
  info?: string;
  /**
   * The label of a language's light image.
   */
  lightLabel: (language: string) => string;
  /**
   * The label of a language's dark image.
   */
  darkLabel: (language: string) => string;
  /**
   * What the id of each image input begins with, before a hyphen and the file's name as `slug` writes it.
   */
  idPrefix: string;
  /**
   * What the test ids begin with: the disclosure's is this with `-locales` appended, an image input's this with `-file-` and the file's name as `slug` writes it.
   */
  testIdPrefix: string;
  /**
   * Whether the image the replacements belong to has no light file yet: every input is then disabled, and says so. @default false
   */
  disabled?: boolean;
  /**
   * The names of the fields in error. An image input among them shows that its image is missing.
   */
  errorFields: ReadonlyArray<string | undefined>;
  /**
   * The removal of a field's stored image, or `undefined` for a field without one.
   */
  removal: (field: BrandingLocaleImage) => BrandingImageRemoval | undefined;
};

/**
 * One image input of a language.
 */
export type BrandingLocaleImage = {
  /**
   * The name its file is posted under.
   */
  name: ImageFileName;
  /**
   * The scheme the image is for.
   */
  variant: ImageVariant;
  /**
   * The input's label.
   */
  label: string;
  /**
   * The address of the stored image, or `null` when none is stored.
   */
  url: string | null;
  /**
   * Whether removing the image removes the language's dark image with it.
   */
  removesDark: boolean;
};

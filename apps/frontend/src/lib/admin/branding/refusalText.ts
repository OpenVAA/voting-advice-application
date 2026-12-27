/**
 * What an admin reads when a Command of the Admin App's branding page is refused, and the Commands that concern a partner logo.
 */

import { isProjectLocale } from '#lib/i18n/index.ts';
import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
import {
  FONT_MAX_SIZE,
  formatSize,
  imageMaxSizeText,
  imageTypesText,
  partnerLogoMaxSizeText,
  partnerLogoTypesText
} from './components/imageSlotInfo';
import { parseLocaleFileName } from './imageFileName';
import type { TranslationKey } from '#types/index.ts';
import type { BrandingActionFailure, RefusedFile } from './brandingAction.type';
import type { BrandingCommand } from './brandingSend';
import type { ImageFileName } from './imageFileName';

type Translate = (key: TranslationKey, params?: Record<string, unknown>) => string;

/**
 * The Commands on the partner logos, each of which saves one entry of the list.
 */
export const PARTNER_COMMANDS: ReadonlyArray<BrandingCommand> = [
  'savePartnerLogo',
  'movePartnerLogo',
  'removePartnerLogo',
  'removePartnerLogoImage'
];

/**
 * The sentence saying why a Command was refused. A file is named by its own name where one was sent, else by its input's label, with what its input accepts.
 * @param options.body - The refusal the Command answered, if it answered one.
 * @param options.status - The HTTP status of the answer.
 * @param options.formData - The form that was sent.
 * @param options.locale - The locale sizes and lists are formatted in.
 * @param options.t - The translation function.
 */
export function refusalText({
  body,
  status,
  formData,
  locale,
  t
}: {
  body: BrandingActionFailure | undefined;
  status: number;
  formData: FormData;
  locale: string;
  t: Translate;
}): string {
  switch (body?.type) {
    case 'forbidden':
      return t('adminApp.branding.refusals.forbidden');
    case 'invalid':
      return t('adminApp.branding.refusals.invalid');
    case 'contrast':
      return t('adminApp.branding.refusals.contrast');
    case 'invalidStored':
      return t('adminApp.branding.refusals.invalidStored');
    case 'storageFull':
      return t('adminApp.common.storageFull');
    case 'fontSource':
      return t(`adminApp.branding.refusals.${body.reason}`);
    case 'file': {
      const { target } = body;
      const file = fileName(target, formData, t);
      switch (body.reason) {
        case 'fileType':
          return t('adminApp.branding.refusals.fileType', { file, types: typesText(target, locale) });
        case 'fileSize':
          return t('adminApp.branding.refusals.fileSize', {
            file,
            size: maxSizeText(target, locale, isSvgFile(target.file, formData))
          });
        case 'svgUnsafe':
          return t('adminApp.branding.refusals.svgUnsafe', { file });
        case 'fontFile':
          return t('adminApp.branding.refusals.fontFile', { file });
      }
    }
  }
  if (status === 401 || status === 403) return t('adminApp.branding.refusals.forbidden');
  if (status === 400) return t('adminApp.branding.refusals.invalid');
  return t('adminApp.branding.refusals.failure');
}

/** The name of a refused file: the chosen file's own, else its input's label. */
function fileName(target: RefusedFile, formData: FormData, t: Translate): string {
  const posted = formData.get(target.file);
  if (posted instanceof File && posted.name) return posted.name;
  switch (target.kind) {
    case 'font':
      return t(`adminApp.branding.font.files.${target.file}`);
    case 'image':
      return imageFileLabel(target.file, IMAGE_FILE_LABELS, t);
    case 'partnerLogo':
      return imageFileLabel(target.file, PARTNER_FILE_LABELS, t);
  }
}

/** The labels of a form's image inputs: the light and dark ones, and a locale's, which take its `language`. */
type FileLabels = Readonly<Record<'light' | 'dark' | 'localeLight' | 'localeDark', TranslationKey>>;

const IMAGE_FILE_LABELS: FileLabels = {
  light: 'adminApp.branding.images.chooseLight',
  dark: 'adminApp.branding.images.chooseDark',
  localeLight: 'adminApp.branding.images.locale.light',
  localeDark: 'adminApp.branding.images.locale.dark'
};

const PARTNER_FILE_LABELS: FileLabels = {
  light: 'adminApp.branding.partnerLogos.light',
  dark: 'adminApp.branding.partnerLogos.dark',
  localeLight: 'adminApp.branding.partnerLogos.localeLight',
  localeDark: 'adminApp.branding.partnerLogos.localeDark'
};

/** The label of an image file input, or the file's name for a locale the project does not offer. */
function imageFileLabel(file: ImageFileName, labels: FileLabels, t: Translate): string {
  if (file === 'light' || file === 'dark') return t(labels[file]);
  const parsed = parseLocaleFileName(file);
  if (!parsed || !isProjectLocale(parsed.code)) return file;
  const language = t(assertTranslationKey(`lang.${parsed.code}`));
  return t(parsed.variant === 'light' ? labels.localeLight : labels.localeDark, { language });
}

/** The file types the refused file's input accepts. */
function typesText(target: RefusedFile, locale: string): string {
  switch (target.kind) {
    case 'font':
      return 'WOFF2';
    case 'image':
      return imageTypesText(target.slot, locale);
    case 'partnerLogo':
      return partnerLogoTypesText(locale);
  }
}

/** The largest file the refused file's input accepts. */
function maxSizeText(target: RefusedFile, locale: string, svg: boolean): string {
  switch (target.kind) {
    case 'font':
      return formatSize(FONT_MAX_SIZE, locale);
    case 'image':
      return imageMaxSizeText(target.slot, locale, svg);
    case 'partnerLogo':
      return partnerLogoMaxSizeText(locale, svg);
  }
}

/** Whether the posted file is an SVG, whose size limit is lower. */
function isSvgFile(file: string, formData: FormData): boolean {
  const posted = formData.get(file);
  return posted instanceof File && (posted.type === 'image/svg+xml' || /\.svg$/i.test(posted.name));
}

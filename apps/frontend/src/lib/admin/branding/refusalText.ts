/**
 * What an admin reads when an action of the Admin App's branding page is refused, and the actions that concern a partner logo.
 */

import { staticSettings } from '@openvaa/app-shared';
import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
import {
  FONT_MAX_SIZE,
  formatSize,
  imageMaxSizeText,
  imageTypesText,
  partnerLogoMaxSizeText,
  partnerLogoTypesText
} from './components/imageSlotInfo';
import type { TranslationKey } from '#types/index.ts';
import type { BrandingActionFailure, RefusedFile } from './brandingAction.type';
import type { FontSlot } from './brandingGroups';

type Translate = (key: TranslationKey, params?: Record<string, unknown>) => string;

/**
 * The partner logo actions, each of which saves one entry of the list.
 */
export const PARTNER_ACTIONS = ['savePartnerLogo', 'movePartnerLogo', 'removePartnerLogo', 'removePartnerLogoImage'];

/**
 * The sentence saying why an action was refused. A file is named by its own name where one was posted, else by its input's label, with what its input accepts.
 * @param options.body - The refusal the action answered, if it answered one.
 * @param options.status - The HTTP status of the answer.
 * @param options.formData - The posted form.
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
      return t(FONT_FILE_LABELS[target.file]);
    case 'image':
      return t(IMAGE_VARIANT_LABELS[target.file]);
    case 'partnerLogo':
      return partnerFileLabel(target.file, t);
  }
}

const FONT_FILE_LABELS: Record<FontSlot, TranslationKey> = {
  regular: 'adminApp.branding.font.files.regular',
  bold: 'adminApp.branding.font.files.bold',
  italic: 'adminApp.branding.font.files.italic',
  boldItalic: 'adminApp.branding.font.files.boldItalic'
};

const IMAGE_VARIANT_LABELS: Record<'light' | 'dark', TranslationKey> = {
  light: 'adminApp.branding.images.chooseLight',
  dark: 'adminApp.branding.images.chooseDark'
};

/** The label of a partner logo's file input: `light`, `dark`, or `locale.<code>.light` or `.dark`. */
function partnerFileLabel(file: string, t: Translate): string {
  if (file === 'light') return t('adminApp.branding.partnerLogos.light');
  if (file === 'dark') return t('adminApp.branding.partnerLogos.dark');
  const match = /^locale\.([^.]+)\.(light|dark)$/.exec(file);
  if (!match || !staticSettings.supportedLocales.some(({ code }) => code === match[1])) return file;
  const language = t(assertTranslationKey(`lang.${match[1]}`));
  return t(
    match[2] === 'light' ? 'adminApp.branding.partnerLogos.localeLight' : 'adminApp.branding.partnerLogos.localeDark',
    { language }
  );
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

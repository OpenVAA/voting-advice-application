/**
 * The page hero actions of the Admin App's branding page, over the same writer and the same save path as the other groups.
 *
 * One request saves or removes the hero image of one content page, `customization.pages.<page>.hero`, and keeps every other page and member. The editor writes only `type: 'image'` heroes; an emoji, video or no hero comes from an import, and saving an image replaces it. The image takes a replacement per locale (`byLocale`), as the image slots but the favicon do.
 *
 * The safety order is the image slots': the row is read and a form loaded on another version is refused before any file is read; every posted file is checked by its bytes and the poster size rule; the whole row is validated with `validateStoredCustomization`; only then are the files uploaded; and once the write lands, the files the previous row referenced and the new one does not are removed.
 */

import { isPlainObject } from '@openvaa/app-shared';
import { isPageHeroSlot, pageOfHeroSlot } from '#lib/admin/branding/brandingGroups.ts';
import { parseLocaleFileName } from '#lib/admin/branding/imageFileName.ts';
import {
  altOf,
  checkedImages,
  commit,
  invalidAt,
  localeImagesOf,
  localizedFileNames,
  readForSave,
  refused,
  stringOf,
  textOf,
  withoutImageVariant
} from './brandingSave';
import type { ContentPage } from '@openvaa/app-shared';
import type { BrandingActionInput, BrandingActionResult, CurrentBranding } from './brandingSave';

/** A stored value as read, unvalidated. */
type RawObject = Record<string, unknown>;

/**
 * Save one page's hero image: a posted light or dark file replaces the stored one, a posted locale file that locale's stored replacement, and the alt text is replaced by the posted one, the empty locales left out. The replacements and alt texts of a locale the project does not offer are kept. The hero needs a light image, posted or stored as an image hero, and a locale's dark image needs a light image for that locale. A new light file drops the stored size and focal point, which described the old file.
 * @param input - The writer, the project and the form: `slot`, the files `light` and `dark`, and the files `locale.<code>.light` and `locale.<code>.dark` and the text `alt.<code>` for each locale the project offers.
 * @returns `pageHeroSaved`, or `file` naming a refused file and the slot, `invalid`, or a refusal of the save.
 */
export async function savePageHero({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  if (!isPageHeroSlot(slot)) return refused(400, { type: 'invalid' });
  const page = pageOfHeroSlot(slot);
  const checked = await checkedImages({
    form,
    projectId,
    slot,
    names: localizedFileNames(),
    targetOf: (file) => ({ kind: 'image', slot, file })
  });
  if (!checked.ok) return checked;
  const { objects } = checked;

  const stored = storedHeroImage(current, page);
  const path = objects.light?.path ?? stringOf(stored?.path);
  if (!path) return invalidAt(`pages.${page}.hero.image.path`, 'Expected a light image');
  const pathDark = objects.dark?.path ?? stringOf(stored?.pathDark);
  const locales = localeImagesOf({ objects, stored: stored?.byLocale, path: `pages.${page}.hero.image.byLocale` });
  if (!locales.ok) return locales;
  const { byLocale } = locales;
  const kept: RawObject = {};
  if (stored) {
    const {
      path: _path,
      pathDark: _pathDark,
      alt: _alt,
      byLocale: _byLocale,
      width,
      height,
      focalPoint,
      ...rest
    } = stored;
    Object.assign(kept, rest, objects.light ? {} : definedOf({ width, height, focalPoint }));
  }
  const alt = altOf(form, stored?.alt);
  const image = {
    ...kept,
    path,
    ...(pathDark ? { pathDark } : {}),
    ...(byLocale ? { byLocale } : {}),
    ...(alt ? { alt } : {})
  };

  return commit({
    writer,
    projectId,
    current,
    next: withPageHero(current, page, { type: 'image', image }),
    group: 'pages',
    notice: 'pageHeroSaved',
    objects: Object.values(objects).filter((object) => object !== undefined)
  });
}

/**
 * Remove an image of one page's hero: the light image removes the page's hero, its dark image and per-locale replacements with it, and the page and `pages` members when they are left empty; the dark image removes the variant alone; a locale's replacement goes with its dark image, or that dark image alone. Only an image hero is removed here. Once the write lands, the removed files are deleted.
 * @param input - The writer, the project and the form: `slot` and `variant`, `light`, `dark`, `locale.<code>.light` or `locale.<code>.dark`.
 * @returns `pageHeroRemoved`, or `imageRemoved` for a locale's image, or `invalid` for an unknown slot or variant, a hero that is not an image or a dark image or replacement not stored, or a refusal of the save.
 */
export async function removePageHero({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  const variant = textOf(form, 'variant');
  if (!isPageHeroSlot(slot)) return refused(400, { type: 'invalid' });
  const page = pageOfHeroSlot(slot);
  const stored = storedHeroImage(current, page);
  if (!stored) return refused(400, { type: 'invalid' });

  let next: Readonly<RawObject>;
  if (variant === 'light') next = withPageHero(current, page, undefined);
  else {
    const image = withoutImageVariant(stored, variant);
    if (!image) return refused(400, { type: 'invalid' });
    next = withPageHero(current, page, { type: 'image', image });
  }
  const notice = parseLocaleFileName(variant) ? 'imageRemoved' : 'pageHeroRemoved';
  return commit({ writer, projectId, current, next, group: 'pages', notice });
}

/** The stored page's image as read, when its hero is an image hero whose image is an object. */
function storedHeroImage(current: CurrentBranding, page: ContentPage): RawObject | undefined {
  const hero = storedPage(current, page)?.hero;
  if (!isPlainObject(hero) || hero.type !== 'image' || !isPlainObject(hero.image)) return undefined;
  return { ...hero.image };
}

/** The stored page as read, when it is an object. */
function storedPage(current: CurrentBranding, page: ContentPage): RawObject | undefined {
  const pages = current.customization.pages;
  if (!isPlainObject(pages)) return undefined;
  const stored = pages[page];
  return isPlainObject(stored) ? stored : undefined;
}

/**
 * The row with one page's hero replaced, or removed when `hero` is undefined. A page left empty is removed, and the `pages` member when no page is left.
 */
function withPageHero(current: CurrentBranding, page: ContentPage, hero: RawObject | undefined): Readonly<RawObject> {
  const { pages: storedPages, ...rest } = current.customization;
  const pages: RawObject = isPlainObject(storedPages) ? { ...storedPages } : {};
  const { hero: _hero, ...pageRest } = storedPage(current, page) ?? {};
  const nextPage: RawObject = hero ? { ...pageRest, hero } : pageRest;
  if (Object.keys(nextPage).length > 0) pages[page] = nextPage;
  else delete pages[page];
  return Object.keys(pages).length > 0 ? { ...rest, pages } : rest;
}

/** The entries whose value is defined. */
function definedOf(values: RawObject): RawObject {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

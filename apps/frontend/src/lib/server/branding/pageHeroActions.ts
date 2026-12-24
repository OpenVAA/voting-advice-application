/**
 * The page hero actions of the Admin App's branding page, over the same writer and the same save path as the other groups.
 *
 * One request saves or removes the hero image of one content page, `customization.pages.<page>.hero`, and keeps every other page and member. The editor writes only `type: 'image'` heroes; an emoji, video or no hero comes from an import, and saving an image replaces it. A stored image's per-locale replacements (`byLocale`) are kept by a save.
 *
 * The safety order is the image slots': the row is read and a form loaded on another version is refused before any file is read; every posted file is checked by its bytes and the poster size rule; the whole row is validated with `validateStoredCustomization`; only then are the files uploaded; and once the write lands, the files the previous row referenced and the new one does not are removed.
 */

import { isPlainObject } from '@openvaa/app-shared';
import { isPageHeroSlot, pageOfHeroSlot } from '#lib/admin/branding/brandingGroups.ts';
import { altOf, commit, readForSave, refused, textOf, uploadAndCommit, uploadedFileOf } from './brandingActions';
import { brandingObjectPath, checkImageUpload } from './brandingUpload';
import type { ContentPage } from '@openvaa/app-shared';
import type { BrandingActionInput, BrandingActionResult, CurrentBranding, PendingObject } from './brandingActions';

/** The variants of a page hero image, each a file input of its form. */
const HERO_VARIANTS = ['light', 'dark'] as const;

/** A variant of a page hero image. */
type HeroVariant = (typeof HERO_VARIANTS)[number];

/** A stored value as read, unvalidated. */
type RawObject = Record<string, unknown>;

/**
 * Save one page's hero image: a posted light or dark file replaces the stored one, and the alt text is replaced by the posted one, the empty locales left out. The hero needs a light image, posted or stored as an image hero. A new light file drops the stored size and focal point, which described the old file.
 * @param input - The writer, the project and the form: `slot`, the files `light` and `dark`, and `alt.<locale>` for each supported locale.
 * @returns `pageHeroSaved`, or `file` naming a refused file and the slot, `invalid`, or a refusal of the save.
 */
export async function savePageHero({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  if (!isPageHeroSlot(slot)) return refused(400, { type: 'invalid' });
  const page = pageOfHeroSlot(slot);
  const objects: Partial<Record<HeroVariant, PendingObject>> = {};
  for (const variant of HERO_VARIANTS) {
    const file = await uploadedFileOf(form, variant);
    if (!file) continue;
    const checked = checkImageUpload(slot, file);
    if (checked.type === 'refused') return refused(400, { type: 'file', reason: checked.reason, file: variant, slot });
    objects[variant] = {
      path: brandingObjectPath(projectId, checked.ext),
      bytes: checked.bytes,
      contentType: checked.contentType
    };
  }

  const stored = storedHeroImage(current, page);
  const path = objects.light?.path ?? stringOf(stored?.path);
  if (!path)
    return refused(400, {
      type: 'invalid',
      issues: [{ path: `pages.${page}.hero.image.path`, message: 'Expected a light image' }]
    });
  const pathDark = objects.dark?.path ?? stringOf(stored?.pathDark);
  const kept: RawObject = {};
  if (stored) {
    const { path: _path, pathDark: _pathDark, alt: _alt, width, height, focalPoint, ...rest } = stored;
    Object.assign(kept, rest, objects.light ? {} : definedOf({ width, height, focalPoint }));
  }
  const alt = altOf(form);
  const image = { ...kept, path, ...(pathDark ? { pathDark } : {}), ...(alt ? { alt } : {}) };

  return uploadAndCommit({
    writer,
    projectId,
    current,
    next: withPageHero(current, page, { type: 'image', image }),
    group: 'pages',
    notice: 'pageHeroSaved',
    objects: Object.values(objects)
  });
}

/**
 * Remove an image of one page's hero: the light image removes the page's hero, its dark image and per-locale replacements with it, and the page and `pages` members when they are left empty; the dark image removes the variant alone. Only an image hero is removed here. Once the write lands, the removed files are deleted.
 * @param input - The writer, the project and the form: `slot` and `variant`, `light` or `dark`.
 * @returns `pageHeroRemoved`, or `invalid` for an unknown slot or variant, a hero that is not an image or a dark image not stored, or a refusal of the save.
 */
export async function removePageHero({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  const variant = textOf(form, 'variant');
  if (!isPageHeroSlot(slot) || !(HERO_VARIANTS as ReadonlyArray<string>).includes(variant))
    return refused(400, { type: 'invalid' });
  const page = pageOfHeroSlot(slot);
  const stored = storedHeroImage(current, page);
  if (!stored) return refused(400, { type: 'invalid' });

  let next: Readonly<RawObject>;
  if (variant === 'light') next = withPageHero(current, page, undefined);
  else {
    if (stored.pathDark === undefined) return refused(400, { type: 'invalid' });
    const { pathDark: _pathDark, ...rest } = stored;
    next = withPageHero(current, page, { type: 'image', image: rest });
  }
  return commit({ writer, projectId, current, next, group: 'pages', notice: 'pageHeroRemoved' });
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

/** A value that is a non-empty string, or undefined. */
function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

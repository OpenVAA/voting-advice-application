/**
 * The save path every save of the Admin App's branding page shares, over a writer the caller passes.
 *
 * A save reads the stored row afresh, refuses a form loaded on another version, merges its one group into the row, validates the whole result with `validateStoredCustomization` and writes it on the version it was loaded with. Members outside the group are kept as they are, and an invalid one refuses the save, because the write would store it again. A file is uploaded only once every check that can refuse it has passed; when the write then does not land the new files are removed, and when it does the files the previous row referenced and the new one does not are removed.
 */

import {
  CustomizationValidationError,
  isPlainObject,
  log,
  StoredLocaleImageSchema,
  StoredLocalizedImageSchema,
  StoredPosterSchema,
  validateStoredCustomization
} from '@openvaa/app-shared';
import { isLocalizedSlot, isPosterSlot, issuesOutsideGroup } from '#lib/admin/branding/brandingGroups.ts';
import { IMAGE_VARIANTS, localeFileName, parseLocaleFileName } from '#lib/admin/branding/imageFileName.ts';
import { getProjectLocales, isProjectLocale } from '#lib/i18n/index.ts';
import { versionOf } from '#lib/server/admin/formFields.ts';
import { brandingObjectPath, checkImageUpload, referencedBrandingPaths } from './brandingUpload';
import type {
  CustomizationValidationIssue,
  StoredCustomization,
  StoredLocaleImage,
  StoredPoster
} from '@openvaa/app-shared';
import type {
  BrandingActionFailure,
  BrandingActionSuccess,
  BrandingNotice,
  RefusedFile
} from '#lib/admin/branding/brandingAction.type.ts';
import type { BrandingGroup, ImageSlot } from '#lib/admin/branding/brandingGroups.ts';
import type { ImageFileName } from '#lib/admin/branding/imageFileName.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';
import type { UploadedFile } from './brandingUpload';

/** The prefix of every record the branding page's server code logs. */
export const LOG_PREFIX = '[Admin App branding]';

/**
 * The admin writer methods the branding page uses.
 */
export type CustomizationWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'getStoredCustomization'
  | 'saveCustomization'
  | 'uploadBrandingObject'
  | 'removeBrandingObjects'
  | 'callerMayOnProject'
>;

/**
 * What an action is given: the request's writer, the project it is scoped to and the posted form.
 */
export type BrandingActionInput = {
  writer: CustomizationWriter;
  projectId: string;
  form: FormData;
};

/**
 * What an action answers: the success the page receives, or a refusal with the status the route fails with.
 */
export type BrandingActionResult =
  | { ok: true; data: BrandingActionSuccess }
  | { ok: false; status: 400 | 403 | 409 | 422 | 500; data: BrandingActionFailure };

/** A file to upload: its fresh path, its bytes and the content type it is served with. */
export type PendingObject = { path: string; bytes: Uint8Array; contentType: string };

/**
 * The stored row as a save reads it, with the version the form posted.
 */
export type CurrentBranding = {
  ok: true;
  customization: Readonly<Record<string, unknown>>;
  version: string | null;
};

/**
 * Read the row for a save, and refuse the save when the row's version is not the one the form was loaded with.
 * @returns The row, or `changed` (409) or `error` (500).
 */
export async function readForSave(
  writer: CustomizationWriter,
  form: FormData
): Promise<CurrentBranding | Extract<BrandingActionResult, { ok: false }>> {
  const expected = versionOf(form);
  const current = await readBranding(writer);
  if (current.type !== 'success') return internalError('getStoredCustomization');
  if (current.version !== expected) return refused(409, { type: 'changed' });
  return { ok: true, customization: current.customization, version: current.version };
}

/**
 * Validate the next row with the paths its new files will take, upload the files, and write the row on the version it was read with.
 *
 * Nothing is uploaded when the row is refused. When an upload fails or the write does not land, the files uploaded for this save are removed. A write that lands removes the files the previous row referenced and the next one does not.
 * @param options.current - The row as read.
 * @param options.next - The row to write.
 * @param options.group - The group being saved, which decides whether an invalid member is the form's or the row's.
 * @param options.notice - The notice a landed write answers.
 * @param options.objects - The files to upload for this save.
 */
export async function commit({
  writer,
  projectId,
  current,
  next,
  group,
  notice,
  objects = []
}: {
  writer: CustomizationWriter;
  projectId: string;
  current: CurrentBranding;
  next: Readonly<Record<string, unknown>>;
  group: BrandingGroup;
  notice: BrandingNotice;
  objects?: ReadonlyArray<PendingObject>;
}): Promise<BrandingActionResult> {
  const checked = checkCustomization(next, group);
  if (!checked.ok) return checked;
  const uploads: Array<string> = [];
  for (const object of objects) {
    const upload = await writer.uploadBrandingObject(object).catch(() => ({ type: 'failure' as const }));
    if (upload.type !== 'success') {
      await removeObjects(writer, uploads);
      return upload.type === 'storage-full'
        ? refused(422, { type: 'storageFull' })
        : internalError('uploadBrandingObject');
    }
    uploads.push(object.path);
  }
  const outcome = await writer.saveCustomization(checked.customization, current.version).catch(() => ({
    type: 'failure' as const
  }));
  if (outcome.type !== 'saved') await removeObjects(writer, uploads);
  switch (outcome.type) {
    case 'saved': {
      const kept = referencedBrandingPaths(checked.customization, projectId);
      const replaced = [...referencedBrandingPaths(current.customization, projectId)].filter((path) => !kept.has(path));
      await removeObjects(writer, replaced);
      return { ok: true, data: { type: 'saved', notice, version: outcome.version } };
    }
    case 'changed':
      return refused(409, { type: 'changed' });
    case 'forbidden':
      return refused(403, { type: 'forbidden' });
    case 'failure':
      return internalError('saveCustomization');
  }
}

/**
 * Validate a whole row as a save of `group` would write it.
 * @returns The validated row, or `invalidStored` for issues outside the group, `fontSource` for a refused stylesheet URL or for font files that lack a weight, or `invalid` naming the rest.
 */
function checkCustomization(
  next: Readonly<Record<string, unknown>>,
  group: BrandingGroup
): { ok: true; customization: StoredCustomization } | Extract<BrandingActionResult, { ok: false }> {
  const issues = issuesOf(next);
  if (issues.length === 0) return { ok: true, customization: validateStoredCustomization(next) };
  if (issuesOutsideGroup(issues, group).length > 0) return refused(400, { type: 'invalidStored' });
  if (issues.some(({ path }) => path === 'font.stylesheetUrl'))
    return refused(400, { type: 'fontSource', reason: 'stylesheetUrl' });
  if (issues.some(({ path }) => path === 'font.faces'))
    return refused(400, { type: 'fontSource', reason: 'fontWeights' });
  return refused(400, { type: 'invalid', issues });
}

/**
 * The issues `validateStoredCustomization` names for a row, none when it validates.
 * @param customization - The row's customization, unvalidated.
 */
export function issuesOf(customization: unknown): Array<CustomizationValidationIssue> {
  try {
    validateStoredCustomization(customization);
    return [];
  } catch (error) {
    if (error instanceof CustomizationValidationError) return [...error.issues];
    throw error;
  }
}

/**
 * Read the row, a throw answered as a failure.
 * @param writer - The request's writer.
 */
export async function readBranding(
  writer: CustomizationWriter
): ReturnType<CustomizationWriter['getStoredCustomization']> {
  return writer.getStoredCustomization().catch(() => ({ type: 'failure' as const }));
}

/** Remove branding files, best effort; the writer logs a failure. */
async function removeObjects(writer: CustomizationWriter, paths: ReadonlyArray<string>): Promise<void> {
  if (paths.length === 0) return;
  await writer.removeBrandingObjects(paths).catch(() => undefined);
}

/**
 * Read and check the posted image files of a form, before any is uploaded. An absent or empty file is skipped.
 * @param options.form - The posted form.
 * @param options.projectId - The project the files are stored under.
 * @param options.slot - The slot whose rule every file is checked by.
 * @param options.names - The names of the file inputs.
 * @param options.targetOf - The file as a refusal names it, by its input's name.
 * @returns The files to upload by input name, each with a fresh path, or `file` (400) naming the first refused one.
 */
export async function checkedImages<TName extends string>({
  form,
  projectId,
  slot,
  names,
  targetOf
}: {
  form: FormData;
  projectId: string;
  slot: Parameters<typeof checkImageUpload>[0];
  names: ReadonlyArray<TName>;
  targetOf: (name: TName) => RefusedFile;
}): Promise<
  { ok: true; objects: Partial<Record<TName, PendingObject>> } | Extract<BrandingActionResult, { ok: false }>
> {
  const objects: Partial<Record<TName, PendingObject>> = {};
  for (const name of names) {
    const file = await uploadedFileOf(form, name);
    if (!file) continue;
    const checked = checkImageUpload(slot, file);
    if (checked.type === 'refused')
      return refused(400, { type: 'file', reason: checked.reason, target: targetOf(name) });
    objects[name] = {
      path: brandingObjectPath(projectId, checked.ext),
      bytes: checked.bytes,
      contentType: checked.contentType
    };
  }
  return { ok: true, objects };
}

/**
 * A stored image slot parsed with the slot's schema.
 * @param slot - The image slot.
 * @param stored - The slot's stored member as read, unvalidated.
 * @returns The image, or undefined when absent or out of shape. Only a poster has an `alt`, and a favicon has no `byLocale`.
 */
export function storedImageOf(slot: ImageSlot, stored: unknown): StoredPoster | undefined {
  const schema = isPosterSlot(slot)
    ? StoredPosterSchema
    : isLocalizedSlot(slot)
      ? StoredLocalizedImageSchema
      : StoredLocaleImageSchema;
  const parsed = schema.safeParse(stored);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The file inputs of a form that takes a replacement image per locale: the light and dark images, and both for each locale the project offers.
 * @returns The names, `light`, `dark`, `locale.<code>.light` and `locale.<code>.dark`.
 */
export function localizedFileNames(): Array<ImageFileName> {
  return [
    ...IMAGE_VARIANTS,
    ...getProjectLocales().flatMap((code) => IMAGE_VARIANTS.map((variant) => localeFileName(code, variant)))
  ];
}

/**
 * The image to store for a save: a posted light or dark file replaces the stored one, and a posted locale file that locale's stored replacement. A new light file drops the stored size and focal point, which described the old file.
 * @param options.objects - The checked files by input name, as {@link localizedFileNames} names them.
 * @param options.stored - The stored image as read, unvalidated, or undefined for none. Only the members of an image are taken from it, never its `alt`.
 * @param options.path - The image's path in the customization, by which a refusal names a missing light image.
 * @param options.alt - The alt text to store.
 * @returns The image, its absent members left out, or `invalid` (400) for an image, or a locale's dark image, without a light one, posted or stored.
 */
export function nextImageOf({
  objects,
  stored,
  path,
  alt
}: {
  objects: Readonly<Partial<Record<ImageFileName, PendingObject>>>;
  stored: Readonly<Record<string, unknown>> | undefined;
  path: string;
  alt: Record<string, string> | undefined;
}): { ok: true; image: Record<string, unknown> } | Extract<BrandingActionResult, { ok: false }> {
  const light = objects.light?.path ?? stringOf(stored?.path);
  if (!light) return invalidAt(`${path}.path`, 'Expected a light image');
  const locales = localeImagesOf({ objects, stored: stored?.byLocale, path: `${path}.byLocale` });
  if (!locales.ok) return locales;
  const described = objects.light ? undefined : stored;
  return {
    ok: true,
    image: definedOf({
      path: light,
      pathDark: objects.dark?.path ?? stringOf(stored?.pathDark),
      width: described?.width,
      height: described?.height,
      focalPoint: described?.focalPoint,
      byLocale: locales.byLocale,
      alt
    })
  };
}

/** The entries whose value is defined. */
function definedOf(values: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

/**
 * The per-locale replacement images to store: a posted file replaces the stored one of its locale and variant, and the images of a locale the project does not offer, which the form does not show, are kept. A new light file drops that image's stored size and focal point, which described the old file.
 * @param options.objects - The checked files by input name, as {@link localizedFileNames} names them.
 * @param options.stored - The stored `byLocale` as read, unvalidated.
 * @param options.path - The path of `byLocale` in the customization, by which a refusal names a missing light image.
 * @returns The images by locale, undefined when none is left, or `invalid` (400) for a dark image of a locale without a light one, posted or stored.
 */
function localeImagesOf({
  objects,
  stored,
  path
}: {
  objects: Readonly<Partial<Record<ImageFileName, PendingObject>>>;
  stored: unknown;
  path: string;
}):
  { ok: true; byLocale: Record<string, StoredLocaleImage> | undefined } | Extract<BrandingActionResult, { ok: false }> {
  const byLocale = storedLocaleImages(stored);
  for (const code of getProjectLocales()) {
    const light = objects[localeFileName(code, 'light')];
    const dark = objects[localeFileName(code, 'dark')];
    if (!light && !dark) continue;
    const storedImage = byLocale[code];
    const localePath = light?.path ?? storedImage?.path;
    if (!localePath) return invalidAt(`${path}.${code}.path`, 'Expected a light image');
    const localeDark = dark?.path ?? storedImage?.pathDark;
    byLocale[code] = {
      ...(light ? {} : storedImage),
      path: localePath,
      ...(localeDark ? { pathDark: localeDark } : {})
    };
  }
  return { ok: true, byLocale: Object.keys(byLocale).length > 0 ? byLocale : undefined };
}

/**
 * A stored image without one of its variants other than its own light file: its dark image, a locale's replacement with its dark image, or a locale's dark image alone. `byLocale` goes with its last locale.
 * @param image - The stored image as read, unvalidated.
 * @param variant - The variant to remove, `dark`, `locale.<code>.light` or `locale.<code>.dark`.
 * @returns The image, or undefined for any other variant, a locale the project does not offer or an image that is not stored.
 */
export function withoutImageVariant(
  image: Readonly<Record<string, unknown>>,
  variant: string
): Record<string, unknown> | undefined {
  if (variant === 'dark') {
    const { pathDark, ...rest } = image;
    return pathDark === undefined ? undefined : rest;
  }
  const file = parseLocaleFileName(variant);
  if (!file || !isProjectLocale(file.code)) return undefined;
  const { byLocale: storedImages, ...rest } = image;
  const byLocale = isPlainObject(storedImages) ? { ...storedImages } : {};
  const replacement = byLocale[file.code];
  if (!isPlainObject(replacement)) return undefined;
  if (file.variant === 'dark') {
    const light = withoutImageVariant(replacement, 'dark');
    if (!light) return undefined;
    byLocale[file.code] = light;
  } else delete byLocale[file.code];
  return Object.keys(byLocale).length > 0 ? { ...rest, byLocale } : rest;
}

/** The stored replacement images that hold a string light path, each copied whole; the save validates the row they go into. */
function storedLocaleImages(stored: unknown): Record<string, StoredLocaleImage> {
  if (!isPlainObject(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored)
      .filter(([, image]) => isPlainObject(image) && typeof image.path === 'string')
      .map(([code, image]) => [code, { ...(image as StoredLocaleImage) }])
  );
}

/**
 * The alt text to store: the posted text of each locale the project offers, read from the `alt.<locale>` fields, and the stored text of every other locale, which the form does not show.
 * @param form - The posted form.
 * @param stored - The stored alt text as read, unvalidated.
 * @returns The texts, the empty ones left out, or undefined when none is left.
 */
export function altOf(form: FormData, stored: unknown): Record<string, string> | undefined {
  const alt: Record<string, string> = {};
  if (isPlainObject(stored))
    for (const [code, text] of Object.entries(stored))
      if (!isProjectLocale(code) && typeof text === 'string') alt[code] = text;
  for (const code of getProjectLocales()) {
    const text = textOf(form, `alt.${code}`);
    if (text !== '') alt[code] = text;
  }
  return Object.keys(alt).length > 0 ? alt : undefined;
}

/**
 * A posted file that is not empty, with its bytes.
 * @param form - The posted form.
 * @param name - The file input's name.
 * @returns The file, or undefined when absent, empty or not a file.
 */
export async function uploadedFileOf(form: FormData, name: string): Promise<UploadedFile | undefined> {
  const value = form.get(name);
  if (!(value instanceof File) || value.size === 0) return undefined;
  return { name: value.name, bytes: new Uint8Array(await value.arrayBuffer()) };
}

/**
 * A posted text field, trimmed.
 * @param form - The posted form.
 * @param name - The field's name.
 * @returns The text, or `''` when absent or a file.
 */
export function textOf(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * A stored value that is a non-empty string.
 * @param value - The value as read.
 * @returns The string, or undefined.
 */
function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * A refusal with the status the route fails with.
 * @param status - The HTTP status.
 * @param data - The failure the page receives.
 */
export function refused(
  status: 400 | 403 | 409 | 422 | 500,
  data: BrandingActionFailure
): Extract<BrandingActionResult, { ok: false }> {
  return { ok: false, status, data };
}

/**
 * An `invalid` refusal with one issue.
 * @param path - The customization's path at fault.
 * @param message - What was expected there.
 */
function invalidAt(path: string, message: string): Extract<BrandingActionResult, { ok: false }> {
  return refused(400, { type: 'invalid', issues: [{ path, message }] });
}

function internalError(call: string): Extract<BrandingActionResult, { ok: false }> {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return refused(500, { type: 'error' });
}

/**
 * The logic of the Admin App's branding page: its load and its form actions, over a writer the caller passes, so the route stays a thin gate and the logic is tested with a fake.
 *
 * Every save reads the stored row afresh, refuses a form loaded on another version, merges its one group into the row, validates the whole result with `validateStoredCustomization` and writes it on the version it was loaded with. Members outside the group are kept as they are, and an invalid one refuses the save, because the write would store it again. A file is uploaded only once every check that can refuse it has passed; when the write then does not land the new files are removed, and when it does the files the previous row referenced and the new one does not are removed.
 */

import {
  CustomizationValidationError,
  evaluateTheme,
  isPlainObject,
  log,
  staticSettings,
  StoredFontSchema,
  StoredImageSchema,
  StoredPageHeroSchema,
  StoredPartnerLogosSchema,
  StoredPosterSchema,
  ThemeInputSchema,
  validateStoredCustomization
} from '@openvaa/app-shared';
import {
  BRANDING_GROUPS,
  IMAGE_SLOTS,
  issuesOutsideGroup,
  PAGE_HERO_SLOTS,
  pageOfHeroSlot
} from '#lib/admin/branding/brandingGroups.ts';
import { themeFormValues, themeInputFromFields } from '#lib/admin/branding/themeForm.ts';
import { toPublicAssetUrl } from '#lib/api/adminWriter.ts';
import {
  BRANDING_CONTENT_TYPES,
  brandingObjectPath,
  checkImageUpload,
  describeFontUpload,
  FONT_SLOTS,
  referencedBrandingPaths
} from './brandingUpload';
import type { CustomizationValidationIssue, StoredCustomization, StoredImage, StoredPoster } from '@openvaa/app-shared';
import type {
  BrandingActionFailure,
  BrandingActionSuccess,
  BrandingFontSummary,
  BrandingImageSummary,
  BrandingNotice,
  BrandingPageHeroSummary,
  BrandingPartnerLogoSummary
} from '#lib/admin/branding/brandingAction.type.ts';
import type { BrandingGroup, ImageSlot, PageHeroSlot } from '#lib/admin/branding/brandingGroups.ts';
import type { ThemeFormValues } from '#lib/admin/branding/themeForm.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';
import type { FontSlot, UploadedFile } from './brandingUpload';

/** The prefix of every record this module logs. */
const LOG_PREFIX = '[Admin App branding]';

export type { BrandingFontSummary, BrandingImageSummary, BrandingPageHeroSummary, BrandingPartnerLogoSummary };

/**
 * The admin writer methods the branding page uses.
 */
export type BrandingWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'getBranding' | 'saveBranding' | 'uploadBrandingObject' | 'removeBrandingObjects' | 'callerMayOnProject'
>;

/**
 * What an action is given: the request's writer, the project it is scoped to and the posted form.
 */
export type BrandingActionInput = {
  writer: BrandingWriter;
  projectId: string;
  form: FormData;
};

/**
 * What an action answers: the success the page receives, or a refusal with the status the route fails with.
 */
export type BrandingActionResult =
  { ok: true; data: BrandingActionSuccess } | { ok: false; status: 400 | 403 | 409 | 500; data: BrandingActionFailure };

/**
 * The branding page's data.
 *
 * - `mayEdit` false: the caller may not edit the project's settings, and nothing was read
 * - `loadFailed`: the row could not be read
 * - otherwise the row's version, the colour form's values, the font, images, partner logos and page heroes as stored, whether each group holds anything, and every issue of the stored row; a member that does not validate is shown as absent
 */
export type BrandingPageData =
  | { mayEdit: false; loadFailed: false }
  | { mayEdit: true; loadFailed: true }
  | {
      mayEdit: true;
      loadFailed: false;
      version: string | null;
      colours: ThemeFormValues;
      font: BrandingFontSummary | null;
      images: Record<ImageSlot, BrandingImageSummary>;
      partnerLogos: Array<BrandingPartnerLogoSummary>;
      pageHeroes: Record<PageHeroSlot, BrandingPageHeroSummary>;
      customized: Record<BrandingGroup, boolean>;
      invalidMembers: Array<CustomizationValidationIssue>;
    };

/** The notice each group's reset shows. */
const RESET_NOTICES: Readonly<Record<BrandingGroup, BrandingNotice>> = {
  colours: 'resetColours',
  font: 'resetFont',
  images: 'resetImages',
  partnerLogos: 'resetPartnerLogos',
  pages: 'resetPages'
};

/** The poster-shaped slots, whose alt text is stored by locale. */
const POSTER_SLOTS: ReadonlySet<ImageSlot> = new Set(['poster', 'contestantPoster', 'adminPoster', 'shareImage']);

/**
 * Load the branding page: ask whether the caller may edit the project's settings, and only then read the row.
 * @param options.writer - The request's writer.
 * @param options.supabaseUrl - The Supabase API URL the image URLs are built on.
 * @returns The page's data.
 */
export async function loadBranding({
  writer,
  supabaseUrl
}: {
  writer: BrandingWriter;
  supabaseUrl: string;
}): Promise<BrandingPageData> {
  if (!(await writer.callerMayOnProject('project.edit_app_settings').catch(() => false)))
    return { mayEdit: false, loadFailed: false };
  const current = await readBranding(writer);
  if (current.type !== 'ok') return { mayEdit: true, loadFailed: true };
  const { customization, version } = current;

  const theme = ThemeInputSchema.safeParse(customization.theme);
  const images = Object.fromEntries(
    IMAGE_SLOTS.map((slot) => [slot, imageSummary(slot, customization[slot], supabaseUrl)])
  ) as Record<ImageSlot, BrandingImageSummary>;
  const customized = Object.fromEntries(
    (Object.keys(BRANDING_GROUPS) as Array<BrandingGroup>).map((group) => [
      group,
      BRANDING_GROUPS[group].some((member) => customization[member] !== undefined && customization[member] !== null)
    ])
  ) as Record<BrandingGroup, boolean>;

  return {
    mayEdit: true,
    loadFailed: false,
    version,
    colours: themeFormValues(theme.success ? theme.data : undefined),
    font: fontSummary(customization.font),
    images,
    partnerLogos: partnerLogoSummaries(customization.partnerLogos, supabaseUrl),
    pageHeroes: pageHeroSummaries(customization.pages, supabaseUrl),
    customized,
    invalidMembers: issuesOf(customization)
  };
}

/**
 * Save the colours: the posted theme replaces the stored `theme`. The dark scheme is stored only when it is set in the form, not derived.
 * @param input - The writer, the project and the form.
 * @returns `coloursSaved`, or `invalid` naming the colour fields at fault, `contrast` with the failing pairs, or a refusal of the save.
 */
export async function saveColours({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const parsed = themeInputFromFields(stringFields(form));
  if (parsed.type === 'invalid') return refused(400, { type: 'invalid', fields: parsed.fields });
  const { failures } = evaluateTheme(parsed.input);
  if (failures.length > 0) return refused(400, { type: 'contrast', failures: [...failures] });

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, theme: parsed.input },
    group: 'colours',
    notice: 'coloursSaved'
  });
}

/**
 * Reset a group to the default: its members are removed from the row, and once the write lands, the files they referenced.
 * @param input - The writer, the project and the form, whose `group` names the group.
 * @returns The group's reset notice, or a refusal.
 */
export async function reset({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const group = form.get('group');
  if (!isBrandingGroup(group)) return refused(400, { type: 'invalid' });
  const members: ReadonlyArray<string> = BRANDING_GROUPS[group];
  const next = Object.fromEntries(
    Object.entries(current.customization).filter(([member]) => !members.includes(member))
  );
  return commit({ writer, projectId, current, next, group, notice: RESET_NOTICES[group] });
}

/**
 * Save the font: the posted font replaces the stored `font`.
 *
 * A stylesheet font is stored with its URL. An upload stores the posted woff2 files as faces with the regular face's metrics; with no file posted, the stored upload font keeps its faces and takes the posted name and style. The files are described, and the whole row validated with their paths, before any is uploaded.
 * @param input - The writer, the project and the form: `fontSource`, `family`, `fontStyle`, `stylesheetUrl` and the files `regular`, `bold`, `italic` and `boldItalic`.
 * @returns `fontSaved`, or `file` naming a refused file or the stylesheet URL, `invalid` naming the font's issues, or a refusal of the save.
 */
export async function saveFont({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const source = form.get('fontSource');
  const family = textOf(form, 'family');
  const style = textOf(form, 'fontStyle');
  const row: CurrentBranding = current;
  function save(font: Record<string, unknown>, objects: ReadonlyArray<PendingObject> = []) {
    return uploadAndCommit({
      writer,
      projectId,
      current: row,
      next: { ...row.customization, font },
      group: 'font',
      notice: 'fontSaved',
      objects
    });
  }

  if (source === 'stylesheet')
    return save({ source: 'stylesheet', family, style, stylesheetUrl: textOf(form, 'stylesheetUrl') });
  if (source !== 'upload')
    return refused(400, {
      type: 'invalid',
      issues: [{ path: 'font.source', message: 'Expected upload or stylesheet' }]
    });

  const files: Partial<Record<FontSlot, UploadedFile>> = {};
  for (const slot of FONT_SLOTS) {
    const file = await uploadedFileOf(form, slot);
    if (file) files[slot] = file;
  }
  if (Object.keys(files).length === 0) {
    const stored = StoredFontSchema.safeParse(current.customization.font);
    if (!stored.success || stored.data.source !== 'upload')
      return refused(400, { type: 'file', reason: 'fontWeights' });
    return save({ ...stored.data, family, style });
  }

  const described = describeFontUpload(files);
  if (described.type === 'refused')
    return refused(
      400,
      described.reason === 'fontWeights'
        ? { type: 'file', reason: 'fontWeights' }
        : { type: 'file', reason: described.reason, file: described.file }
    );
  const objects = described.faces.map(({ bytes }) => ({
    path: brandingObjectPath(projectId, 'woff2'),
    bytes,
    contentType: BRANDING_CONTENT_TYPES.woff2
  }));
  const faces = described.faces.map(({ weight, italic }, index) => ({
    path: objects[index].path,
    weight,
    ...(italic ? { italic } : {})
  }));
  return save({ source: 'upload', family, style, faces, metrics: described.metrics }, objects);
}

/**
 * Save an image slot: a posted light or dark file replaces the stored one, and a poster's alt text is replaced by the posted one, the empty locales left out. A slot needs a light image, posted or stored. Every posted file is checked, and the whole row validated with the new paths, before any is uploaded.
 * @param input - The writer, the project and the form: `slot`, the files `light` and `dark`, and for a poster `alt.<locale>` for each supported locale.
 * @returns `imageSaved`, or `file` naming a refused file, `invalid`, or a refusal of the save.
 */
export async function saveImage({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  if (!isImageSlot(slot)) return refused(400, { type: 'invalid' });
  const objects: Partial<Record<ImageVariant, PendingObject>> = {};
  for (const variant of IMAGE_VARIANTS) {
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

  const stored = storedImageOf(slot, current.customization[slot]);
  const path = objects.light?.path ?? stored?.path;
  if (!path)
    return refused(400, { type: 'invalid', issues: [{ path: `${slot}.path`, message: 'Expected a light image' }] });
  const pathDark = objects.dark?.path ?? stored?.pathDark;
  const kept: Record<string, unknown> = {};
  if (stored && !objects.light) {
    const { path: _path, pathDark: _pathDark, alt, ...rest } = stored;
    Object.assign(kept, rest, POSTER_SLOTS.has(slot) || alt === undefined ? {} : { alt });
  }
  const alt = POSTER_SLOTS.has(slot) ? altOf(form) : undefined;
  const image = { ...kept, path, ...(pathDark ? { pathDark } : {}), ...(alt ? { alt } : {}) };

  return uploadAndCommit({
    writer,
    projectId,
    current,
    next: { ...current.customization, [slot]: image },
    group: 'images',
    notice: 'imageSaved',
    objects: Object.values(objects)
  });
}

/**
 * Remove an image of a slot: the light image removes the slot's member, its dark variant with it, because a stored image needs a light path; the dark image removes the variant alone. Once the write lands, the removed files are deleted.
 * @param input - The writer, the project and the form: `slot` and `variant`, `light` or `dark`.
 * @returns `imageRemoved`, or `invalid`, or a refusal of the save.
 */
export async function removeImage({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  const variant = form.get('variant');
  if (!isImageSlot(slot) || !isImageVariant(variant)) return refused(400, { type: 'invalid' });
  let next: Readonly<Record<string, unknown>>;
  if (variant === 'light') {
    next = Object.fromEntries(Object.entries(current.customization).filter(([member]) => member !== slot));
  } else {
    const stored = storedImageOf(slot, current.customization[slot]);
    if (stored) {
      const { pathDark: _pathDark, ...rest } = stored;
      next = { ...current.customization, [slot]: rest };
    } else next = current.customization;
  }
  return commit({ writer, projectId, current, next, group: 'images', notice: 'imageRemoved' });
}

/** The variants of an image slot, each a file input of its form. */
const IMAGE_VARIANTS = ['light', 'dark'] as const;

/** A variant of an image slot. */
type ImageVariant = (typeof IMAGE_VARIANTS)[number];

/** A file to upload: its fresh path, its bytes and the content type it is served with. */
export type PendingObject = { path: string; bytes: Uint8Array; contentType: string };

/**
 * Validate the next row with the paths its new files will take, upload them, and commit.
 *
 * Nothing is uploaded when the row is refused. When an upload fails, the files uploaded before it are removed.
 */
export async function uploadAndCommit({
  objects,
  ...options
}: Omit<Parameters<typeof commit>[0], 'uploads'> & {
  objects: ReadonlyArray<PendingObject>;
}): Promise<BrandingActionResult> {
  const checked = checkCustomization(options.next, options.group);
  if (!checked.ok) return checked;
  const uploads: Array<string> = [];
  for (const object of objects) {
    const outcome = await options.writer.uploadBrandingObject(object).catch(() => ({ type: 'failure' as const }));
    if (outcome.type !== 'ok') {
      await removeObjects(options.writer, uploads);
      return internalError('uploadBrandingObject');
    }
    uploads.push(object.path);
  }
  return commit({ ...options, uploads });
}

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
  writer: BrandingWriter,
  form: FormData
): Promise<CurrentBranding | Extract<BrandingActionResult, { ok: false }>> {
  const expected = versionOf(form);
  const current = await readBranding(writer);
  if (current.type !== 'ok') return internalError('getBranding');
  if (current.version !== expected) return refused(409, { type: 'changed' });
  return { ok: true, customization: current.customization, version: current.version };
}

/**
 * Validate the next row and write it on the version it was read with.
 *
 * Every refusal removes `uploads`, the files uploaded for this save. A write that lands removes the files the previous row referenced and the next one does not.
 * @param options.current - The row as read.
 * @param options.next - The row to write.
 * @param options.group - The group being saved, which decides whether an invalid member is the form's or the row's.
 * @param options.notice - The notice a landed write answers.
 * @param options.uploads - The paths uploaded for this save.
 */
export async function commit({
  writer,
  projectId,
  current,
  next,
  group,
  notice,
  uploads = []
}: {
  writer: BrandingWriter;
  projectId: string;
  current: CurrentBranding;
  next: Readonly<Record<string, unknown>>;
  group: BrandingGroup;
  notice: BrandingNotice;
  uploads?: ReadonlyArray<string>;
}): Promise<BrandingActionResult> {
  const checked = checkCustomization(next, group);
  if (!checked.ok) {
    await removeObjects(writer, uploads);
    return checked;
  }
  const outcome = await writer.saveBranding(checked.customization, current.version).catch(() => ({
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
      return internalError('saveBranding');
  }
}

/**
 * Validate a whole row as a save of `group` would write it.
 * @returns The validated row, or `invalidStored` naming the issues outside the group, `file` with `stylesheetUrl` for a refused stylesheet URL, or `invalid` naming the rest.
 */
function checkCustomization(
  next: Readonly<Record<string, unknown>>,
  group: BrandingGroup
): { ok: true; customization: StoredCustomization } | Extract<BrandingActionResult, { ok: false }> {
  const issues = issuesOf(next);
  if (issues.length === 0) return { ok: true, customization: validateStoredCustomization(next) };
  const outside = issuesOutsideGroup(issues, group);
  if (outside.length > 0) return refused(400, { type: 'invalidStored', issues: outside });
  if (issues.some(({ path }) => path === 'font.stylesheetUrl'))
    return refused(400, { type: 'file', reason: 'stylesheetUrl' });
  return refused(400, { type: 'invalid', issues });
}

/**
 * The issues `validateStoredCustomization` names for a row, none when it validates.
 */
function issuesOf(customization: unknown): Array<CustomizationValidationIssue> {
  try {
    validateStoredCustomization(customization);
    return [];
  } catch (error) {
    if (error instanceof CustomizationValidationError) return [...error.issues];
    throw error;
  }
}

/** Read the row, a throw answered as a failure. */
async function readBranding(writer: BrandingWriter): ReturnType<BrandingWriter['getBranding']> {
  return writer.getBranding().catch(() => ({ type: 'failure' as const }));
}

/** Remove branding files, best effort; the writer logs a failure. */
async function removeObjects(writer: BrandingWriter, paths: ReadonlyArray<string>): Promise<void> {
  if (paths.length === 0) return;
  await writer.removeBrandingObjects(paths).catch(() => undefined);
}

/** The stored font, summarised, or null when none is stored or it does not validate. */
function fontSummary(stored: unknown): BrandingFontSummary | null {
  const parsed = StoredFontSchema.safeParse(stored);
  if (!parsed.success) return null;
  const font = parsed.data;
  return font.source === 'upload'
    ? { source: 'upload', family: font.family, style: font.style, faces: font.faces.length }
    : { source: 'stylesheet', family: font.family, style: font.style, stylesheetUrl: font.stylesheetUrl };
}

/** A stored image slot, summarised; a slot out of shape is shown as empty. */
function imageSummary(slot: ImageSlot, stored: unknown, supabaseUrl: string): BrandingImageSummary {
  const empty = { url: null, urlDark: null, alt: null };
  if (POSTER_SLOTS.has(slot)) {
    const poster = StoredPosterSchema.safeParse(stored);
    if (!poster.success) return empty;
    return {
      url: toPublicAssetUrl(poster.data.path, supabaseUrl),
      urlDark: poster.data.pathDark ? toPublicAssetUrl(poster.data.pathDark, supabaseUrl) : null,
      alt: poster.data.alt ?? null
    };
  }
  const image = StoredImageSchema.safeParse(stored);
  if (!image.success) return empty;
  return {
    url: toPublicAssetUrl(image.data.path, supabaseUrl),
    urlDark: image.data.pathDark ? toPublicAssetUrl(image.data.pathDark, supabaseUrl) : null,
    alt: null
  };
}

/** Each content page's stored hero, summarised for its slot; a hero out of shape is shown as absent. */
function pageHeroSummaries(stored: unknown, supabaseUrl: string): Record<PageHeroSlot, BrandingPageHeroSummary> {
  const pages = isPlainObject(stored) ? stored : {};
  return Object.fromEntries(
    PAGE_HERO_SLOTS.map((slot) => {
      const page = pages[pageOfHeroSlot(slot)];
      const hero = StoredPageHeroSchema.safeParse(isPlainObject(page) ? page.hero : undefined);
      const empty = { url: null, urlDark: null, alt: null };
      if (!hero.success) return [slot, { ...empty, heroType: undefined }];
      if (hero.data.type !== 'image') return [slot, { ...empty, heroType: hero.data.type }];
      const { path, pathDark, alt } = hero.data.image;
      return [
        slot,
        {
          url: toPublicAssetUrl(path, supabaseUrl),
          urlDark: pathDark ? toPublicAssetUrl(pathDark, supabaseUrl) : null,
          alt: alt ?? null,
          heroType: 'image'
        }
      ];
    })
  ) as Record<PageHeroSlot, BrandingPageHeroSummary>;
}

/** The stored partner logos, summarised in their order; a list out of shape is shown as empty. */
function partnerLogoSummaries(stored: unknown, supabaseUrl: string): Array<BrandingPartnerLogoSummary> {
  const parsed = StoredPartnerLogosSchema.safeParse(stored ?? []);
  if (!parsed.success) return [];
  return parsed.data.map(({ id, path, pathDark, byLocale, alt, href }) => ({
    id,
    url: toPublicAssetUrl(path, supabaseUrl),
    urlDark: pathDark ? toPublicAssetUrl(pathDark, supabaseUrl) : null,
    byLocale: Object.fromEntries(
      Object.entries(byLocale ?? {}).map(([locale, image]) => [
        locale,
        {
          url: toPublicAssetUrl(image.path, supabaseUrl),
          urlDark: image.pathDark ? toPublicAssetUrl(image.pathDark, supabaseUrl) : null
        }
      ])
    ),
    alt: alt ?? null,
    href: href ?? null
  }));
}

/** A stored image slot parsed with the slot's schema, or undefined when absent or out of shape. */
function storedImageOf(slot: ImageSlot, stored: unknown): StoredImage | StoredPoster | undefined {
  const parsed = (POSTER_SLOTS.has(slot) ? StoredPosterSchema : StoredImageSchema).safeParse(stored);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The posted alt text by supported locale, read from the `alt.<locale>` fields.
 * @param form - The posted form.
 * @returns The texts, the empty ones left out, or undefined when every one is empty.
 */
export function altOf(form: FormData): Record<string, string> | undefined {
  const alt: Record<string, string> = {};
  for (const { code } of staticSettings.supportedLocales) {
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

/** Whether a form value names an image slot. */
function isImageSlot(value: unknown): value is ImageSlot {
  return typeof value === 'string' && (IMAGE_SLOTS as ReadonlyArray<string>).includes(value);
}

/** Whether a form value names an image variant. */
function isImageVariant(value: unknown): value is ImageVariant {
  return typeof value === 'string' && (IMAGE_VARIANTS as ReadonlyArray<string>).includes(value);
}

/** Whether a form value names a branding group. */
function isBrandingGroup(value: unknown): value is BrandingGroup {
  return typeof value === 'string' && Object.hasOwn(BRANDING_GROUPS, value);
}

/** The form's string fields by name. */
function stringFields(form: FormData): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [name, value] of form.entries()) if (typeof value === 'string') fields[name] = value;
  return fields;
}

/** The version the form was loaded with, null when it was loaded with no row. */
function versionOf(form: FormData): string | null {
  const value = form.get('expectedVersion');
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * A refusal with the status the route fails with.
 * @param status - The HTTP status.
 * @param data - The failure the page receives.
 */
export function refused(
  status: 400 | 403 | 409 | 500,
  data: BrandingActionFailure
): Extract<BrandingActionResult, { ok: false }> {
  return { ok: false, status, data };
}

function internalError(call: string): Extract<BrandingActionResult, { ok: false }> {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return refused(500, { type: 'error' });
}

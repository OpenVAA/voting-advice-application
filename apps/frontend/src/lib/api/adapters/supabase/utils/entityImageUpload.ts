import { log, STORED_IMAGE_CACHE_CONTROL } from '@openvaa/app-shared';
import { z } from 'zod';
import { StorageFullError } from '#lib/api/base/storageFullError.ts';
import { storageIsFull } from './storageIsFull';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The file extensions an entity's upload may end up carrying in its Storage object path.
 *
 * ## Why a whitelist rather than the uploader's own suffix
 *
 * `file.name` is fully controlled by the uploader. Its suffix, `file.name.split('.').pop()`, cannot yield a `..` segment, because it contains no dot by construction, but it CAN contain a `/`: a file named `a.b/c/d` yields `"/d"` and a path of `…/<uuid>./d`, which would let the uploader place objects at chosen sub-paths inside the prefix. It can also be arbitrarily long, or carry control characters, `%`, `?`, `#` or non-ASCII, any of which can confuse a Storage RLS policy or a later parser written against the expected `<project>/<table>/<id>/<uuid>.<ext>` shape. The extension is also copied verbatim into the stored `{ path }`, which `parseImageColumn`/`storageUrl` later turn into a public URL.
 *
 * Deriving the extension from a fixed set makes the produced path a member of a small, known language regardless of what was uploaded.
 */
export const ALLOWED_IMAGE_EXTENSIONS: ReadonlySet<string> = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);

/** The tables of the entities. A table's name is also the folder segment of its entities' uploads. */
export type EntityTable = 'organizations' | 'candidates' | 'factions' | 'alliances';

/**
 * Upload one file supplied for an entity to the `public-assets` bucket and return the object path it was stored at.
 *
 * The upload path of an administrator's writes of an entity's files; an entity's own editor uploads through {@link uploadEntityFileToSlot}. The extension is chosen from {@link ALLOWED_IMAGE_EXTENSIONS} rather than taken from the upload, so the returned path is always `<project>/<table>/<id>/<uuid>.<known-ext>` no matter what the uploader named their file.
 * @param options.client - The Supabase client the upload is made with, whose session Storage's policies judge.
 * @param options.projectId - The project the object is written under.
 * @param options.table - The entity's table, which is its folder segment.
 * @param options.id - The entity's id.
 * @param options.file - The uploaded file. Its `name` is attacker-controlled and is used only to CHOOSE from the whitelist.
 * @returns The Storage object path, safe to persist in an image column.
 * @throws A `StorageFullError` when the project's account has no room for the file, and an error when Storage refuses the upload for another reason.
 */
export async function uploadEntityImage({
  client,
  projectId,
  table,
  id,
  file
}: {
  client: SupabaseClient<Database>;
  projectId: string;
  table: EntityTable;
  id: string;
  file: File;
}): Promise<string> {
  const storagePath = `${projectId}/${table}/${id}/${crypto.randomUUID()}.${extensionOf(file)}`;
  const { error } = await client.storage
    .from('public-assets')
    .upload(storagePath, file, { cacheControl: STORED_IMAGE_CACHE_CONTROL, upsert: true });
  if (error) throw await uploadError(client, projectId, file, error.message);
  return storagePath;
}

/** The entity types whose own editors upload files. */
export type UploadingEntityType = Database['public']['Enums']['entity_type'];

/**
 * Upload one file an entity's own editor supplied, at the path the database allows for it, and return that path.
 *
 * The database issues the path and the field's size limit (`request_upload_slot`): Storage admits an editor's upload nowhere else, and refuses an object over the limit or of another type than an image. A file over the limit is refused here before any byte is sent.
 * @param options.client - The Supabase client of the editor's session.
 * @param options.entityType - The entity's type.
 * @param options.id - The entity's id.
 * @param options.field - What the file is for: `image` for the entity's own image, or the id of the image question it answers.
 * @param options.file - The uploaded file. Its `name` is attacker-controlled and is used only to CHOOSE from the whitelist.
 * @returns The Storage object path, safe to persist in the field the slot was asked for.
 * @throws A `StorageFullError` when the project's account has no room for the file, an {@link UploadTooLargeError} when it is over the field's limit, and an error when the database refuses the slot or Storage the upload for another reason.
 */
export async function uploadEntityFileToSlot({
  client,
  entityType,
  id,
  field,
  file
}: {
  client: SupabaseClient<Database>;
  entityType: UploadingEntityType;
  id: string;
  field: string;
  file: File;
}): Promise<string> {
  const { data, error: slotError } = await client.rpc('request_upload_slot', {
    p_entity_type: entityType,
    p_entity_id: id,
    p_field: field,
    p_extension: extensionOf(file)
  });
  const slot = UploadSlotSchema.safeParse(data);
  if (slotError || !slot.success) throw new Error('Image upload failed: no upload slot');
  if (file.size > slot.data.maxBytes) throw new UploadTooLargeError(slot.data.maxBytes);
  const { error } = await client.storage
    .from('public-assets')
    .upload(slot.data.path, file, { cacheControl: STORED_IMAGE_CACHE_CONTROL, upsert: false });
  if (error) throw await uploadError(client, slot.data.path.split('/')[0], file, error.message);
  return slot.data.path;
}

/**
 * The error a refused upload is reported as: a `StorageFullError` when the project's account has no room for the file.
 * @param client - The client the upload was made with.
 * @param projectId - The project the file was for.
 * @param file - The file.
 * @param message - Storage's own message.
 */
async function uploadError(
  client: SupabaseClient<Database>,
  projectId: string,
  file: File,
  message: string
): Promise<Error> {
  if (await storageIsFull(client, projectId, file.size)) return new StorageFullError();
  return new Error(`Image upload failed: ${message}`);
}

/** A file is larger than its field allows. */
export class UploadTooLargeError extends Error {
  /**
   * @param maxBytes - The most bytes the field takes.
   */
  constructor(readonly maxBytes: number) {
    super(`Image upload failed: the file is larger than ${maxBytes} bytes`);
    this.name = 'UploadTooLargeError';
  }
}

const UploadSlotSchema = z.object({ path: z.string().min(1), maxBytes: z.number().int().positive() });

/**
 * The extension an upload's object path carries: the file's own suffix when it is one of {@link ALLOWED_IMAGE_EXTENSIONS}, `jpg` otherwise.
 * @param file - The uploaded file.
 */
function extensionOf(file: File): string {
  const suffix = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ALLOWED_IMAGE_EXTENSIONS.has(suffix) ? suffix : 'jpg';
}

/**
 * Remove, best effort, the files an entity's write uploaded when the write did not land, so that no object is left in `public-assets` that no row names. A failure is logged with a fixed message and never thrown: the write's own outcome is what the caller answers.
 * @param client - The Supabase client the files were uploaded with.
 * @param paths - The object paths {@link uploadEntityImage} returned.
 */
export async function removeUploadedEntityImages(
  client: SupabaseClient<Database>,
  paths: ReadonlyArray<string>
): Promise<void> {
  await removePublicAssets({
    client,
    paths,
    failureMessage: 'Uploaded entity images could not be removed after their write did not land.'
  });
}

/**
 * Remove files from the `public-assets` bucket, best effort, in one call. An empty list makes no call. A failure is logged with the caller's fixed message and never thrown.
 * @param options.client - The Supabase client the removal is made with, whose session Storage's policies judge.
 * @param options.paths - The object paths to remove.
 * @param options.failureMessage - The message a failure is logged with, naming no path.
 */
export async function removePublicAssets({
  client,
  paths,
  failureMessage
}: {
  client: SupabaseClient<Database>;
  paths: ReadonlyArray<string>;
  failureMessage: string;
}): Promise<void> {
  if (paths.length === 0) return;
  try {
    const { error } = await client.storage.from('public-assets').remove([...paths]);
    if (error) log.warn(failureMessage);
  } catch {
    log.warn(failureMessage);
  }
}

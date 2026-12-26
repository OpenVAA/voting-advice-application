import { log, STORED_IMAGE_CACHE_CONTROL } from '@openvaa/app-shared';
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
 * The one upload path of every writer of an entity's files, so the path sanitizing cannot drift between them. The extension is chosen from {@link ALLOWED_IMAGE_EXTENSIONS} rather than taken from the upload, so the returned path is always `<project>/<table>/<id>/<uuid>.<known-ext>` no matter what the uploader named their file.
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
  const suffix = file.name.split('.').pop()?.toLowerCase() ?? '';
  const ext = ALLOWED_IMAGE_EXTENSIONS.has(suffix) ? suffix : 'jpg';
  const storagePath = `${projectId}/${table}/${id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await client.storage
    .from('public-assets')
    .upload(storagePath, file, { cacheControl: STORED_IMAGE_CACHE_CONTROL, upsert: true });
  if (error) {
    if (await storageIsFull(client, projectId, file.size)) throw new StorageFullError();
    throw new Error(`Image upload failed: ${error.message}`);
  }
  return storagePath;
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

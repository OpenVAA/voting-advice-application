import type { StoredCustomization } from '@openvaa/app-shared';
import type { VersionedWriteOutcome } from './outcomes.type';

/** Reading and storing how the applications of this writer's project look. */
export interface BrandingAdminWriter {
  /**
   * Read the project's stored customization.
   *
   * It is returned unvalidated: a member the read side would drop is still shown to the editor, who can then correct or reset it. One that is not an object is answered as an empty customization.
   * @returns The customization and its version, null when the project has stored no settings, or a failure.
   */
  getStoredCustomization(): Promise<CustomizationReadOutcome>;
  /**
   * Write the project's customization, while the stored one still holds the version the edit was made on.
   *
   * @param customization - The whole customization to store, already validated.
   * @param expectedVersion - The version the customization was read with, or null when nothing was stored.
   * @returns `saved` with the new version, `changed` when it was stored again since it was read, `forbidden`, or a failure.
   */
  saveCustomization(
    customization: StoredCustomization,
    expectedVersion: string | null
  ): Promise<CustomizationSaveOutcome>;
  /**
   * Store one branding file, never overwriting one already there.
   *
   * @param object.path - Where the file is stored, `<project>/project/branding/<uuid>.<ext>`.
   * @param object.bytes - The file's bytes.
   * @param object.contentType - The content type the file is served with.
   * @returns The stored path, `storage-full` when the project's account has no room for the file, or a failure.
   * @throws When the path is not a file directly under this project's branding folder.
   */
  uploadBrandingObject(object: {
    path: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<{ type: 'success'; path: string } | { type: 'storage-full' } | { type: 'failure' }>;
  /**
   * Remove branding files no longer referenced, best effort, in one call.
   *
   * Only the paths of files directly under this project's branding folder are removed; any other path is ignored. A failure is logged and never thrown: the save it follows has already landed.
   * @param paths - The paths to remove.
   */
  removeBrandingObjects(paths: ReadonlyArray<string>): Promise<void>;
  /**
   * The public address of a stored branding file.
   * @param path - The stored path.
   */
  brandingObjectUrl(path: string): string;
}

/**
 * The outcome of reading the project's stored customization, unvalidated, so the editor can show a member that no longer passes, with the version a save carries. `version` is null when the project has stored no settings yet.
 */
export type CustomizationReadOutcome =
  { type: 'success'; customization: Record<string, unknown>; version: string | null } | { type: 'failure' };

/** The outcome of saving the project's customization, a {@link VersionedWriteOutcome}. */
export type CustomizationSaveOutcome = VersionedWriteOutcome;

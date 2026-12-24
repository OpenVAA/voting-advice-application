import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import type { StoredCustomization } from '@openvaa/app-shared';
import type { CustomizationSaveOutcome } from '#lib/api/adminWriter.ts';
import type { CustomizationWriter } from './brandingSave';

/** The project every save is scoped to. */
export const PROJECT = '00000000-0000-4000-8000-0000000000aa';
/** The version of the stored row, with microseconds as PostgREST delivers one. */
export const VERSION = '2026-12-15T10:00:00.123456+00:00';
/** The version a landed write answers. */
export const NEW_VERSION = '2026-12-15T10:05:00.654321+00:00';

/** The dev-seed branding assets: two static woff2 faces, SVG logos and PNG posters. */
export const ASSETS = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../packages/dev-seed/src/assets/branding'
);

/** A branding object path of this project. */
export function branding(name: string, ext = 'png'): string {
  return `${PROJECT}/project/branding/00000000-0000-4000-8000-${name.padStart(12, '0')}.${ext}`;
}

/** A writer whose stored row is `customization` at `version`, whose write answers `save` and whose caller holds the permission when `may`. */
export function fakeWriter(
  customization: Record<string, unknown>,
  {
    version = VERSION as string | null,
    save = { type: 'saved', version: NEW_VERSION } as CustomizationSaveOutcome,
    may = true
  } = {}
) {
  return {
    getStoredCustomization: vi.fn(async () => ({ type: 'success' as const, customization, version })),
    saveCustomization: vi.fn(async (_customization: StoredCustomization, _version: string | null) => save),
    uploadBrandingObject: vi.fn(async ({ path }: { path: string; bytes: Uint8Array; contentType: string }) => ({
      type: 'success' as const,
      path
    })),
    removeBrandingObjects: vi.fn(async (_paths: ReadonlyArray<string>) => undefined),
    callerMayOnProject: vi.fn(async () => may)
  } satisfies CustomizationWriter;
}

/** A file of a dev-seed asset, or of the given text. */
export function fileOf(name: string, text?: string): File {
  return new File([text ?? new Uint8Array(readFileSync(join(ASSETS, name)))], name);
}

/** A form of string fields and files, posted on the stored version unless it names another. */
export function formOf(fields: Record<string, string | File>): FormData {
  const form = new FormData();
  form.set('expectedVersion', VERSION);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** The paths the writer was asked to upload, in order. */
export function uploadedPaths(writer: ReturnType<typeof fakeWriter>): Array<string> {
  return writer.uploadBrandingObject.mock.calls.map(([{ path }]) => path);
}

/** The paths the writer was asked to remove, over every call, sorted. */
export function removedPaths(writer: ReturnType<typeof fakeWriter>): Array<string> {
  return writer.removeBrandingObjects.mock.calls.flatMap(([paths]) => [...paths]).sort();
}

/** The customization the writer was asked to save. */
export function saved(writer: ReturnType<typeof fakeWriter>): Record<string, unknown> {
  return writer.saveCustomization.mock.calls[0][0] as Record<string, unknown>;
}

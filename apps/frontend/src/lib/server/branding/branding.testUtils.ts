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

/** A light scheme that passes the contrast checks. */
export const LIGHT = {
  primary: '#6b2d7a',
  secondary: '#555555',
  accent: '#0a716b',
  neutral: '#333333',
  'base-100': '#ffffff',
  warning: '#a82525'
};

/** An uploaded font of two stored faces. */
export const UPLOAD_FONT = {
  source: 'upload',
  family: 'Brand',
  style: 'sans',
  faces: [
    { path: branding('f400', 'woff2'), weight: 400 },
    { path: branding('f700', 'woff2'), weight: 700 }
  ],
  metrics: { unitsPerEm: 1000, ascent: 900, descent: -250, lineGap: 0, xWidthAvg: 500 }
};

/** A stored image for four of the image slots. */
export const IMAGES = {
  publisherLogo: { path: branding('a1', 'svg'), pathDark: branding('a2', 'svg') },
  favicon: { path: branding('b1') },
  poster: { path: branding('c1'), pathDark: branding('c2'), alt: { en: 'Poster', fi: 'Juliste' } },
  contestantPoster: { path: branding('d1') }
};

/** The id of the first stored partner logo. */
export const PARTNER_A = '3f1c9a52-0000-4000-8000-000000009c01';
/** The id of the second stored partner logo. */
export const PARTNER_B = '8b2d4e6f-0000-4000-8000-000000003f02';
/** Two stored partner logos: one with every member, one with a light image alone. */
export const PARTNERS = [
  {
    id: PARTNER_A,
    path: branding('p1', 'svg'),
    pathDark: branding('p2', 'svg'),
    byLocale: { fi: { path: branding('p3'), pathDark: branding('p4') } },
    alt: { en: 'Partner A' },
    href: 'https://example.org/a'
  },
  { id: PARTNER_B, path: branding('p5') }
];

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

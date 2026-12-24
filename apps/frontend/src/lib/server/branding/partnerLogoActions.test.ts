/**
 * The partner logo actions over a fake writer: a create appends one entry with a fresh id, an update by id replaces only what is posted, a move swaps neighbours, a removal drops an entry or one of its images; every action refuses a stale version before any file is read, a refused file or an invalid entry before anything is uploaded, and removes the files no longer referenced once the write lands.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { movePartnerLogo, removePartnerLogo, removePartnerLogoImage, savePartnerLogo } from './partnerLogoActions';
import type { StoredCustomization } from '@openvaa/app-shared';
import type { BrandingSaveOutcome } from '#lib/api/adminWriter.ts';
import type { BrandingWriter } from './brandingActions';

const PROJECT = '00000000-0000-4000-8000-0000000000aa';
const VERSION = '2026-12-18T10:00:00.123456+00:00';
const NEW_VERSION = '2026-12-18T10:05:00.654321+00:00';

const A = '3f1c9a52-0000-4000-8000-000000009c01';
const B = '8b2d4e6f-0000-4000-8000-000000003f02';
const C = '1a2b3c4d-0000-4000-8000-00000000c003';

/** A branding object path of this project. */
function branding(name: string, ext = 'png'): string {
  return `${PROJECT}/project/branding/00000000-0000-4000-8000-${name.padStart(12, '0')}.${ext}`;
}

const ENTRY_A = {
  id: A,
  path: branding('a1', 'svg'),
  pathDark: branding('a2', 'svg'),
  byLocale: { fi: { path: branding('a3'), pathDark: branding('a4') } },
  alt: { en: 'Partner A' },
  href: 'https://example.org/a'
};
const ENTRY_B = { id: B, path: branding('b1') };
const ENTRY_C = { id: C, path: branding('c1') };

/** A writer whose stored row is `customization` at `version`. */
function fakeWriter(
  customization: Record<string, unknown>,
  { version = VERSION as string | null, save = { type: 'saved', version: NEW_VERSION } as BrandingSaveOutcome } = {}
) {
  return {
    getBranding: vi.fn(async () => ({ type: 'ok' as const, customization, version })),
    saveBranding: vi.fn(async (_customization: StoredCustomization, _version: string | null) => save),
    uploadBrandingObject: vi.fn(async ({ path }: { path: string; bytes: Uint8Array; contentType: string }) => ({
      type: 'ok' as const,
      path
    })),
    removeBrandingObjects: vi.fn(async (_paths: ReadonlyArray<string>) => undefined),
    callerMayOnProject: vi.fn(async () => true)
  } satisfies BrandingWriter;
}

/** The dev-seed branding assets. */
const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../packages/dev-seed/src/assets/branding');

/** A file of a dev-seed asset, or of the given text. */
function fileOf(name: string, text?: string): File {
  return new File([text ?? new Uint8Array(readFileSync(join(ASSETS, name)))], name);
}

/** A form of string fields and files, posted on the stored version unless it names another. */
function formOf(fields: Record<string, string | File>): FormData {
  const form = new FormData();
  form.set('expectedVersion', VERSION);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** The paths the writer was asked to upload, in order. */
function uploadedPaths(writer: ReturnType<typeof fakeWriter>): Array<string> {
  return writer.uploadBrandingObject.mock.calls.map(([{ path }]) => path);
}

/** The paths the writer was asked to remove, over every call, sorted. */
function removedPaths(writer: ReturnType<typeof fakeWriter>): Array<string> {
  return writer.removeBrandingObjects.mock.calls.flatMap(([paths]) => [...paths]).sort();
}

/** The customization the writer was asked to save. */
function saved(writer: ReturnType<typeof fakeWriter>): Record<string, unknown> {
  return writer.saveBranding.mock.calls[0][0] as Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('savePartnerLogo', () => {
  it('creates an entry with a fresh id at the end, uploading its files only after validation', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({
        light: fileOf('partner-b.png'),
        'locale.fi.light': fileOf('partner-b-fi.png'),
        'alt.en': 'Partner',
        'alt.fi': 'Kumppani',
        href: 'https://example.org'
      })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'partnerLogoSaved', version: NEW_VERSION } });
    const [path, fiPath] = uploadedPaths(writer);
    const logos = saved(writer).partnerLogos as Array<Record<string, unknown>>;
    expect(logos).toHaveLength(2);
    expect(logos[0]).toEqual(ENTRY_B);
    expect(logos[1].id).toMatch(UUID);
    expect(logos[1]).toEqual({
      id: logos[1].id,
      path,
      byLocale: { fi: { path: fiPath } },
      alt: { en: 'Partner', fi: 'Kumppani' },
      href: 'https://example.org'
    });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('creates the first entry when none is stored', async () => {
    const writer = fakeWriter({});
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ light: fileOf('partner-a.svg') })
    });
    expect(result).toMatchObject({ ok: true });
    const [path] = uploadedPaths(writer);
    expect(writer.uploadBrandingObject.mock.calls[0][0].contentType).toBe('image/svg+xml');
    expect(saved(writer)).toEqual({ partnerLogos: [{ id: expect.stringMatching(UUID), path }] });
  });

  it('updates the alt text alone by id, keeping the paths and uploading nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B] });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ id: A, 'alt.en': 'Renamed', href: 'https://example.org/a' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'partnerLogoSaved' } });
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...ENTRY_A, alt: { en: 'Renamed' } }, ENTRY_B] });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('drops the alt text and the link when they are posted empty', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    await savePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: A, 'alt.en': ' ', href: '' }) });
    const { alt: _alt, href: _href, ...rest } = ENTRY_A;
    expect(saved(writer)).toEqual({ partnerLogos: [rest] });
  });

  it('replaces the dark file of an entry and deletes the replaced file after the write', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ id: A, dark: fileOf('partner-a-dark.svg'), 'alt.en': 'Partner A', href: ENTRY_A.href })
    });
    expect(result).toMatchObject({ ok: true });
    const [pathDark] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...ENTRY_A, pathDark }] });
    expect(removedPaths(writer)).toEqual([branding('a2', 'svg')]);
  });

  it('refuses a javascript: link with the issue at the entry, and uploads nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ light: fileOf('partner-b.png'), href: 'javascript:alert(1)' })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    if (result.ok || result.data.type !== 'invalid') throw new Error('expected invalid');
    expect(result.data.issues?.map(({ path }) => path)).toContain('partnerLogos.1.href');
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('refuses a create on twelve entries', async () => {
    const twelve = Array.from({ length: 12 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      path: branding(`e${index}`)
    }));
    const writer = fakeWriter({ partnerLogos: twelve });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ light: fileOf('partner-b.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'partnerLogos', message: expect.any(String) }] }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses a create without a light file', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo({ writer, projectId: PROJECT, form: formOf({ 'alt.en': 'No image' }) });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'partnerLogos.1.path', message: expect.any(String) }] }
    });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('refuses a locale dark image with no light image for that locale', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ id: B, 'locale.sv.dark': fileOf('partner-b-fi.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'partnerLogos.0.byLocale.sv.path', message: expect.any(String) }] }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses a file over the partner logo limit, naming the file and the entry, and uploads nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const big = new Uint8Array(600 * 1024);
    big.set(new Uint8Array(readFileSync(join(ASSETS, 'partner-b.png'))).subarray(0, 8));
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ id: A, 'locale.fi.light': new File([big], 'big.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileSize', file: 'locale.fi.light', entry: A }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unknown id', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await savePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: C, 'alt.en': 'X' }) });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('answers 409 before any file is read when the row changed since the form was loaded', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const light = fileOf('partner-b.png');
    const read = vi.spyOn(light, 'arrayBuffer');
    const result = await savePartnerLogo({ writer, projectId: PROJECT, form: formOf({ light }) });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(read).not.toHaveBeenCalled();
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('removes the new uploads when the write finds the row changed', async () => {
    const writer = fakeWriter({}, { save: { type: 'changed' } });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ light: fileOf('partner-a.svg'), dark: fileOf('partner-a-dark.svg') })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(removedPaths(writer)).toEqual([...uploadedPaths(writer)].sort());
  });

  it('refuses to save over an invalid member outside the partner logos, and uploads nothing', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops' });
    const result = await savePartnerLogo({
      writer,
      projectId: PROJECT,
      form: formOf({ light: fileOf('partner-b.png') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });
});

describe('movePartnerLogo', () => {
  it('moves the second entry up, swapping the first two', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B, ENTRY_C] });
    const result = await movePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: B, direction: 'up' }) });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'partnerLogoMoved', version: NEW_VERSION } });
    expect(saved(writer)).toEqual({ partnerLogos: [ENTRY_B, ENTRY_A, ENTRY_C] });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('moves an entry down', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B, ENTRY_C] });
    await movePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: B, direction: 'down' }) });
    expect(saved(writer)).toEqual({ partnerLogos: [ENTRY_A, ENTRY_C, ENTRY_B] });
  });

  it.each([
    ['the first entry up', { id: A, direction: 'up' }],
    ['the last entry down', { id: C, direction: 'down' }],
    ['an unknown id', { id: '00000000-0000-4000-8000-00000000dead', direction: 'up' }],
    ['an unknown direction', { id: B, direction: 'left' }]
  ])('refuses to move %s', async (_, fields) => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B, ENTRY_C] });
    const result = await movePartnerLogo({ writer, projectId: PROJECT, form: formOf(fields) });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('answers 409 when the row changed', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B] }, { version: NEW_VERSION });
    const result = await movePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: B, direction: 'up' }) });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
  });
});

describe('removePartnerLogo', () => {
  it('removes the entry and, after the write, its files', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B] });
    const result = await removePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: A }) });
    expect(result).toEqual({
      ok: true,
      data: { type: 'saved', notice: 'partnerLogoRemoved', version: NEW_VERSION }
    });
    expect(saved(writer)).toEqual({ partnerLogos: [ENTRY_B] });
    expect(removedPaths(writer)).toEqual(
      [branding('a1', 'svg'), branding('a2', 'svg'), branding('a3'), branding('a4')].sort()
    );
  });

  it('removes the member with the last entry', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B], publisherName: { en: 'P' } });
    await removePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: B }) });
    expect(saved(writer)).toEqual({ publisherName: { en: 'P' } });
    expect(removedPaths(writer)).toEqual([branding('b1')]);
  });

  it('refuses an unknown id and removes nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await removePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: B }) });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('removes nothing when the write is refused', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] }, { save: { type: 'changed' } });
    const result = await removePartnerLogo({ writer, projectId: PROJECT, form: formOf({ id: A }) });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });
});

describe('removePartnerLogoImage', () => {
  it('removes a locale image, the byLocale key with it when it is the last, and its files', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await removePartnerLogoImage({
      writer,
      projectId: PROJECT,
      form: formOf({ id: A, variant: 'locale.fi' })
    });
    expect(result).toMatchObject({ ok: true });
    const { byLocale: _byLocale, ...rest } = ENTRY_A;
    expect(saved(writer)).toEqual({ partnerLogos: [rest] });
    expect(removedPaths(writer)).toEqual([branding('a3'), branding('a4')].sort());
  });

  it('removes the dark image of an entry', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    await removePartnerLogoImage({ writer, projectId: PROJECT, form: formOf({ id: A, variant: 'dark' }) });
    const { pathDark: _pathDark, ...rest } = ENTRY_A;
    expect(saved(writer)).toEqual({ partnerLogos: [rest] });
    expect(removedPaths(writer)).toEqual([branding('a2', 'svg')]);
  });

  it('removes the dark image of a locale', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    await removePartnerLogoImage({ writer, projectId: PROJECT, form: formOf({ id: A, variant: 'locale.fi.dark' }) });
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...ENTRY_A, byLocale: { fi: { path: branding('a3') } } }] });
    expect(removedPaths(writer)).toEqual([branding('a4')]);
  });

  it.each([
    ['an unknown id', { id: B, variant: 'dark' }],
    ['the light image', { id: A, variant: 'light' }],
    ['an unsupported locale', { id: A, variant: 'locale.xx' }],
    ['a locale the entry has no image for', { id: A, variant: 'locale.sv' }]
  ])('refuses %s', async (_, fields) => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await removePartnerLogoImage({ writer, projectId: PROJECT, form: formOf(fields) });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });
});

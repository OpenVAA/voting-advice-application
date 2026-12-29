/**
 * The partner logo actions over a fake writer: a create appends one entry with a fresh id, an update by id replaces only what is given, a move swaps neighbours, a removal drops an entry or one of its images; every action refuses a stale version before any file is read, a refused file or an invalid entry before anything is uploaded, and removes the files no longer referenced once the write lands.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setProjectLocales } from '#lib/i18n/index.ts';
import {
  ASSETS,
  branding,
  fakeWriter,
  fileOf,
  NEW_VERSION,
  PROJECT,
  removedPaths,
  saved,
  uploadedPaths,
  VERSION
} from './branding.testUtils';
import { movePartnerLogo, removePartnerLogo, removePartnerLogoImage, savePartnerLogo } from './partnerLogoActions';

afterEach(() => {
  setProjectLocales(null);
});

const A = '3f1c9a52-0000-4000-8000-000000009c01';
const B = '8b2d4e6f-0000-4000-8000-000000003f02';
const C = '1a2b3c4d-0000-4000-8000-00000000c003';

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('savePartnerLogo', () => {
  it('creates an entry with a fresh id at the end, uploading its files only after validation', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      {
        href: 'https://example.org',
        files: { light: fileOf('partner-b.png'), 'locale.fi.light': fileOf('partner-b-fi.png') },
        alt: { en: 'Partner', fi: 'Kumppani' },
        expectedVersion: VERSION
      }
    );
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
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { files: { light: fileOf('partner-a.svg') }, expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: true });
    const [path] = uploadedPaths(writer);
    expect(writer.uploadBrandingObject.mock.calls[0][0].contentType).toBe('image/svg+xml');
    expect(saved(writer)).toEqual({ partnerLogos: [{ id: expect.stringMatching(UUID), path }] });
  });

  it('updates the alt text alone by id, keeping the paths and uploading nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: A, href: 'https://example.org/a', files: {}, alt: { en: 'Renamed' }, expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: true, data: { notice: 'partnerLogoSaved' } });
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...ENTRY_A, alt: { en: 'Renamed' } }, ENTRY_B] });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('keeps the images and alt texts of a locale the project does not offer, and refuses an image given for it', async () => {
    setProjectLocales(['en', 'sv']);
    const stored = { ...ENTRY_A, alt: { en: 'Partner A', fi: 'Kumppani A' } };
    const writer = fakeWriter({ partnerLogos: [stored] });
    const payload = { id: A, href: ENTRY_A.href, alt: { en: 'Renamed', fi: 'Ohi' }, expectedVersion: VERSION };
    const files = { 'locale.fi.light': fileOf('partner-b-fi.png') };
    const result = await savePartnerLogo({ writer, projectId: PROJECT }, { ...payload, files });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'invalid' } });
    await savePartnerLogo({ writer, projectId: PROJECT }, { ...payload, files: {} });
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...stored, alt: { en: 'Renamed', fi: 'Kumppani A' } }] });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('keeps the size and focal point of a locale image when its light file stays', async () => {
    const fi = { ...ENTRY_A.byLocale.fi, width: 300, height: 100, focalPoint: { x: 0.2, y: 0.8 } };
    const writer = fakeWriter({ partnerLogos: [{ ...ENTRY_A, byLocale: { fi } }] });
    await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: A, href: 'https://example.org/b', files: {}, alt: { en: 'Partner A' }, expectedVersion: VERSION }
    );
    expect(saved(writer)).toEqual({
      partnerLogos: [{ ...ENTRY_A, byLocale: { fi }, href: 'https://example.org/b' }]
    });

    await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: A, files: { 'locale.fi.dark': fileOf('partner-b-fi.png') }, expectedVersion: VERSION }
    );
    const [pathDark] = uploadedPaths(writer);
    expect(writer.saveCustomization.mock.calls[1][0].partnerLogos?.[0].byLocale).toEqual({ fi: { ...fi, pathDark } });
  });

  it('a new light file of a locale drops the size and focal point and keeps the dark image', async () => {
    const fi = { ...ENTRY_A.byLocale.fi, width: 300, height: 100, focalPoint: { x: 0.2, y: 0.8 } };
    const writer = fakeWriter({ partnerLogos: [{ ...ENTRY_A, byLocale: { fi } }] });
    await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: A, files: { 'locale.fi.light': fileOf('partner-b-fi.png') }, expectedVersion: VERSION }
    );
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toMatchObject({ partnerLogos: [{ id: A }] });
    expect(writer.saveCustomization.mock.calls[0][0].partnerLogos?.[0].byLocale).toEqual({
      fi: { path, pathDark: branding('a4') }
    });
    expect(removedPaths(writer)).toEqual([branding('a3')]);
  });

  it('drops the alt text and the link when they are given empty', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: A, href: '', files: {}, alt: { en: ' ' }, expectedVersion: VERSION }
    );
    const { alt: _alt, href: _href, ...rest } = ENTRY_A;
    expect(saved(writer)).toEqual({ partnerLogos: [rest] });
  });

  it('replaces the dark file of an entry and deletes the replaced file after the write', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      {
        id: A,
        href: ENTRY_A.href,
        files: { dark: fileOf('partner-a-dark.svg') },
        alt: { en: 'Partner A' },
        expectedVersion: VERSION
      }
    );
    expect(result).toMatchObject({ ok: true });
    const [pathDark] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...ENTRY_A, pathDark }] });
    expect(removedPaths(writer)).toEqual([branding('a2', 'svg')]);
  });

  it('refuses a javascript: link with the issue at the entry, and uploads nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { href: 'javascript:alert(1)', files: { light: fileOf('partner-b.png') }, expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    if (result.ok || result.data.type !== 'invalid') throw new Error('expected invalid');
    expect(result.data.issues?.map(({ path }) => path)).toContain('partnerLogos.1.href');
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses a create on twelve entries', async () => {
    const twelve = Array.from({ length: 12 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      path: branding(`e${index}`)
    }));
    const writer = fakeWriter({ partnerLogos: twelve });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { files: { light: fileOf('partner-b.png') }, expectedVersion: VERSION }
    );
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'partnerLogos', message: expect.any(String) }] }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses a create without a light file', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { files: {}, alt: { en: 'No image' }, expectedVersion: VERSION }
    );
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'partnerLogos.1.path', message: expect.any(String) }] }
    });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses a locale dark image with no light image for that locale', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_B] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: B, files: { 'locale.sv.dark': fileOf('partner-b-fi.png') }, expectedVersion: VERSION }
    );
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
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: A, files: { 'locale.fi.light': new File([big], 'big.png') }, expectedVersion: VERSION }
    );
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileSize', target: { kind: 'partnerLogo', file: 'locale.fi.light' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unknown id', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { id: C, files: {}, alt: { en: 'X' }, expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('answers 409 before any file is read when the row changed since the form was loaded', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const light = fileOf('partner-b.png');
    const read = vi.spyOn(light, 'arrayBuffer');
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { files: { light }, expectedVersion: VERSION }
    );
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(read).not.toHaveBeenCalled();
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('removes the new uploads when the write finds the row changed', async () => {
    const writer = fakeWriter({}, { save: { type: 'changed' } });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { files: { light: fileOf('partner-a.svg'), dark: fileOf('partner-a-dark.svg') }, expectedVersion: VERSION }
    );
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(removedPaths(writer)).toEqual([...uploadedPaths(writer)].sort());
  });

  it('refuses to save over an invalid member outside the partner logos, and uploads nothing', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops' });
    const result = await savePartnerLogo(
      { writer, projectId: PROJECT },
      { files: { light: fileOf('partner-b.png') }, expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });
});

describe('movePartnerLogo', () => {
  it('moves the second entry up, swapping the first two', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B, ENTRY_C] });
    const result = await movePartnerLogo(
      { writer, projectId: PROJECT },
      { id: B, direction: 'up', expectedVersion: VERSION }
    );
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'partnerLogoMoved', version: NEW_VERSION } });
    expect(saved(writer)).toEqual({ partnerLogos: [ENTRY_B, ENTRY_A, ENTRY_C] });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('moves an entry down', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B, ENTRY_C] });
    await movePartnerLogo({ writer, projectId: PROJECT }, { id: B, direction: 'down', expectedVersion: VERSION });
    expect(saved(writer)).toEqual({ partnerLogos: [ENTRY_A, ENTRY_C, ENTRY_B] });
  });

  it.each([
    ['the first entry up', { id: A, direction: 'up' }],
    ['the last entry down', { id: C, direction: 'down' }],
    ['an unknown id', { id: '00000000-0000-4000-8000-00000000dead', direction: 'up' }]
  ] as const)('refuses to move %s', async (_, fields) => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B, ENTRY_C] });
    const result = await movePartnerLogo({ writer, projectId: PROJECT }, { ...fields, expectedVersion: VERSION });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('answers 409 when the row changed', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B] }, { version: NEW_VERSION });
    const result = await movePartnerLogo(
      { writer, projectId: PROJECT },
      { id: B, direction: 'up', expectedVersion: VERSION }
    );
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
  });
});

describe('removePartnerLogo', () => {
  it('removes the entry and, after the write, its files', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A, ENTRY_B] });
    const result = await removePartnerLogo({ writer, projectId: PROJECT }, { id: A, expectedVersion: VERSION });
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
    await removePartnerLogo({ writer, projectId: PROJECT }, { id: B, expectedVersion: VERSION });
    expect(saved(writer)).toEqual({ publisherName: { en: 'P' } });
    expect(removedPaths(writer)).toEqual([branding('b1')]);
  });

  it('refuses an unknown id and removes nothing', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await removePartnerLogo({ writer, projectId: PROJECT }, { id: B, expectedVersion: VERSION });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('removes nothing when the write is refused', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] }, { save: { type: 'changed' } });
    const result = await removePartnerLogo({ writer, projectId: PROJECT }, { id: A, expectedVersion: VERSION });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });
});

describe('removePartnerLogoImage', () => {
  it('removes a locale image, the byLocale key with it when it is the last, and its files', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await removePartnerLogoImage(
      { writer, projectId: PROJECT },
      { id: A, variant: 'locale.fi.light', expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: true });
    const { byLocale: _byLocale, ...rest } = ENTRY_A;
    expect(saved(writer)).toEqual({ partnerLogos: [rest] });
    expect(removedPaths(writer)).toEqual([branding('a3'), branding('a4')].sort());
  });

  it('removes the dark image of an entry', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    await removePartnerLogoImage({ writer, projectId: PROJECT }, { id: A, variant: 'dark', expectedVersion: VERSION });
    const { pathDark: _pathDark, ...rest } = ENTRY_A;
    expect(saved(writer)).toEqual({ partnerLogos: [rest] });
    expect(removedPaths(writer)).toEqual([branding('a2', 'svg')]);
  });

  it('removes the dark image of a locale', async () => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    await removePartnerLogoImage(
      { writer, projectId: PROJECT },
      { id: A, variant: 'locale.fi.dark', expectedVersion: VERSION }
    );
    expect(saved(writer)).toEqual({ partnerLogos: [{ ...ENTRY_A, byLocale: { fi: { path: branding('a3') } } }] });
    expect(removedPaths(writer)).toEqual([branding('a4')]);
  });

  it.each([
    ['an unknown id', { id: B, variant: 'dark' }],
    ['the light image', { id: A, variant: 'light' }],
    ['an unsupported locale', { id: A, variant: 'locale.xx.light' }],
    ['a locale the entry has no image for', { id: A, variant: 'locale.sv.light' }]
  ])('refuses %s', async (_, fields) => {
    const writer = fakeWriter({ partnerLogos: [ENTRY_A] });
    const result = await removePartnerLogoImage(
      { writer, projectId: PROJECT },
      { ...fields, expectedVersion: VERSION }
    );
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });
});

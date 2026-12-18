/**
 * The branding page's load and actions over a fake writer: what the load answers, how a group's save merges into the stored customization and validates the whole, the refusals of an invalid form, a failing palette, an invalid member outside the group and a refused file, lost-update protection, that nothing is uploaded before every check has passed, and which objects are removed after a write lands or does not.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateTheme } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { themeFormValues } from '#lib/admin/branding/themeForm.ts';
import { loadBranding, removeImage, reset, saveColours, saveFont, saveImage } from './brandingActions';
import type { StoredCustomization } from '@openvaa/app-shared';
import type { BrandingSaveOutcome } from '#lib/api/adminWriter.ts';
import type { BrandingWriter } from './brandingActions';

const PROJECT = '00000000-0000-4000-8000-0000000000aa';
const SUPABASE_URL = 'http://127.0.0.1:54321';
const VERSION = '2026-12-15T10:00:00.123456+00:00';
const NEW_VERSION = '2026-12-15T10:05:00.654321+00:00';

/** A branding object path of this project. */
function branding(name: string, ext = 'png'): string {
  return `${PROJECT}/project/branding/00000000-0000-4000-8000-${name.padStart(12, '0')}.${ext}`;
}

const LIGHT = {
  primary: '#6b2d7a',
  secondary: '#555555',
  accent: '#0a716b',
  neutral: '#333333',
  'base-100': '#ffffff',
  warning: '#a82525'
};

const OVERRIDES = { 'translationKey.one': { en: 'One', fi: 'Yksi' } };
const FAQ = [{ question: { en: 'Q' }, answer: { en: 'A' } }];

const METRICS = { unitsPerEm: 1000, ascent: 900, descent: -250, lineGap: 0, xWidthAvg: 500 };
const UPLOAD_FONT = {
  source: 'upload',
  family: 'Brand',
  style: 'sans',
  faces: [
    { path: branding('f400', 'woff2'), weight: 400 },
    { path: branding('f700', 'woff2'), weight: 700 }
  ],
  metrics: METRICS
};
const FONT_PATHS = UPLOAD_FONT.faces.map(({ path }) => path);

const IMAGES = {
  publisherLogo: { path: branding('a1', 'svg'), pathDark: branding('a2', 'svg') },
  favicon: { path: branding('b1') },
  poster: { path: branding('c1'), pathDark: branding('c2'), alt: { en: 'Poster', fi: 'Juliste' } },
  contestantPoster: { path: branding('d1') }
};
const PARTNER_A = '3f1c9a52-0000-4000-8000-000000009c01';
const PARTNER_B = '8b2d4e6f-0000-4000-8000-000000003f02';
const PARTNERS = [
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
const PARTNER_PATHS = [branding('p1', 'svg'), branding('p2', 'svg'), branding('p3'), branding('p4'), branding('p5')];
const IMAGE_PATHS = [
  branding('a1', 'svg'),
  branding('a2', 'svg'),
  branding('b1'),
  branding('c1'),
  branding('c2'),
  branding('d1')
];

/** A writer whose stored row is `customization` at `version`. */
function fakeWriter(
  customization: Record<string, unknown>,
  {
    version = VERSION as string | null,
    save = { type: 'saved', version: NEW_VERSION } as BrandingSaveOutcome,
    may = true
  } = {}
) {
  return {
    getBranding: vi.fn(async () => ({ type: 'ok' as const, customization, version })),
    saveBranding: vi.fn(async (_customization: StoredCustomization, _version: string | null) => save),
    uploadBrandingObject: vi.fn(async ({ path }: { path: string; bytes: Uint8Array; contentType: string }) => ({
      type: 'ok' as const,
      path
    })),
    removeBrandingObjects: vi.fn(async (_paths: ReadonlyArray<string>) => undefined),
    callerMayOnProject: vi.fn(async () => may)
  } satisfies BrandingWriter;
}

/** The public URL of a stored object. */
function url(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/public-assets/${path}`;
}

/** A form of string fields. */
function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** The colour form's fields for a light scheme and a derived dark one. */
function colourFields(light: Record<string, string> = LIGHT, expectedVersion = VERSION): Record<string, string> {
  return {
    expectedVersion,
    darkMode: 'derived',
    ...Object.fromEntries(Object.entries(light).map(([key, value]) => [`light.${key}`, value]))
  };
}

describe('loadBranding', () => {
  it('answers mayEdit false and reads nothing for a caller without project.edit_app_settings', async () => {
    const writer = fakeWriter({}, { may: false });
    expect(await loadBranding({ writer, supabaseUrl: SUPABASE_URL })).toEqual({ mayEdit: false, loadFailed: false });
    expect(writer.callerMayOnProject).toHaveBeenCalledWith('project.edit_app_settings');
    expect(writer.getBranding).not.toHaveBeenCalled();
  });

  it('answers loadFailed when the row cannot be read', async () => {
    const writer = fakeWriter({});
    writer.getBranding.mockResolvedValue({ type: 'failure' } as never);
    expect(await loadBranding({ writer, supabaseUrl: SUPABASE_URL })).toEqual({ mayEdit: true, loadFailed: true });
  });

  it('answers the default form values and no images for a project with no row', async () => {
    const writer = fakeWriter({}, { version: null });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    expect(data).toEqual({
      mayEdit: true,
      loadFailed: false,
      version: null,
      colours: themeFormValues(undefined),
      font: null,
      images: {
        publisherLogo: { url: null, urlDark: null, byLocale: {}, alt: null },
        favicon: { url: null, urlDark: null, byLocale: {}, alt: null },
        poster: { url: null, urlDark: null, byLocale: {}, alt: null },
        contestantPoster: { url: null, urlDark: null, byLocale: {}, alt: null },
        adminPoster: { url: null, urlDark: null, byLocale: {}, alt: null },
        shareImage: { url: null, urlDark: null, byLocale: {}, alt: null }
      },
      partnerLogos: [],
      customized: { colours: false, font: false, images: false, partnerLogos: false },
      invalidMembers: []
    });
  });

  it('answers the stored colours, font, images with their URLs and raw poster alts, and the version', async () => {
    const writer = fakeWriter({ theme: { light: LIGHT }, font: UPLOAD_FONT, ...IMAGES });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.version).toBe(VERSION);
    expect(data.colours).toEqual(themeFormValues({ light: LIGHT }));
    expect(data.font).toEqual({ source: 'upload', family: 'Brand', style: 'sans', faces: 2 });
    expect(data.images.publisherLogo).toEqual({
      url: url(branding('a1', 'svg')),
      urlDark: url(branding('a2', 'svg')),
      byLocale: {},
      alt: null
    });
    expect(data.images.poster).toEqual({
      url: url(branding('c1')),
      urlDark: url(branding('c2')),
      byLocale: {},
      alt: { en: 'Poster', fi: 'Juliste' }
    });
    expect(data.customized).toEqual({ colours: true, font: true, images: true, partnerLogos: false });
    expect(data.invalidMembers).toEqual([]);
  });

  it("answers each locale's replacement of the logo and a poster with its URLs", async () => {
    const writer = fakeWriter({
      publisherLogo: {
        path: branding('a1', 'svg'),
        byLocale: { sv: { path: branding('a3'), pathDark: branding('a4') } }
      },
      poster: { path: branding('c1'), byLocale: { fi: { path: branding('c3') } } }
    });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.images.publisherLogo.byLocale).toEqual({
      sv: { url: url(branding('a3')), urlDark: url(branding('a4')) }
    });
    expect(data.images.poster.byLocale).toEqual({ fi: { url: url(branding('c3')), urlDark: null } });
    expect(data.images.favicon.byLocale).toEqual({});
  });

  it('answers the admin poster, the share image and the partner logos with their URLs', async () => {
    const writer = fakeWriter({
      adminPoster: { path: branding('e1'), alt: { en: 'Admin' } },
      shareImage: { path: branding('e2'), alt: { fi: 'Jako' } },
      partnerLogos: PARTNERS
    });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.images.adminPoster).toEqual({
      url: url(branding('e1')),
      urlDark: null,
      byLocale: {},
      alt: { en: 'Admin' }
    });
    expect(data.images.shareImage).toEqual({
      url: url(branding('e2')),
      urlDark: null,
      byLocale: {},
      alt: { fi: 'Jako' }
    });
    expect(data.partnerLogos).toEqual([
      {
        id: PARTNER_A,
        url: url(branding('p1', 'svg')),
        urlDark: url(branding('p2', 'svg')),
        byLocale: { fi: { url: url(branding('p3')), urlDark: url(branding('p4')) } },
        alt: { en: 'Partner A' },
        href: 'https://example.org/a'
      },
      { id: PARTNER_B, url: url(branding('p5')), urlDark: null, byLocale: {}, alt: null, href: null }
    ]);
    expect(data.customized).toEqual({ colours: false, font: false, images: true, partnerLogos: true });
  });

  it('shows an invalid partner logo list as empty and names it', async () => {
    const writer = fakeWriter({ partnerLogos: [{ id: 'x', path: 7 }] });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.partnerLogos).toEqual([]);
    expect(data.invalidMembers.map(({ path }) => path.split('.')[0])).toContain('partnerLogos');
  });

  it('answers a stylesheet font with its URL', async () => {
    const font = { source: 'stylesheet', family: 'Web', style: 'serif', stylesheetUrl: 'https://fonts.example/a.css' };
    const data = await loadBranding({ writer: fakeWriter({ font }), supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.font).toEqual(font);
  });

  it('names every invalid member of the stored row and prefills nothing from an invalid theme', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops', theme: { light: { primary: 'red' } } });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.colours).toEqual(themeFormValues(undefined));
    expect(data.customized.colours).toBe(true);
    const members = data.invalidMembers.map(({ path }) => path.split('.')[0]);
    expect(members).toContain('contestantAppFAQ');
    expect(members).toContain('theme');
  });
});

describe('saveColours', () => {
  it('keeps the partner logos and removes none of their files', async () => {
    const writer = fakeWriter({ partnerLogos: PARTNERS });
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) });
    expect(result).toMatchObject({ ok: true });
    expect(writer.saveBranding).toHaveBeenCalledWith({ partnerLogos: PARTNERS, theme: { light: LIGHT } }, VERSION);
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('merges the theme into the stored row, keeping the other members, and saves at the posted version', async () => {
    const writer = fakeWriter({ translationOverrides: OVERRIDES, contestantAppFAQ: FAQ });
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'coloursSaved', version: NEW_VERSION } });
    expect(writer.saveBranding).toHaveBeenCalledWith(
      { translationOverrides: OVERRIDES, contestantAppFAQ: FAQ, theme: { light: LIGHT } },
      VERSION
    );
  });

  it('refuses a palette that fails contrast with the failing pairs the grid shows, and saves nothing', async () => {
    const writer = fakeWriter({});
    const light = { ...LIGHT, primary: '#ffffff' };
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields(light)) });
    const { failures } = evaluateTheme({ light });
    expect(failures.length).toBeGreaterThan(0);
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'contrast', failures } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('refuses a field that is not a colour, naming the field', async () => {
    const writer = fakeWriter({});
    const result = await saveColours({
      writer,
      projectId: PROJECT,
      form: formOf(colourFields({ ...LIGHT, accent: 'teal' }))
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', fields: { 'light.accent': 'invalidColor' } }
    });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('refuses to save over an invalid member outside the colours, naming it, and writes nothing', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops' });
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    if (result.ok || result.data.type !== 'invalidStored') throw new Error('expected invalidStored');
    expect(result.data.issues.map(({ path }) => path)).toEqual(['contestantAppFAQ']);
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('replaces an invalid stored theme', async () => {
    const writer = fakeWriter({ theme: { light: { primary: 'red' } } });
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) });
    expect(result).toMatchObject({ ok: true });
    expect(writer.saveBranding).toHaveBeenCalledWith({ theme: { light: LIGHT } }, VERSION);
  });

  it('answers 409 before any write when the row changed since the form was loaded', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('inserts with no version when the form was loaded with no row and there is still none', async () => {
    const writer = fakeWriter({}, { version: null });
    const result = await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields(LIGHT, '')) });
    expect(result).toMatchObject({ ok: true });
    expect(writer.saveBranding).toHaveBeenCalledWith({ theme: { light: LIGHT } }, null);
  });

  it.each([
    ['changed', 409, { type: 'changed' }],
    ['forbidden', 403, { type: 'forbidden' }],
    ['failure', 500, { type: 'error' }]
  ] as const)('answers the writer’s %s with %i', async (outcome, status, data) => {
    const writer = fakeWriter({}, { save: { type: outcome } });
    expect(await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) })).toEqual({
      ok: false,
      status,
      data
    });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('answers 500 when the row cannot be read', async () => {
    const writer = fakeWriter({});
    writer.getBranding.mockResolvedValue({ type: 'failure' } as never);
    expect(await saveColours({ writer, projectId: PROJECT, form: formOf(colourFields()) })).toEqual({
      ok: false,
      status: 500,
      data: { type: 'error' }
    });
  });
});

describe('reset', () => {
  it('removes the four image members and, once saved, exactly their objects', async () => {
    const writer = fakeWriter({
      theme: { light: LIGHT },
      font: UPLOAD_FONT,
      translationOverrides: OVERRIDES,
      ...IMAGES
    });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'images', expectedVersion: VERSION })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'resetImages', version: NEW_VERSION } });
    expect(writer.saveBranding).toHaveBeenCalledWith(
      { theme: { light: LIGHT }, font: UPLOAD_FONT, translationOverrides: OVERRIDES },
      VERSION
    );
    expect(writer.removeBrandingObjects).toHaveBeenCalledTimes(1);
    expect([...writer.removeBrandingObjects.mock.calls[0][0]].sort()).toEqual([...IMAGE_PATHS].sort());
  });

  it('removes the font and its face objects', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT, ...IMAGES });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'font', expectedVersion: VERSION })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'resetFont' } });
    expect(writer.saveBranding).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect([...writer.removeBrandingObjects.mock.calls[0][0]].sort()).toEqual([...FONT_PATHS].sort());
  });

  it('removes the theme and no object', async () => {
    const writer = fakeWriter({ theme: { light: LIGHT }, ...IMAGES });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'colours', expectedVersion: VERSION })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'resetColours' } });
    expect(writer.saveBranding).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('removes nothing when the write is refused', async () => {
    const writer = fakeWriter({ ...IMAGES }, { save: { type: 'changed' } });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'images', expectedVersion: VERSION })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('removes the partner logos and, once saved, every partner file', async () => {
    const writer = fakeWriter({ ...IMAGES, partnerLogos: PARTNERS });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'partnerLogos', expectedVersion: VERSION })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'resetPartnerLogos', version: NEW_VERSION } });
    expect(writer.saveBranding).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect([...writer.removeBrandingObjects.mock.calls[0][0]].sort()).toEqual([...PARTNER_PATHS].sort());
  });

  it('keeps every partner file when another group is reset', async () => {
    const writer = fakeWriter({ ...IMAGES, partnerLogos: PARTNERS });
    await reset({ writer, projectId: PROJECT, form: formOf({ group: 'images', expectedVersion: VERSION }) });
    expect(writer.saveBranding).toHaveBeenCalledWith({ partnerLogos: PARTNERS }, VERSION);
    const removed = writer.removeBrandingObjects.mock.calls.flatMap(([paths]) => [...paths]);
    expect(removed.filter((path) => PARTNER_PATHS.includes(path))).toEqual([]);
  });

  it('refuses an unknown group', async () => {
    const writer = fakeWriter({});
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'theme', expectedVersion: VERSION })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('refuses to reset while an invalid member lies outside the group', async () => {
    const writer = fakeWriter({ ...IMAGES, contestantAppFAQ: 'oops' });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'images', expectedVersion: VERSION })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });
});

/** The dev-seed branding assets: two static woff2 faces, SVG logos and PNG posters. */
const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../packages/dev-seed/src/assets/branding');

/** A file of a dev-seed asset, or of the given text. */
function fileOf(name: string, text?: string): File {
  return new File([text ?? new Uint8Array(readFileSync(join(ASSETS, name)))], name);
}

/** A form of string fields and files. */
function multipart(fields: Record<string, string | File>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** A fresh branding object path of this project with the given extension. */
function freshPath(ext: string): RegExp {
  return new RegExp(
    `^${PROJECT}/project/branding/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\\.${ext}$`
  );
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

const UNSAFE_SVG = '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.example/x.svg#a"/></svg>';

describe('saveFont', () => {
  const FONT_FIELDS = { expectedVersion: VERSION, fontSource: 'upload', fontStyle: 'serif', family: 'New Brand' };

  it('uploads a regular and a bold face after validating, stores them with the metrics and removes the old faces', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT, translationOverrides: OVERRIDES });
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('brand-700.woff2') })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'fontSaved', version: NEW_VERSION } });
    const paths = uploadedPaths(writer);
    expect(paths).toHaveLength(2);
    for (const path of paths) expect(path).toMatch(freshPath('woff2'));
    for (const [{ contentType }] of writer.uploadBrandingObject.mock.calls) expect(contentType).toBe('font/woff2');
    const next = saved(writer);
    expect(next.translationOverrides).toEqual(OVERRIDES);
    expect(next.font).toMatchObject({
      source: 'upload',
      family: 'New Brand',
      style: 'serif',
      faces: [
        { path: paths[0], weight: 400 },
        { path: paths[1], weight: 700 }
      ]
    });
    expect((next.font as { metrics: Record<string, number> }).metrics.unitsPerEm).toBeGreaterThan(0);
    expect(removedPaths(writer)).toEqual([...FONT_PATHS].sort());
  });

  it('refuses a regular face alone, naming the font, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    if (result.ok || result.data.type !== 'invalid') throw new Error('expected invalid');
    expect(result.data.issues?.every(({ path }) => path.startsWith('font'))).toBe(true);
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('refuses a file that is not a woff2, naming its slot, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('poster.png') })
    });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'file', reason: 'fontFile', file: 'bold' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('keeps the stored faces when only the name or the style changes', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT });
    const result = await saveFont({ writer, projectId: PROJECT, form: multipart(FONT_FIELDS) });
    expect(result).toMatchObject({ ok: true, data: { notice: 'fontSaved' } });
    expect(saved(writer).font).toEqual({ ...UPLOAD_FONT, family: 'New Brand', style: 'serif' });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('refuses an upload with no files and no stored upload font, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({ writer, projectId: PROJECT, form: multipart(FONT_FIELDS) });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'file', reason: 'fontWeights' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses a stylesheet URL that is not https', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, fontSource: 'stylesheet', stylesheetUrl: 'http://x' })
    });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'file', reason: 'stylesheetUrl' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('saves an https stylesheet font and removes the previous upload faces', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT });
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, fontSource: 'stylesheet', stylesheetUrl: 'https://fonts.example/a.css' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'fontSaved' } });
    expect(saved(writer).font).toEqual({
      source: 'stylesheet',
      family: 'New Brand',
      style: 'serif',
      stylesheetUrl: 'https://fonts.example/a.css'
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(removedPaths(writer)).toEqual([...FONT_PATHS].sort());
  });

  it('refuses an unknown font source', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, fontSource: 'cdn' })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });

  it('removes every new upload and answers 409 when the write finds the row changed', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT }, { save: { type: 'changed' } });
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('brand-700.woff2') })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(removedPaths(writer)).toEqual([...uploadedPaths(writer)].sort());
    expect(removedPaths(writer)).toHaveLength(2);
  });

  it('removes the uploads made so far and answers 500 when an upload fails', async () => {
    const writer = fakeWriter({});
    writer.uploadBrandingObject
      .mockResolvedValueOnce({ type: 'ok', path: '' })
      .mockResolvedValueOnce({ type: 'failure' } as never);
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: multipart({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('brand-700.woff2') })
    });
    expect(result).toEqual({ ok: false, status: 500, data: { type: 'error' } });
    expect(removedPaths(writer)).toEqual([uploadedPaths(writer)[0]]);
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });
});

describe('saveImage', () => {
  it('uploads a poster, stores its alt text without the empty locales and removes the replaced light image', async () => {
    const writer = fakeWriter({ poster: { path: branding('c1'), pathDark: branding('c2') }, contestantAppFAQ: FAQ });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({
        expectedVersion: VERSION,
        slot: 'poster',
        light: fileOf('poster.png'),
        'alt.en': 'A',
        'alt.fi': ' ',
        'alt.sv': 'C'
      })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'imageSaved', version: NEW_VERSION } });
    const [path] = uploadedPaths(writer);
    expect(path).toMatch(freshPath('png'));
    expect(writer.uploadBrandingObject.mock.calls[0][0].contentType).toBe('image/png');
    expect(saved(writer)).toEqual({
      contestantAppFAQ: FAQ,
      poster: { path, pathDark: branding('c2'), alt: { en: 'A', sv: 'C' } }
    });
    expect(removedPaths(writer)).toEqual([branding('c1')]);
  });

  it('stores an admin poster with its light and dark files and its alt text per locale', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({
        expectedVersion: VERSION,
        slot: 'adminPoster',
        light: fileOf('admin-poster.png'),
        dark: fileOf('admin-poster-dark.png'),
        'alt.en': 'Admin',
        'alt.fi': 'Ylläpito'
      })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'imageSaved' } });
    const [path, pathDark] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({ adminPoster: { path, pathDark, alt: { en: 'Admin', fi: 'Ylläpito' } } });
  });

  it('stores a share image with its alt text per locale', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'shareImage', light: fileOf('share.png'), 'alt.en': 'Share' })
    });
    expect(result).toMatchObject({ ok: true });
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({ shareImage: { path, alt: { en: 'Share' } } });
  });

  it('refuses a WebP share image as a file type the slot does not accept, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const webp = String.fromCharCode(...[...'RIFF'].map((c) => c.charCodeAt(0)), 0x24, 0, 0, 0) + 'WEBPVP8 ';
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'shareImage', light: fileOf('share.webp', webp) })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', file: 'light', slot: 'shareImage' }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('saves the alt text alone and keeps the stored files', async () => {
    const writer = fakeWriter({ poster: { path: branding('c1'), pathDark: branding('c2'), alt: { en: 'Old' } } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', 'alt.en': 'New', 'alt.fi': '' })
    });
    expect(result).toMatchObject({ ok: true });
    expect(saved(writer)).toEqual({ poster: { path: branding('c1'), pathDark: branding('c2'), alt: { en: 'New' } } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('stores a sanitised SVG logo with its content type', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'publisherLogo', light: fileOf('logo.svg') })
    });
    expect(result).toMatchObject({ ok: true });
    const [{ path, contentType }] = writer.uploadBrandingObject.mock.calls[0];
    expect(path).toMatch(freshPath('svg'));
    expect(contentType).toBe('image/svg+xml');
    expect(saved(writer)).toEqual({ publisherLogo: { path } });
  });

  it('refuses a dark image with no stored and no posted light one, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'favicon', dark: fileOf('favicon-dark.svg') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an SVG poster as a file type the slot does not accept, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', light: fileOf('logo.svg') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', file: 'light', slot: 'poster' }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unsafe SVG logo, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({
        expectedVersion: VERSION,
        slot: 'publisherLogo',
        light: fileOf('logo.svg'),
        dark: fileOf('evil.svg', UNSAFE_SVG)
      })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'svgUnsafe', file: 'dark', slot: 'publisherLogo' }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unknown slot', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'banner', light: fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('answers 409 before any upload when the row changed since the form was loaded', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', light: fileOf('poster.png') })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('removes the new uploads and answers 409 when the write finds the row changed', async () => {
    const writer = fakeWriter({}, { save: { type: 'changed' } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({
        expectedVersion: VERSION,
        slot: 'poster',
        light: fileOf('poster.png'),
        dark: fileOf('poster-dark.png')
      })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(uploadedPaths(writer)).toHaveLength(2);
    expect(removedPaths(writer)).toEqual([...uploadedPaths(writer)].sort());
  });

  it('refuses to save over an invalid member outside the images, and uploads nothing', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops' });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', light: fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });
});

describe('saveImage — replacements per locale', () => {
  it('stores a logo replacement for a locale beside the default, keeping the default files', async () => {
    const writer = fakeWriter({ publisherLogo: { path: branding('a1', 'svg'), pathDark: branding('a2', 'svg') } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({
        expectedVersion: VERSION,
        slot: 'publisherLogo',
        'locale.sv.light': fileOf('poster.png'),
        'locale.sv.dark': fileOf('admin-poster-dark.png')
      })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'imageSaved' } });
    const [light, dark] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({
      publisherLogo: {
        path: branding('a1', 'svg'),
        pathDark: branding('a2', 'svg'),
        byLocale: { sv: { path: light, pathDark: dark } }
      }
    });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it("keeps a poster's replacements when its default light image is replaced, and removes only the replaced file", async () => {
    const writer = fakeWriter({
      poster: { path: branding('c1'), byLocale: { fi: { path: branding('c3') } }, alt: { en: 'Old' } }
    });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', light: fileOf('poster.png'), 'alt.en': 'New' })
    });
    expect(result).toMatchObject({ ok: true });
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({
      poster: { path, byLocale: { fi: { path: branding('c3') } }, alt: { en: 'New' } }
    });
    expect(removedPaths(writer)).toEqual([branding('c1')]);
  });

  it("replaces a locale's light file and removes the old one, keeping that locale's dark file", async () => {
    const writer = fakeWriter({
      shareImage: { path: branding('e2'), byLocale: { fi: { path: branding('e3'), pathDark: branding('e4') } } }
    });
    await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'shareImage', 'locale.fi.light': fileOf('share.png') })
    });
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({
      shareImage: { path: branding('e2'), byLocale: { fi: { path, pathDark: branding('e4') } } }
    });
    expect(removedPaths(writer)).toEqual([branding('e3')]);
  });

  it("refuses a locale's dark file without a light one for that locale, and uploads nothing", async () => {
    const writer = fakeWriter({ poster: { path: branding('c1') } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', 'locale.fi.dark': fileOf('poster.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'poster.byLocale.fi.path', message: 'Expected a light image' }] }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('ignores a locale file posted for the favicon, which has one image', async () => {
    const writer = fakeWriter({ favicon: { path: branding('b1') } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'favicon', 'locale.fi.light': fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: true });
    expect(saved(writer)).toEqual({ favicon: { path: branding('b1') } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });
});

describe('removeImage — replacements per locale', () => {
  const stored = {
    publisherLogo: {
      path: branding('a1', 'svg'),
      byLocale: { fi: { path: branding('a3'), pathDark: branding('a4') }, sv: { path: branding('a5') } }
    }
  };

  it("removes a locale's replacement with its dark file", async () => {
    const writer = fakeWriter(stored);
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'publisherLogo', variant: 'locale.fi' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'imageRemoved' } });
    expect(saved(writer)).toEqual({
      publisherLogo: { path: branding('a1', 'svg'), byLocale: { sv: { path: branding('a5') } } }
    });
    expect(removedPaths(writer)).toEqual([branding('a3'), branding('a4')].sort());
  });

  it("removes a locale's dark file alone", async () => {
    const writer = fakeWriter(stored);
    await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'publisherLogo', variant: 'locale.fi.dark' })
    });
    expect(saved(writer)).toEqual({
      publisherLogo: {
        path: branding('a1', 'svg'),
        byLocale: { fi: { path: branding('a3') }, sv: { path: branding('a5') } }
      }
    });
    expect(removedPaths(writer)).toEqual([branding('a4')]);
  });

  it('drops byLocale with the last replacement', async () => {
    const writer = fakeWriter({ poster: { path: branding('c1'), byLocale: { sv: { path: branding('c3') } } } });
    await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', variant: 'locale.sv' })
    });
    expect(saved(writer)).toEqual({ poster: { path: branding('c1') } });
  });

  it('removes every replacement with the default light image', async () => {
    const writer = fakeWriter(stored);
    await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'publisherLogo', variant: 'light' })
    });
    expect(saved(writer)).toEqual({});
    expect(removedPaths(writer)).toEqual(
      [branding('a1', 'svg'), branding('a3'), branding('a4'), branding('a5')].sort()
    );
  });

  it.each([
    ['a locale with no replacement', { slot: 'publisherLogo', variant: 'locale.en' }],
    ['a dark file the locale does not hold', { slot: 'publisherLogo', variant: 'locale.sv.dark' }],
    ['an unsupported locale', { slot: 'publisherLogo', variant: 'locale.xx' }],
    ['the favicon', { slot: 'favicon', variant: 'locale.fi' }]
  ])('refuses %s', async (_, fields) => {
    const writer = fakeWriter({
      ...stored,
      favicon: { path: branding('b1'), byLocale: { fi: { path: branding('b2') } } }
    });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, ...fields })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });
});

describe('removeImage', () => {
  it('removes a light image with its dark variant, and both objects', async () => {
    const writer = fakeWriter({ ...IMAGES });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'publisherLogo', variant: 'light' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'imageRemoved', version: NEW_VERSION } });
    const { publisherLogo: _removed, ...rest } = IMAGES;
    expect(saved(writer)).toEqual(rest);
    expect(removedPaths(writer)).toEqual([branding('a1', 'svg'), branding('a2', 'svg')].sort());
  });

  it('removes a dark variant alone, and its object', async () => {
    const writer = fakeWriter({ ...IMAGES });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, slot: 'poster', variant: 'dark' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'imageRemoved' } });
    expect(saved(writer)).toEqual({
      ...IMAGES,
      poster: { path: branding('c1'), alt: { en: 'Poster', fi: 'Juliste' } }
    });
    expect(removedPaths(writer)).toEqual([branding('c2')]);
  });

  it.each([
    ['an unknown slot', { slot: 'banner', variant: 'light' }],
    ['an unknown variant', { slot: 'poster', variant: 'both' }]
  ])('refuses %s', async (_, fields) => {
    const writer = fakeWriter({ ...IMAGES });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: multipart({ expectedVersion: VERSION, ...fields })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveBranding).not.toHaveBeenCalled();
  });
});

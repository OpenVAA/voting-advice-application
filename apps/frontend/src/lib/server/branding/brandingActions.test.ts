/**
 * The branding page's load and actions over a fake writer: what the load answers, how a group's save merges into the stored customization and validates the whole, the refusals of an invalid form, a failing palette and an invalid member outside the group, lost-update protection, and which objects are removed after a write lands or does not.
 *
 * @vitest-environment node
 */
import { evaluateTheme } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { themeFormValues } from '#lib/admin/branding/themeForm.ts';
import { loadBranding, reset, saveColours } from './brandingActions';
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
    saveBranding: vi.fn(async () => save),
    uploadBrandingObject: vi.fn(async ({ path }: { path: string }) => ({ type: 'ok' as const, path })),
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
        publisherLogo: { url: null, urlDark: null, alt: null },
        favicon: { url: null, urlDark: null, alt: null },
        poster: { url: null, urlDark: null, alt: null },
        contestantPoster: { url: null, urlDark: null, alt: null }
      },
      customized: { colours: false, font: false, images: false },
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
      alt: null
    });
    expect(data.images.poster).toEqual({
      url: url(branding('c1')),
      urlDark: url(branding('c2')),
      alt: { en: 'Poster', fi: 'Juliste' }
    });
    expect(data.customized).toEqual({ colours: true, font: true, images: true });
    expect(data.invalidMembers).toEqual([]);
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

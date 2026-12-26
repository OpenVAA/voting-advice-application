/**
 * The branding page's actions over a fake writer: how a group's save merges into the stored customization and validates the whole, the refusals of an invalid form, a failing palette, an invalid member outside the group and a refused file, lost-update protection, that nothing is uploaded before every check has passed, and which objects are removed after a write lands or does not.
 *
 * @vitest-environment node
 */
import { afterEach, describe, expect, it } from 'vitest';
import { setProjectLocales } from '#lib/i18n/index.ts';
import {
  branding,
  fakeWriter,
  fileOf,
  formOf,
  IMAGES,
  LIGHT,
  NEW_VERSION,
  PARTNERS,
  PROJECT,
  removedPaths,
  saved,
  UPLOAD_FONT,
  uploadedPaths,
  VERSION
} from './branding.testUtils';
import { removeImage, reset, saveColors, saveFont, saveImage } from './brandingActions';

afterEach(() => {
  setProjectLocales(null);
});

const OVERRIDES = { 'translationKey.one': { en: 'One', fi: 'Yksi' } };
const FAQ = [{ question: { en: 'Q' }, answer: { en: 'A' } }];

const FONT_PATHS = UPLOAD_FONT.faces.map(({ path }) => path);

const PARTNER_PATHS = [branding('p1', 'svg'), branding('p2', 'svg'), branding('p3'), branding('p4'), branding('p5')];
const IMAGE_PATHS = [
  branding('a1', 'svg'),
  branding('a2', 'svg'),
  branding('b1'),
  branding('c1'),
  branding('c2'),
  branding('d1')
];

/** The colour form's fields for a light scheme and a derived dark one. */
function colorFields(light: Record<string, string> = LIGHT, expectedVersion = VERSION): Record<string, string> {
  return {
    expectedVersion,
    darkMode: 'derived',
    ...Object.fromEntries(Object.entries(light).map(([key, value]) => [`light.${key}`, value]))
  };
}

describe('saveColors', () => {
  it('keeps the partner logos and removes none of their files', async () => {
    const writer = fakeWriter({ partnerLogos: PARTNERS });
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) });
    expect(result).toMatchObject({ ok: true });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ partnerLogos: PARTNERS, theme: { light: LIGHT } }, VERSION);
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('merges the theme into the stored row, keeping the other members, and saves at the posted version', async () => {
    const writer = fakeWriter({ translationOverrides: OVERRIDES, contestantAppFAQ: FAQ });
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'colorsSaved', version: NEW_VERSION } });
    expect(writer.saveCustomization).toHaveBeenCalledWith(
      { translationOverrides: OVERRIDES, contestantAppFAQ: FAQ, theme: { light: LIGHT } },
      VERSION
    );
  });

  it('refuses a palette that fails contrast and saves nothing', async () => {
    const writer = fakeWriter({});
    const light = { ...LIGHT, primary: '#ffffff' };
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields(light)) });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'contrast' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses a field that is not a colour', async () => {
    const writer = fakeWriter({});
    const result = await saveColors({
      writer,
      projectId: PROJECT,
      form: formOf(colorFields({ ...LIGHT, accent: 'teal' }))
    });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses to save over an invalid member outside the colours, and writes nothing', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops' });
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('replaces an invalid stored theme', async () => {
    const writer = fakeWriter({ theme: { light: { primary: 'red' } } });
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) });
    expect(result).toMatchObject({ ok: true });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ theme: { light: LIGHT } }, VERSION);
  });

  it('answers 409 before any write when the row changed since the form was loaded', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('inserts with no version when the form was loaded with no row and there is still none', async () => {
    const writer = fakeWriter({}, { version: null });
    const result = await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields(LIGHT, '')) });
    expect(result).toMatchObject({ ok: true });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ theme: { light: LIGHT } }, null);
  });

  it.each([
    ['changed', 409, { type: 'changed' }],
    ['forbidden', 403, { type: 'forbidden' }],
    ['failure', 500, { type: 'error' }]
  ] as const)('answers the writer’s %s with %i', async (outcome, status, data) => {
    const writer = fakeWriter({}, { save: { type: outcome } });
    expect(await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) })).toEqual({
      ok: false,
      status,
      data
    });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('answers 500 when the row cannot be read', async () => {
    const writer = fakeWriter({});
    writer.getStoredCustomization.mockResolvedValue({ type: 'failure' } as never);
    expect(await saveColors({ writer, projectId: PROJECT, form: formOf(colorFields()) })).toEqual({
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
      form: formOf({ group: 'images' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'resetImages', version: NEW_VERSION } });
    expect(writer.saveCustomization).toHaveBeenCalledWith(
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
      form: formOf({ group: 'font' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'resetFont' } });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect([...writer.removeBrandingObjects.mock.calls[0][0]].sort()).toEqual([...FONT_PATHS].sort());
  });

  it('removes the theme and no object', async () => {
    const writer = fakeWriter({ theme: { light: LIGHT }, ...IMAGES });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'colors' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'resetColors' } });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('removes nothing when the write is refused', async () => {
    const writer = fakeWriter({ ...IMAGES }, { save: { type: 'changed' } });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'images' })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('removes the partner logos and, once saved, every partner file', async () => {
    const writer = fakeWriter({ ...IMAGES, partnerLogos: PARTNERS });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'partnerLogos' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'resetPartnerLogos', version: NEW_VERSION } });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect([...writer.removeBrandingObjects.mock.calls[0][0]].sort()).toEqual([...PARTNER_PATHS].sort());
  });

  it('removes the pages and, once saved, every page hero file', async () => {
    const pages = {
      about: {
        hero: {
          type: 'image',
          image: { path: branding('h1'), pathDark: branding('h2'), byLocale: { fi: { path: branding('h3') } } }
        }
      },
      results: { hero: { type: 'none' } }
    };
    const writer = fakeWriter({ ...IMAGES, pages });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'pages' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'resetPages', version: NEW_VERSION } });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ ...IMAGES }, VERSION);
    expect([...writer.removeBrandingObjects.mock.calls[0][0]].sort()).toEqual(
      [branding('h1'), branding('h2'), branding('h3')].sort()
    );
  });

  it('keeps every page hero file when another group is reset', async () => {
    const pages = { about: { hero: { type: 'image', image: { path: branding('h1'), pathDark: branding('h2') } } } };
    const writer = fakeWriter({ ...IMAGES, pages });
    await reset({ writer, projectId: PROJECT, form: formOf({ group: 'images' }) });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ pages }, VERSION);
    const removed = writer.removeBrandingObjects.mock.calls.flatMap(([paths]) => [...paths]);
    expect(removed).not.toContain(branding('h1'));
    expect(removed).not.toContain(branding('h2'));
  });

  it('keeps every partner file when another group is reset', async () => {
    const writer = fakeWriter({ ...IMAGES, partnerLogos: PARTNERS });
    await reset({ writer, projectId: PROJECT, form: formOf({ group: 'images' }) });
    expect(writer.saveCustomization).toHaveBeenCalledWith({ partnerLogos: PARTNERS }, VERSION);
    const removed = writer.removeBrandingObjects.mock.calls.flatMap(([paths]) => [...paths]);
    expect(removed.filter((path) => PARTNER_PATHS.includes(path))).toEqual([]);
  });

  it('refuses an unknown group', async () => {
    const writer = fakeWriter({});
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'theme' })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses to reset while an invalid member lies outside the group', async () => {
    const writer = fakeWriter({ ...IMAGES, contestantAppFAQ: 'oops' });
    const result = await reset({
      writer,
      projectId: PROJECT,
      form: formOf({ group: 'images' })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });
});

/** A fresh branding object path of this project with the given extension. */
function freshPath(ext: string): RegExp {
  return new RegExp(
    `^${PROJECT}/project/branding/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\\.${ext}$`
  );
}

const UNSAFE_SVG = '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.example/x.svg#a"/></svg>';

describe('saveFont', () => {
  const FONT_FIELDS = { fontSource: 'upload', fontStyle: 'serif', family: 'New Brand' };

  it('uploads a regular and a bold face after validating, stores them with the metrics and removes the old faces', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT, translationOverrides: OVERRIDES });
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('brand-700.woff2') })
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

  it('refuses a regular face alone for its missing weight, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2') })
    });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'fontSource', reason: 'fontWeights' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses a file that is not a woff2, naming its slot, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('poster.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fontFile', target: { kind: 'font', file: 'bold' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('keeps the stored faces when only the name or the style changes', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT });
    const result = await saveFont({ writer, projectId: PROJECT, form: formOf(FONT_FIELDS) });
    expect(result).toMatchObject({ ok: true, data: { notice: 'fontSaved' } });
    expect(saved(writer).font).toEqual({ ...UPLOAD_FONT, family: 'New Brand', style: 'serif' });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('refuses an upload with no files and no stored upload font, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({ writer, projectId: PROJECT, form: formOf(FONT_FIELDS) });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'fontSource', reason: 'fontWeights' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses a stylesheet URL that is not https', async () => {
    const writer = fakeWriter({});
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, fontSource: 'stylesheet', stylesheetUrl: 'http://x' })
    });
    expect(result).toEqual({ ok: false, status: 400, data: { type: 'fontSource', reason: 'stylesheetUrl' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('saves an https stylesheet font and removes the previous upload faces', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT });
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, fontSource: 'stylesheet', stylesheetUrl: 'https://fonts.example/a.css' })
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
      form: formOf({ ...FONT_FIELDS, fontSource: 'cdn' })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('removes every new upload and answers 409 when the write finds the row changed', async () => {
    const writer = fakeWriter({ font: UPLOAD_FONT }, { save: { type: 'changed' } });
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('brand-700.woff2') })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(removedPaths(writer)).toEqual([...uploadedPaths(writer)].sort());
    expect(removedPaths(writer)).toHaveLength(2);
  });

  it.each([
    ['fails', 'failure', 500, 'error'],
    ['has no room', 'storage-full', 422, 'storageFull']
  ])('removes the uploads made so far when an upload %s', async (_case, outcome, status, type) => {
    const writer = fakeWriter({});
    writer.uploadBrandingObject
      .mockResolvedValueOnce({ type: 'success', path: '' })
      .mockResolvedValueOnce({ type: outcome } as never);
    const result = await saveFont({
      writer,
      projectId: PROJECT,
      form: formOf({ ...FONT_FIELDS, regular: fileOf('brand-400.woff2'), bold: fileOf('brand-700.woff2') })
    });
    expect(result).toEqual({ ok: false, status, data: { type } });
    expect(removedPaths(writer)).toEqual([uploadedPaths(writer)[0]]);
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });
});

describe('saveImage', () => {
  it('uploads a poster, stores its alt text without the empty locales and removes the replaced light image', async () => {
    const writer = fakeWriter({ poster: { path: branding('c1'), pathDark: branding('c2') }, contestantAppFAQ: FAQ });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({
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
      form: formOf({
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
      form: formOf({ slot: 'shareImage', light: fileOf('share.png'), 'alt.en': 'Share' })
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
      form: formOf({ slot: 'shareImage', light: fileOf('share.webp', webp) })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', target: { kind: 'image', slot: 'shareImage', file: 'light' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('writes the alt text of the locales the project offers alone and keeps the stored text of the others', async () => {
    setProjectLocales(['en', 'sv']);
    const writer = fakeWriter({ poster: { path: branding('c1'), alt: { en: 'Old', fi: 'Juliste', sv: 'Gammal' } } });
    await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', 'alt.en': 'New', 'alt.sv': '', 'alt.fi': 'Ohi' })
    });
    expect(saved(writer)).toEqual({ poster: { path: branding('c1'), alt: { en: 'New', fi: 'Juliste' } } });
  });

  it('saves the alt text alone and keeps the stored files', async () => {
    const writer = fakeWriter({ poster: { path: branding('c1'), pathDark: branding('c2'), alt: { en: 'Old' } } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', 'alt.en': 'New', 'alt.fi': '' })
    });
    expect(result).toMatchObject({ ok: true });
    expect(saved(writer)).toEqual({ poster: { path: branding('c1'), pathDark: branding('c2'), alt: { en: 'New' } } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('keeps the stored size and focal point with a new dark file, and drops them with a new light one', async () => {
    const poster = { path: branding('c1'), width: 1200, height: 800, focalPoint: { x: 0.5, y: 0.25 } };
    const darkWriter = fakeWriter({ poster });
    await saveImage({
      writer: darkWriter,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', dark: fileOf('poster-dark.png') })
    });
    const [pathDark] = uploadedPaths(darkWriter);
    expect(saved(darkWriter)).toEqual({ poster: { ...poster, pathDark } });
    const lightWriter = fakeWriter({ poster });
    await saveImage({
      writer: lightWriter,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', light: fileOf('poster.png') })
    });
    const [path] = uploadedPaths(lightWriter);
    expect(saved(lightWriter)).toEqual({ poster: { path } });
  });

  it('stores a sanitised SVG logo with its content type', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'publisherLogo', light: fileOf('logo.svg') })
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
      form: formOf({ slot: 'favicon', dark: fileOf('favicon-dark.svg') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an SVG poster as a file type the slot does not accept, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', light: fileOf('logo.svg') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', target: { kind: 'image', slot: 'poster', file: 'light' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unsafe SVG logo, and uploads nothing', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({
        slot: 'publisherLogo',
        light: fileOf('logo.svg'),
        dark: fileOf('evil.svg', UNSAFE_SVG)
      })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'svgUnsafe', target: { kind: 'image', slot: 'publisherLogo', file: 'dark' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unknown slot', async () => {
    const writer = fakeWriter({});
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'banner', light: fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('answers 409 before any upload when the row changed since the form was loaded', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', light: fileOf('poster.png') })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('removes the new uploads and answers 409 when the write finds the row changed', async () => {
    const writer = fakeWriter({}, { save: { type: 'changed' } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({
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
      form: formOf({ slot: 'poster', light: fileOf('poster.png') })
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
      form: formOf({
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
      form: formOf({ slot: 'poster', light: fileOf('poster.png'), 'alt.en': 'New' })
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
      form: formOf({ slot: 'shareImage', 'locale.fi.light': fileOf('share.png') })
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
      form: formOf({ slot: 'poster', 'locale.fi.dark': fileOf('poster.png') })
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
      form: formOf({ slot: 'favicon', 'locale.fi.light': fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: true });
    expect(saved(writer)).toEqual({ favicon: { path: branding('b1') } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('keeps the replacement of a language the project does not offer, and ignores a file posted for it', async () => {
    setProjectLocales(['en', 'fi']);
    const byLocale = { sv: { path: branding('c4'), width: 40, height: 20 } };
    const writer = fakeWriter({ poster: { path: branding('c1'), byLocale } });
    await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({
        slot: 'poster',
        'locale.fi.light': fileOf('poster.png'),
        'locale.sv.light': fileOf('admin-poster.png')
      })
    });
    const [path, ...others] = uploadedPaths(writer);
    expect(others).toEqual([]);
    expect(saved(writer)).toEqual({ poster: { path: branding('c1'), byLocale: { ...byLocale, fi: { path } } } });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('names a refused file of a locale by its input', async () => {
    const writer = fakeWriter({ poster: { path: branding('c1') } });
    const result = await saveImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', 'locale.fi.light': fileOf('notes.png', 'text') })
    });
    expect(result).toMatchObject({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', target: { kind: 'image', slot: 'poster', file: 'locale.fi.light' } }
    });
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
      form: formOf({ slot: 'publisherLogo', variant: 'locale.fi.light' })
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
      form: formOf({ slot: 'publisherLogo', variant: 'locale.fi.dark' })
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
      form: formOf({ slot: 'poster', variant: 'locale.sv.light' })
    });
    expect(saved(writer)).toEqual({ poster: { path: branding('c1') } });
  });

  it('removes every replacement with the default light image', async () => {
    const writer = fakeWriter(stored);
    await removeImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'publisherLogo', variant: 'light' })
    });
    expect(saved(writer)).toEqual({});
    expect(removedPaths(writer)).toEqual(
      [branding('a1', 'svg'), branding('a3'), branding('a4'), branding('a5')].sort()
    );
  });

  it('keeps in storage a file another language still uses', async () => {
    const shared = branding('c5');
    const writer = fakeWriter({
      poster: { path: branding('c1'), byLocale: { fi: { path: shared }, sv: { path: shared } } }
    });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'poster', variant: 'locale.fi.light' })
    });
    expect(result).toMatchObject({ ok: true });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('refuses to remove the replacement of a language the project does not offer', async () => {
    setProjectLocales(['en', 'fi']);
    const writer = fakeWriter(stored);
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'publisherLogo', variant: 'locale.sv.light' })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it.each([
    ['a locale with no replacement', { slot: 'publisherLogo', variant: 'locale.en.light' }],
    ['a dark file the locale does not hold', { slot: 'publisherLogo', variant: 'locale.sv.dark' }],
    ['an unsupported locale', { slot: 'publisherLogo', variant: 'locale.xx.light' }],
    ['the favicon', { slot: 'favicon', variant: 'locale.fi.light' }]
  ])('refuses %s', async (_, fields) => {
    const writer = fakeWriter({
      ...stored,
      favicon: { path: branding('b1'), byLocale: { fi: { path: branding('b2') } } }
    });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: formOf({ ...fields })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });
});

describe('removeImage', () => {
  it('removes a light image with its dark variant, and both objects', async () => {
    const writer = fakeWriter({ ...IMAGES });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'publisherLogo', variant: 'light' })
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
      form: formOf({ slot: 'poster', variant: 'dark' })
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
    ['an unknown variant', { slot: 'poster', variant: 'both' }],
    ['a dark image that is not stored', { slot: 'contestantPoster', variant: 'dark' }],
    ['a dark image of a slot with none stored', { slot: 'shareImage', variant: 'dark' }]
  ])('refuses %s', async (_, fields) => {
    const writer = fakeWriter({ ...IMAGES });
    const result = await removeImage({
      writer,
      projectId: PROJECT,
      form: formOf({ ...fields })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalid' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });
});

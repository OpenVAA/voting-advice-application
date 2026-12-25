/**
 * The page hero actions over a fake writer: a save writes one page's image hero and keeps every other page, member and hero; a removal drops the page's hero, its dark image or a language's replacement; both refuse a stale version before any file is read, a refused file or a missing light image before anything is uploaded, and remove the files no longer referenced once the write lands.
 *
 * @vitest-environment node
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setProjectLocales } from '#lib/i18n/index.ts';
import {
  branding,
  fakeWriter,
  fileOf,
  formOf,
  NEW_VERSION,
  PROJECT,
  removedPaths,
  saved,
  uploadedPaths,
  VERSION
} from './branding.testUtils';
import { removePageHero, savePageHero } from './pageHeroActions';

afterEach(() => {
  setProjectLocales(null);
});

const VIDEO = {
  title: { en: 'Intro' },
  sources: ['/media/intro.webm'],
  poster: '/media/intro.jpg',
  captions: { en: '/media/intro.en.vtt' }
};
const INTRO_VIDEO = { hero: { type: 'video', video: VIDEO } };
const POSTER = { path: branding('c1'), alt: { en: 'Poster' } };
const ABOUT_IMAGE = {
  path: branding('h1'),
  pathDark: branding('h2'),
  alt: { en: 'About', fi: 'Tietoa' },
  byLocale: { fi: { path: branding('h3'), pathDark: branding('h4') } }
};

describe('savePageHero', () => {
  it("writes the page's image hero with its alt and keeps every other page and member", async () => {
    const writer = fakeWriter({ poster: POSTER, pages: { intro: INTRO_VIDEO } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', light: fileOf('poster.png'), 'alt.en': 'About us', 'alt.fi': 'Meistä' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'pageHeroSaved', version: NEW_VERSION } });
    const [path] = uploadedPaths(writer);
    expect(path.startsWith(`${PROJECT}/project/branding/`)).toBe(true);
    expect(saved(writer)).toEqual({
      poster: POSTER,
      pages: {
        intro: INTRO_VIDEO,
        about: { hero: { type: 'image', image: { path, alt: { en: 'About us', fi: 'Meistä' } } } }
      }
    });
    expect(writer.saveCustomization.mock.calls[0][1]).toBe(VERSION);
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it('keeps the stored alt text of a locale the project does not offer', async () => {
    setProjectLocales(['en', 'sv']);
    const light = { path: branding('h1'), alt: { en: 'About', fi: 'Tietoa' } };
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: light } } } });
    await savePageHero({ writer, projectId: PROJECT, form: formOf({ slot: 'aboutHero', 'alt.en': 'About us' }) });
    expect(saved(writer)).toEqual({
      pages: {
        about: {
          hero: { type: 'image', image: { path: branding('h1'), alt: { en: 'About us', fi: 'Tietoa' } } }
        }
      }
    });
  });

  it('a dark file alone keeps the light image and adds the dark one', async () => {
    const light = { path: branding('h1'), alt: { en: 'About' } };
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: light } } } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', dark: fileOf('poster-dark.png'), 'alt.en': 'About' })
    });
    expect(result).toMatchObject({ ok: true });
    const [pathDark] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({
      pages: { about: { hero: { type: 'image', image: { path: branding('h1'), pathDark, alt: { en: 'About' } } } } }
    });
  });

  it('keeps the stored size and focal point with a new dark file, and drops them with a new light one', async () => {
    const size = { width: 1200, height: 800, focalPoint: { x: 0.5, y: 0.25 } };
    const image = { path: branding('h1'), ...size };
    const pages = { about: { hero: { type: 'image', image } } };
    const darkWriter = fakeWriter({ pages });
    await savePageHero({
      writer: darkWriter,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', dark: fileOf('poster-dark.png') })
    });
    const [pathDark] = uploadedPaths(darkWriter);
    expect(saved(darkWriter)).toEqual({
      pages: { about: { hero: { type: 'image', image: { ...image, pathDark } } } }
    });
    const lightWriter = fakeWriter({ pages });
    await savePageHero({
      writer: lightWriter,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', light: fileOf('poster.png') })
    });
    const [path] = uploadedPaths(lightWriter);
    expect(saved(lightWriter)).toEqual({ pages: { about: { hero: { type: 'image', image: { path } } } } });
  });

  it('keeps a stored byLocale of the hero and removes the replaced light file once saved', async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', light: fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: true });
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({
      pages: {
        about: {
          hero: { type: 'image', image: { path, pathDark: branding('h2'), byLocale: ABOUT_IMAGE.byLocale } }
        }
      }
    });
    expect(removedPaths(writer)).toEqual([branding('h1')]);
  });

  it('stores a replacement for a language beside the default, keeping the default files and the other replacements', async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({
        slot: 'aboutHero',
        'locale.sv.light': fileOf('poster.png'),
        'locale.sv.dark': fileOf('poster-dark.png'),
        'alt.en': 'About',
        'alt.fi': 'Tietoa'
      })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'pageHeroSaved' } });
    const [path, pathDark] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({
      pages: {
        about: {
          hero: {
            type: 'image',
            image: { ...ABOUT_IMAGE, byLocale: { ...ABOUT_IMAGE.byLocale, sv: { path, pathDark } } }
          }
        }
      }
    });
    expect(writer.removeBrandingObjects).not.toHaveBeenCalled();
  });

  it("replaces a language's light file, keeping its dark one, and removes the old file", async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', 'locale.fi.light': fileOf('poster.png') })
    });
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toMatchObject({
      pages: { about: { hero: { image: { byLocale: { fi: { path, pathDark: branding('h4') } } } } } }
    });
    expect(removedPaths(writer)).toEqual([branding('h3')]);
  });

  it('keeps the replacement of a language the project does not offer, and ignores a file posted for it', async () => {
    setProjectLocales(['en', 'sv']);
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', 'locale.fi.light': fileOf('poster.png') })
    });
    expect(uploadedPaths(writer)).toEqual([]);
    expect(saved(writer)).toMatchObject({
      pages: { about: { hero: { image: { byLocale: ABOUT_IMAGE.byLocale } } } }
    });
  });

  it("refuses a language's dark file without a light one for that language, and uploads nothing", async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', 'locale.sv.dark': fileOf('poster-dark.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: {
        type: 'invalid',
        issues: [{ path: 'pages.about.hero.image.byLocale.sv.path', message: 'Expected a light image' }]
      }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('names a refused file of a language by its input, and uploads nothing', async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', 'locale.fi.light': fileOf('logo.svg') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', target: { kind: 'image', slot: 'aboutHero', file: 'locale.fi.light' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('replaces a video hero by an image when a light file is posted', async () => {
    const writer = fakeWriter({ pages: { intro: INTRO_VIDEO } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'introHero', light: fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: true });
    const [path] = uploadedPaths(writer);
    expect(saved(writer)).toEqual({ pages: { intro: { hero: { type: 'image', image: { path } } } } });
  });

  it('refuses a save over a video hero without a light file, at the hero image path', async () => {
    const writer = fakeWriter({ pages: { intro: INTRO_VIDEO } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'introHero', dark: fileOf('poster-dark.png') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'invalid', issues: [{ path: 'pages.intro.hero.image.path', message: 'Expected a light image' }] }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses a stale version before any file is read', async () => {
    const writer = fakeWriter({}, { version: NEW_VERSION });
    const light = fileOf('poster.png');
    const read = vi.spyOn(light, 'arrayBuffer');
    const result = await savePageHero({ writer, projectId: PROJECT, form: formOf({ slot: 'aboutHero', light }) });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(read).not.toHaveBeenCalled();
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an svg, naming the variant and the slot, before anything is uploaded', async () => {
    const writer = fakeWriter({});
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'resultsHero', light: fileOf('poster.png'), dark: fileOf('logo.svg') })
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { type: 'file', reason: 'fileType', target: { kind: 'image', slot: 'resultsHero', file: 'dark' } }
    });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('refuses an unknown slot', async () => {
    const writer = fakeWriter({});
    for (const slot of ['poster', 'about', '']) {
      const result = await savePageHero({
        writer,
        projectId: PROJECT,
        form: formOf({ slot, light: fileOf('poster.png') })
      });
      expect(result).toEqual({ ok: false, status: 400, data: { type: 'invalid' } });
    }
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses while an invalid member lies outside the pages group, and uploads nothing', async () => {
    const writer = fakeWriter({ contestantAppFAQ: 'oops' });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', light: fileOf('poster.png') })
    });
    expect(result).toMatchObject({ ok: false, status: 400, data: { type: 'invalidStored' } });
    expect(writer.uploadBrandingObject).not.toHaveBeenCalled();
  });

  it('removes the uploaded files when the write does not land', async () => {
    const writer = fakeWriter({}, { save: { type: 'changed' } });
    const result = await savePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', light: fileOf('poster.png') })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(removedPaths(writer)).toEqual(uploadedPaths(writer));
  });
});

describe('removePageHero', () => {
  it("the light image removes the page's hero, and the empty page and pages members with it", async () => {
    const writer = fakeWriter({ poster: POSTER, pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await removePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', variant: 'light' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'pageHeroRemoved', version: NEW_VERSION } });
    expect(saved(writer)).toEqual({ poster: POSTER });
    expect(removedPaths(writer)).toEqual([branding('h1'), branding('h2'), branding('h3'), branding('h4')].sort());
  });

  it("the light image keeps the other pages' heroes", async () => {
    const writer = fakeWriter({
      pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } }, intro: INTRO_VIDEO }
    });
    await removePageHero({ writer, projectId: PROJECT, form: formOf({ slot: 'aboutHero', variant: 'light' }) });
    expect(saved(writer)).toEqual({ pages: { intro: INTRO_VIDEO } });
  });

  it('the dark image removes only pathDark and its file', async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await removePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', variant: 'dark' })
    });
    expect(result).toMatchObject({ ok: true, data: { notice: 'imageRemoved' } });
    const { pathDark: _pathDark, ...rest } = ABOUT_IMAGE;
    expect(saved(writer)).toEqual({ pages: { about: { hero: { type: 'image', image: rest } } } });
    expect(removedPaths(writer)).toEqual([branding('h2')]);
  });

  it("a language's light image removes its replacement with its dark image, and byLocale with the last one", async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    const result = await removePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', variant: 'locale.fi.light' })
    });
    expect(result).toEqual({ ok: true, data: { type: 'saved', notice: 'imageRemoved', version: NEW_VERSION } });
    const { byLocale: _byLocale, ...rest } = ABOUT_IMAGE;
    expect(saved(writer)).toEqual({ pages: { about: { hero: { type: 'image', image: rest } } } });
    expect(removedPaths(writer)).toEqual([branding('h3'), branding('h4')].sort());
  });

  it("a language's dark image is removed alone", async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } });
    await removePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', variant: 'locale.fi.dark' })
    });
    expect(saved(writer)).toEqual({
      pages: {
        about: { hero: { type: 'image', image: { ...ABOUT_IMAGE, byLocale: { fi: { path: branding('h3') } } } } }
      }
    });
    expect(removedPaths(writer)).toEqual([branding('h4')]);
  });

  it('refuses an unknown slot or variant, a hero that is not an image and a dark image or replacement not stored', async () => {
    const writer = fakeWriter({
      pages: { about: { hero: { type: 'image', image: { path: branding('h1') } } }, intro: INTRO_VIDEO }
    });
    for (const fields of [
      { slot: 'poster', variant: 'light' },
      { slot: 'aboutHero', variant: 'middle' },
      { slot: 'introHero', variant: 'light' },
      { slot: 'infoHero', variant: 'light' },
      { slot: 'aboutHero', variant: 'dark' },
      { slot: 'aboutHero', variant: 'locale.fi.light' }
    ]) {
      const result = await removePageHero({ writer, projectId: PROJECT, form: formOf(fields) });
      expect(result).toEqual({ ok: false, status: 400, data: { type: 'invalid' } });
    }
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });

  it('refuses a stale version', async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: ABOUT_IMAGE } } } }, { version: null });
    const result = await removePageHero({
      writer,
      projectId: PROJECT,
      form: formOf({ slot: 'aboutHero', variant: 'light' })
    });
    expect(result).toEqual({ ok: false, status: 409, data: { type: 'changed' } });
    expect(writer.saveCustomization).not.toHaveBeenCalled();
  });
});

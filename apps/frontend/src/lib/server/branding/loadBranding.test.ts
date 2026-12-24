/**
 * The branding page's load over a fake writer: who may edit, a read that failed, the form values, images, page heroes, partner logos and font it answers for the stored row, and the invalid members it names.
 *
 * @vitest-environment node
 */
import { configureLogger } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { themeFormValues } from '#lib/admin/branding/themeForm.ts';
import {
  branding,
  fakeWriter,
  IMAGES,
  LIGHT,
  PARTNER_A,
  PARTNER_B,
  PARTNERS,
  UPLOAD_FONT,
  VERSION
} from './branding.testUtils';
import { loadBranding } from './loadBranding';
import type { LogRecord } from '@openvaa/app-shared';

const SUPABASE_URL = 'http://127.0.0.1:54321';

/** The public URL of a stored object. */
function url(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/public-assets/${path}`;
}

describe('loadBranding', () => {
  it('answers mayEdit false and reads nothing for a caller without project.edit_app_settings', async () => {
    const writer = fakeWriter({}, { may: false });
    expect(await loadBranding({ writer, supabaseUrl: SUPABASE_URL })).toEqual({ mayEdit: false, loadFailed: false });
    expect(writer.callerMayOnProject).toHaveBeenCalledWith('project.edit_app_settings');
    expect(writer.getStoredCustomization).not.toHaveBeenCalled();
  });

  it('denies and logs a permission check that did not complete', async () => {
    const writer = fakeWriter({});
    writer.callerMayOnProject.mockRejectedValue(new Error('network'));
    const records: Array<LogRecord> = [];
    configureLogger({ level: 'error', sink: (record) => records.push(record) });
    try {
      expect(await loadBranding({ writer, supabaseUrl: SUPABASE_URL })).toEqual({ mayEdit: false, loadFailed: false });
    } finally {
      configureLogger({ level: 'silent', sink: undefined });
    }
    expect(records).toMatchObject([{ severityText: 'ERROR', attributes: { call: 'user_can' } }]);
    expect(writer.getStoredCustomization).not.toHaveBeenCalled();
  });

  it('answers loadFailed when the row cannot be read', async () => {
    const writer = fakeWriter({});
    writer.getStoredCustomization.mockResolvedValue({ type: 'failure' } as never);
    expect(await loadBranding({ writer, supabaseUrl: SUPABASE_URL })).toEqual({ mayEdit: true, loadFailed: true });
  });

  it('answers the default form values and no images for a project with no row', async () => {
    const writer = fakeWriter({}, { version: null });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    expect(data).toEqual({
      mayEdit: true,
      loadFailed: false,
      version: null,
      colors: themeFormValues(undefined),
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
      pageHeroes: {
        aboutHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: undefined },
        infoHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: undefined },
        privacyHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: undefined },
        introHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: undefined },
        resultsHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: undefined }
      },
      customized: { colors: false, font: false, images: false, partnerLogos: false, pages: false },
      invalidMembers: []
    });
  });

  it('answers the stored colours, font, images with their URLs and raw poster alts, and the version', async () => {
    const writer = fakeWriter({ theme: { light: LIGHT }, font: UPLOAD_FONT, ...IMAGES });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.version).toBe(VERSION);
    expect(data.colors).toEqual(themeFormValues({ light: LIGHT }));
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
    expect(data.customized).toEqual({ colors: true, font: true, images: true, partnerLogos: false, pages: false });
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
    expect(data.customized).toEqual({ colors: false, font: false, images: true, partnerLogos: true, pages: false });
  });

  it('answers each page hero: an image with its URLs and alt, another type with its type and no URL', async () => {
    const writer = fakeWriter({
      pages: {
        about: {
          hero: {
            type: 'image',
            image: {
              path: branding('h1'),
              pathDark: branding('h2'),
              alt: { en: 'About' },
              byLocale: { fi: { path: branding('h3') } }
            }
          }
        },
        intro: {
          hero: {
            type: 'video',
            video: {
              title: { en: 'Intro' },
              sources: ['/media/i.webm'],
              poster: '/media/i.jpg',
              captions: { en: '/media/i.en.vtt' }
            }
          }
        },
        privacy: { hero: { type: 'none' } },
        results: { hero: { type: 'emoji' } }
      }
    });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.invalidMembers).toEqual([]);
    expect(data.pageHeroes).toEqual({
      aboutHero: {
        url: url(branding('h1')),
        urlDark: url(branding('h2')),
        byLocale: { fi: { url: url(branding('h3')), urlDark: null } },
        alt: { en: 'About' },
        heroType: 'image'
      },
      infoHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: undefined },
      privacyHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: 'none' },
      introHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: 'video' },
      resultsHero: { url: null, urlDark: null, byLocale: {}, alt: null, heroType: 'emoji' }
    });
    expect(data.customized.pages).toBe(true);
  });

  it('shows an invalid page hero as absent and names it', async () => {
    const writer = fakeWriter({ pages: { about: { hero: { type: 'image', image: { path: 7 } } } } });
    const data = await loadBranding({ writer, supabaseUrl: SUPABASE_URL });
    if (!data.mayEdit || data.loadFailed) throw new Error('expected a loaded page');
    expect(data.pageHeroes.aboutHero).toEqual({
      url: null,
      urlDark: null,
      byLocale: {},
      alt: null,
      heroType: undefined
    });
    expect(data.invalidMembers.map(({ path }) => path.split('.')[0])).toContain('pages');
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
    expect(data.colors).toEqual(themeFormValues(undefined));
    expect(data.customized.colors).toBe(true);
    const members = data.invalidMembers.map(({ path }) => path.split('.')[0]);
    expect(members).toContain('contestantAppFAQ');
    expect(members).toContain('theme');
  });
});

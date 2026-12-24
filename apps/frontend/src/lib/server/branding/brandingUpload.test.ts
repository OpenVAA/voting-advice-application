// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRANDING_FONT_PATH } from '@openvaa/app-shared';
import { readWoff2Metrics, WOFF2_MAX_BYTES } from '@openvaa/app-shared/fonts';
import { describe, expect, test, vi } from 'vitest';
import {
  BRANDING_CONTENT_TYPES,
  BRANDING_FORM_MAX_BYTES,
  brandingObjectPath,
  checkImageUpload,
  describeFontUpload,
  detectFileType,
  IMAGE_SLOT_RULES,
  PAGE_HERO_RULE,
  PARTNER_LOGO_FORM_MAX_BYTES,
  PARTNER_LOGO_RULES,
  referencedBrandingPaths
} from './brandingUpload';
import type { StoredCustomization } from '@openvaa/app-shared';
import type * as fonts from '@openvaa/app-shared/fonts';

vi.mock('@openvaa/app-shared/fonts', async (importOriginal) => {
  const original = await importOriginal<typeof fonts>();
  return { ...original, readWoff2Metrics: vi.fn(original.readWoff2Metrics) };
});

const BRANDING_ASSETS = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../packages/dev-seed/src/assets/branding'
);

function asset(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join(BRANDING_ASSETS, name)));
}

const KIB = 1024;
const MIB = 1024 * KIB;
const PROJECT_ID = '00000000-0000-0000-0000-000000000001';
const OTHER_PROJECT_ID = '00000000-0000-0000-0000-000000000002';

const PNG = asset('poster.png');
const WOFF2_400 = asset('brand-400.woff2');
const WOFF2_700 = asset('brand-700.woff2');
const LOGO_SVG = asset('logo.svg');
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP = new Uint8Array(
  [...'RIFF']
    .map((c) => c.charCodeAt(0))
    .concat(
      [0x24, 0, 0, 0],
      [...'WEBPVP8 '].map((c) => c.charCodeAt(0))
    )
);

/** A file of `size` bytes that starts with `signature`. */
function padded(signature: Uint8Array, size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set(signature.subarray(0, Math.min(signature.length, size)));
  return bytes;
}

describe('detectFileType', () => {
  test('names each binary type by its signature', () => {
    expect(detectFileType(PNG)).toBe('png');
    expect(detectFileType(JPEG)).toBe('jpeg');
    expect(detectFileType(WEBP)).toBe('webp');
    expect(detectFileType(WOFF2_400)).toBe('woff2');
  });

  test('names an svg by its parsed root', () => {
    expect(detectFileType(LOGO_SVG)).toBe('svg');
    expect(detectFileType(new TextEncoder().encode('<html xmlns="http://www.w3.org/1999/xhtml"/>'))).toBe('unknown');
  });

  test('random bytes and an empty file are unknown', () => {
    expect(detectFileType(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBe('unknown');
    expect(detectFileType(new Uint8Array(0))).toBe('unknown');
  });
});

describe('checkImageUpload', () => {
  test('a png named .svg is a png', () => {
    expect(checkImageUpload('publisherLogo', { name: 'logo.svg', bytes: PNG })).toEqual({
      type: 'ok',
      ext: 'png',
      contentType: 'image/png',
      bytes: PNG
    });
  });

  test('a poster refuses an svg', () => {
    expect(checkImageUpload('poster', { name: 'poster.svg', bytes: LOGO_SVG })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
    expect(checkImageUpload('contestantPoster', { name: 'poster.png', bytes: LOGO_SVG })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
  });

  test('a file of no accepted type is refused by type', () => {
    expect(checkImageUpload('favicon', { name: 'x.png', bytes: WOFF2_400 })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
  });

  test('each slot limits each type', () => {
    expect(checkImageUpload('favicon', { name: 'f.png', bytes: padded(PNG, 600 * KIB) })).toEqual({
      type: 'refused',
      reason: 'fileSize'
    });
    expect(checkImageUpload('favicon', { name: 'f.png', bytes: padded(PNG, 512 * KIB) }).type).toBe('ok');
    expect(checkImageUpload('publisherLogo', { name: 'l.jpg', bytes: padded(JPEG, 2 * MIB + 1) })).toEqual({
      type: 'refused',
      reason: 'fileSize'
    });
    expect(checkImageUpload('poster', { name: 'p.webp', bytes: padded(WEBP, 5 * MIB) }).type).toBe('ok');
    expect(checkImageUpload('poster', { name: 'p.webp', bytes: padded(WEBP, 5 * MIB + 1) })).toEqual({
      type: 'refused',
      reason: 'fileSize'
    });
  });

  test('an svg over its own limit is refused by size, under the raster limit', () => {
    const big = new TextEncoder().encode(
      `<svg xmlns="http://www.w3.org/2000/svg"><desc>${'x'.repeat(65 * KIB)}</desc><rect width="1" height="1"/></svg>`
    );
    expect(checkImageUpload('favicon', { name: 'f.svg', bytes: big })).toEqual({ type: 'refused', reason: 'fileSize' });
    expect(checkImageUpload('publisherLogo', { name: 'l.svg', bytes: big }).type).toBe('ok');
  });

  test('an svg logo is stored sanitised', () => {
    const source = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="1" height="1"/></svg>'
    );
    const result = checkImageUpload('publisherLogo', { name: 'logo.svg', bytes: source });
    expect(result).toMatchObject({ type: 'ok', ext: 'svg', contentType: 'image/svg+xml' });
    if (result.type !== 'ok') return;
    const stored = new TextDecoder().decode(result.bytes);
    expect(stored).not.toContain('onload');
    expect(stored).toContain('<rect');
  });

  test('an unsafe svg is refused as unsafe', () => {
    const source = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil/x.svg#a"/><rect width="1" height="1"/></svg>'
    );
    expect(checkImageUpload('favicon', { name: 'f.svg', bytes: source })).toEqual({
      type: 'refused',
      reason: 'svgUnsafe'
    });
  });

  test('a share image takes a png or a jpeg up to 2 MiB and refuses webp and svg', () => {
    expect(checkImageUpload('shareImage', { name: 's.webp', bytes: WEBP })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
    expect(checkImageUpload('shareImage', { name: 's.svg', bytes: LOGO_SVG })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
    expect(checkImageUpload('shareImage', { name: 's.png', bytes: padded(PNG, 2.5 * MIB) })).toEqual({
      type: 'refused',
      reason: 'fileSize'
    });
    expect(checkImageUpload('shareImage', { name: 's.jpg', bytes: padded(JPEG, 100 * 1000) }).type).toBe('ok');
    expect(checkImageUpload('shareImage', { name: 's.png', bytes: asset('share.png') }).type).toBe('ok');
  });

  test("an admin poster takes the posters' types and limit", () => {
    expect(IMAGE_SLOT_RULES.adminPoster).toEqual(IMAGE_SLOT_RULES.poster);
    expect(checkImageUpload('adminPoster', { name: 'p.svg', bytes: LOGO_SVG })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
  });

  test('a partner logo takes rasters up to 512 KiB and a sanitised svg up to 128 KiB', () => {
    expect(PARTNER_LOGO_RULES).toEqual({ png: 512 * KIB, jpeg: 512 * KIB, webp: 512 * KIB, svg: 128 * KIB });
    expect(checkImageUpload('partnerLogo', { name: 'p.png', bytes: padded(PNG, 600 * KIB) })).toEqual({
      type: 'refused',
      reason: 'fileSize'
    });
    const svg = new TextEncoder().encode(
      `<svg xmlns="http://www.w3.org/2000/svg"><desc>${'x'.repeat(50 * KIB)}</desc><rect width="1" height="1"/></svg>`
    );
    expect(checkImageUpload('partnerLogo', { name: 'p.svg', bytes: svg })).toMatchObject({ type: 'ok', ext: 'svg' });
    expect(checkImageUpload('partnerLogo', { name: 'p.svg', bytes: asset('partner-a.svg') }).type).toBe('ok');
  });

  test("a page hero takes the posters' types and limit and refuses an svg", () => {
    expect(checkImageUpload('aboutHero', { name: 'hero.png', bytes: PNG }).type).toBe('ok');
    expect(checkImageUpload('resultsHero', { name: 'h.webp', bytes: padded(WEBP, 5 * MIB) }).type).toBe('ok');
    expect(checkImageUpload('introHero', { name: 'h.jpg', bytes: padded(JPEG, 5 * MIB) }).type).toBe('ok');
    expect(checkImageUpload('aboutHero', { name: 'hero.svg', bytes: LOGO_SVG })).toEqual({
      type: 'refused',
      reason: 'fileType'
    });
    expect(checkImageUpload('infoHero', { name: 'h.png', bytes: padded(PNG, 5 * MIB + 1) })).toEqual({
      type: 'refused',
      reason: 'fileSize'
    });
    expect(PAGE_HERO_RULE).toEqual(IMAGE_SLOT_RULES.poster);
  });

  test('the rules accept svg for the logo and the favicon only', () => {
    expect(Object.keys(IMAGE_SLOT_RULES.publisherLogo)).toContain('svg');
    expect(Object.keys(IMAGE_SLOT_RULES.favicon)).toContain('svg');
    expect(Object.keys(IMAGE_SLOT_RULES.poster)).not.toContain('svg');
    expect(Object.keys(IMAGE_SLOT_RULES.contestantPoster)).not.toContain('svg');
  });
});

describe('describeFontUpload', () => {
  test('a regular and a bold file become static 400 and 700 faces with the regular metrics', () => {
    const result = describeFontUpload({
      regular: { name: 'brand-400.woff2', bytes: WOFF2_400 },
      bold: { name: 'brand-700.woff2', bytes: WOFF2_700 }
    });
    expect(result.type).toBe('ok');
    if (result.type !== 'ok') return;
    expect(result.faces).toMatchObject([
      { slot: 'regular', weight: 400, italic: false },
      { slot: 'bold', weight: 700, italic: false }
    ]);
    expect(result.faces[0].bytes).toBe(WOFF2_400);
    const { unitsPerEm, ascent, descent, lineGap, xWidthAvg } = readWoff2Metrics(WOFF2_400, 'brand-400.woff2');
    expect(result.metrics).toEqual({ unitsPerEm, ascent, descent, lineGap, xWidthAvg });
  });

  test('the italic slots are italic', () => {
    const result = describeFontUpload({
      regular: { name: 'r.woff2', bytes: WOFF2_400 },
      italic: { name: 'i.woff2', bytes: WOFF2_400 },
      boldItalic: { name: 'bi.woff2', bytes: WOFF2_700 }
    });
    expect(result.type).toBe('ok');
    if (result.type !== 'ok') return;
    expect(result.faces).toMatchObject([
      { slot: 'regular', weight: 400, italic: false },
      { slot: 'italic', weight: 400, italic: true },
      { slot: 'boldItalic', weight: 700, italic: true }
    ]);
  });

  test('a variable file takes its weight range', () => {
    const original = readWoff2Metrics(WOFF2_400, 'r.woff2');
    vi.mocked(readWoff2Metrics).mockReturnValueOnce({ ...original, wghtRange: { min: 100, max: 900 } });
    const result = describeFontUpload({ regular: { name: 'variable.woff2', bytes: WOFF2_400 } });
    expect(result.type).toBe('ok');
    if (result.type !== 'ok') return;
    expect(result.faces).toMatchObject([{ slot: 'regular', weight: { min: 100, max: 900 }, italic: false }]);
  });

  test('a file that is not a woff2 is refused, naming its slot', () => {
    expect(
      describeFontUpload({
        regular: { name: 'brand-400.woff2', bytes: WOFF2_400 },
        bold: { name: 'bold.woff2', bytes: PNG }
      })
    ).toEqual({ type: 'refused', reason: 'fontFile', file: 'bold' });
  });

  test('a truncated woff2 is refused, naming its slot', () => {
    expect(describeFontUpload({ regular: { name: 'r.woff2', bytes: WOFF2_400.subarray(0, 100) } })).toEqual({
      type: 'refused',
      reason: 'fontFile',
      file: 'regular'
    });
  });

  test('a woff2 over the size limit is refused before it is read', () => {
    vi.mocked(readWoff2Metrics).mockClear();
    expect(describeFontUpload({ regular: { name: 'r.woff2', bytes: padded(WOFF2_400, WOFF2_MAX_BYTES + 1) } })).toEqual(
      { type: 'refused', reason: 'fileSize', file: 'regular' }
    );
    expect(readWoff2Metrics).not.toHaveBeenCalled();
  });

  test('a set without a regular file is refused', () => {
    expect(describeFontUpload({ bold: { name: 'b.woff2', bytes: WOFF2_700 } })).toEqual({
      type: 'refused',
      reason: 'fontWeights'
    });
    expect(describeFontUpload({})).toEqual({ type: 'refused', reason: 'fontWeights' });
  });
});

describe('brandingObjectPath', () => {
  test('builds a fresh lowercase uuid path under the project branding prefix', () => {
    const png = brandingObjectPath(PROJECT_ID, 'png');
    expect(png).toMatch(
      new RegExp(`^${PROJECT_ID}/project/branding/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.png$`)
    );
    expect(brandingObjectPath(PROJECT_ID, 'png')).not.toBe(png);
    expect(brandingObjectPath(PROJECT_ID, 'woff2')).toMatch(BRANDING_FONT_PATH);
  });

  test('refuses a project id that is not a lowercase uuid', () => {
    expect(() => brandingObjectPath('../x', 'png')).toThrow();
    expect(() => brandingObjectPath(PROJECT_ID.toUpperCase().replace(/0/g, 'A'), 'png')).toThrow();
  });

  test('every extension has a content type', () => {
    expect(BRANDING_CONTENT_TYPES).toEqual({
      png: 'image/png',
      jpg: 'image/jpeg',
      webp: 'image/webp',
      svg: 'image/svg+xml',
      woff2: 'font/woff2'
    });
  });
});

describe('referencedBrandingPaths', () => {
  const prefix = `${PROJECT_ID}/project/branding`;
  const customization: StoredCustomization = {
    publisherLogo: { path: `${prefix}/a.svg`, pathDark: `${prefix}/b.svg` },
    favicon: { path: `${prefix}/c.png` },
    poster: { path: `${prefix}/d.png`, pathDark: `${OTHER_PROJECT_ID}/project/branding/e.png` },
    contestantPoster: null,
    font: {
      source: 'upload',
      family: 'Brand',
      style: 'sans',
      faces: [
        { path: `${prefix}/f.woff2`, weight: 400 },
        { path: `${prefix}/g.woff2`, weight: 700 }
      ],
      metrics: { unitsPerEm: 1000, ascent: 900, descent: -200, lineGap: 0, xWidthAvg: 500 }
    }
  };

  test('lists every image and font face path under the project branding prefix', () => {
    expect([...referencedBrandingPaths(customization, PROJECT_ID)].sort()).toEqual(
      ['a.svg', 'b.svg', 'c.png', 'd.png', 'f.woff2', 'g.woff2'].map((name) => `${prefix}/${name}`)
    );
  });

  test("lists the locale replacements of the logo and the posters, and only the project's own", () => {
    const localized: StoredCustomization = {
      publisherLogo: {
        path: `${prefix}/a.svg`,
        byLocale: { sv: { path: `${prefix}/h.svg`, pathDark: `${prefix}/i.svg` } }
      },
      shareImage: {
        path: `${prefix}/d.png`,
        byLocale: { fi: { path: `${prefix}/j.png` }, en: { path: `${OTHER_PROJECT_ID}/project/branding/k.png` } }
      }
    };
    expect([...referencedBrandingPaths(localized, PROJECT_ID)].sort()).toEqual(
      ['a.svg', 'd.png', 'h.svg', 'i.svg', 'j.png'].map((name) => `${prefix}/${name}`)
    );
  });

  test('a stylesheet font and an empty customization reference nothing', () => {
    expect(
      referencedBrandingPaths(
        { font: { source: 'stylesheet', family: 'X', style: 'serif', stylesheetUrl: 'https://x/a.css' } },
        PROJECT_ID
      ).size
    ).toBe(0);
    expect(referencedBrandingPaths({}, PROJECT_ID).size).toBe(0);
  });

  test("lists every partner logo path: light, dark and each locale's light and dark", () => {
    const withPartners = {
      partnerLogos: [
        {
          id: '3f1c9a52-0000-4000-8000-000000009c01',
          path: `${prefix}/p1.svg`,
          pathDark: `${prefix}/p1d.svg`,
          byLocale: { fi: { path: `${prefix}/p1fi.png`, pathDark: `${prefix}/p1fid.png` } }
        },
        {
          id: '8b2d4e6f-0000-4000-8000-000000003f02',
          path: `${prefix}/p2.png`,
          byLocale: { sv: { path: `${OTHER_PROJECT_ID}/project/branding/x.png` } }
        }
      ]
    };
    expect([...referencedBrandingPaths(withPartners, PROJECT_ID)].sort()).toEqual(
      ['p1.svg', 'p1d.svg', 'p1fi.png', 'p1fid.png', 'p2.png'].map((name) => `${prefix}/${name}`)
    );
    expect(referencedBrandingPaths({ partnerLogos: 'oops' }, PROJECT_ID).size).toBe(0);
    expect(referencedBrandingPaths({ partnerLogos: [null, { byLocale: 'x' }] }, PROJECT_ID).size).toBe(0);
  });

  test("lists every image page hero's light, dark and per-locale paths and nothing of a video hero", () => {
    const withHeroes = {
      pages: {
        about: {
          hero: {
            type: 'image',
            image: {
              path: `${prefix}/h1.png`,
              pathDark: `${prefix}/h1d.png`,
              byLocale: {
                fi: { path: `${prefix}/h1fi.png`, pathDark: `${prefix}/h1fid.png` },
                sv: { path: `${OTHER_PROJECT_ID}/project/branding/x.png` }
              }
            }
          }
        },
        intro: {
          hero: {
            type: 'video',
            video: { path: `${prefix}/v.mp4`, poster: `${prefix}/vp.png` }
          }
        },
        results: { hero: { type: 'none' } }
      }
    };
    expect([...referencedBrandingPaths(withHeroes, PROJECT_ID)].sort()).toEqual(
      ['h1.png', 'h1d.png', 'h1fi.png', 'h1fid.png'].map((name) => `${prefix}/${name}`)
    );
    expect(referencedBrandingPaths({ pages: 'oops' }, PROJECT_ID).size).toBe(0);
    expect(
      referencedBrandingPaths({ pages: { about: null, info: { hero: { type: 'image', image: 'x' } } } }, PROJECT_ID)
        .size
    ).toBe(0);
  });

  test('reads the string paths of a row out of shape and ignores what is not a path', () => {
    const stored: Record<string, unknown> = {
      publisherLogo: { path: `${prefix}/a.svg`, width: 'wide' },
      favicon: 'oops',
      poster: { path: 7, pathDark: `${prefix}/b.png` },
      font: { source: 'upload', faces: [{ path: `${prefix}/c.woff2`, weight: 300 }, 'x', null] }
    };
    expect([...referencedBrandingPaths(stored, PROJECT_ID)].sort()).toEqual(
      ['a.svg', 'b.png', 'c.woff2'].map((name) => `${prefix}/${name}`)
    );
    expect(referencedBrandingPaths({ font: { source: 'upload', faces: 'x' } }, PROJECT_ID).size).toBe(0);
  });
});

describe('BRANDING_FORM_MAX_BYTES', () => {
  test('fits four font faces or a light and a dark poster, plus a 256 KiB margin', () => {
    expect(BRANDING_FORM_MAX_BYTES).toBe(Math.max(4 * WOFF2_MAX_BYTES, 2 * IMAGE_SLOT_RULES.poster.png!) + 256 * KIB);
  });
});

describe('PARTNER_LOGO_FORM_MAX_BYTES', () => {
  test('fits sixteen partner logo files plus a 256 KiB margin', () => {
    expect(PARTNER_LOGO_FORM_MAX_BYTES).toBe(16 * PARTNER_LOGO_RULES.png! + 256 * KIB);
  });
});

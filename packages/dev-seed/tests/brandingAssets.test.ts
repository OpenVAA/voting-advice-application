/**
 * Branding asset inventory lock.
 *
 * Fails if the branding directory gains or loses a file, a font is not WOFF2, a poster or the raster logo is not PNG, an SVG lacks its `data-brand-variant`, or the licence trail is missing.
 *
 * contract: pure I/O via `node:fs`. No Supabase imports.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const BRANDING_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'branding');

const EXPECTED_FILES = [
  'LICENSE.md',
  'OFL.txt',
  'admin-poster-dark.png',
  'admin-poster.png',
  'brand-400.woff2',
  'brand-700.woff2',
  'contestant-poster.png',
  'favicon-dark.svg',
  'favicon.svg',
  'logo-dark.svg',
  'logo.png',
  'logo.svg',
  'partner-a-dark.svg',
  'partner-a.svg',
  'partner-b-fi.png',
  'partner-b.png',
  'poster-dark.png',
  'poster.png',
  'share.png'
];

/** The files the front-page dataset added, each named in the licence trail. */
const FRONT_PAGE_FILES = [
  'admin-poster-dark.png',
  'admin-poster.png',
  'contestant-poster.png',
  'partner-a-dark.svg',
  'partner-a.svg',
  'partner-b-fi.png',
  'partner-b.png',
  'share.png'
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const SVG_VARIANTS: Record<string, 'light' | 'dark'> = {
  'logo.svg': 'light',
  'logo-dark.svg': 'dark',
  'favicon.svg': 'light',
  'favicon-dark.svg': 'dark',
  'partner-a.svg': 'light',
  'partner-a-dark.svg': 'dark'
};

function read(file: string): Buffer {
  return readFileSync(join(BRANDING_DIR, file));
}

describe('branding assets', () => {
  it('contains exactly the listed files', () => {
    expect(readdirSync(BRANDING_DIR).sort()).toEqual([...EXPECTED_FILES].sort());
  });

  it('every font starts with the wOF2 signature', () => {
    for (const file of ['brand-400.woff2', 'brand-700.woff2'])
      expect(read(file).subarray(0, 4).toString('latin1')).toBe('wOF2');
  });

  it('every poster is a PNG, and the two differ', () => {
    for (const file of ['poster.png', 'poster-dark.png'])
      expect(read(file).subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
    expect(read('poster.png').equals(read('poster-dark.png'))).toBe(false);
  });

  it('every front-page poster is a PNG, each different from the voter posters and from each other', () => {
    const posters = [
      'admin-poster.png',
      'admin-poster-dark.png',
      'contestant-poster.png',
      'poster.png',
      'poster-dark.png'
    ];
    for (const file of posters) expect(read(file).subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
    const distinct = new Set(posters.map((file) => read(file).toString('base64')));
    expect(distinct.size).toBe(posters.length);
  });

  it('the share image is a PNG of 1200 x 630', () => {
    const bytes = read('share.png');
    expect(bytes.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('the two raster partner logos are PNGs and differ', () => {
    for (const file of ['partner-b.png', 'partner-b-fi.png'])
      expect(read(file).subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
    expect(read('partner-b.png').equals(read('partner-b-fi.png'))).toBe(false);
  });

  it('every front-page PNG is under 200 KB', () => {
    for (const file of FRONT_PAGE_FILES.filter((name) => name.endsWith('.png')))
      expect(read(file).byteLength, file).toBeLessThan(200 * 1024);
  });

  it('no SVG holds a script or an external reference', () => {
    for (const file of Object.keys(SVG_VARIANTS)) {
      const text = read(file).toString('utf8');
      expect(text, file).not.toMatch(/<script|href=|url\(/i);
    }
  });

  it('LICENSE.md names every front-page file', () => {
    const licence = read('LICENSE.md').toString('utf8');
    for (const file of FRONT_PAGE_FILES) expect(licence, file).toContain(`\`${file}\``);
  });

  it('the raster logo is a PNG 48 px high', () => {
    const bytes = read('logo.png');
    expect(bytes.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
    expect(bytes.readUInt32BE(20)).toBe(48);
  });

  it('every SVG has a viewBox and its own data-brand-variant', () => {
    for (const [file, variant] of Object.entries(SVG_VARIANTS)) {
      const text = read(file).toString('utf8');
      expect(text).toContain('<svg');
      expect(text).toMatch(/viewBox="[^"]+"/);
      expect(text).toContain(`data-brand-variant="${variant}"`);
      expect(text).not.toContain(`data-brand-variant="${variant === 'light' ? 'dark' : 'light'}"`);
    }
  });

  it('every logo has a title', () => {
    for (const file of ['logo.svg', 'logo-dark.svg', 'partner-a.svg', 'partner-a-dark.svg'])
      expect(read(file).toString('utf8')).toMatch(/<title>[^<]+<\/title>/);
  });

  it('OFL.txt and LICENSE.md are present and non-empty', () => {
    for (const file of ['OFL.txt', 'LICENSE.md']) expect(read(file).byteLength).toBeGreaterThan(0);
  });
});

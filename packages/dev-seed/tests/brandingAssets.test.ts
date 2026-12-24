/**
 * The rules every file of the branding assets directory follows.
 *
 * Each asset is named in `LICENSE.md` and is what its extension says; a PNG is small, and an SVG has a `viewBox`, the `data-brand-variant` of its name, no script and no external reference. The images a spec tells apart differ, and the share image and the raster logo have the sizes their uses need.
 *
 * contract: pure I/O via `node:fs`. No Supabase imports.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const BRANDING_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'branding');

const LICENCE_FILES = ['LICENSE.md', 'OFL.txt'];

/** Every asset of the directory, the licence files apart. */
const ASSETS = readdirSync(BRANDING_DIR).filter((file) => !LICENCE_FILES.includes(file));

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function read(file: string): Buffer {
  return readFileSync(join(BRANDING_DIR, file));
}

/** The assets with an extension, of which there must be some for a check over them to mean anything. */
function assetsOf(extension: string): Array<string> {
  const files = ASSETS.filter((file) => file.endsWith(extension));
  expect(files, extension).not.toEqual([]);
  return files;
}

describe('branding assets', () => {
  it('OFL.txt and LICENSE.md are present and non-empty', () => {
    for (const file of LICENCE_FILES) expect(read(file).byteLength).toBeGreaterThan(0);
  });

  it('LICENSE.md names every asset', () => {
    const licence = read('LICENSE.md').toString('utf8');
    for (const file of ASSETS) expect(licence, file).toContain(`\`${file}\``);
  });

  it('every font has the wOF2 signature', () => {
    for (const file of assetsOf('.woff2')) expect(read(file).subarray(0, 4).toString('latin1'), file).toBe('wOF2');
  });

  it('every PNG has the PNG signature and is under 200 KB', () => {
    for (const file of assetsOf('.png')) {
      const bytes = read(file);
      expect(bytes.subarray(0, 8).equals(PNG_MAGIC), file).toBe(true);
      expect(bytes.byteLength, file).toBeLessThan(200 * 1024);
    }
  });

  it('every SVG has a viewBox, its own data-brand-variant, no script and no external reference', () => {
    for (const file of assetsOf('.svg')) {
      const text = read(file).toString('utf8');
      const [variant, other] = file.endsWith('-dark.svg') ? ['dark', 'light'] : ['light', 'dark'];
      expect(text, file).toMatch(/<svg[^>]*viewBox="[^"]+"/);
      expect(text, file).toContain(`data-brand-variant="${variant}"`);
      expect(text, file).not.toContain(`data-brand-variant="${other}"`);
      expect(text, file).not.toMatch(/<script|href=|url\(/i);
    }
  });

  it('every logo has a title', () => {
    for (const file of ['logo.svg', 'logo-dark.svg', 'partner-a.svg', 'partner-a-dark.svg'])
      expect(read(file).toString('utf8')).toMatch(/<title>[^<]+<\/title>/);
  });

  it('the posters all differ', () => {
    const posters = [
      'admin-poster.png',
      'admin-poster-dark.png',
      'contestant-poster.png',
      'poster.png',
      'poster-dark.png'
    ];
    const distinct = new Set(posters.map((file) => read(file).toString('base64')));
    expect(distinct.size).toBe(posters.length);
  });

  it('the two raster partner logos differ', () => {
    expect(read('partner-b.png').equals(read('partner-b-fi.png'))).toBe(false);
  });

  it('the share image is 1200 x 630', () => {
    const bytes = read('share.png');
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('the raster logo is 48 px high', () => {
    expect(read('logo.png').readUInt32BE(20)).toBe(48);
  });
});

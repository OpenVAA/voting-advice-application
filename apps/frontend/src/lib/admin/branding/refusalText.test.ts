import { afterEach, describe, expect, it } from 'vitest';
import { setProjectLocales } from '#lib/i18n/index.ts';
import { refusalText } from './refusalText';
import type { BrandingActionFailure } from './brandingAction.type';

const KEY = 'adminApp.branding';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

function textOf(body: BrandingActionFailure | undefined, status = 400, formData = new FormData()): string {
  return refusalText({ body, status, formData, locale: 'en', t });
}

function posting(name: string, file: File): FormData {
  const formData = new FormData();
  formData.set(name, file);
  return formData;
}

afterEach(() => {
  setProjectLocales(null);
});

describe('refusalText', () => {
  it('names the input of a locale the project does not offer by its field name', () => {
    setProjectLocales(['en', 'sv']);
    const target = { kind: 'partnerLogo', file: 'locale.fi.light' } as const;
    expect(textOf({ type: 'file', reason: 'svgUnsafe', target })).toBe(
      `${KEY}.refusals.svgUnsafe${JSON.stringify({ file: 'locale.fi.light' })}`
    );
  });

  it('says why the font source is refused', () => {
    expect(textOf({ type: 'fontSource', reason: 'fontWeights' })).toBe(`${KEY}.refusals.fontWeights`);
    expect(textOf({ type: 'fontSource', reason: 'stylesheetUrl' })).toBe(`${KEY}.refusals.stylesheetUrl`);
  });

  it('goes by the status when the answer names no refusal of its own', () => {
    expect(textOf(undefined, 401)).toBe(`${KEY}.refusals.forbidden`);
    expect(textOf(undefined, 400)).toBe(`${KEY}.refusals.invalid`);
    expect(textOf({ type: 'error' }, 500)).toBe(`${KEY}.refusals.failure`);
  });

  it.each([
    ['favicon', 'PNG, JPEG, WebP, or SVG'],
    ['shareImage', 'PNG or JPEG'],
    ['aboutHero', 'PNG, JPEG, or WebP']
  ] as const)('names a refused file of %s by its input and states the types the slot takes', (slot, types) => {
    const text = textOf({ type: 'file', reason: 'fileType', target: { kind: 'image', slot, file: 'light' } });
    expect(text).toBe(`${KEY}.refusals.fileType${JSON.stringify({ file: `${KEY}.images.chooseLight`, types })}`);
  });

  it('states the SVG limit of the slot for an oversized SVG, named by its own name', () => {
    const svg = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    const text = textOf(
      { type: 'file', reason: 'fileSize', target: { kind: 'image', slot: 'publisherLogo', file: 'light' } },
      400,
      posting('light', svg)
    );
    expect(text).toBe(`${KEY}.refusals.fileSize${JSON.stringify({ file: 'logo.svg', size: '256 kB' })}`);
  });

  it("names a refused replacement of a slot's image by its language and states the slot's limit", () => {
    const text = textOf({
      type: 'file',
      reason: 'fileSize',
      target: { kind: 'image', slot: 'publisherLogo', file: 'locale.fi.dark' }
    });
    const file = `${KEY}.images.locale.dark${JSON.stringify({ language: 'lang.fi' })}`;
    expect(text).toBe(`${KEY}.refusals.fileSize${JSON.stringify({ file, size: '2 MB' })}`);
  });

  it("names a refused replacement of a page hero's image by its language and states the types the hero takes", () => {
    const text = textOf({
      type: 'file',
      reason: 'fileType',
      target: { kind: 'image', slot: 'aboutHero', file: 'locale.fi.light' }
    });
    const file = `${KEY}.images.locale.light${JSON.stringify({ language: 'lang.fi' })}`;
    expect(text).toBe(`${KEY}.refusals.fileType${JSON.stringify({ file, types: 'PNG, JPEG, or WebP' })}`);
  });

  it("states a font file's type and limit", () => {
    const target = { kind: 'font', file: 'bold' } as const;
    const file = `${KEY}.font.files.bold`;
    expect(textOf({ type: 'file', reason: 'fileType', target })).toBe(
      `${KEY}.refusals.fileType${JSON.stringify({ file, types: 'WOFF2' })}`
    );
    expect(textOf({ type: 'file', reason: 'fileSize', target })).toBe(
      `${KEY}.refusals.fileSize${JSON.stringify({ file, size: '2 MB' })}`
    );
    expect(textOf({ type: 'file', reason: 'fontFile', target })).toBe(
      `${KEY}.refusals.fontFile${JSON.stringify({ file })}`
    );
  });

  it('names a refused partner file by its label and states the partner limit', () => {
    const text = textOf({
      type: 'file',
      reason: 'fileSize',
      target: { kind: 'partnerLogo', file: 'locale.fi.light' }
    });
    const file = `${KEY}.partnerLogos.localeLight${JSON.stringify({ language: 'lang.fi' })}`;
    expect(text).toBe(`${KEY}.refusals.fileSize${JSON.stringify({ file, size: '512 kB' })}`);
  });

  it('states the partner SVG limit for a refused SVG and the partner types for a refused type', () => {
    const svg = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    expect(
      textOf(
        { type: 'file', reason: 'fileSize', target: { kind: 'partnerLogo', file: 'light' } },
        400,
        posting('light', svg)
      )
    ).toBe(`${KEY}.refusals.fileSize${JSON.stringify({ file: 'logo.svg', size: '128 kB' })}`);
    expect(textOf({ type: 'file', reason: 'fileType', target: { kind: 'partnerLogo', file: 'dark' } })).toContain(
      'PNG, JPEG, WebP, or SVG'
    );
  });
});

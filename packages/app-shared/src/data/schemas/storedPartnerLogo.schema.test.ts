/**
 * `StoredPartnerLogoSchema` and `StoredPartnerLogosSchema`: one partner logo of the Voter App front page and the ordered list of them in the project's customization.
 *
 * Covers a full and a bare entry, one unknown-key rejection per level (the entry and a `byLocale` image), the locale-object `alt`, the `href` check, the UUID `id`, a missing `path`, the length limit and duplicate ids.
 */

import { describe, expect, it } from 'vitest';
import { StoredLocalizedImageSchema } from './storedImage.schema';
import {
  PARTNER_LOGOS_MAX,
  StoredPartnerLogoImageSchema,
  StoredPartnerLogoSchema,
  StoredPartnerLogosSchema
} from './storedPartnerLogo.schema';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const ID_A = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const ID_B = '6fa459ea-ee8a-4ca4-894e-db77e160355e';

function brandingPath(file: string): string {
  return `${PROJECT}/project/branding/${file}`;
}

const FULL = {
  id: ID_A,
  path: brandingPath('eu-en.png'),
  pathDark: brandingPath('eu-en-dark.png'),
  byLocale: { fi: { path: brandingPath('eu-fi.png'), pathDark: brandingPath('eu-fi-dark.png') } },
  alt: { en: 'Co-funded by the European Union', fi: 'Euroopan unionin osarahoittama' },
  href: 'https://european-union.europa.eu/'
};

const BARE = { id: ID_B, path: brandingPath('partner.svg') };

/** Ten-plus bare entries with distinct ids. */
function entries(count: number): Array<{ id: string; path: string }> {
  return Array.from({ length: count }, (_, index) => ({
    id: `00000000-0000-4000-8000-${index.toString().padStart(12, '0')}`,
    path: brandingPath(`partner-${index}.png`)
  }));
}

describe('StoredPartnerLogoSchema', () => {
  it('accepts a full entry unchanged', () => {
    const result = StoredPartnerLogoSchema.safeParse(FULL);
    expect(result.success === false ? result.error.issues : result.data).toEqual(FULL);
  });

  it('accepts a bare entry: an id and a light path', () => {
    expect(StoredPartnerLogoSchema.safeParse(BARE).success).toBe(true);
  });

  it.each([
    ['the entry', { ...FULL, bogus: 1 }, []],
    ['a `byLocale` image', { ...FULL, byLocale: { fi: { path: 'a.png', bogus: 1 } } }, ['byLocale', 'fi']]
  ])('rejects an unknown key inside %s', (_level, value, path) => {
    const result = StoredPartnerLogoSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues.map((issue) => issue.message).join('\n')).toMatch(
      /Unrecognized key/
    );
    expect(result.success === false && result.error.issues.map((issue) => issue.path)).toContainEqual(path);
  });

  it('rejects a plain-string `alt`: the stored form is a locale object', () => {
    expect(StoredPartnerLogoSchema.safeParse({ ...BARE, alt: 'Partner' }).success).toBe(false);
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', '/relative'])('rejects the `href` %j', (href) => {
    const result = StoredPartnerLogoSchema.safeParse({ ...BARE, href });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues.map((issue) => issue.path)).toEqual([['href']]);
  });

  it('rejects an entry without `path`', () => {
    expect(StoredPartnerLogoSchema.safeParse({ id: ID_A }).success).toBe(false);
  });

  it('rejects an `id` that is not a UUID', () => {
    const result = StoredPartnerLogoSchema.safeParse({ ...BARE, id: 'partner-1' });
    expect(result.success === false && result.error.issues.map((issue) => issue.path)).toEqual([['id']]);
  });
});

describe('StoredPartnerLogosSchema', () => {
  it('keeps the order of the entries', () => {
    const result = StoredPartnerLogosSchema.safeParse([BARE, FULL]);
    expect(result.success && result.data.map(({ id }) => id)).toEqual([ID_B, ID_A]);
  });

  it(`accepts ${PARTNER_LOGOS_MAX} entries and refuses ${PARTNER_LOGOS_MAX + 1}`, () => {
    expect(PARTNER_LOGOS_MAX).toBe(12);
    expect(StoredPartnerLogosSchema.safeParse(entries(PARTNER_LOGOS_MAX)).success).toBe(true);
    expect(StoredPartnerLogosSchema.safeParse(entries(PARTNER_LOGOS_MAX + 1)).success).toBe(false);
  });

  it('refuses two entries with the same id, at the later entry', () => {
    const result = StoredPartnerLogosSchema.safeParse([BARE, { ...FULL, id: ID_B }]);
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues.map((issue) => issue.path)).toEqual([[1, 'id']]);
  });
});

describe('StoredPartnerLogoImageSchema', () => {
  it('is the shared per-locale image shape', () => {
    expect(StoredPartnerLogoImageSchema).toBe(StoredLocalizedImageSchema);
  });

  it('accepts a `byLocale` entry with a size and a focal point', () => {
    const result = StoredPartnerLogoSchema.safeParse({
      ...FULL,
      byLocale: { fi: { path: brandingPath('eu-fi.png'), width: 120, height: 40, focalPoint: { x: 0.5, y: 0.5 } } }
    });
    expect(result.success).toBe(true);
  });
});

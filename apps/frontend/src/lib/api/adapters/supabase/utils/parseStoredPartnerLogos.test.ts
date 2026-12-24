import { describe, expect, it } from 'vitest';
import { parseStoredPartnerLogos } from './parseStoredPartnerLogos';
import { toPublicAssetUrl } from './storageUrl';
import type { StoredPartnerLogo } from '@openvaa/app-shared';

const SUPABASE_URL = 'http://localhost:54321';
const ID_A = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const ID_B = '6fa459ea-ee8a-4ca4-894e-db77e160355e';

const LOGO_A: StoredPartnerLogo = {
  id: ID_A,
  path: 'proj/eu-en.png',
  pathDark: 'proj/eu-en-dark.png',
  byLocale: { fi: { path: 'proj/eu-fi.png', pathDark: 'proj/eu-fi-dark.png' } },
  alt: { en: 'Co-funded by the European Union', fi: 'Euroopan unionin osarahoittama' },
  href: 'https://european-union.europa.eu/'
};

const LOGO_B: StoredPartnerLogo = { id: ID_B, path: 'proj/partner.svg' };

function url(path: string): string {
  return toPublicAssetUrl(path, SUPABASE_URL);
}

/** The locales the project offers. */
const LOCALES = ['en', 'fi', 'sv'];

describe('parseStoredPartnerLogos', () => {
  it("takes a locale's replacement image and alt, and the default image with an empty alt where there is none", () => {
    expect(
      parseStoredPartnerLogos([LOGO_A, LOGO_B], {
        supabaseUrl: SUPABASE_URL,
        locale: 'fi',
        defaultLocale: 'en',
        locales: LOCALES
      })
    ).toEqual([
      {
        id: ID_A,
        url: url('proj/eu-fi.png'),
        urlDark: url('proj/eu-fi-dark.png'),
        alt: 'Euroopan unionin osarahoittama',
        href: 'https://european-union.europa.eu/'
      },
      { id: ID_B, url: url('proj/partner.svg'), alt: '' }
    ]);
  });

  it('takes the default image for a locale without a replacement', () => {
    expect(
      parseStoredPartnerLogos([LOGO_A], {
        supabaseUrl: SUPABASE_URL,
        locale: 'en',
        defaultLocale: 'en',
        locales: LOCALES
      })
    ).toEqual([
      {
        id: ID_A,
        url: url('proj/eu-en.png'),
        urlDark: url('proj/eu-en-dark.png'),
        alt: 'Co-funded by the European Union',
        href: 'https://european-union.europa.eu/'
      }
    ]);
  });

  it("falls back to the default locale's alt", () => {
    const logo = { ...LOGO_B, alt: { en: 'Partner' } };
    expect(
      parseStoredPartnerLogos([logo], {
        supabaseUrl: SUPABASE_URL,
        locale: 'sv',
        defaultLocale: 'en',
        locales: LOCALES
      })?.[0].alt
    ).toBe('Partner');
  });

  it('has an empty alt when it is stored only in a locale the project does not offer', () => {
    const logo = { ...LOGO_B, alt: { et: 'Partner' } };
    expect(
      parseStoredPartnerLogos([logo], {
        supabaseUrl: SUPABASE_URL,
        locale: 'fi',
        defaultLocale: 'en',
        locales: LOCALES
      })?.[0].alt
    ).toBe('');
  });

  it('keeps the stored order', () => {
    expect(
      parseStoredPartnerLogos([LOGO_B, LOGO_A], {
        supabaseUrl: SUPABASE_URL,
        locale: 'en',
        defaultLocale: 'en',
        locales: LOCALES
      })?.map(({ id }) => id)
    ).toEqual([ID_B, ID_A]);
  });

  it('has no dark URL or link when none is stored', () => {
    const logo = parseStoredPartnerLogos([LOGO_B], {
      supabaseUrl: SUPABASE_URL,
      locale: 'en',
      defaultLocale: 'en',
      locales: LOCALES
    })?.[0];
    expect(logo).not.toHaveProperty('urlDark');
    expect(logo).not.toHaveProperty('href');
  });

  it.each([undefined, []])('gives undefined for %j', (stored) => {
    expect(
      parseStoredPartnerLogos(stored, {
        supabaseUrl: SUPABASE_URL,
        locale: 'en',
        defaultLocale: 'en',
        locales: LOCALES
      })
    ).toBeUndefined();
  });

  it('builds absolute public asset URLs', () => {
    expect(
      parseStoredPartnerLogos([LOGO_B], {
        supabaseUrl: SUPABASE_URL,
        locale: 'en',
        defaultLocale: 'en',
        locales: LOCALES
      })?.[0].url
    ).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/partner.svg');
  });
});

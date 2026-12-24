/**
 * The branding of the sign-in and recovery mails: the content colour of the button held equal to the application's own derivation, the validation of every stored colour and path before it enters the markup, the assets origin, and the branded html with its escaping and its text fallback for a logo that is absent or not a raster file.
 *
 * The content colour is compared with `evaluateTheme` of `@openvaa/app-shared`, read from source by relative path, so a change to the application's rule fails here.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  mailContentColor,
  parseAssetsOrigin,
  parseMailBranding,
  readAssetsOrigin,
  renderLinkMailHtml
} from './mailBranding.ts';
import { staticSettings } from '../../../../../packages/app-shared/src/settings/staticSettings.ts';
import { evaluateTheme } from '../../../../../packages/app-shared/src/settings/theme/deriveTheme.ts';
import { PERM_BRANDING_THEME } from '../../../../../packages/dev-seed/src/templates/e2e/perm/perm-branding.ts';
import type {
  ThemeColorInput,
  ThemeInput
} from '../../../../../packages/app-shared/src/settings/theme/themeInput.schema.ts';
import type { MailBranding } from './mailBranding.ts';

const PROJECT = '7d3c1a52-4b6e-4f0a-9c1d-2e8f5a6b7c80';
const OTHER_PROJECT = '11111111-2222-4333-8444-555555555555';
const UUID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const FI_UUID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const ORIGIN = 'http://127.0.0.1:54321';
const OPTIONS = { projectId: PROJECT, assetsOrigin: ORIGIN };

/** A light scheme on the static inputs with another primary, and optionally overrides. */
function lightWith(primary: string, overrides?: ThemeColorInput['overrides']): ThemeColorInput {
  return { ...staticSettings.colors.light, primary, ...(overrides ? { overrides } : {}) };
}

/** The parity corpus: the static theme, the branded E2E theme, the extremes, the black and white crossover, and an override. */
const CORPUS: ReadonlyArray<readonly [string, ThemeInput]> = [
  ['the static theme', { light: staticSettings.colors.light, dark: staticSettings.colors.dark }],
  ['the perm-branding theme', PERM_BRANDING_THEME],
  ['a very light primary', { light: lightWith('#f5f5f5') }],
  ['a very dark primary', { light: lightWith('#111111') }],
  ['a grey just above the crossover', { light: lightWith('#767676') }],
  ['a grey just below the crossover', { light: lightWith('#757575') }],
  ['an uppercase primary', { light: lightWith('#6B2D7A') }],
  ['an overridden primary-content', { light: lightWith('#2546a8', { 'primary-content': '#FFFFFF' }) }]
];

describe('mailContentColor', () => {
  it.each(CORPUS)('equals the primary-content the application derives for %s', (_name, input) => {
    // evaluateTheme is deriveTheme without the throw on a failing contrast pair elsewhere in the palette (a very light primary on a white base fails one), so every input is compared.
    const derived = evaluateTheme(input).theme.light['primary-content'];
    expect(mailContentColor(input.light)).toBe(derived);
  });

  it('ignores an override that is not a six-digit hex', () => {
    expect(mailContentColor({ primary: '#111111', overrides: { 'primary-content': 'red' } })).toBe('#ffffff');
    expect(mailContentColor({ primary: '#111111', overrides: { 'primary-content': '#fff' } })).toBe('#ffffff');
    expect(mailContentColor({ primary: '#111111', overrides: { 'primary-content': 7 } })).toBe('#ffffff');
  });
});

describe('parseMailBranding', () => {
  const LOGO = `${PROJECT}/project/branding/${UUID}.png`;

  it('builds the logo url and the button from a stored light theme and logo path', () => {
    const lightTheme = { ...PERM_BRANDING_THEME.light, primary: '#6B2D7A' };
    expect(parseMailBranding({ lightTheme, lightLogoPath: LOGO }, OPTIONS)).toEqual({
      logo: { url: `${ORIGIN}/storage/v1/object/public/public-assets/${LOGO}` },
      logoByLocale: {},
      button: { background: '#6b2d7a', color: mailContentColor(lightTheme) }
    });
  });

  it.each(['png', 'jpg', 'jpeg', 'webp'])('accepts a .%s logo', (ext) => {
    const lightLogoPath = `${PROJECT}/project/branding/${UUID}.${ext}`;
    expect(parseMailBranding({ lightTheme: null, lightLogoPath }, OPTIONS)?.logo).toEqual({
      url: `${ORIGIN}/storage/v1/object/public/public-assets/${lightLogoPath}`
    });
  });

  it.each([
    ['another project', `${OTHER_PROJECT}/project/branding/${UUID}.png`],
    ['a traversal', `${PROJECT}/project/branding/../${UUID}.png`],
    ['a traversal inside the name', `${PROJECT}/project/branding/..%2F${UUID}.png`],
    ['an uppercase uuid', `${PROJECT}/project/branding/${UUID.toUpperCase()}.png`],
    ['an svg', `${PROJECT}/project/branding/${UUID}.svg`],
    ['a gif', `${PROJECT}/project/branding/${UUID}.gif`],
    ['an uppercase extension', `${PROJECT}/project/branding/${UUID}.PNG`],
    ['a quote', `${PROJECT}/project/branding/${UUID}.png"onerror="x`],
    ['a trailing line', `${PROJECT}/project/branding/${UUID}.png\n`],
    ['a path outside the branding folder', `${PROJECT}/project/${UUID}.png`],
    ['a number', 42],
    ['null', null]
  ])('drops a logo that is %s', (_name, lightLogoPath) => {
    expect(parseMailBranding({ lightTheme: { primary: '#2546a8' }, lightLogoPath }, OPTIONS)?.logo).toBeNull();
  });

  it('keeps the button and drops the logo without an assets origin', () => {
    const raw = { lightTheme: { primary: '#6B2D7A' }, lightLogoPath: LOGO };
    expect(parseMailBranding(raw, { projectId: PROJECT, assetsOrigin: null })).toEqual({
      logo: null,
      logoByLocale: {},
      button: { background: '#6b2d7a', color: '#ffffff' }
    });
  });

  describe('of a logo per locale', () => {
    const FI_LOGO = `${PROJECT}/project/branding/${FI_UUID}.png`;
    const FI_URL = `${ORIGIN}/storage/v1/object/public/public-assets/${FI_LOGO}`;

    it('keeps each locale’s logo beside the default one', () => {
      const raw = { lightTheme: null, lightLogoPath: LOGO, lightLogoPathByLocale: { fi: FI_LOGO } };
      expect(parseMailBranding(raw, OPTIONS)).toEqual({
        logo: { url: `${ORIGIN}/storage/v1/object/public/public-assets/${LOGO}` },
        logoByLocale: { fi: { url: FI_URL } },
        button: null
      });
    });

    it('answers a branding for a locale’s logo alone', () => {
      const raw = { lightTheme: null, lightLogoPath: null, lightLogoPathByLocale: { fi: FI_LOGO } };
      expect(parseMailBranding(raw, OPTIONS)).toEqual({
        logo: null,
        logoByLocale: { fi: { url: FI_URL } },
        button: null
      });
    });

    it('leaves out each path the default logo’s check refuses, and keeps the others', () => {
      const lightLogoPathByLocale = {
        fi: FI_LOGO,
        sv: `${PROJECT}/project/branding/${FI_UUID}.svg`,
        da: `${OTHER_PROJECT}/project/branding/${FI_UUID}.png`,
        et: `${PROJECT}/project/branding/../${FI_UUID}.png`,
        fr: `${FI_LOGO}"onerror="x`,
        lb: 42,
        en: null
      };
      expect(
        parseMailBranding({ lightTheme: null, lightLogoPath: LOGO, lightLogoPathByLocale }, OPTIONS)?.logoByLocale
      ).toEqual({ fi: { url: FI_URL } });
    });

    it.each([
      ['absent', undefined],
      ['null', null],
      ['a string', FI_LOGO],
      ['an array', [FI_LOGO]],
      ['a number', 7]
    ])('keeps the default logo when the paths per locale are %s', (_name, lightLogoPathByLocale) => {
      const branding = parseMailBranding({ lightTheme: null, lightLogoPath: LOGO, lightLogoPathByLocale }, OPTIONS);
      expect(branding?.logo).not.toBeNull();
      expect(branding?.logoByLocale).toEqual({});
    });

    it('keeps no locale’s logo without an assets origin', () => {
      const raw = { lightTheme: null, lightLogoPath: LOGO, lightLogoPathByLocale: { fi: FI_LOGO } };
      expect(parseMailBranding(raw, { projectId: PROJECT, assetsOrigin: null })).toBeNull();
    });
  });

  it.each([
    ['a short hex', '#fff'],
    ['a colour name', 'red'],
    ['a declaration after the colour', '#123456;x'],
    ['a quote after the colour', '#123456"'],
    ['javascript', 'javascript:alert(1)'],
    ['a number', 0x123456]
  ])('drops the button for a primary that is %s', (_name, primary) => {
    expect(parseMailBranding({ lightTheme: { primary }, lightLogoPath: LOGO }, OPTIONS)?.button).toBeNull();
  });

  it('uses the computed colour when the primary-content override is invalid', () => {
    const branding = parseMailBranding(
      {
        lightTheme: { primary: '#111111', overrides: { 'primary-content': '#000;background:url(x)' } },
        lightLogoPath: null
      },
      OPTIONS
    );
    expect(branding?.button).toEqual({ background: '#111111', color: '#ffffff' });
  });

  it('uses a valid primary-content override, lowercased', () => {
    const branding = parseMailBranding(
      { lightTheme: { primary: '#111111', overrides: { 'primary-content': '#FAFAFA' } }, lightLogoPath: null },
      OPTIONS
    );
    expect(branding?.button).toEqual({ background: '#111111', color: '#fafafa' });
  });

  it('drops the button when the pair is below 4.5:1', () => {
    const branding = parseMailBranding(
      { lightTheme: { primary: '#2546a8', overrides: { 'primary-content': '#6887e3' } }, lightLogoPath: LOGO },
      OPTIONS
    );
    expect(branding?.button).toBeNull();
    expect(branding?.logo).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['an array', [{ lightTheme: { primary: '#2546a8' } }]],
    ['a string', 'branding'],
    ['an object without members', {}],
    ['both members null', { lightTheme: null, lightLogoPath: null }],
    ['an array theme and no logo', { lightTheme: ['#2546a8'], lightLogoPath: null }],
    [
      'an invalid primary and an svg logo',
      { lightTheme: { primary: 'red' }, lightLogoPath: `${PROJECT}/project/branding/${UUID}.svg` }
    ]
  ])('answers null for %s', (_name, raw) => {
    expect(parseMailBranding(raw, OPTIONS)).toBeNull();
  });
});

describe('parseAssetsOrigin', () => {
  it.each([
    ['https://abc.supabase.co', 'https://abc.supabase.co'],
    ['https://abc.supabase.co/', 'https://abc.supabase.co'],
    ['http://127.0.0.1:54321', 'http://127.0.0.1:54321'],
    ['http://kong:8000', 'http://kong:8000']
  ])('accepts %s', (value, origin) => {
    expect(parseAssetsOrigin(value)).toBe(origin);
  });

  it.each([
    'ftp://x',
    'https://x/path',
    'https://x?q',
    'https://x#f',
    'https://user@x',
    'not a url',
    'javascript:alert(1)',
    ''
  ])('refuses %s, naming the variable and not the value', (value) => {
    expect(() => parseAssetsOrigin(value)).toThrow(/ASSETS_URL/);
    if (value !== '') {
      try {
        parseAssetsOrigin(value);
      } catch (error) {
        expect((error as Error).message).not.toContain(value);
      }
    }
  });
});

describe('readAssetsOrigin', () => {
  it('answers the origin and logs nothing', () => {
    const log = vi.fn();
    expect(readAssetsOrigin('https://abc.supabase.co/', log)).toBe('https://abc.supabase.co');
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['not a bare origin', 'https://user@x/path']
  ])(
    'answers null for a value that is %s, with one log line that names the variable and not the value',
    (_name, value) => {
      const log = vi.fn();
      expect(readAssetsOrigin(value, log)).toBeNull();
      expect(log).toHaveBeenCalledTimes(1);
      const [message, fields] = log.mock.calls[0];
      expect(message).toMatch(/^ASSETS_URL /);
      expect(fields).toEqual({ variable: 'ASSETS_URL' });
      if (value) expect(message).not.toContain(value);
    }
  );
});

describe('renderLinkMailHtml', () => {
  const PARTS = {
    locale: 'fi',
    appName: 'Vaalikone',
    intro: 'Avaa tämä linkki:',
    link: 'http://localhost:5173/fi/auth/confirm?token_hash=abc&type=magiclink',
    linkLabel: 'Kirjaudu',
    once: 'Linkki toimii kerran.',
    ignore: 'Jos et pyytänyt linkkiä, ohita viesti.'
  };
  const ESCAPED_LINK = 'http://localhost:5173/fi/auth/confirm?token_hash=abc&amp;type=magiclink';
  const LOGO_URL = `${ORIGIN}/storage/v1/object/public/public-assets/${PROJECT}/project/branding/${UUID}.png`;
  const BUTTON = { background: '#6b2d7a', color: '#ffffff' };

  function render(branding: Partial<MailBranding>, parts: Partial<typeof PARTS> = {}): string {
    return renderLinkMailHtml({
      ...PARTS,
      ...parts,
      branding: { logo: null, logoByLocale: {}, button: null, ...branding }
    });
  }

  it('renders the logo and the button', () => {
    expect(render({ logo: { url: LOGO_URL }, button: BUTTON })).toBe(
      '<div lang="fi">' +
        `<p style="margin:0 0 24px"><img src="${LOGO_URL}" alt="Vaalikone" height="48" style="display:block;border:0;width:auto;height:auto;max-width:240px;max-height:48px;background:#ffffff"></p>` +
        '<p>Avaa tämä linkki:</p>' +
        '<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:16px 0"><tr>' +
        '<td bgcolor="#6b2d7a" style="border-radius:8px;background:#6b2d7a">' +
        `<a href="${ESCAPED_LINK}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#6b2d7a;color:#ffffff;font-weight:bold;text-decoration:none">Kirjaudu</a>` +
        '</td></tr></table>' +
        '<p>Linkki toimii kerran.</p><p>Jos et pyytänyt linkkiä, ohita viesti.</p></div>'
    );
  });

  it('renders the logo of the mail’s own locale, else the default one, else the app name', () => {
    const fiUrl = LOGO_URL.replace(UUID, FI_UUID);
    const branding = { logo: { url: LOGO_URL }, logoByLocale: { fi: { url: fiUrl } } };
    expect(render(branding)).toContain(`<img src="${fiUrl}" alt="Vaalikone"`);
    expect(render(branding)).not.toContain(LOGO_URL);
    expect(render(branding, { locale: 'sv' })).toContain(`<img src="${LOGO_URL}"`);
    expect(render(branding, { locale: 'sv' })).not.toContain(fiUrl);
    const alone = render({ ...branding, logo: null }, { locale: 'sv' });
    expect(alone).not.toContain('<img');
    expect(alone).toContain('font-weight:bold">Vaalikone</p>');
  });

  it('renders the default logo for a locale named as an inherited member', () => {
    expect(render({ logo: { url: LOGO_URL } }, { locale: 'constructor' })).toContain(`<img src="${LOGO_URL}"`);
  });

  it('renders the app name as a bold line when there is no logo', () => {
    const html = render({ logo: null, button: BUTTON });
    expect(
      html.startsWith('<div lang="fi"><p style="margin:0 0 24px;font-size:20px;font-weight:bold">Vaalikone</p><p>')
    ).toBe(true);
    expect(html).not.toContain('<img');
    expect(html).toContain('bgcolor="#6b2d7a"');
  });

  it('renders the plain link paragraph when there is no button', () => {
    const html = render({ logo: { url: LOGO_URL }, button: null });
    expect(html).toContain(`<p>Avaa tämä linkki:</p><p><a href="${ESCAPED_LINK}">Kirjaudu</a></p><p>`);
    expect(html).not.toContain('<table');
    expect(html).not.toContain('bgcolor');
  });

  it('escapes the link, the app name and every sentence', () => {
    const html = render(
      { logo: { url: LOGO_URL }, button: BUTTON },
      { link: 'http://x/"><script>&', appName: '<b>&', intro: '<i>', linkLabel: '"go"', once: "it's", ignore: '>' }
    );
    expect(html).toContain('href="http://x/&quot;&gt;&lt;script&gt;&amp;"');
    expect(html).toContain('alt="&lt;b&gt;&amp;"');
    expect(html).toContain('<p>&lt;i&gt;</p>');
    expect(html).toContain('>&quot;go&quot;</a>');
    expect(html).toContain('<p>it&#39;s</p><p>&gt;</p>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<b>');
    const fallback = render({ logo: null, button: BUTTON }, { appName: '<b>&' });
    expect(fallback).toContain('font-weight:bold">&lt;b&gt;&amp;</p>');
  });
});

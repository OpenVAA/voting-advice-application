/**
 * The project branding of the sign-in and recovery mails: the light logo, the mail's language's own when the project stores one, shown by its public Storage URL, and the link rendered as a button in the light `primary` with its content colour.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 *
 * The values come from `public.account_access_mail_settings`, which answers the stored `customization.theme.light`, `customization.publisherLogo.path` and the `path` of each `customization.publisherLogo.byLocale` member as they are. Anyone who may edit the project's settings can write that column directly, so every colour and path is checked against a pattern here before it enters a `style`, `bgcolor` or `src`, and every value is HTML-escaped. Only a raster logo is shown, because several mail clients do not render a linked SVG image; a mail without one names the app in bold text instead.
 *
 * The button's text colour follows the rule `@openvaa/app-shared` derives `primary-content` by. An Edge Function cannot import that package, so the rule is restated here, and `mailBranding.test.ts` holds it equal to `evaluateTheme` of that package over a corpus of inputs.
 */

import { escapeHtml } from './escapeHtml.ts';
import { isPlainObject } from './guards.ts';
import type { Log } from './failureDetail.ts';

/** A logo a mail may show: a raster image in the project's branding folder, by its public URL. */
export interface MailLogo {
  readonly url: string;
}

/** The branding of a project's mails: each part present only when its stored value passed its checks. */
export interface MailBranding {
  /** The default light logo, for a mail in a locale with no logo of its own. */
  readonly logo: MailLogo | null;
  /** The light logo of each locale that has its own. */
  readonly logoByLocale: Readonly<Record<string, MailLogo>>;
  /** The button's colours: the light `primary` and its content colour, both lowercase `#rrggbb`, reaching 4.5:1. */
  readonly button: { readonly background: string; readonly color: string } | null;
}

/**
 * Read the branding of a mail from the `branding` member of `public.account_access_mail_settings`: `{ lightTheme, lightLogoPath, lightLogoPathByLocale }`, the stored light theme, the stored light logo path and the stored light logo path of each locale that has its own.
 *
 * The button is kept when `lightTheme.primary` is a six-digit hex and its content colour (see {@link mailContentColor}) reaches 4.5:1 against it. A logo, the default one or a locale's, is kept when its path is `<projectId>/project/branding/<lowercase uuid>.<png|jpg|jpeg|webp>`; a locale whose path fails that check has no logo of its own. Never throws.
 *
 * @param raw - The `branding` member, as the client returned it
 * @param options - The project the mail is sent for, and the origin from {@link readAssetsOrigin}, `null` for no logo
 * @returns The branding, or null when no part is kept
 */
export function parseMailBranding(
  raw: unknown,
  options: { projectId: string; assetsOrigin: string | null }
): MailBranding | null {
  if (!isPlainObject(raw)) return null;
  const logo = parseLogo(raw.lightLogoPath, options);
  const logoByLocale = parseLogoByLocale(raw.lightLogoPathByLocale, options);
  const button = parseButton(raw.lightTheme);
  if (logo === null && button === null && Object.keys(logoByLocale).length === 0) return null;
  return { logo, logoByLocale, button };
}

/**
 * The logo of each locale that has its own, from the stored paths per locale.
 *
 * @param paths - The stored light logo paths by locale, of any type
 * @param options - The project the mail is sent for, and the assets origin, or `null` when there is none
 * @returns The logos whose path {@link parseLogo} keeps, by locale; empty for a value that is not an object
 */
function parseLogoByLocale(paths: unknown, options: Parameters<typeof parseLogo>[1]): MailBranding['logoByLocale'] {
  if (!isPlainObject(paths)) return {};
  return Object.fromEntries(
    Object.entries(paths).flatMap(([locale, path]) => {
      const logo = parseLogo(path, options);
      return logo === null ? [] : [[locale, logo]];
    })
  );
}

/**
 * The logo's public URL from a stored path.
 *
 * @param path - The stored light logo path, of any type
 * @param options - The project the mail is sent for, and the assets origin, or `null` when there is none
 * @returns The URL, or null when there is no assets origin or the path is not a raster file in the project's branding folder
 */
function parseLogo(
  path: unknown,
  { projectId, assetsOrigin }: { projectId: string; assetsOrigin: string | null }
): MailLogo | null {
  if (assetsOrigin === null || typeof path !== 'string') return null;
  const folder = `${projectId}/project/branding/`;
  if (!path.startsWith(folder) || !LOGO_FILE.test(path.slice(folder.length))) return null;
  return { url: `${assetsOrigin}${PUBLIC_ASSETS_PATH}${path}` };
}

/** The path of the public bucket under an assets origin. */
const PUBLIC_ASSETS_PATH = '/storage/v1/object/public/public-assets/';

/** The file name of a logo the mail may show: a lowercase uuid with a raster extension. */
const LOGO_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$/;

/**
 * The button's colours from a stored light theme.
 *
 * @param theme - The stored light theme, of any type
 * @returns The colours, or null when the primary is not a six-digit hex or the pair is below 4.5:1
 */
function parseButton(theme: unknown): MailBranding['button'] {
  if (!isPlainObject(theme)) return null;
  const primary = theme.primary;
  if (typeof primary !== 'string' || !HEX_COLOR.test(primary)) return null;
  const overrides = isPlainObject(theme.overrides) ? theme.overrides : undefined;
  const color = mailContentColor({ primary, overrides });
  if (contrast(color, primary) < MIN_BUTTON_CONTRAST) return null;
  return { background: primary.toLowerCase(), color };
}

/** The only colour form that may enter the markup. */
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** The lowest contrast of the button's text on its background, the WCAG 2.1 AA minimum for text. */
const MIN_BUTTON_CONTRAST = 4.5;

/**
 * The text colour of the button on a light `primary`: the `primary-content` override when it is a six-digit hex, lowercased, else black or white, whichever has the higher contrast against the primary, black on a tie. This is the rule the application derives `primary-content` by.
 *
 * @param light - The light scheme's inputs; `primary` must be a six-digit hex
 * @returns The colour as lowercase `#rrggbb`
 */
export function mailContentColor(light: { primary: string; overrides?: Record<string, unknown> }): string {
  const override = isPlainObject(light.overrides) ? light.overrides['primary-content'] : undefined;
  if (typeof override === 'string' && HEX_COLOR.test(override)) return override.toLowerCase();
  return contrast(BLACK, light.primary) >= contrast(WHITE, light.primary) ? BLACK : WHITE;
}

const BLACK = '#000000';
const WHITE = '#ffffff';

/**
 * The WCAG 2.1 contrast ratio of two six-digit hex colours.
 *
 * @param a - One colour
 * @param b - The other colour
 * @returns The ratio, from 1 to 21
 */
function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * The WCAG 2.1 relative luminance of a six-digit hex colour.
 *
 * @param hex - The colour, `#rrggbb` of any case
 * @returns The luminance, from 0 to 1
 */
function luminance(hex: string): number {
  const factors = [0.2126, 0.7152, 0.0722];
  return factors.reduce((sum, factor, index) => {
    const channel = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    const linear = channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    return sum + linear * factor;
  }, 0);
}

/**
 * Render the html part of a link mail: with a branding, the logo of the mail's locale, else the default logo or, when there is neither, the app name in bold; the sentence before the link; the link as the branding's button or, without one, as a plain paragraph; and the sentences after it.
 *
 * Inline styles only, for mail clients that drop `<style>` elements and classes. Every value is HTML-escaped.
 *
 * @param parts - The mail's resolved locale, app name and sentences, its link, and its branding, or `null` for the plain html
 * @returns The html part
 */
export function renderLinkMailHtml(parts: {
  locale: string;
  appName: string;
  intro: string;
  link: string;
  linkLabel: string;
  once: string;
  ignore: string;
  branding: MailBranding | null;
}): string {
  const { locale, appName, intro, link, linkLabel, once, ignore, branding } = parts;
  let header = '';
  const logo =
    branding && Object.hasOwn(branding.logoByLocale, locale) ? branding.logoByLocale[locale] : branding?.logo;
  if (logo) {
    // The white background keeps a transparent light logo readable in a mail client with a dark background.
    header = `<p style="margin:0 0 24px"><img src="${escapeHtml(logo.url)}" alt="${escapeHtml(appName)}" height="48" style="display:block;border:0;width:auto;height:auto;max-width:240px;max-height:48px;background:#ffffff"></p>`;
  } else if (branding) {
    header = `<p style="margin:0 0 24px;font-size:20px;font-weight:bold">${escapeHtml(appName)}</p>`;
  }
  let action: string;
  if (branding?.button) {
    const background = escapeHtml(branding.button.background);
    const color = escapeHtml(branding.button.color);
    action =
      '<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:16px 0"><tr>' +
      `<td bgcolor="${background}" style="border-radius:8px;background:${background}">` +
      `<a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:${background};color:${color};font-weight:bold;text-decoration:none">${escapeHtml(linkLabel)}</a>` +
      '</td></tr></table>';
  } else {
    action = `<p><a href="${escapeHtml(link)}">${escapeHtml(linkLabel)}</a></p>`;
  }
  return (
    `<div lang="${escapeHtml(locale)}">${header}<p>${escapeHtml(intro)}</p>${action}` +
    `<p>${escapeHtml(once)}</p><p>${escapeHtml(ignore)}</p></div>`
  );
}

/**
 * Read the browser-facing origin of the Supabase API, from which a mail client fetches the logo.
 *
 * @param value - The configured value of `ASSETS_URL`
 * @returns The origin, without a trailing slash
 * @throws An `Error` naming the variable, but not its value, when the value is not a bare `http` or `https` origin: a path, a query, a fragment or credentials are refused
 */
export function parseAssetsOrigin(value: string): string {
  const refusal = new Error('ASSETS_URL must be a bare http or https origin, such as https://<ref>.supabase.co');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw refusal;
  }
  if (!/^https?:$/.test(url.protocol) || url.href !== `${url.origin}/`) throw refusal;
  return url.origin;
}

/**
 * Read the origin a mailed logo's URL is built on, or none: a mail goes out without its logo when the origin is missing, and one log line names the variable.
 *
 * @param value - The configured value of `ASSETS_URL`, `undefined` when it is unset
 * @param log - The logger of the request, bound to the project it is served for
 * @returns The origin from {@link parseAssetsOrigin}, or `null` when the value is unset or is not a bare `http` or `https` origin
 */
export function readAssetsOrigin(value: string | undefined, log: Log): string | null {
  try {
    return parseAssetsOrigin(value ?? '');
  } catch {
    log('ASSETS_URL is not set to a bare http or https origin; mails carry no logo', { variable: 'ASSETS_URL' });
    return null;
  }
}

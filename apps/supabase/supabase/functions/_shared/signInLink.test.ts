/**
 * The mailed link: its shape per locale, the origins it refuses, and the rule that tells an admitted redirect from a refused one.
 */

import { describe, expect, it } from 'vitest';
import { MAIL_LOCALES } from './mailTemplates.ts';
import {
  adminSignInLinkPageUrl,
  APP_NEXT,
  appPageUrl,
  buildSignInLink,
  confirmPageUrl,
  isRedirectAdmitted,
  LINK_APPS,
  LINK_TYPES as MODULE_LINK_TYPES,
  mintAccountLink
} from './signInLink.ts';
import type { MailLocale } from './mailTemplates.ts';
import type { LinkApp, LinkMinter, LinkType } from './signInLink.ts';

const ORIGIN = 'http://localhost:5173';

describe('LINK_APPS', () => {
  it('names two apps, the Contestant App and the Admin App', () => {
    expect([...LINK_APPS]).toEqual(['contestant', 'admin']);
  });
});

describe('confirmPageUrl', () => {
  it.each(MAIL_LOCALES.map((locale) => [locale]))('points at the confirm page of %s', (locale) => {
    expect(confirmPageUrl({ origin: ORIGIN, locale })).toBe(`${ORIGIN}/${locale}/auth/confirm`);
  });

  it('accepts an origin written with a trailing slash', () => {
    expect(confirmPageUrl({ origin: 'https://vaa.example/', locale: 'fi' })).toBe(
      'https://vaa.example/fi/auth/confirm'
    );
  });

  it.each([
    ['a path', 'https://vaa.example/app'],
    ['a query', 'https://vaa.example/?next=1'],
    ['a fragment', 'https://vaa.example/#top'],
    ['the scheme javascript:', 'javascript:alert(1)'],
    ['the scheme data:', 'data:text/html,x'],
    ['the scheme file:', 'file:///etc/hosts'],
    ['credentials', 'https://user:secret@vaa.example'],
    ['no scheme', 'vaa.example'],
    ['an empty string', '']
  ])('throws for a link origin with %s', (_label, origin) => {
    expect(() => confirmPageUrl({ origin, locale: 'en' })).toThrow();
  });

  it("points at a project host's confirm page", () => {
    expect(confirmPageUrl({ origin: 'https://p1.vaa.example.org', locale: 'fi' })).toBe(
      'https://p1.vaa.example.org/fi/auth/confirm'
    );
  });

  it.each([['https://vaa.example/app'], ['ftp://vaa.example'], ['https://user:secret@vaa.example'], ['vaa.example']])(
    'names the link origin when %j cannot carry a link',
    (origin) => {
      expect(() => confirmPageUrl({ origin, locale: 'en' })).toThrow(
        'The link origin is not a bare http or https origin.'
      );
    }
  );

  it.each([['de'], ['../admin'], ['en/../..'], ['__proto__'], ['']])(
    'throws for the locale %j, which is outside the set',
    (locale) => {
      expect(() => confirmPageUrl({ origin: ORIGIN, locale: locale as MailLocale })).toThrow();
    }
  );
});

describe('adminSignInLinkPageUrl', () => {
  it('is the Admin App’s forgotten-password page under the locale', () => {
    expect(adminSignInLinkPageUrl({ origin: 'https://admin.example.org/', locale: 'fi' })).toBe(
      'https://admin.example.org/fi/admin/forgot-password'
    );
  });
});

describe('appPageUrl', () => {
  it.each(MAIL_LOCALES.map((locale) => [locale]))(
    'opens the email panel of the registration page of %s, with no token',
    (locale) => {
      expect(appPageUrl({ origin: ORIGIN, locale, page: 'register' })).toBe(
        `${ORIGIN}/${locale}/contestant/register?mode=email`
      );
    }
  );

  it('throws for an origin that cannot carry a link', () => {
    expect(() => appPageUrl({ origin: 'https://vaa.example/app', locale: 'en', page: 'register' })).toThrow();
  });
});

describe('buildSignInLink', () => {
  it("starts a link with the origin it is given, a project host's included", () => {
    expect(
      buildSignInLink({
        origin: 'http://p1.localhost:5173',
        locale: 'sv',
        tokenHash: 'abc123',
        type: 'magiclink',
        app: 'contestant'
      })
    ).toBe('http://p1.localhost:5173/sv/auth/confirm?token_hash=abc123&type=magiclink');
  });

  const LINK_TYPES: Array<LinkType> = ['magiclink', 'recovery', 'email_change'];

  it('names exactly three types: the sign-in link, the recovery link and the address-confirmation link', () => {
    expect([...MODULE_LINK_TYPES]).toEqual(LINK_TYPES);
  });
  const EVERY_LOCALE_AND_TYPE = MAIL_LOCALES.flatMap((locale) =>
    LINK_TYPES.map((type): [MailLocale, LinkType] => [locale, type])
  );

  it.each(EVERY_LOCALE_AND_TYPE)(
    'builds the link for %s of the type %s with exactly the two query parameters',
    (locale, type) => {
      const link = new URL(buildSignInLink({ origin: ORIGIN, locale, tokenHash: 'abc123', type, app: 'contestant' }));
      expect(link.origin).toBe(ORIGIN);
      expect(link.pathname).toBe(`/${locale}/auth/confirm`);
      expect([...link.searchParams.keys()]).toEqual(['token_hash', 'type']);
      expect(link.searchParams.get('token_hash')).toBe('abc123');
      expect(link.searchParams.get('type')).toBe(type);
      expect(link.hash).toBe('');
    }
  );

  it('writes the sign-in link character for character as `<confirm page>?token_hash=<token>&type=magiclink`', () => {
    expect(
      buildSignInLink({ origin: ORIGIN, locale: 'fi', tokenHash: 'abc123', type: 'magiclink', app: 'contestant' })
    ).toBe(`${ORIGIN}/fi/auth/confirm?token_hash=abc123&type=magiclink`);
  });

  it('writes the recovery link as the sign-in link with the type recovery and no other difference', () => {
    const signIn = buildSignInLink({
      origin: ORIGIN,
      locale: 'fi',
      tokenHash: 'abc123',
      type: 'magiclink',
      app: 'contestant'
    });
    const recovery = buildSignInLink({
      origin: ORIGIN,
      locale: 'fi',
      tokenHash: 'abc123',
      type: 'recovery',
      app: 'contestant'
    });
    expect(recovery).toBe(`${ORIGIN}/fi/auth/confirm?token_hash=abc123&type=recovery`);
    expect(recovery).toBe(signIn.replace(/magiclink$/, 'recovery'));
  });

  it('writes the address-confirmation link as the sign-in link with the type email_change and no other difference', () => {
    const signIn = buildSignInLink({
      origin: ORIGIN,
      locale: 'fi',
      tokenHash: 'abc123',
      type: 'magiclink',
      app: 'contestant'
    });
    const confirmation = buildSignInLink({
      origin: ORIGIN,
      locale: 'fi',
      tokenHash: 'abc123',
      type: 'email_change',
      app: 'contestant'
    });
    expect(confirmation).toBe(`${ORIGIN}/fi/auth/confirm?token_hash=abc123&type=email_change`);
    expect(confirmation).toBe(signIn.replace(/magiclink$/, 'email_change'));
  });

  it.each(LINK_TYPES.map((type) => [type]))(
    'carries a token holding &, = and # through a round trip in a link of the type %s',
    (type) => {
      const tokenHash = 'a&type=invite=b#c&next=https://elsewhere.example';
      const link = new URL(buildSignInLink({ origin: ORIGIN, locale: 'en', tokenHash, type, app: 'contestant' }));
      expect(link.searchParams.get('token_hash')).toBe(tokenHash);
      expect(link.searchParams.getAll('type')).toEqual([type]);
      expect([...link.searchParams.keys()]).toEqual(['token_hash', 'type']);
      expect(link.hash).toBe('');
    }
  );

  it.each([
    ['invite'],
    ['signup'],
    ['email'],
    ['email_change_current'],
    ['email_change_new'],
    ['Recovery'],
    [''],
    [undefined],
    ['recovery&next=x']
  ])('throws for the type %j, which is outside the set of three', (type) => {
    expect(() =>
      buildSignInLink({ origin: ORIGIN, locale: 'en', tokenHash: 'x', type: type as LinkType, app: 'contestant' })
    ).toThrow();
  });

  it.each(LINK_TYPES.map((type) => [type]))(
    'throws for a link origin that is not a bare origin, for a link of the type %s',
    (type) => {
      expect(() =>
        buildSignInLink({ origin: 'https://vaa.example/app', locale: 'en', tokenHash: 'x', type, app: 'contestant' })
      ).toThrow();
      expect(() =>
        buildSignInLink({ origin: 'javascript:alert(1)', locale: 'en', tokenHash: 'x', type, app: 'contestant' })
      ).toThrow();
      expect(() => buildSignInLink({ origin: '', locale: 'en', tokenHash: 'x', type, app: 'contestant' })).toThrow();
    }
  );

  describe('a link a request for an app earns', () => {
    it('names the path of each app from a fixed map: none for the Contestant App, /admin for the Admin App', () => {
      expect(APP_NEXT).toEqual({ contestant: null, admin: '/admin' });
      expect(Object.isFrozen(APP_NEXT)).toBe(true);
    });

    it('writes the recovery link for the Admin App with `next` after `type`, as the URL API encodes it', () => {
      expect(
        buildSignInLink({ origin: ORIGIN, locale: 'fi', tokenHash: 'abc123', type: 'recovery', app: 'admin' })
      ).toBe(`${ORIGIN}/fi/auth/confirm?token_hash=abc123&type=recovery&next=%2Fadmin`);
    });

    it.each(LINK_TYPES.map((type) => [type]))(
      'adds `next` and nothing else to a link of the type %s made for the Admin App',
      (type) => {
        const plain = buildSignInLink({
          origin: ORIGIN,
          locale: 'en',
          tokenHash: 'abc123',
          type,
          app: 'contestant'
        });
        const forAdmin = new URL(
          buildSignInLink({ origin: ORIGIN, locale: 'en', tokenHash: 'abc123', type, app: 'admin' })
        );
        expect([...forAdmin.searchParams.keys()]).toEqual(['token_hash', 'type', 'next']);
        expect(forAdmin.searchParams.get('next')).toBe('/admin');
        forAdmin.searchParams.delete('next');
        expect(forAdmin.toString()).toBe(plain);
      }
    );

    it('writes the link of the Contestant App with no `next`', () => {
      const link = new URL(
        buildSignInLink({ origin: ORIGIN, locale: 'fi', tokenHash: 'abc123', type: 'magiclink', app: 'contestant' })
      );
      expect([...link.searchParams.keys()]).toEqual(['token_hash', 'type']);
    });

    it.each([['__proto__'], ['constructor'], ['toString']])(
      'writes no `next` for an app of %j that is not one of the set',
      (app) => {
        const link = new URL(
          buildSignInLink({
            origin: ORIGIN,
            locale: 'fi',
            tokenHash: 'abc123',
            type: 'magiclink',
            app: app as LinkApp
          })
        );
        expect(link.searchParams.has('next')).toBe(false);
      }
    );
  });
});

describe('isRedirectAdmitted', () => {
  const requested = 'http://localhost:5173/en/auth/confirm';

  it('is true for the Location measured for an admitted confirm page URL', () => {
    expect(isRedirectAdmitted({ requested, location: 'http://localhost:5173/en/auth/confirm' })).toBe(true);
  });

  it('is false for the Location measured for a refused confirm page URL, which is the auth service’s own site URL', () => {
    expect(
      isRedirectAdmitted({
        requested: 'https://not-allowed.example/en/auth/confirm',
        location: 'http://127.0.0.1:5173'
      })
    ).toBe(false);
  });

  it('does not compare the query and the fragment, which carry the service’s error text', () => {
    expect(isRedirectAdmitted({ requested, location: `${requested}#error=access_denied&error_code=otp_expired` })).toBe(
      true
    );
    expect(isRedirectAdmitted({ requested, location: `${requested}?error=access_denied` })).toBe(true);
  });

  it.each([
    ['a host that ends at a query mark', 'http://evil-host?x.localhost:5173/auth/confirm'],
    ['an address written in hexadecimal before a query mark', 'http://0xC0000201?x.localhost:5173/auth/confirm'],
    ['a query', 'http://t.localhost:5173/auth/confirm?next=1'],
    ['a fragment', 'http://t.localhost:5173/auth/confirm#x'],
    ['credentials', 'http://user:secret@t.localhost:5173/auth/confirm'],
    ['a host that a parser rewrites', 'http://T.localhost:5173/auth/confirm']
  ])('is false for a requested URL with %s, even when the service answers with it', (_label, asked) => {
    expect(isRedirectAdmitted({ requested: asked, location: asked })).toBe(false);
  });

  it('is true for a tenant subdomain the service answers with', () => {
    const asked = 'http://t.localhost:5173/fi/auth/confirm';
    expect(isRedirectAdmitted({ requested: asked, location: `${asked}#error=access_denied` })).toBe(true);
  });

  it.each([
    ['a missing header', null],
    ['an undefined header', undefined],
    ['an empty header', ''],
    ['another origin with the same path', 'https://elsewhere.example/en/auth/confirm'],
    ['the same host on another port', 'http://localhost:5174/en/auth/confirm'],
    ['the same host on another scheme', 'https://localhost:5173/en/auth/confirm'],
    ['the same origin with no path', 'http://localhost:5173'],
    ['the same origin with another locale', 'http://localhost:5173/fi/auth/confirm'],
    ['the same origin with a longer path', 'http://localhost:5173/en/auth/confirm/extra'],
    ['a relative path', '/en/auth/confirm'],
    ['text that is not a URL', 'not a url']
  ])('is false for %s', (_label, location) => {
    expect(isRedirectAdmitted({ requested, location })).toBe(false);
  });

  it('is false when the requested URL itself is not a URL', () => {
    expect(isRedirectAdmitted({ requested: 'not a url', location: 'http://localhost:5173/' })).toBe(false);
  });
});

describe('mintAccountLink', () => {
  const ADDRESS = 'person@example.org';

  /** A minter that records its calls in order and answers each mint with the given hash. */
  function minter(hash: unknown) {
    const calls: Array<[string, string]> = [];
    const effects: LinkMinter = {
      async createPasswordlessUser(address) {
        calls.push(['createPasswordlessUser', address]);
      },
      async mintMagicLink(address) {
        calls.push(['mintMagicLink', address]);
        return hash as string;
      },
      async mintRecoveryToken(address) {
        calls.push(['mintRecoveryToken', address]);
        return hash as string;
      }
    };
    return { calls, effects };
  }

  it('mints a recovery token for the account and creates no user, for a recovery link', async () => {
    const { calls, effects } = minter('tokenhash0123');
    const link = await mintAccountLink(effects, {
      origin: ORIGIN,
      address: ADDRESS,
      mail: 'recovery',
      locale: 'fi',
      app: 'admin'
    });
    expect(calls).toEqual([['mintRecoveryToken', ADDRESS]]);
    expect(link).toBe(`${ORIGIN}/fi/auth/confirm?token_hash=tokenhash0123&type=recovery&next=%2Fadmin`);
  });

  it('creates the passwordless user before minting the token, for a sign-in link', async () => {
    const { calls, effects } = minter('tokenhash0123');
    const link = await mintAccountLink(effects, {
      origin: ORIGIN,
      address: ADDRESS,
      mail: 'sign-in',
      locale: 'en',
      app: 'contestant'
    });
    expect(calls).toEqual([
      ['createPasswordlessUser', ADDRESS],
      ['mintMagicLink', ADDRESS]
    ]);
    expect(link).toBe(`${ORIGIN}/en/auth/confirm?token_hash=tokenhash0123&type=magiclink`);
  });

  it.each([[''], [null], [undefined]])('throws when the auth service issued the token hash %j', async (hash) => {
    const { effects } = minter(hash);
    await expect(
      mintAccountLink(effects, {
        origin: ORIGIN,
        address: ADDRESS,
        mail: 'sign-in',
        locale: 'en',
        app: 'contestant'
      })
    ).rejects.toThrow('The auth service issued no token hash.');
  });
});

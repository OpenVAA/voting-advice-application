import { describe, expect, it, vi } from 'vitest';
import {
  isAdminSignInPage,
  loginRedirectTargetOf,
  namesContestantPage,
  safeRedirectTarget
} from './loginRedirectTarget';

// Paraglide's `url` strategy: a non-base locale is the first path segment, the base locale has none.
vi.mock('#lib/paraglide/runtime.js', () => ({
  deLocalizeUrl: (url: URL) => {
    const delocalized = new URL(url);
    delocalized.pathname = url.pathname.replace(/^\/(fi|sv)(?=\/|$)/, '') || '/';
    return delocalized;
  }
}));

describe('loginRedirectTargetOf', () => {
  it('strips the leading separator from a base-locale path', () => {
    expect(loginRedirectTargetOf(new URL('http://localhost/contestant/profile'))).toBe('contestant/profile');
  });

  it('strips the locale prefix of a non-base locale', () => {
    expect(loginRedirectTargetOf(new URL('http://localhost/fi/contestant/questions/q-1'))).toBe(
      'contestant/questions/q-1'
    );
  });

  it('keeps a first segment that merely begins with a locale code', () => {
    expect(loginRedirectTargetOf(new URL('http://localhost/finance/x'))).toBe('finance/x');
  });

  it('produces a value the login action accepts', () => {
    expect(safeRedirectTarget(loginRedirectTargetOf(new URL('http://localhost/fi/contestant/settings')))).toBe(
      'contestant/settings'
    );
  });

  const SUPPORT = 'admin/11111111-1111-4111-8111-111111111111/support';
  const TICKET = 'ticket=22222222-2222-4222-8222-222222222222';

  it.each(['', '/fi'])('keeps the query of a linked support request (%j)', (prefix) => {
    const target = loginRedirectTargetOf(new URL(`http://localhost${prefix}/${SUPPORT}?${TICKET}`));
    expect(target).toBe(`${SUPPORT}?${TICKET}`);
    expect(safeRedirectTarget(target)).toBe(target);
  });

  it('drops the parameter that names a form action, and keeps the rest of the query', () => {
    expect(loginRedirectTargetOf(new URL('http://localhost/admin/programs?/allow&authorization_id=abc'))).toBe(
      'admin/programs?authorization_id=abc'
    );
    expect(loginRedirectTargetOf(new URL('http://localhost/admin/programs?/remove'))).toBe('admin/programs');
  });

  it('keeps the path alone when the validator refuses the query', () => {
    expect(loginRedirectTargetOf(new URL(`http://localhost/${SUPPORT}?next=https://evil.example`))).toBe(SUPPORT);
  });
});

describe('namesContestantPage', () => {
  const ID = '11111111-1111-4111-8111-111111111111';

  it.each([
    `contestant/candidate/${ID}`,
    `contestant/organization/${ID}/nominations`,
    `contestant/candidate/${ID}?a=b`
  ])('is true for %s', (value) => expect(namesContestantPage(value)).toBe(true));

  it.each([
    undefined,
    null,
    '',
    'contestant',
    'contestant/profile',
    `contestant/alliance/${ID}`,
    'contestant/candidate/not-an-id',
    `admin/contestants/candidate/${ID}`,
    `/contestant/candidate/${ID}`,
    `https://evil.example/contestant/candidate/${ID}`
  ])('is false for %s', (value) => expect(namesContestantPage(value)).toBe(false));
});

describe('safeRedirectTarget on the protected paths of the Contestant App', () => {
  it('accepts a path that names an entity', () => {
    const entityPath =
      'contestant/candidate/11111111-1111-4111-8111-111111111111/questions/33333333-3333-4333-8333-333333333333';

    expect(safeRedirectTarget(entityPath)).toBe(entityPath);
    expect(safeRedirectTarget(loginRedirectTargetOf(new URL(`http://localhost/fi/${entityPath}`)))).toBe(entityPath);
  });

  it('accepts a protected path that names no entity', () => {
    expect(safeRedirectTarget('contestant/profile')).toBe('contestant/profile');
    expect(safeRedirectTarget('contestant/questions/33333333-3333-4333-8333-333333333333')).toBe(
      'contestant/questions/33333333-3333-4333-8333-333333333333'
    );
  });
});

describe('isAdminSignInPage', () => {
  const CONTESTANT_PAGE = 'contestant/candidate/00000000-0000-4000-8000-000000000001';
  const SIGN_IN = { routeId: '/contestant/login/email', adminsSignInHere: true };

  it.each([CONTESTANT_PAGE, 'preview'])('is true on a sign-in page that leads to %s', (redirectTo) => {
    expect(isAdminSignInPage({ ...SIGN_IN, redirectTo })).toBe(true);
    expect(isAdminSignInPage({ ...SIGN_IN, routeId: '/contestant/login', redirectTo })).toBe(true);
  });

  it.each([
    ['another target', { ...SIGN_IN, redirectTo: 'contestant/settings' }],
    ['no target', { ...SIGN_IN, redirectTo: null }],
    ['a host where administrators do not sign in', { ...SIGN_IN, adminsSignInHere: false, redirectTo: 'preview' }],
    ['another page', { ...SIGN_IN, routeId: '/contestant/register', redirectTo: 'preview' }]
  ])('is false for %s', (_label, page) => {
    expect(isAdminSignInPage(page)).toBe(false);
  });
});

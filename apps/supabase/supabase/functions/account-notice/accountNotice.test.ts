import { describe, expect, it, vi } from 'vitest';
import { ACCOUNT_NOTICE_KINDS, handleAccountNotice, renderAccountNotice } from './accountNotice.ts';
import { EMPTY_MAIL_SETTINGS, MAIL_LOCALES } from '../_shared/mailTemplates.ts';
import type { LogFields } from '../_shared/failureDetail.ts';
import type { AccountNoticeDeps } from './accountNotice.ts';

const NOTICE = '7d0c5a3e-6a1d-4c55-9d0e-5f3a7c1b2d4e';
const PROJECT = '0f0c5a3e-6a1d-4c55-9d0e-5f3a7c1b2d4e';
const CLAIM = {
  state: 'send',
  kind: 'password_changed',
  recipient: 'a@example.test',
  locale: 'fi',
  project_id: PROJECT
};

/** The flow's effects, with the given ones replaced, and every line the flow wrote. */
function setUp(overrides: Partial<AccountNoticeDeps> = {}) {
  const lines: Array<LogFields | undefined> = [];
  const deps = {
    presentedKeys: ['key'],
    serviceRoleKeys: () => ['key'],
    claim: vi.fn(async (): Promise<unknown> => CLAIM),
    release: vi.fn(async () => undefined),
    markSent: vi.fn(async () => undefined),
    served: vi.fn(async () => ({
      served: true as const,
      projectId: PROJECT,
      origin: 'https://vote.example.test',
      adminOrigin: 'https://admin.example.test'
    })),
    mailSettings: vi.fn(async () => ({
      ...EMPTY_MAIL_SETTINGS,
      appNames: { fi: 'Vaalit & Me' },
      senderName: 'Vaalit',
      adminContact: 'help@example.test'
    })),
    send: vi.fn(async () => undefined),
    countMail: vi.fn(() => async () => undefined),
    log: (_: string, fields?: LogFields) => void lines.push(fields),
    ...overrides
  };
  return { deps, lines, run: (body: unknown = { notice_id: NOTICE }) => handleAccountNotice(async () => body, deps) };
}

describe('the account notice', () => {
  it.each(MAIL_LOCALES.flatMap((locale) => ACCOUNT_NOTICE_KINDS.map((kind) => [locale, kind] as const)))(
    'fills every sentence in %s for %s, with no link',
    (locale, kind) => {
      const { subject, text, html } = renderAccountNotice(kind, { locale, appName: 'Vote <Go>' });
      expect(subject + text).not.toMatch(/[{}]|undefined|https?:/);
      expect(subject).toContain('Vote <Go>');
      expect(html).toContain('Vote &lt;Go&gt;');
      expect(html).not.toContain('<a ');
    }
  );

  it('tells a changed address not to change the password it can no longer use', () => {
    expect(renderAccountNotice('email_changed', { locale: 'en', appName: 'X' }).text).not.toContain('password');
    expect(renderAccountNotice('mfa_factor_unenrolled', { locale: 'en', appName: 'X' }).text).toContain('password');
  });
});

describe('the notice of a password', () => {
  it('is true of a first password too', () => {
    const { subject, text } = renderAccountNotice('password_changed', { locale: 'en', appName: 'X' });
    expect(subject).toBe('X: Your password was set or changed');
    expect(text).toContain('A password was set or changed for your account in X.');
  });
});

describe('the flow of an account notice', () => {
  it('mails the account as its served project, in its locale, counts the mail for the project and marks it sent', async () => {
    const { deps, lines, run } = setUp();
    expect(await run()).toEqual({ status: 200, body: { status: 'sent' } });
    expect(deps.send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        to: 'a@example.test',
        locale: 'fi',
        subject: 'Vaalit & Me: Salasanasi on asetettu tai vaihdettu'
      }),
      expect.objectContaining({ senderName: 'Vaalit', adminContact: 'help@example.test' })
    );
    expect(deps.countMail).toHaveBeenCalledWith(PROJECT);
    expect(deps.markSent).toHaveBeenCalledWith(NOTICE);
    expect(lines).toContainEqual(expect.objectContaining({ event: 'mail', mail: 'accountNotice', project: PROJECT }));
    expect(JSON.stringify(lines)).not.toContain('a@example.test');
  });

  it.each([
    ['an account of no one project', { claim: async () => ({ ...CLAIM, project_id: null }) }],
    ['a project the function does not serve', { served: async () => ({ served: false as const }) }],
    [
      'a project that cannot be decided',
      {
        served: async () => {
          throw new Error('no SITE_URL');
        }
      }
    ]
  ])('mails %s as the deployment', async (_, overrides) => {
    const { deps, lines, run } = setUp(overrides);
    expect((await run()).body.status).toBe('sent');
    expect(deps.send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ subject: 'Vaalikone: Salasanasi on asetettu tai vaihdettu' }),
      EMPTY_MAIL_SETTINGS
    );
    expect(deps.mailSettings).not.toHaveBeenCalled();
    expect(deps.countMail).toHaveBeenCalledWith(null);
    expect(lines).toContainEqual(expect.objectContaining({ event: 'mail', scope: 'deployment' }));
  });

  it('hands the claim back when the transport refuses the mail', async () => {
    const { deps, run } = setUp({
      send: async () => {
        throw new Error('refused');
      }
    });
    expect(await run()).toEqual({ status: 200, body: { status: 'failed' } });
    expect(deps.release).toHaveBeenCalledWith(NOTICE);
    expect(deps.markSent).not.toHaveBeenCalled();
  });

  it('sends nothing for a notice that is done', async () => {
    const { deps, run } = setUp({ claim: async () => ({ state: 'done' }) });
    expect(await run()).toEqual({ status: 200, body: { status: 'done' } });
    expect(deps.send).not.toHaveBeenCalled();
  });

  it.each([
    ['a kind it does not know', { ...CLAIM, kind: 'recovery' }],
    ['no recipient', { ...CLAIM, recipient: '' }],
    ['a project that is no id', { ...CLAIM, project_id: 'x' }]
  ])('hands back a claim with %s', async (_, claimed) => {
    const { deps, run } = setUp({ claim: async () => claimed });
    expect((await run()).status).toBe(500);
    expect(deps.release).toHaveBeenCalledWith(NOTICE);
    expect(deps.send).not.toHaveBeenCalled();
  });

  it('refuses a caller without a service-role key before reading the body, and a body that names no notice', async () => {
    const { deps, run } = setUp({ presentedKeys: ['other'] });
    expect((await run()).status).toBe(401);
    expect(deps.claim).not.toHaveBeenCalled();
    expect((await setUp().run({ notice_id: 'x' })).status).toBe(400);
  });
});

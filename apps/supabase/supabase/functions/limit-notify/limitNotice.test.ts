import { describe, expect, it, vi } from 'vitest';
import { LIMIT_NOTICE, LIMIT_NOTICE_MAIL_TEMPLATES, NOTICED_LIMITS } from './limitNotice.ts';
import { handleNotice } from '../_shared/claimedNotice.ts';
import { EMPTY_MAIL_SETTINGS, MAIL_LOCALES } from '../_shared/mailTemplates.ts';
import type { LimitUse } from './limitNotice.ts';

const PROJECT = '0f0c5a3e-6a1d-4c55-9d0e-5f3a7c1b2d4e';
const AT = { locale: 'en', appName: 'Vote & Go', projectUrl: 'https://admin.example.test/admin/1' } as const;

const NEAR: LimitUse = { key: 'contestants', max: 1000, used: 800, percent: 80, closes_at: null };
const FULL: LimitUse = {
  key: 'voter_days',
  max: 30,
  used: 30,
  percent: 100,
  closes_at: '2027-04-18T10:00:00+00:00'
};

describe('the limit notice', () => {
  it('names each limit with its use, a used-up one in its own words, and escapes the html', () => {
    const { subject, text, html } = LIMIT_NOTICE.render([NEAR, FULL], AT);
    expect(subject).toBe('Vote & Go: A limit is about to be reached');
    expect(text).toContain(
      '- Candidates and parties: 800 of 1,000.\n- The time of the voter app has run out: April 18, 2027.'
    );
    expect(text).toContain(AT.projectUrl);
    expect(html).toContain('Vote &amp; Go has used');
  });

  it.each(MAIL_LOCALES)('fills every sentence in %s', (locale) => {
    const uses = NOTICED_LIMITS.flatMap((key) => [80, 100].map((percent) => ({ ...FULL, key, percent })));
    const { text, subject } = LIMIT_NOTICE.render(uses, { ...AT, locale });
    expect(subject + text).not.toMatch(/[{}]|undefined|Invalid/);
    expect(text.match(/^- /gm)).toHaveLength(uses.length);
    expect(LIMIT_NOTICE_MAIL_TEMPLATES[locale].linkLabel).not.toBe('');
  });

  it.each([
    ['none', undefined],
    ['an empty list', []],
    ['a limit it does not know', [{ ...NEAR, key: 'daily_mails' }]],
    ['a time that is none', [{ ...FULL, closes_at: 'soon' }]]
  ])('reads no notice from %s', (_, limits) => {
    expect(LIMIT_NOTICE.read({ limits })).toBeNull();
  });

  it('goes to each recipient alone, with the default Reply-To, and is then marked sent', async () => {
    const send = vi.fn(async () => undefined);
    const markSent = vi.fn(async () => undefined);
    const answer = await handleNotice(
      async () => ({ project_id: PROJECT }),
      {
        presentedKeys: ['key'],
        serviceRoleKeys: () => ['key'],
        claim: async () => ({
          state: 'send',
          project_id: PROJECT,
          recipients: ['a@example.test', 'b@example.test'],
          limits: [NEAR]
        }),
        release: async () => undefined,
        markSent,
        served: async () => ({
          served: true,
          projectId: PROJECT,
          origin: 'https://vote.example.test',
          adminOrigin: 'https://admin.example.test'
        }),
        mailSettings: async () => EMPTY_MAIL_SETTINGS,
        send,
        countMail: () => async () => undefined,
        log: () => undefined
      },
      LIMIT_NOTICE
    );
    expect(answer).toEqual({ status: 200, body: { status: 'sent' } });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'b@example.test', text: expect.stringContaining(`/admin/${PROJECT}`) }),
      expect.objectContaining({ replyTo: undefined })
    );
    expect(markSent).toHaveBeenCalledWith(PROJECT);
  });
});

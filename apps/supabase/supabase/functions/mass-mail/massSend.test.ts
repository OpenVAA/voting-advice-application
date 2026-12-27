/**
 * One run of a mailing with fake effects: the caller check, what is claimed and given back, one mail per recipient, the record of each outcome, and that no line names an address.
 *
 * The fake key is built by concatenation, so no literal in this file has the shape of a real key.
 */

import { describe, expect, it, vi } from 'vitest';
import { BATCH_SIZE, CONCURRENT_SENDS, handleMassSend } from './massSend.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import type { LogFields } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MassSendDeps, MassSendOutcome } from './massSend.ts';

const SECRET = 'sb_' + 'secret_' + 'configuredKey0123456789';
const PROJECT = '00000000-0000-4000-8000-0000000000a1';
const MAILING = '00000000-0000-4000-8000-0000000000b1';

function recipient(name: string, more: Record<string, unknown> = {}) {
  return {
    key: name,
    email: `${name}@example.test`,
    entity_id: name,
    has_account: true,
    preferred_locale: 'en',
    variables: { 'candidate.first_name': name },
    ...more
  };
}

function claimOf(recipients: Array<unknown>) {
  return {
    project_id: PROJECT,
    kind: 'message',
    default_locale: 'en',
    templates: { en: { subject: 'Hi {{candidate.first_name}}', body: 'Text' } },
    recipients
  };
}

function run(over: Partial<MassSendDeps> = {}, body: unknown = { mailing_id: MAILING }) {
  const lines = new Array<{ message: string; fields?: LogFields }>();
  const mails = new Array<OutgoingMail>();
  const records = new Array<{ outcomes: Array<MassSendOutcome>; goOn: boolean }>();
  const deps: MassSendDeps = {
    presentedKeys: [SECRET],
    serviceRoleKeys: () => [SECRET],
    claim: vi.fn(async () => claimOf([recipient('ada'), recipient('bob')])),
    record: async (_, outcomes, goOn) => {
      records.push({ outcomes, goOn });
    },
    served: async () => ({
      served: true,
      projectId: PROJECT,
      origin: 'https://vaa.example.test',
      adminOrigin: 'https://admin.example.test'
    }),
    mailSettings: async () => EMPTY_MAIL_SETTINGS,
    reachable: async () => undefined,
    send: async (mail) => {
      mails.push(mail);
    },
    wait: vi.fn(async () => undefined),
    countMail: () => async () => undefined,
    log: (message, fields) => lines.push({ message, fields }),
    ...over
  };
  const readBody = vi.fn(async () => body);
  return { answer: handleMassSend(readBody, deps), deps, lines, mails, records, readBody };
}

describe('handleMassSend', () => {
  it('refuses a caller without a service-role key before the body is read', async () => {
    const { answer, deps, readBody } = run({ presentedKeys: ['other'] });
    expect(await answer).toEqual({ status: 401, body: { status: 'unauthorized' } });
    expect(readBody).not.toHaveBeenCalled();
    expect(deps.claim).not.toHaveBeenCalled();
  });

  it.each([null, {}, { mailing_id: 'x' }])('refuses the body %j', async (body) => {
    const { answer, deps } = run({}, body);
    expect((await answer).status).toBe(400);
    expect(deps.claim).not.toHaveBeenCalled();
  });

  it('claims nobody while the mail server is out of reach', async () => {
    const { answer, deps, records } = run({
      reachable: async () => {
        throw Object.assign(new Error('no'), { code: 'ECONNECTION' });
      }
    });
    expect((await answer).body.status).toBe('unreachable');
    expect(deps.claim).not.toHaveBeenCalled();
    expect(records).toEqual([]);
  });

  it('ends when nobody waits', async () => {
    const { answer, mails, records } = run({ claim: async () => null });
    expect((await answer).body.status).toBe('done');
    expect([mails, records]).toEqual([[], []]);
  });

  it('mails each recipient once and records them', async () => {
    const { answer, deps, lines, mails, records } = run();
    expect(await answer).toEqual({ status: 200, body: { status: 'sent' } });
    expect(deps.claim).toHaveBeenCalledWith(MAILING, BATCH_SIZE);
    expect(mails.map(({ to, subject }) => [to, subject])).toEqual([
      ['ada@example.test', 'Hi ada'],
      ['bob@example.test', 'Hi bob']
    ]);
    expect(records).toEqual([
      {
        outcomes: [
          { key: 'ada', status: 'sent' },
          { key: 'bob', status: 'sent' }
        ],
        goOn: true
      }
    ]);
    expect(JSON.stringify(lines)).not.toContain('@');
    expect(lines.filter(({ fields }) => fields?.event === 'mail')).toHaveLength(2);
    expect(lines.every(({ fields }) => fields?.project === PROJECT)).toBe(true);
  });

  it('mails an announcement in the language of each recipient, with where to ask for a link and no token', async () => {
    const recipients = [
      recipient('ada', { has_account: false, preferred_locale: 'sv', variables: {} }),
      recipient('bob', { has_account: false, preferred_locale: 'fi', variables: {} })
    ];
    const { answer, lines, mails, records } = run({
      claim: async () => ({ ...claimOf(recipients), kind: 'announcement', templates: {} })
    });
    expect((await answer).body.status).toBe('sent');
    expect(records[0].outcomes.map(({ status }) => status)).toEqual(['sent', 'sent']);
    ['sv', 'fi'].forEach((locale, i) => {
      expect(mails[i].text).toContain(`https://vaa.example.test/${locale}/contestant/register?mode=email`);
      expect(mails[i].text).not.toMatch(/token|auth\/confirm/);
    });
    expect(lines.filter(({ fields }) => fields?.event === 'mail').map(({ fields }) => fields?.mail)).toEqual([
      'announcement',
      'announcement'
    ]);
  });

  it('refuses a claim of a kind it does not know', async () => {
    const { answer, mails } = run({ claim: async () => ({ ...claimOf([recipient('ada')]), kind: 'other' }) });
    expect((await answer).status).toBe(500);
    expect(mails).toEqual([]);
  });

  it('sends at most a few at once', async () => {
    let under = 0;
    let most = 0;
    const { answer, records } = run({
      claim: async () => claimOf(Array.from({ length: BATCH_SIZE }, (_, i) => recipient(`r${i}`))),
      send: async () => {
        most = Math.max(most, (under += 1));
        await new Promise((resolve) => setTimeout(resolve, 1));
        under -= 1;
      }
    });
    await answer;
    expect(most).toBe(CONCURRENT_SENDS);
    expect(records[0].outcomes).toHaveLength(BATCH_SIZE);
  });

  it('records a failed and an incomplete recipient and goes on', async () => {
    const send = vi.fn(async ({ to }: OutgoingMail) => {
      if (to.startsWith('ada')) throw Object.assign(new Error('for ada@example.test'), { responseCode: 550 });
    });
    const { answer, records, lines } = run({
      claim: async () => claimOf([recipient('ada'), recipient('bob', { variables: {} })]),
      send
    });
    expect((await answer).body.status).toBe('sent');
    expect(send).toHaveBeenCalledTimes(1);
    expect(records[0].goOn).toBe(true);
    expect([...records[0].outcomes].sort((a, b) => a.key.localeCompare(b.key))).toEqual([
      { key: 'ada', status: 'failed', code: '550' },
      { key: 'bob', status: 'incomplete' }
    ]);
    expect(JSON.stringify(lines)).not.toContain('ada@');
  });

  it('tries once more a mail the server put off, and never one whose fate is unknown', async () => {
    const send = vi
      .fn<(mail: OutgoingMail) => Promise<void>>()
      .mockRejectedValueOnce(Object.assign(new Error('slow down'), { responseCode: 454 }))
      .mockResolvedValueOnce(undefined);
    const putOff = run({ claim: async () => claimOf([recipient('ada')]), send });
    await putOff.answer;
    expect(putOff.records[0].outcomes).toEqual([{ key: 'ada', status: 'sent' }]);
    expect(putOff.deps.wait).toHaveBeenCalledTimes(1);

    const lost = vi.fn(async () => {
      throw Object.assign(new Error('closed'), { code: 'ECONNECTION', command: 'CONN' });
    });
    const unknown = run({ claim: async () => claimOf([recipient('ada')]), send: lost });
    await unknown.answer;
    expect(lost).toHaveBeenCalledTimes(1);
    expect(unknown.records[0].outcomes).toEqual([{ key: 'ada', status: 'failed', code: 'ECONNECTION' }]);
  });

  it('gives the batch back untried when the project is not served', async () => {
    const { answer, mails, records } = run({ served: async () => ({ served: false }) });
    expect((await answer).body.status).toBe('not-served');
    expect(mails).toEqual([]);
    expect(records).toEqual([
      {
        outcomes: [
          { key: 'ada', status: 'waiting' },
          { key: 'bob', status: 'waiting' }
        ],
        goOn: false
      }
    ]);
  });

  it.each([['served'], ['mailSettings']] as const)(
    'gives the batch back untried when the read of %s fails',
    async (read) => {
      const { answer, mails, records } = run({
        [read]: async () => {
          throw Object.assign(new Error('busy'), { code: '57014' });
        }
      });
      expect(await answer).toEqual({ status: 500, body: { status: 'internal' } });
      expect(mails).toEqual([]);
      expect(records).toEqual([
        {
          outcomes: [
            { key: 'ada', status: 'waiting' },
            { key: 'bob', status: 'waiting' }
          ],
          goOn: false
        }
      ]);
    }
  );

  it('attempts the record again and answers an error when it cannot be written', async () => {
    const record = vi.fn(async () => {
      throw Object.assign(new Error('busy'), { code: '40001' });
    });
    const { answer, mails } = run({ record });
    expect((await answer).status).toBe(500);
    expect(record).toHaveBeenCalledTimes(3);
    expect(mails).toHaveLength(2);
  });
});

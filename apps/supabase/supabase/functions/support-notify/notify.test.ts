/**
 * The notification flow of `support-notify` with fake effects and a recording log: the service-role key check before the body is read, the body, every claim state, the served-project gate, one single-recipient mail per recipient with the Reply-To rule, the sent mark and the release, and the log lines, every one after the claim naming the project and none naming an address, the message or the reference.
 *
 * Every fake key is built by concatenation, so no literal in this file has the shape of a real key.
 */

import { describe, expect, it, vi } from 'vitest';
import { handleNotify } from './notify.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import { presentedKeysOf } from '../_shared/platformCaller.ts';
import type { NoticeDeps } from '../_shared/claimedNotice.ts';
import type { LogFields } from '../_shared/failureDetail.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { ServedProject } from '../_shared/servedProject.ts';

const SECRET = 'sb_' + 'secret_' + 'configuredKey0123456789';
const LEGACY = 'eyJ' + 'hbGciOiJIUzI1NiJ9.' + 'legacyPayload.legacySignature';
const PROJECT = '00000000-0000-4000-8000-0000000000a1';
const TICKET_ID = '00000000-0000-4000-8000-0000000000b1';
const ADMIN_ORIGIN = 'https://admin.example.test';
const REFERENCE = 'K7M2Q9XZ';
const MESSAGE = 'My sign-in link does not work.';
const REPORTER = 'reporter@example.test';
const RECIPIENTS = ['first-admin@example.test', 'second-admin@example.test'];

const SETTINGS: MailSettings = {
  ...EMPTY_MAIL_SETTINGS,
  defaultLocale: 'fi',
  senderName: 'Vaalikone',
  adminContact: null
};

/** A claim answer that sends, with the given overrides of its ticket. */
function sendAnswer(ticket: Record<string, unknown> = {}, recipients: Array<string> = RECIPIENTS) {
  return {
    state: 'send',
    project_id: PROJECT,
    recipients,
    waiting: 2,
    ticket: {
      id: TICKET_ID,
      reference: REFERENCE,
      category: 'sign-in',
      message: MESSAGE,
      reply_email: REPORTER,
      reply_verified: false,
      app: 'contestant',
      route_id: '/contestant/login',
      locale: 'fi',
      build: 'b1',
      entity_type: null,
      entity_id: null,
      created_at: '2026-12-18T10:00:00+00:00',
      ...ticket
    }
  };
}

interface Recorded {
  lines: Array<{ message: string; fields?: LogFields }>;
  deps: NoticeDeps & {
    claim: ReturnType<typeof vi.fn>;
    release: ReturnType<typeof vi.fn>;
    markSent: ReturnType<typeof vi.fn>;
    send: ReturnType<typeof vi.fn>;
    served: ReturnType<typeof vi.fn>;
  };
}

/** Fake effects that present `keys` and claim `answer`, recording every line. */
function fakes(answer: unknown = sendAnswer(), keys: Array<string> = [SECRET]): Recorded {
  const lines: Recorded['lines'] = [];
  const served: ServedProject = {
    served: true,
    projectId: PROJECT,
    origin: 'https://vaalikone.example.test',
    adminOrigin: ADMIN_ORIGIN
  };
  const deps = {
    presentedKeys: keys,
    serviceRoleKeys: () => [SECRET, LEGACY],
    claim: vi.fn(async () => answer),
    release: vi.fn(async () => undefined),
    markSent: vi.fn(async () => undefined),
    served: vi.fn(async () => served),
    mailSettings: vi.fn(async () => SETTINGS),
    send: vi.fn(async () => undefined),
    countMail: vi.fn(() => async () => undefined),
    log: (message: string, fields?: LogFields) => lines.push({ message, fields })
  };
  return { lines, deps };
}

/** A body naming the ticket. */
async function readTicketBody(): Promise<unknown> {
  return { ticket_id: TICKET_ID };
}

/** The `call` lines and the `mail` lines of a run. */
function linesOf(recorded: Recorded) {
  return {
    calls: recorded.lines.filter((line) => line.fields?.event === 'call'),
    mails: recorded.lines.filter((line) => line.fields?.event === 'mail')
  };
}

describe('the caller check', () => {
  const differingLastByte = SECRET.slice(0, -1) + (SECRET.endsWith('9') ? '8' : '9');

  it.each([
    ['no key', []],
    ['an empty key', ['']],
    ['a wrong key', ['sb_' + 'secret_' + 'somethingElse']],
    ['a key of the right length differing in its last byte', [differingLastByte]],
    ['the publishable key', ['sb_' + 'publishable_' + 'configuredKey0123456789']]
  ])('refuses %s with 401 before the body is read and before any claim', async (_, keys) => {
    const recorded = fakes(sendAnswer(), keys);
    const readBody = vi.fn(async () => {
      throw new Error('the body was read');
    });
    expect(await handleNotify(readBody, recorded.deps)).toEqual({ status: 401, body: { status: 'unauthorized' } });
    expect(readBody).not.toHaveBeenCalled();
    expect(recorded.deps.claim).not.toHaveBeenCalled();
    const { calls } = linesOf(recorded);
    expect(calls).toHaveLength(1);
    expect(calls[0].fields?.project).toBeUndefined();
  });

  it.each([
    ['the configured secret key', [SECRET]],
    ['the legacy service-role key', [LEGACY]],
    ['a wrong key beside the right one', ['wrong', LEGACY]]
  ])('admits %s', async (_, keys) => {
    const recorded = fakes({ state: 'done', project_id: PROJECT }, keys);
    expect((await handleNotify(readTicketBody, recorded.deps)).status).toBe(200);
    expect(recorded.deps.claim).toHaveBeenCalledWith(TICKET_ID);
  });

  it('answers 500 without reading the body when the keys cannot be read', async () => {
    const recorded = fakes();
    recorded.deps.serviceRoleKeys = () => {
      throw Object.assign(new Error('unset'), { code: 'ERR_ENV_UNCONFIGURED', variable: 'FUNCTIONS_SECRET_KEY_NAME' });
    };
    const readBody = vi.fn(readTicketBody);
    expect(await handleNotify(readBody, recorded.deps)).toEqual({ status: 500, body: { status: 'internal' } });
    expect(readBody).not.toHaveBeenCalled();
  });
});

describe('presentedKeysOf', () => {
  it('reads the apikey header and the Bearer token, as given', () => {
    expect(presentedKeysOf({ apikey: SECRET, authorization: `Bearer ${LEGACY}` })).toEqual([SECRET, LEGACY]);
    expect(presentedKeysOf({ apikey: null, authorization: `bearer ${LEGACY}` })).toEqual([LEGACY]);
  });

  it('reads nothing from an absent header or an authorization of another scheme', () => {
    expect(presentedKeysOf({ apikey: null, authorization: null })).toEqual([]);
    expect(presentedKeysOf({ apikey: '', authorization: `Basic ${SECRET}` })).toEqual([]);
  });
});

describe('the body', () => {
  it.each([
    ['no ticket id', async () => ({})],
    ['a ticket id that is not a uuid', async () => ({ ticket_id: 'abc' })],
    ['a body that is not an object', async () => 'text'],
    ['a body that is not JSON', async () => Promise.reject(new SyntaxError('Unexpected token'))]
  ])('answers 400 for %s and claims nothing', async (_, readBody) => {
    const recorded = fakes();
    expect(await handleNotify(readBody, recorded.deps)).toEqual({ status: 400, body: { status: 'bad-request' } });
    expect(recorded.deps.claim).not.toHaveBeenCalled();
    expect(linesOf(recorded).calls[0].fields?.project).toBeUndefined();
  });
});

describe('a claim that sends nothing', () => {
  it.each(['done', 'no-recipient', 'deferred'])(
    'answers %s, sends nothing and writes one call line with the project',
    async (state) => {
      const recorded = fakes({ state, project_id: PROJECT });
      expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: state } });
      expect(recorded.deps.send).not.toHaveBeenCalled();
      expect(recorded.deps.release).not.toHaveBeenCalled();
      expect(recorded.deps.markSent).not.toHaveBeenCalled();
      const { calls } = linesOf(recorded);
      expect(calls).toHaveLength(1);
      expect(calls[0].fields?.project).toBe(PROJECT);
      expect(recorded.lines.every((line) => line.fields?.project === PROJECT)).toBe(true);
    }
  );

  it('writes the call line of an unknown ticket without a project', async () => {
    const recorded = fakes({ state: 'done' });
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'done' } });
    const { calls } = linesOf(recorded);
    expect(calls).toHaveLength(1);
    expect(calls[0].fields?.project).toBeUndefined();
  });

  it('answers 500 for a claim that throws, with a line naming the failure only', async () => {
    const recorded = fakes();
    recorded.deps.claim.mockRejectedValue(Object.assign(new Error(`failed for ${REPORTER}`), { code: '42501' }));
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 500, body: { status: 'internal' } });
    const failure = recorded.lines.find((line) => line.fields?.code === '42501');
    expect(failure).toBeDefined();
    expect(failure?.fields?.project).toBeUndefined();
    expect(JSON.stringify(recorded.lines)).not.toContain(REPORTER);
    expect(recorded.deps.send).not.toHaveBeenCalled();
  });

  it('answers 500 and releases a send claim whose answer is out of shape', async () => {
    const recorded = fakes({ ...sendAnswer(), recipients: 'not a list' });
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 500, body: { status: 'internal' } });
    expect(recorded.deps.release).toHaveBeenCalledWith(TICKET_ID);
    expect(recorded.deps.send).not.toHaveBeenCalled();
    expect(recorded.lines.every((line) => line.fields?.project === PROJECT)).toBe(true);
  });
});

describe('a claim that sends', () => {
  it('sends each recipient one mail with that recipient alone, from the project, and marks the ticket sent', async () => {
    const recorded = fakes();
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'sent' } });
    expect(recorded.deps.send).toHaveBeenCalledTimes(RECIPIENTS.length);
    const sent = recorded.deps.send.mock.calls.map(([mail]) => mail.to);
    expect(sent).toEqual(RECIPIENTS);
    for (const [mail, sender] of recorded.deps.send.mock.calls) {
      expect(typeof mail.to).toBe('string');
      expect(mail.to).not.toMatch(/[,;\s]/);
      expect(Object.keys(mail).sort()).toEqual(['html', 'locale', 'subject', 'text', 'to']);
      expect(sender).toEqual({ senderName: 'Vaalikone', adminContact: null, replyTo: null });
      for (const other of RECIPIENTS.filter((address) => address !== mail.to)) {
        expect(mail.subject).not.toContain(other);
        expect(mail.text).not.toContain(other);
        expect(mail.html).not.toContain(other);
      }
    }
    expect(recorded.deps.markSent).toHaveBeenCalledTimes(1);
    expect(recorded.deps.markSent).toHaveBeenCalledWith(TICKET_ID);
    expect(recorded.deps.release).not.toHaveBeenCalled();
  });

  it('gives an unverified reporter no Reply-To', async () => {
    const recorded = fakes(sendAnswer({ reply_verified: false }));
    await handleNotify(readTicketBody, recorded.deps);
    for (const [, sender] of recorded.deps.send.mock.calls) expect(sender.replyTo).toBeNull();
  });

  it("gives a verified reporter's address as the Reply-To", async () => {
    const recorded = fakes(sendAnswer({ reply_verified: true }));
    await handleNotify(readTicketBody, recorded.deps);
    for (const [, sender] of recorded.deps.send.mock.calls) expect(sender.replyTo).toBe(REPORTER);
  });

  it('gives a reporter with no address no Reply-To', async () => {
    const recorded = fakes(sendAnswer({ reply_email: null, reply_verified: false }));
    await handleNotify(readTicketBody, recorded.deps);
    for (const [, sender] of recorded.deps.send.mock.calls) expect(sender.replyTo).toBeNull();
  });

  it("writes the mail in the project's default locale with the link to the ticket in the Admin App", async () => {
    const recorded = fakes();
    await handleNotify(readTicketBody, recorded.deps);
    const [mail] = recorded.deps.send.mock.calls[0];
    expect(mail.locale).toBe('fi');
    expect(mail.text).toContain(`${ADMIN_ORIGIN}/admin/${PROJECT}/support?ticket=${TICKET_ID}`);
    expect(mail.subject).toContain(REFERENCE);
    expect(mail.subject).not.toContain(MESSAGE);
    expect(recorded.deps.served).toHaveBeenCalledWith(PROJECT);
  });

  it('writes one call line and a mail line per recipient, each with the project and none with an address, the message or the reference', async () => {
    const recorded = fakes(sendAnswer({ reply_verified: true }));
    await handleNotify(readTicketBody, recorded.deps);
    const { calls, mails } = linesOf(recorded);
    expect(calls).toHaveLength(1);
    expect(mails).toHaveLength(RECIPIENTS.length);
    for (const line of mails) {
      expect(line.fields).toMatchObject({
        project: PROJECT,
        mail: 'supportTicketNotice',
        locale: 'fi',
        outcome: 'sent'
      });
    }
    expect(recorded.lines.every((line) => line.fields?.project === PROJECT)).toBe(true);
    const json = JSON.stringify(recorded.lines);
    expect(json).not.toContain('@');
    expect(json).not.toContain(MESSAGE);
    expect(json).not.toContain(REFERENCE);
  });

  it('marks the ticket sent when one mail of two is accepted', async () => {
    const recorded = fakes();
    recorded.deps.send.mockRejectedValueOnce(Object.assign(new Error('refused'), { code: 'EENVELOPE' }));
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'sent' } });
    expect(recorded.deps.markSent).toHaveBeenCalledTimes(1);
    expect(recorded.deps.release).not.toHaveBeenCalled();
    expect(linesOf(recorded).mails.map((line) => line.fields?.outcome)).toEqual(['failed', 'sent']);
    expect(linesOf(recorded).mails[0].fields).toMatchObject({ name: 'Error', code: 'EENVELOPE' });
  });

  it('starts every mail without waiting for another to finish', async () => {
    const recorded = fakes();
    const allStarted = Promise.withResolvers<void>();
    recorded.deps.send.mockImplementation(async () => {
      if (recorded.deps.send.mock.calls.length === RECIPIENTS.length) allStarted.resolve();
      await allStarted.promise;
    });
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'sent' } });
    expect(recorded.deps.send).toHaveBeenCalledTimes(RECIPIENTS.length);
  });

  it('releases the claim when every mail fails', async () => {
    const recorded = fakes();
    recorded.deps.send.mockRejectedValue(Object.assign(new Error('refused'), { code: 'ECONNECTION' }));
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'failed' } });
    expect(recorded.deps.release).toHaveBeenCalledTimes(1);
    expect(recorded.deps.release).toHaveBeenCalledWith(TICKET_ID);
    expect(recorded.deps.markSent).not.toHaveBeenCalled();
    const { calls, mails } = linesOf(recorded);
    expect(mails.map((line) => line.fields?.outcome)).toEqual(['failed', 'failed']);
    expect([...calls, ...mails].every((line) => line.fields?.project === PROJECT)).toBe(true);
  });

  it('releases the claim and sends nothing when the project is not served', async () => {
    const recorded = fakes();
    recorded.deps.served.mockResolvedValue({ served: false });
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'not-served' } });
    expect(recorded.deps.release).toHaveBeenCalledWith(TICKET_ID);
    expect(recorded.deps.send).not.toHaveBeenCalled();
    expect(recorded.lines.length).toBeGreaterThan(0);
    expect(recorded.lines.every((line) => line.fields?.project === PROJECT)).toBe(true);
  });

  it('releases the claim and answers 500 when the served decision cannot be made', async () => {
    const recorded = fakes();
    recorded.deps.served.mockRejectedValue(
      Object.assign(new Error('unusable'), { code: 'ERR_ENV_UNCONFIGURED', variable: 'PUBLIC_PROJECT_ID' })
    );
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 500, body: { status: 'internal' } });
    expect(recorded.deps.release).toHaveBeenCalledWith(TICKET_ID);
    expect(recorded.deps.send).not.toHaveBeenCalled();
    const failure = recorded.lines.find((line) => line.fields?.code === 'ERR_ENV_UNCONFIGURED');
    expect(failure?.fields).toMatchObject({ project: PROJECT, variable: 'PUBLIC_PROJECT_ID' });
  });

  it('sends with the shipped texts when the settings cannot be read', async () => {
    const recorded = fakes();
    recorded.deps.mailSettings = vi.fn(async () => {
      throw new Error('read failed');
    });
    expect(await handleNotify(readTicketBody, recorded.deps)).toEqual({ status: 200, body: { status: 'sent' } });
    expect(recorded.deps.send.mock.calls[0][0].locale).toBe('en');
    expect(recorded.lines[0]).toEqual({
      message: 'the mail settings could not be read; the defaults are used',
      fields: { project: PROJECT, name: 'Error' }
    });
  });
});

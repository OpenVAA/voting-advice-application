/**
 * The Admin App recovery that names no project, path by path, with fakes that record every call in the order it was made, and the logger its lines are written through.
 *
 * No mocks of a module and no network: every effect of `issueCentralRecoveryLink` is a dependency, and each fake here is one.
 */

import { describe, expect, it } from 'vitest';
import { deploymentLog, issueCentralRecoveryLink } from './centralRecovery.ts';
import { EMPTY_MAIL_SETTINGS, renderRecoveryMail, renderSignInMail } from '../_shared/mailTemplates.ts';
import type { LogFields } from '../_shared/failureDetail.ts';
import type { LinkEligibility } from '../_shared/linkEligibility.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { CentralRecoveryDeps } from './centralRecovery.ts';
import type { DeploymentRecoveryRequest } from './contract.ts';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const WITNESS = '11111111-2222-3333-4444-555555555555';
const ADMIN_ORIGIN = 'https://admin.example.org';
const ADDRESS = 'person@example.org';
const RECOVERY_TOKEN_HASH = 'recoveryhash0123456789abcdef';

type Step =
  | 'signUpClosed'
  | 'redirectAdmitted'
  | 'eligibility'
  | 'createPasswordlessUser'
  | 'mintMagicLink'
  | 'mintRecoveryToken'
  | 'sendMail'
  | 'release'
  | 'completeWitness';

interface Recorded {
  calls: Array<{ step: Step; args: Array<unknown> }>;
  /** Every log call, `mail` lines included: the message and the members. */
  lines: Array<{ message: string; fields?: LogFields }>;
  mails: Array<OutgoingMail>;
  /** The sender each send was handed. */
  senders: Array<unknown>;
}

interface Behaviour {
  signUpClosed?: () => Promise<boolean>;
  redirectAdmitted?: () => Promise<boolean>;
  eligibility?: () => Promise<LinkEligibility | null>;
  failAt?: 'mintRecoveryToken' | 'sendMail';
  recoveryTokenHash?: string;
  releaseRejects?: boolean;
  witnessRejects?: boolean;
}

/** A failure whose message, like a real one, quotes what it failed on. Only its name and code may reach a log line. */
function failure(step: string): Error {
  return Object.assign(new Error(`${step} failed for ${ADDRESS} with ${RECOVERY_TOKEN_HASH}`), {
    name: 'AuthApiError',
    code: 'unexpected_failure'
  });
}

function harness(behaviour: Behaviour = {}): { deps: CentralRecoveryDeps; recorded: Recorded } {
  const recorded: Recorded = { calls: [], lines: [], mails: [], senders: [] };
  function record(step: Step, ...args: Array<unknown>): void {
    recorded.calls.push({ step, args });
  }
  const deps: CentralRecoveryDeps = {
    adminOrigin: ADMIN_ORIGIN,
    async signUpClosed() {
      record('signUpClosed');
      return behaviour.signUpClosed ? behaviour.signUpClosed() : true;
    },
    async redirectAdmitted(url) {
      record('redirectAdmitted', url);
      return behaviour.redirectAdmitted ? behaviour.redirectAdmitted() : true;
    },
    async eligibility(email) {
      record('eligibility', email);
      return behaviour.eligibility ? behaviour.eligibility() : { address: ADDRESS, mail: 'recovery' };
    },
    async createPasswordlessUser(address) {
      record('createPasswordlessUser', address);
    },
    async mintMagicLink(address) {
      record('mintMagicLink', address);
      return 'magichash';
    },
    async mintRecoveryToken(address) {
      record('mintRecoveryToken', address);
      if (behaviour.failAt === 'mintRecoveryToken') throw failure('mintRecoveryToken');
      return behaviour.recoveryTokenHash ?? RECOVERY_TOKEN_HASH;
    },
    async sendMail(mail, sender) {
      record('sendMail', mail, sender);
      recorded.senders.push(sender);
      if (behaviour.failAt === 'sendMail') throw failure('sendMail');
      recorded.mails.push(mail);
    },
    async release(email) {
      record('release', email);
      if (behaviour.releaseRejects) throw failure('release');
    },
    async completeWitness(id, outcome) {
      record('completeWitness', id, outcome);
      if (behaviour.witnessRejects) throw failure('completeWitness');
    },
    log(message, fields) {
      recorded.lines.push(fields === undefined ? { message } : { message, fields });
    }
  };
  return { deps, recorded };
}

function request(overrides: Partial<DeploymentRecoveryRequest> = {}): DeploymentRecoveryRequest {
  return {
    operation: 'request-recovery',
    scope: 'deployment',
    email: ADDRESS,
    locale: undefined,
    witness: null,
    app: 'admin',
    ...overrides
  };
}

function steps(recorded: Recorded): Array<Step> {
  return recorded.calls.map(({ step }) => step);
}

/** Every log line as text, so a test can say what none of them holds. */
function allLines(recorded: Recorded): string {
  return recorded.lines.map((line) => JSON.stringify(line)).join('\n');
}

describe('issueCentralRecoveryLink: an eligible address', () => {
  it('checks the deployment, asks the database, mints a recovery token and mails one recovery mail, in that order', async () => {
    const { deps, recorded } = harness();
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('sent');
    expect(steps(recorded)).toEqual([
      'signUpClosed',
      'redirectAdmitted',
      'eligibility',
      'mintRecoveryToken',
      'sendMail'
    ]);
    expect(recorded.calls.find(({ step }) => step === 'eligibility')?.args).toEqual([ADDRESS]);
    expect(recorded.calls.find(({ step }) => step === 'redirectAdmitted')?.args).toEqual([
      `${ADMIN_ORIGIN}/en/auth/confirm`
    ]);
  });

  it('mails a link on the Admin App origin that lands on the Admin App, in the shipped texts', async () => {
    const { deps, recorded } = harness();
    await issueCentralRecoveryLink(request(), deps);
    expect(recorded.mails).toHaveLength(1);
    const [mail] = recorded.mails;
    const link = `${ADMIN_ORIGIN}/en/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery&next=%2Fadmin`;
    expect(mail).toEqual({ to: ADDRESS, ...renderRecoveryMail('en', link) });
    expect(mail.text).toContain(link);
  });

  it('hands the mail to the transport with no project settings', async () => {
    const { deps, recorded } = harness();
    await issueCentralRecoveryLink(request(), deps);
    expect(recorded.senders).toEqual([EMPTY_MAIL_SETTINGS]);
  });

  it.each([
    ['fi', 'fi'],
    ['sv', 'sv'],
    [undefined, 'en'],
    ['xx', 'en'],
    ['toString', 'en']
  ])('writes the mail and its link in the locale %j as %s', async (asked, rendered) => {
    const { deps, recorded } = harness();
    await issueCentralRecoveryLink(request({ locale: asked }), deps);
    expect(recorded.mails[0].locale).toBe(rendered);
    expect(recorded.mails[0].text).toContain(`${ADMIN_ORIGIN}/${rendered}/auth/confirm?`);
  });

  it('writes one mail line naming the mail, its locale and its outcome, and no project', async () => {
    const { deps, recorded } = harness();
    await issueCentralRecoveryLink(request({ locale: 'fi' }), deps);
    expect(recorded.lines).toEqual([
      { message: 'mail', fields: { event: 'mail', mail: 'adminRecovery', locale: 'fi', outcome: 'sent' } }
    ]);
  });

  it('creates no account and mints no sign-in token', async () => {
    const { deps, recorded } = harness();
    await issueCentralRecoveryLink(request(), deps);
    expect(steps(recorded)).not.toContain('createPasswordlessUser');
    expect(steps(recorded)).not.toContain('mintMagicLink');
  });
});

describe('issueCentralRecoveryLink: an address that is only invited', () => {
  const invited: Behaviour = { eligibility: async () => ({ address: ADDRESS, mail: 'sign-in' }) };

  it('creates the account it may lack, mints a sign-in token and mails one sign-in mail, in that order', async () => {
    const { deps, recorded } = harness(invited);
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('sent');
    expect(steps(recorded)).toEqual([
      'signUpClosed',
      'redirectAdmitted',
      'eligibility',
      'createPasswordlessUser',
      'mintMagicLink',
      'sendMail'
    ]);
  });

  it('mails a link on the Admin App origin that lands on the Admin App, with no project settings', async () => {
    const { deps, recorded } = harness(invited);
    await issueCentralRecoveryLink(request({ locale: 'fi' }), deps);
    const link = `${ADMIN_ORIGIN}/fi/auth/confirm?token_hash=magichash&type=magiclink&next=%2Fadmin`;
    expect(recorded.mails).toEqual([{ to: ADDRESS, ...renderSignInMail('fi', link) }]);
    expect(recorded.senders).toEqual([EMPTY_MAIL_SETTINGS]);
  });

  it('names the mail adminSignIn in its line, and no address', async () => {
    const { deps, recorded } = harness(invited);
    await issueCentralRecoveryLink(request(), deps);
    expect(recorded.lines).toEqual([
      { message: 'mail', fields: { event: 'mail', mail: 'adminSignIn', locale: 'en', outcome: 'sent' } }
    ]);
    expect(allLines(recorded)).not.toContain(ADDRESS);
  });

  it('gives the slot back when the mail is not handed over', async () => {
    const { deps, recorded } = harness({ ...invited, failAt: 'sendMail' });
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded).at(-1)).toBe('release');
    expect(allLines(recorded)).not.toContain(ADDRESS);
  });
});

describe('issueCentralRecoveryLink: nothing to send', () => {
  it('mints, sends and gives back nothing for an address the database does not admit', async () => {
    const { deps, recorded } = harness({ eligibility: async () => null });
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).toEqual(['signUpClosed', 'redirectAdmitted', 'eligibility']);
    expect(recorded.lines).toEqual([]);
  });

  it.each([
    ['public sign-up is open', { signUpClosed: async () => false }],
    ['the redirect is not admitted', { redirectAdmitted: async () => false }]
  ])('asks the database nothing when %s', async (_label, behaviour: Behaviour) => {
    const { deps, recorded } = harness(behaviour);
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).not.toContain('eligibility');
    expect(recorded.mails).toEqual([]);
  });

  it('resolves not-sent and asks nothing further when the database question fails', async () => {
    const { deps, recorded } = harness({
      eligibility: async () => {
        throw failure('eligibility');
      }
    });
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).toEqual(['signUpClosed', 'redirectAdmitted', 'eligibility']);
    expect(allLines(recorded)).not.toContain(ADDRESS);
  });
});

describe('issueCentralRecoveryLink: a failed issue gives the slot back', () => {
  it.each([['mintRecoveryToken' as const], ['sendMail' as const]])(
    'releases the address when %s fails, and resolves not-sent',
    async (failAt) => {
      const { deps, recorded } = harness({ failAt });
      await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
      expect(steps(recorded).at(-1)).toBe('release');
      expect(recorded.calls.find(({ step }) => step === 'release')?.args).toEqual([ADDRESS]);
      expect(recorded.mails).toEqual([]);
    }
  );

  it('writes a failed mail line when the transport rejects', async () => {
    const { deps, recorded } = harness({ failAt: 'sendMail' });
    await issueCentralRecoveryLink(request(), deps);
    expect(recorded.lines).toContainEqual({
      message: 'mail',
      fields: { event: 'mail', mail: 'adminRecovery', locale: 'en', outcome: 'failed' }
    });
  });

  it('releases when the auth service issues no token hash', async () => {
    const { deps, recorded } = harness({ recoveryTokenHash: '' });
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).toEqual([
      'signUpClosed',
      'redirectAdmitted',
      'eligibility',
      'mintRecoveryToken',
      'release'
    ]);
  });

  it('still resolves not-sent when the release itself fails', async () => {
    const { deps } = harness({ failAt: 'sendMail', releaseRejects: true });
    await expect(issueCentralRecoveryLink(request(), deps)).resolves.toBe('not-sent');
  });

  it('names the failure by its name and code only', async () => {
    const { deps, recorded } = harness({ failAt: 'mintRecoveryToken' });
    await issueCentralRecoveryLink(request(), deps);
    expect(recorded.lines).toContainEqual({
      message: 'a link could not be issued or mailed; its slot is given back',
      fields: { name: 'AuthApiError', code: 'unexpected_failure' }
    });
  });
});

describe('issueCentralRecoveryLink: the completion witness', () => {
  it.each([
    ['sent', {}],
    ['not-sent', { eligibility: async () => null }],
    ['not-sent', { failAt: 'sendMail' as const }]
  ])('records %s on the witness the request names', async (outcome, behaviour: Behaviour) => {
    const { deps, recorded } = harness(behaviour);
    await issueCentralRecoveryLink(request({ witness: WITNESS }), deps);
    expect(recorded.calls.at(-1)).toEqual({ step: 'completeWitness', args: [WITNESS, outcome] });
  });

  it('completes no witness for a request that names none, and survives a witness that cannot be written', async () => {
    const { deps, recorded } = harness();
    await issueCentralRecoveryLink(request(), deps);
    expect(steps(recorded)).not.toContain('completeWitness');
    const failing = harness({ witnessRejects: true });
    await expect(issueCentralRecoveryLink(request({ witness: WITNESS }), failing.deps)).resolves.toBe('sent');
  });
});

describe('issueCentralRecoveryLink: no line names the address, the token or the link', () => {
  it.each([
    ['a sent mail', {}],
    ['a failed mint', { failAt: 'mintRecoveryToken' as const }],
    ['a failed send', { failAt: 'sendMail' as const }],
    ['a failed release', { failAt: 'sendMail' as const, releaseRejects: true }],
    ['a failed witness', { witnessRejects: true }]
  ])('on %s', async (_label, behaviour: Behaviour) => {
    const { deps, recorded } = harness(behaviour);
    await issueCentralRecoveryLink(request({ witness: WITNESS }), deps);
    const text = allLines(recorded);
    expect(text).not.toContain(ADDRESS);
    expect(text).not.toContain(RECOVERY_TOKEN_HASH);
    expect(text).not.toContain(ADMIN_ORIGIN);
    expect(text).not.toContain('example.org');
  });

  it('never rejects, even when the logger throws', async () => {
    const { deps } = harness({ failAt: 'sendMail' });
    const throwing: CentralRecoveryDeps = {
      ...deps,
      log() {
        throw new Error('the logger failed');
      }
    };
    await expect(issueCentralRecoveryLink(request(), throwing)).resolves.toBe('not-sent');
  });
});

describe('deploymentLog', () => {
  function capture(): { lines: Array<Record<string, unknown>>; write: (line: string) => void } {
    const lines: Array<Record<string, unknown>> = [];
    return { lines, write: (line) => lines.push(JSON.parse(line)) };
  }

  it('writes one JSON object per line carrying the function, the message and the deployment scope', () => {
    const { lines, write } = capture();
    deploymentLog('account-access', write)('call', { event: 'call', operation: 'request-recovery', status: 200 });
    expect(lines).toEqual([
      {
        fn: 'account-access',
        msg: 'call',
        scope: 'deployment',
        event: 'call',
        operation: 'request-recovery',
        status: 200
      }
    ]);
  });

  it('writes a mail line with the scope and no project, even when a project is passed', () => {
    const { lines, write } = capture();
    deploymentLog('account-access', write)('mail', {
      project: PROJECT,
      event: 'mail',
      mail: 'adminRecovery',
      locale: 'en',
      outcome: 'sent'
    });
    expect(lines).toEqual([
      {
        fn: 'account-access',
        msg: 'mail',
        scope: 'deployment',
        event: 'mail',
        mail: 'adminRecovery',
        locale: 'en',
        outcome: 'sent'
      }
    ]);
  });

  it('keeps a string member only when it is a short token, a status only when it is an integer, and nothing else', () => {
    const { lines, write } = capture();
    const fields = {
      event: 'mail',
      name: 'AuthApiError',
      code: `failed for ${ADDRESS}`,
      locale: 'x'.repeat(65),
      status: 1.5,
      variable: 'SMTP_FROM',
      email: ADDRESS
    } as unknown as LogFields;
    deploymentLog('account-access', write)('a failure', fields);
    expect(lines).toEqual([
      {
        fn: 'account-access',
        msg: 'a failure',
        scope: 'deployment',
        event: 'mail',
        name: 'AuthApiError',
        variable: 'SMTP_FROM'
      }
    ]);
  });

  it('writes a line without members as the function, the message and the scope', () => {
    const { lines, write } = capture();
    deploymentLog('account-access', write)('a message');
    expect(lines).toEqual([{ fn: 'account-access', msg: 'a message', scope: 'deployment' }]);
  });
});

/**
 * The order of a link issue, path by path and for each of the two issuers, with fakes that record every call in the order it was made.
 *
 * No mocks of a module and no network: every effect of `issueSignInLink` and of `issueRecoveryLink` is a dependency, and each fake here is one.
 */

import { describe, expect, it } from 'vitest';
import { isMissingFunction, issueRecoveryLink, issueSignInLink } from './linkIssue.ts';
import { bindLog } from '../_shared/failureDetail.ts';
import {
  EMPTY_MAIL_SETTINGS,
  parseMailSettings,
  renderRecoveryMail,
  renderSignInMail
} from '../_shared/mailTemplates.ts';
import type { Log, LogFields } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { RequestLinkRequest, RequestRecoveryRequest } from './contract.ts';
import type { LinkIssueDeps, LinkIssueOutcome } from './linkIssue.ts';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const WITNESS = '11111111-2222-3333-4444-555555555555';
const ORIGIN = 'http://localhost:5173';
const TYPED_ADDRESS = '  Person@Example.ORG ';
const ADDRESS = 'person@example.org';
const CODE = 'SECRETCODE-7H3K';
const TOKEN_HASH = 'tokenhash0123456789abcdef';
const RECOVERY_TOKEN_HASH = 'recoveryhash0123456789abcdef';

type Step =
  | 'signUpClosed'
  | 'mailSettings'
  | 'redirectAdmitted'
  | 'requestEligibility'
  | 'recoveryEligibility'
  | 'createPasswordlessUser'
  | 'mintMagicLink'
  | 'mintRecoveryToken'
  | 'sendMail'
  | 'release'
  | 'completeWitness';

interface Recorded {
  /** Every dependency call, in order. */
  calls: Array<{ step: Step; args: Array<unknown> }>;
  /** Every argument list passed to `log`, but the `mail` lines. */
  logs: Array<Array<unknown>>;
  mails: Array<OutgoingMail>;
  /** The members of every `mail` line, in order. */
  mailLines: Array<LogFields>;
  /** The settings each send was handed, in order. */
  sendSettings: Array<unknown>;
}

interface Behaviour {
  signUpClosed?: () => Promise<boolean>;
  redirectAdmitted?: () => Promise<boolean>;
  eligibility?: () => Promise<string | null>;
  /** What the database answers a recovery request. Without it the answer is the recovery mail for the address. */
  recovery?: () => Promise<{ address: string; mail: 'recovery' | 'sign-in' } | null>;
  failAt?: 'createPasswordlessUser' | 'mintMagicLink' | 'mintRecoveryToken' | 'sendMail';
  tokenHash?: string;
  recoveryTokenHash?: string;
  releaseRejects?: boolean;
  witnessRejects?: boolean;
  logThrows?: boolean;
  origin?: string;
  adminOrigin?: string;
  /** What the project's mail settings read answers. Without it the project overrides nothing. */
  mailSettings?: () => Promise<MailSettings>;
  /** The logger the deps carry. Without it every line is recorded in `logs`. */
  log?: Log;
}

/** A failure whose message, like a real one, quotes what it failed on. Only its name and code may reach a log line. */
function failure(step: string): Error {
  return Object.assign(new Error(`${step} failed for ${ADDRESS} with ${CODE} and ${TOKEN_HASH}`), {
    name: 'AuthApiError',
    code: 'unexpected_failure'
  });
}

function harness(behaviour: Behaviour = {}): { deps: LinkIssueDeps; recorded: Recorded } {
  const recorded: Recorded = { calls: [], logs: [], mails: [], mailLines: [], sendSettings: [] };
  function record(step: Step, ...args: Array<unknown>): void {
    recorded.calls.push({ step, args });
  }
  function failIf(step: Behaviour['failAt']): void {
    if (behaviour.failAt === step) throw failure(step as string);
  }

  const deps: LinkIssueDeps = {
    origin: behaviour.origin ?? ORIGIN,
    adminOrigin: behaviour.adminOrigin ?? ORIGIN,
    async signUpClosed() {
      record('signUpClosed');
      return behaviour.signUpClosed ? behaviour.signUpClosed() : true;
    },
    async mailSettings(projectId) {
      record('mailSettings', projectId);
      return behaviour.mailSettings ? behaviour.mailSettings() : EMPTY_MAIL_SETTINGS;
    },
    async redirectAdmitted(confirmPageUrl) {
      record('redirectAdmitted', confirmPageUrl);
      return behaviour.redirectAdmitted ? behaviour.redirectAdmitted() : true;
    },
    async requestEligibility(request) {
      record('requestEligibility', request);
      return behaviour.eligibility ? behaviour.eligibility() : ADDRESS;
    },
    async recoveryEligibility(request) {
      record('recoveryEligibility', request);
      return behaviour.recovery ? behaviour.recovery() : { address: ADDRESS, mail: 'recovery' };
    },
    async createPasswordlessUser(address) {
      record('createPasswordlessUser', address);
      failIf('createPasswordlessUser');
    },
    async mintMagicLink(address) {
      record('mintMagicLink', address);
      failIf('mintMagicLink');
      return behaviour.tokenHash ?? TOKEN_HASH;
    },
    async mintRecoveryToken(address) {
      record('mintRecoveryToken', address);
      failIf('mintRecoveryToken');
      return behaviour.recoveryTokenHash ?? RECOVERY_TOKEN_HASH;
    },
    async sendMail(mail, settings) {
      record('sendMail', mail);
      recorded.sendSettings.push(settings);
      failIf('sendMail');
      recorded.mails.push(mail);
    },
    async release(slot) {
      record('release', slot);
      if (behaviour.releaseRejects) throw failure('release');
    },
    async completeWitness(id, outcome) {
      record('completeWitness', id, outcome);
      if (behaviour.witnessRejects) throw failure('completeWitness');
    },
    log:
      behaviour.log ??
      ((...args) => {
        if (args[0] === 'mail') recorded.mailLines.push(args[1] ?? {});
        else recorded.logs.push(args);
        if (behaviour.logThrows) throw new Error('the logger failed');
      })
  };
  return { deps, recorded };
}

function request(overrides: Partial<RequestLinkRequest> = {}): RequestLinkRequest {
  return {
    operation: 'request-link',
    projectId: PROJECT,
    email: TYPED_ADDRESS,
    code: CODE,
    locale: 'fi',
    witness: null,
    ...overrides
  };
}

function recoveryRequest(overrides: Partial<RequestRecoveryRequest> = {}): RequestRecoveryRequest {
  return {
    operation: 'request-recovery',
    projectId: PROJECT,
    email: TYPED_ADDRESS,
    locale: 'fi',
    witness: null,
    app: 'contestant',
    ...overrides
  };
}

/** The steps that were called, in order. */
function steps(recorded: Recorded): Array<Step> {
  return recorded.calls.map((call) => call.step);
}

/** Every call of one step, in order. */
function callsOf(recorded: Recorded, step: Step): Array<{ step: Step; args: Array<unknown> }> {
  return recorded.calls.filter((call) => call.step === step);
}

/** The seven paths, each with the outcome it must end in. */
const PATHS: Array<[string, Behaviour, LinkIssueOutcome]> = [
  ['a successful issue', {}, 'sent'],
  ['a deployment whose sign-up is not closed', { signUpClosed: async () => false }, 'not-sent'],
  ['a confirm page URL the auth service refuses', { redirectAdmitted: async () => false }, 'not-sent'],
  ['an address the database calls ineligible', { eligibility: async () => null }, 'not-sent'],
  ['a failed user creation', { failAt: 'createPasswordlessUser' }, 'not-sent'],
  ['a failed token issue', { failAt: 'mintMagicLink' }, 'not-sent'],
  ['a failed send', { failAt: 'sendMail' }, 'not-sent']
];

describe('a successful issue', () => {
  it('calls the checks, the eligibility, the user creation, the mint and the mail in that order and resolves sent', async () => {
    const { deps, recorded } = harness();
    await expect(issueSignInLink(request(), deps)).resolves.toBe('sent');
    expect(steps(recorded)).toEqual([
      'signUpClosed',
      'mailSettings',
      'redirectAdmitted',
      'requestEligibility',
      'createPasswordlessUser',
      'mintMagicLink',
      'sendMail'
    ]);
  });

  it('never releases the slot', async () => {
    const { deps, recorded } = harness();
    await issueSignInLink(request(), deps);
    expect(callsOf(recorded, 'release')).toEqual([]);
  });

  it('asks the redirect question for the confirm page URL of the request’s locale on the configured origin', async () => {
    const { deps, recorded } = harness();
    await issueSignInLink(request({ locale: 'sv' }), deps);
    expect(callsOf(recorded, 'redirectAdmitted')[0].args).toEqual([`${ORIGIN}/sv/auth/confirm`]);
  });

  it('asks eligibility with the project, the address and the code as the request carried them', async () => {
    const { deps, recorded } = harness();
    await issueSignInLink(request(), deps);
    expect(callsOf(recorded, 'requestEligibility')[0].args).toEqual([
      { projectId: PROJECT, email: TYPED_ADDRESS, code: CODE }
    ]);
  });

  it('creates the user, mints the token and mails for the address the database returned, and for no other', async () => {
    const claimant = 'claimant@example.net';
    const { deps, recorded } = harness({ eligibility: async () => claimant });
    await issueSignInLink(request({ email: 'someone.else@example.org' }), deps);
    expect(callsOf(recorded, 'createPasswordlessUser')[0].args).toEqual([claimant]);
    expect(callsOf(recorded, 'mintMagicLink')[0].args).toEqual([claimant]);
    expect(recorded.mails).toHaveLength(1);
    expect(recorded.mails[0].to).toBe(claimant);
  });

  it('mails the request’s locale with a link to that locale’s confirm page carrying the token hash and the type', async () => {
    const { deps, recorded } = harness();
    await issueSignInLink(request({ locale: 'fi' }), deps);
    const [mail] = recorded.mails;
    const link = `${ORIGIN}/fi/auth/confirm?token_hash=${TOKEN_HASH}&type=magiclink`;
    expect(mail.subject).toBe(renderSignInMail('fi', '').subject);
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(link.replace('&', '&amp;'));
    expect(Object.keys(mail).sort()).toEqual(['html', 'locale', 'subject', 'text', 'to']);
    expect(mail.locale).toBe('fi');
  });

  it.each([['de'], ['__proto__'], [undefined]])('mails the default locale for the locale %j', async (locale) => {
    const { deps, recorded } = harness();
    await issueSignInLink(request({ locale }), deps);
    expect(recorded.mails[0].subject).toBe(renderSignInMail('en', '').subject);
    expect(recorded.mails[0].text).toContain(`${ORIGIN}/en/auth/confirm?`);
  });
});

describe('a deployment that must not issue links takes no slot', () => {
  it.each([
    ['the sign-up check answers false', { signUpClosed: async () => false }, ['signUpClosed']],
    [
      'the sign-up check rejects',
      {
        signUpClosed: async () => {
          throw failure('settings');
        }
      },
      ['signUpClosed']
    ],
    [
      'the redirect check answers false',
      { redirectAdmitted: async () => false },
      ['signUpClosed', 'mailSettings', 'redirectAdmitted']
    ],
    [
      'the redirect check rejects',
      {
        redirectAdmitted: async () => {
          throw failure('redirect');
        }
      },
      ['signUpClosed', 'mailSettings', 'redirectAdmitted']
    ],
    ['the project origin is not a bare origin', { origin: 'https://vaa.example/app' }, ['signUpClosed', 'mailSettings']]
  ] as Array<[string, Behaviour, Array<Step>]>)(
    'ends before eligibility is asked when %s',
    async (_label, behaviour, expected) => {
      const { deps, recorded } = harness(behaviour);
      await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
      expect(steps(recorded)).toEqual(expected);
      expect(callsOf(recorded, 'requestEligibility')).toEqual([]);
      expect(callsOf(recorded, 'release')).toEqual([]);
      expect(recorded.mails).toEqual([]);
    }
  );

  it('says in the log which check refused', async () => {
    const closed = harness({ signUpClosed: async () => false });
    await issueSignInLink(request(), closed.deps);
    expect(closed.recorded.logs).toEqual([['public sign-up is not disabled on this deployment; no link issued']]);

    const refused = harness({ redirectAdmitted: async () => false });
    await issueSignInLink(request(), refused.deps);
    expect(refused.recorded.logs).toEqual([
      ['the project origin is not admitted by the auth redirect allowlist; no link issued']
    ]);
  });

  it('treats a check that answers something other than true as a refusal', async () => {
    const { deps, recorded } = harness({ signUpClosed: (async () => 'true') as never });
    await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
    expect(callsOf(recorded, 'requestEligibility')).toEqual([]);
  });
});

describe('an address the database calls ineligible', () => {
  it.each([
    ['null', null],
    ['an empty string', ''],
    ['undefined', undefined]
  ])(
    'creates no user, mints nothing, sends nothing, releases nothing and logs nothing for %s',
    async (_label, answer) => {
      const { deps, recorded } = harness({ eligibility: (async () => answer) as never });
      await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
      expect(steps(recorded)).toEqual(['signUpClosed', 'mailSettings', 'redirectAdmitted', 'requestEligibility']);
      expect(recorded.mails).toEqual([]);
      expect(recorded.logs).toEqual([]);
    }
  );

  it('releases nothing when the eligibility question itself rejects', async () => {
    const { deps, recorded } = harness({
      eligibility: async () => {
        throw failure('eligibility');
      }
    });
    await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).toEqual(['signUpClosed', 'mailSettings', 'redirectAdmitted', 'requestEligibility']);
  });
});

describe('a slot that was taken and mailed nothing is given back', () => {
  it.each([
    ['createPasswordlessUser', ['createPasswordlessUser', 'release']],
    ['mintMagicLink', ['createPasswordlessUser', 'mintMagicLink', 'release']],
    ['sendMail', ['createPasswordlessUser', 'mintMagicLink', 'sendMail', 'release']]
  ] as Array<[NonNullable<Behaviour['failAt']>, Array<Step>]>)(
    'calls release exactly once with the project, the address and the code when %s fails, and resolves not-sent',
    async (failAt, tail) => {
      const { deps, recorded } = harness({ failAt });
      await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
      expect(steps(recorded)).toEqual([
        'signUpClosed',
        'mailSettings',
        'redirectAdmitted',
        'requestEligibility',
        ...tail
      ]);
      expect(callsOf(recorded, 'release')).toHaveLength(1);
      expect(callsOf(recorded, 'release')[0].args).toEqual([{ projectId: PROJECT, address: ADDRESS, code: CODE }]);
      expect(recorded.mails).toEqual([]);
    }
  );

  it('releases with the address the database returned, not the one that was typed', async () => {
    const claimant = 'claimant@example.net';
    const { deps, recorded } = harness({ eligibility: async () => claimant, failAt: 'sendMail' });
    await issueSignInLink(request({ email: 'someone.else@example.org' }), deps);
    expect(callsOf(recorded, 'release')[0].args).toEqual([{ projectId: PROJECT, address: claimant, code: CODE }]);
  });

  it('releases with a null code for a request that named an address only', async () => {
    const { deps, recorded } = harness({ failAt: 'mintMagicLink' });
    await issueSignInLink(request({ code: null }), deps);
    expect(callsOf(recorded, 'release')[0].args).toEqual([{ projectId: PROJECT, address: ADDRESS, code: null }]);
  });

  it('gives the slot back and sends nothing when the auth service issues no token hash', async () => {
    const { deps, recorded } = harness({ tokenHash: '' });
    await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
    expect(callsOf(recorded, 'release')).toHaveLength(1);
    expect(callsOf(recorded, 'sendMail')).toEqual([]);
  });

  it('does not reject when release rejects', async () => {
    const { deps, recorded } = harness({ failAt: 'sendMail', releaseRejects: true });
    await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
    expect(callsOf(recorded, 'release')).toHaveLength(1);
    expect(recorded.logs.map((args) => args[0])).toEqual([
      'a link could not be issued or mailed; its slot is given back',
      'the slot could not be given back'
    ]);
  });
});

describe('the completion witness', () => {
  it.each(PATHS)(
    'is completed exactly once after %s, with the outcome of that path',
    async (_label, behaviour, outcome) => {
      const { deps, recorded } = harness(behaviour);
      await expect(issueSignInLink(request({ witness: WITNESS }), deps)).resolves.toBe(outcome);
      expect(callsOf(recorded, 'completeWitness')).toHaveLength(1);
      expect(callsOf(recorded, 'completeWitness')[0].args).toEqual([WITNESS, outcome]);
      expect(steps(recorded).at(-1)).toBe('completeWitness');
    }
  );

  it('reads sent on the successful path only', () => {
    expect(PATHS.filter(([, , outcome]) => outcome === 'sent').map(([label]) => label)).toEqual(['a successful issue']);
  });

  it.each(PATHS)('is never completed after %s when the request names none', async (_label, behaviour) => {
    const { deps, recorded } = harness(behaviour);
    await issueSignInLink(request({ witness: null }), deps);
    expect(callsOf(recorded, 'completeWitness')).toEqual([]);
  });

  it('is completed as not-sent when a check rejects', async () => {
    const { deps, recorded } = harness({
      signUpClosed: async () => {
        throw failure('settings');
      }
    });
    await expect(issueSignInLink(request({ witness: WITNESS }), deps)).resolves.toBe('not-sent');
    expect(callsOf(recorded, 'completeWitness')[0].args).toEqual([WITNESS, 'not-sent']);
  });

  it.each(PATHS)('does not make the function reject when it rejects after %s', async (_label, behaviour, outcome) => {
    const { deps, recorded } = harness({ ...behaviour, witnessRejects: true });
    await expect(issueSignInLink(request({ witness: WITNESS }), deps)).resolves.toBe(outcome);
    expect(recorded.logs.at(-1)?.[0]).toBe('the completion witness could not be written');
  });
});

/** A locale as a caller might send it: text of the caller's choosing, outside the set. */
const CALLER_LOCALE = 'zz-CALLER-LOCALE';

describe('the log', () => {
  const SECRETS = [ADDRESS, TYPED_ADDRESS.trim(), 'Person@Example', CODE, TOKEN_HASH, WITNESS, 'token_hash='];

  const EVERY_PATH: Array<[string, Behaviour]> = [
    ...PATHS.map(([label, behaviour]): [string, Behaviour] => [label, behaviour]),
    ['a failed send whose release rejects', { failAt: 'sendMail', releaseRejects: true }],
    ['a successful issue whose witness rejects', { witnessRejects: true }],
    [
      'a sign-up check that rejects',
      {
        signUpClosed: async () => {
          throw failure('settings');
        }
      }
    ],
    [
      'an eligibility question that rejects',
      {
        eligibility: async () => {
          throw failure('eligibility');
        }
      }
    ]
  ];

  it.each(EVERY_PATH)('never receives the address, the code or the token hash after %s', async (_label, behaviour) => {
    const { deps, recorded } = harness(behaviour);
    await issueSignInLink(request({ witness: WITNESS }), deps);
    const written = JSON.stringify([recorded.logs, recorded.mailLines]);
    for (const secret of SECRETS) expect(written).not.toContain(secret);
  });

  it('carries the name and the code of a failure and nothing else of it', async () => {
    const { deps, recorded } = harness({ failAt: 'mintMagicLink' });
    await issueSignInLink(request(), deps);
    expect(recorded.logs).toEqual([
      [
        'a link could not be issued or mailed; its slot is given back',
        { name: 'AuthApiError', code: 'unexpected_failure' }
      ]
    ]);
  });

  it('drops a name or a code that is not a short token', async () => {
    const { deps, recorded } = harness({
      eligibility: async () => {
        throw Object.assign(new Error('x'), { name: `Error for ${ADDRESS}`, code: `${CODE} was refused` });
      }
    });
    await issueSignInLink(request(), deps);
    expect(recorded.logs).toEqual([['the link issue ended before eligibility was settled; no link issued', {}]]);
  });

  it('logs a thrown value that is not an object without reading it', async () => {
    const { deps, recorded } = harness({
      eligibility: async () => {
        throw ADDRESS;
      }
    });
    await expect(issueSignInLink(request(), deps)).resolves.toBe('not-sent');
    expect(recorded.logs).toEqual([['the link issue ended before eligibility was settled; no link issued', {}]]);
  });

  it('cannot turn an outcome into a rejection by failing', async () => {
    const failing = harness({ failAt: 'sendMail', logThrows: true });
    await expect(issueSignInLink(request({ witness: WITNESS }), failing.deps)).resolves.toBe('not-sent');
    expect(callsOf(failing.recorded, 'release')).toHaveLength(1);
    expect(callsOf(failing.recorded, 'completeWitness')).toHaveLength(1);
  });
});

/** The one call of a step, after asserting that it was made exactly once. */
function onlyCall(recorded: Recorded, step: Step): { step: Step; args: Array<unknown> } {
  const calls = callsOf(recorded, step);
  expect(calls).toHaveLength(1);
  return calls[0];
}

/** The one mail handed to the transport, after asserting that there was exactly one. */
function onlyMail(recorded: Recorded): OutgoingMail {
  expect(recorded.mails).toHaveLength(1);
  return recorded.mails[0];
}

/** What the database answers for an address that has only an open invitation. */
async function signInAnswer(): Promise<{ address: string; mail: 'sign-in' }> {
  return { address: ADDRESS, mail: 'sign-in' };
}

/** Every path of a recovery request, each with the outcome it must end in. */
const RECOVERY_PATHS: Array<[string, Behaviour, LinkIssueOutcome]> = [
  ['a recovery mail sent', {}, 'sent'],
  ['a sign-in mail sent', { recovery: signInAnswer }, 'sent'],
  ['a deployment whose sign-up is not closed', { signUpClosed: async () => false }, 'not-sent'],
  ['a confirm page URL the auth service refuses', { redirectAdmitted: async () => false }, 'not-sent'],
  ['an address the database answers nothing for', { recovery: async () => null }, 'not-sent'],
  ['a failed recovery token issue', { failAt: 'mintRecoveryToken' }, 'not-sent'],
  ['a failed send of the recovery mail', { failAt: 'sendMail' }, 'not-sent'],
  [
    'a failed user creation on the sign-in arm',
    { recovery: signInAnswer, failAt: 'createPasswordlessUser' },
    'not-sent'
  ],
  ['a failed token issue on the sign-in arm', { recovery: signInAnswer, failAt: 'mintMagicLink' }, 'not-sent'],
  ['a failed send of the sign-in mail', { recovery: signInAnswer, failAt: 'sendMail' }, 'not-sent']
];

describe('issueRecoveryLink: an address the database answers recovery for', () => {
  it('calls the checks, the eligibility, the recovery mint and the mail in that order and resolves sent', async () => {
    const { deps, recorded } = harness();
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('sent');
    expect(steps(recorded)).toEqual([
      'signUpClosed',
      'mailSettings',
      'redirectAdmitted',
      'recoveryEligibility',
      'mintRecoveryToken',
      'sendMail'
    ]);
  });

  it('never calls createPasswordlessUser, so a recovery request creates no account', async () => {
    const { deps, recorded } = harness();
    await issueRecoveryLink(recoveryRequest({ witness: WITNESS }), deps);
    expect(callsOf(recorded, 'createPasswordlessUser')).toEqual([]);
    expect(callsOf(recorded, 'mintMagicLink')).toEqual([]);
    expect(callsOf(recorded, 'requestEligibility')).toEqual([]);
  });

  it.each([['mintRecoveryToken'], ['sendMail']] as Array<[NonNullable<Behaviour['failAt']>]>)(
    'never calls createPasswordlessUser when %s fails either',
    async (failAt) => {
      const { deps, recorded } = harness({ failAt });
      await issueRecoveryLink(recoveryRequest(), deps);
      expect(callsOf(recorded, 'createPasswordlessUser')).toEqual([]);
    }
  );

  it('never releases the slot', async () => {
    const { deps, recorded } = harness();
    await issueRecoveryLink(recoveryRequest(), deps);
    expect(callsOf(recorded, 'release')).toEqual([]);
  });

  it('asks the redirect question for the confirm page URL of the request’s locale on the configured origin', async () => {
    const { deps, recorded } = harness();
    await issueRecoveryLink(recoveryRequest({ locale: 'sv' }), deps);
    expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${ORIGIN}/sv/auth/confirm`]);
  });

  it('asks eligibility with the project and the address as the request carried them, and nothing else', async () => {
    const { deps, recorded } = harness();
    await issueRecoveryLink(recoveryRequest({ witness: WITNESS }), deps);
    expect(onlyCall(recorded, 'recoveryEligibility').args).toEqual([{ projectId: PROJECT, email: TYPED_ADDRESS }]);
  });

  it('mints and mails for the address the database returned, and for no other', async () => {
    const holder = 'holder@example.net';
    const { deps, recorded } = harness({ recovery: async () => ({ address: holder, mail: 'recovery' }) });
    await issueRecoveryLink(recoveryRequest({ email: 'someone.else@example.org' }), deps);
    expect(onlyCall(recorded, 'mintRecoveryToken').args).toEqual([holder]);
    expect(onlyMail(recorded).to).toBe(holder);
  });

  it('mails the recovery mail of the request’s locale with a link to that locale’s confirm page carrying the recovery token hash and the type recovery', async () => {
    const { deps, recorded } = harness();
    await issueRecoveryLink(recoveryRequest({ locale: 'fi' }), deps);
    const mail = onlyMail(recorded);
    const link = `${ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery`;
    expect(mail.subject).toBe(renderRecoveryMail('fi', '').subject);
    expect(mail.subject).not.toBe(renderSignInMail('fi', '').subject);
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(link.replace('&', '&amp;'));
    expect(mail.text).not.toContain('magiclink');
    expect(Object.keys(mail).sort()).toEqual(['html', 'locale', 'subject', 'text', 'to']);
    expect(mail.locale).toBe('fi');
  });

  it.each([['de'], ['__proto__'], [undefined]])(
    'mails the default locale’s recovery mail for the locale %j',
    async (locale) => {
      const { deps, recorded } = harness();
      await issueRecoveryLink(recoveryRequest({ locale }), deps);
      const mail = onlyMail(recorded);
      expect(mail.subject).toBe(renderRecoveryMail('en', '').subject);
      expect(mail.text).toContain(`${ORIGIN}/en/auth/confirm?`);
    }
  );
});

describe('issueRecoveryLink: an address the database answers sign-in for', () => {
  it('runs the sign-in issue after its own eligibility step: the user, the sign-in mint and the mail, in that order', async () => {
    const { deps, recorded } = harness({ recovery: signInAnswer });
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('sent');
    expect(steps(recorded)).toEqual([
      'signUpClosed',
      'mailSettings',
      'redirectAdmitted',
      'recoveryEligibility',
      'createPasswordlessUser',
      'mintMagicLink',
      'sendMail'
    ]);
    expect(callsOf(recorded, 'mintRecoveryToken')).toEqual([]);
    expect(callsOf(recorded, 'requestEligibility')).toEqual([]);
  });

  it('mails the sign-in mail with a link of the type magiclink, for the address the database returned', async () => {
    const invitee = 'invitee@example.net';
    const { deps, recorded } = harness({ recovery: async () => ({ address: invitee, mail: 'sign-in' }) });
    await issueRecoveryLink(recoveryRequest({ email: 'someone.else@example.org', locale: 'fi' }), deps);
    const mail = onlyMail(recorded);
    const link = `${ORIGIN}/fi/auth/confirm?token_hash=${TOKEN_HASH}&type=magiclink`;
    expect(onlyCall(recorded, 'createPasswordlessUser').args).toEqual([invitee]);
    expect(onlyCall(recorded, 'mintMagicLink').args).toEqual([invitee]);
    expect(mail.to).toBe(invitee);
    expect(mail.subject).toBe(renderSignInMail('fi', '').subject);
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(link.replace('&', '&amp;'));
  });
});

describe('issueRecoveryLink: an address the database answers nothing for', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a bare address', ADDRESS],
    ['an answer with a blank address', { address: '', mail: 'recovery' }],
    ['an answer with no address', { mail: 'recovery' }],
    ['an answer whose address is not a string', { address: 7, mail: 'recovery' }],
    ['an answer naming a third kind of mail', { address: ADDRESS, mail: 'invite' }],
    ['an answer naming no kind of mail', { address: ADDRESS }]
  ])('mints nothing, sends nothing, releases nothing and logs nothing for %s', async (_label, answer) => {
    const { deps, recorded } = harness({ recovery: (async () => answer) as never });
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).toEqual(['signUpClosed', 'mailSettings', 'redirectAdmitted', 'recoveryEligibility']);
    expect(recorded.mails).toEqual([]);
    expect(recorded.logs).toEqual([]);
  });

  it('releases nothing when the eligibility question itself rejects', async () => {
    const { deps, recorded } = harness({
      recovery: async () => {
        throw failure('eligibility');
      }
    });
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('not-sent');
    expect(steps(recorded)).toEqual(['signUpClosed', 'mailSettings', 'redirectAdmitted', 'recoveryEligibility']);
  });
});

describe('issueRecoveryLink: a deployment that must not issue links takes no slot', () => {
  it.each([
    ['the sign-up check answers false', { signUpClosed: async () => false }, ['signUpClosed']],
    [
      'the sign-up check rejects',
      {
        signUpClosed: async () => {
          throw failure('settings');
        }
      },
      ['signUpClosed']
    ],
    [
      'the redirect check answers false',
      { redirectAdmitted: async () => false },
      ['signUpClosed', 'mailSettings', 'redirectAdmitted']
    ],
    [
      'the redirect check rejects',
      {
        redirectAdmitted: async () => {
          throw failure('redirect');
        }
      },
      ['signUpClosed', 'mailSettings', 'redirectAdmitted']
    ],
    ['the project origin is not a bare origin', { origin: 'https://vaa.example/app' }, ['signUpClosed', 'mailSettings']]
  ] as Array<[string, Behaviour, Array<Step>]>)(
    'ends before eligibility is asked when %s',
    async (_label, behaviour, expected) => {
      const { deps, recorded } = harness(behaviour);
      await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('not-sent');
      expect(steps(recorded)).toEqual(expected);
      expect(callsOf(recorded, 'recoveryEligibility')).toEqual([]);
      expect(callsOf(recorded, 'release')).toEqual([]);
      expect(recorded.mails).toEqual([]);
    }
  );
});

describe('issueRecoveryLink: a slot that was taken and mailed nothing is given back', () => {
  it.each([
    ['mintRecoveryToken', {}, ['mintRecoveryToken', 'release']],
    ['sendMail', {}, ['mintRecoveryToken', 'sendMail', 'release']],
    ['createPasswordlessUser', { recovery: signInAnswer }, ['createPasswordlessUser', 'release']],
    ['mintMagicLink', { recovery: signInAnswer }, ['createPasswordlessUser', 'mintMagicLink', 'release']],
    ['sendMail', { recovery: signInAnswer }, ['createPasswordlessUser', 'mintMagicLink', 'sendMail', 'release']]
  ] as Array<[NonNullable<Behaviour['failAt']>, Behaviour, Array<Step>]>)(
    'calls release exactly once with the project, the address and no code when %s fails, and resolves not-sent (%j)',
    async (failAt, behaviour, tail) => {
      const { deps, recorded } = harness({ ...behaviour, failAt });
      await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('not-sent');
      expect(steps(recorded)).toEqual([
        'signUpClosed',
        'mailSettings',
        'redirectAdmitted',
        'recoveryEligibility',
        ...tail
      ]);
      expect(callsOf(recorded, 'release')).toHaveLength(1);
      expect(onlyCall(recorded, 'release').args).toEqual([{ projectId: PROJECT, address: ADDRESS, code: null }]);
      expect(recorded.mails).toEqual([]);
    }
  );

  it('releases with the address the database returned, not the one that was typed', async () => {
    const holder = 'holder@example.net';
    const { deps, recorded } = harness({
      recovery: async () => ({ address: holder, mail: 'recovery' }),
      failAt: 'sendMail'
    });
    await issueRecoveryLink(recoveryRequest({ email: 'someone.else@example.org' }), deps);
    expect(onlyCall(recorded, 'release').args).toEqual([{ projectId: PROJECT, address: holder, code: null }]);
  });

  it('gives the slot back and sends nothing when the auth service issues no recovery token hash', async () => {
    const { deps, recorded } = harness({ recoveryTokenHash: '' });
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('not-sent');
    expect(callsOf(recorded, 'release')).toHaveLength(1);
    expect(callsOf(recorded, 'sendMail')).toEqual([]);
  });

  it('does not reject when release rejects', async () => {
    const { deps, recorded } = harness({ failAt: 'mintRecoveryToken', releaseRejects: true });
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('not-sent');
    expect(callsOf(recorded, 'release')).toHaveLength(1);
    expect(recorded.logs.map((args) => args[0])).toEqual([
      'a link could not be issued or mailed; its slot is given back',
      'the slot could not be given back'
    ]);
  });
});

describe('issueRecoveryLink: the completion witness', () => {
  it.each(RECOVERY_PATHS)(
    'is completed exactly once after %s, with the outcome of that path',
    async (_label, behaviour, outcome) => {
      const { deps, recorded } = harness(behaviour);
      await expect(issueRecoveryLink(recoveryRequest({ witness: WITNESS }), deps)).resolves.toBe(outcome);
      expect(callsOf(recorded, 'completeWitness')).toHaveLength(1);
      expect(onlyCall(recorded, 'completeWitness').args).toEqual([WITNESS, outcome]);
      expect(steps(recorded).at(-1)).toBe('completeWitness');
    }
  );

  it('reads sent on the two paths that hand over a mail, and on no other', () => {
    expect(RECOVERY_PATHS.filter(([, , outcome]) => outcome === 'sent').map(([label]) => label)).toEqual([
      'a recovery mail sent',
      'a sign-in mail sent'
    ]);
  });

  it.each(RECOVERY_PATHS)('is never completed after %s when the request names none', async (_label, behaviour) => {
    const { deps, recorded } = harness(behaviour);
    await issueRecoveryLink(recoveryRequest({ witness: null }), deps);
    expect(callsOf(recorded, 'completeWitness')).toEqual([]);
  });

  it('is completed as not-sent when a check rejects', async () => {
    const { deps, recorded } = harness({
      signUpClosed: async () => {
        throw failure('settings');
      }
    });
    await expect(issueRecoveryLink(recoveryRequest({ witness: WITNESS }), deps)).resolves.toBe('not-sent');
    expect(onlyCall(recorded, 'completeWitness').args).toEqual([WITNESS, 'not-sent']);
  });

  it.each(RECOVERY_PATHS)(
    'does not make the function reject when it rejects after %s',
    async (_label, behaviour, outcome) => {
      const { deps, recorded } = harness({ ...behaviour, witnessRejects: true });
      await expect(issueRecoveryLink(recoveryRequest({ witness: WITNESS }), deps)).resolves.toBe(outcome);
      expect(recorded.logs.at(-1)?.[0]).toBe('the completion witness could not be written');
    }
  );
});

describe('issueRecoveryLink: the log', () => {
  const SECRETS = [
    ADDRESS,
    TYPED_ADDRESS.trim(),
    'Person@Example',
    TOKEN_HASH,
    RECOVERY_TOKEN_HASH,
    WITNESS,
    'token_hash=',
    CALLER_LOCALE
  ];

  const EVERY_PATH: Array<[string, Behaviour]> = [
    ...RECOVERY_PATHS.map(([label, behaviour]): [string, Behaviour] => [label, behaviour]),
    ['a failed recovery token issue whose release rejects', { failAt: 'mintRecoveryToken', releaseRejects: true }],
    ['a recovery mail sent whose witness rejects', { witnessRejects: true }],
    [
      'an eligibility question that rejects',
      {
        recovery: async () => {
          throw failure('eligibility');
        }
      }
    ]
  ];

  it.each(EVERY_PATH)(
    'never receives the address, a token hash, the witness or the locale after %s',
    async (_label, behaviour) => {
      const { deps, recorded } = harness(behaviour);
      await issueRecoveryLink(recoveryRequest({ witness: WITNESS, locale: CALLER_LOCALE }), deps);
      const written = JSON.stringify([recorded.logs, recorded.mailLines]);
      for (const secret of SECRETS) expect(written).not.toContain(secret);
    }
  );

  it('carries the name and the code of a failure and nothing else of it', async () => {
    const { deps, recorded } = harness({ failAt: 'mintRecoveryToken' });
    await issueRecoveryLink(recoveryRequest(), deps);
    expect(recorded.logs).toEqual([
      [
        'a link could not be issued or mailed; its slot is given back',
        { name: 'AuthApiError', code: 'unexpected_failure' }
      ]
    ]);
  });

  it('cannot turn an outcome into a rejection by failing', async () => {
    const failing = harness({ failAt: 'sendMail', logThrows: true });
    await expect(issueRecoveryLink(recoveryRequest({ witness: WITNESS }), failing.deps)).resolves.toBe('not-sent');
    expect(callsOf(failing.recorded, 'release')).toHaveLength(1);
    expect(callsOf(failing.recorded, 'completeWitness')).toHaveLength(1);
  });
});

describe('the app a recovery request was made in', () => {
  it('puts the Admin App’s path into the recovery link of a request made there, after the type', async () => {
    const { deps, recorded } = harness();
    await issueRecoveryLink(recoveryRequest({ app: 'admin' }), deps);
    const link = `${ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery&next=%2Fadmin`;
    expect(onlyMail(recorded).text).toContain(link);
  });

  it('puts it into the sign-in link an address with only an invitation is mailed', async () => {
    const { deps, recorded } = harness({ recovery: signInAnswer });
    await issueRecoveryLink(recoveryRequest({ app: 'admin' }), deps);
    const link = `${ORIGIN}/fi/auth/confirm?token_hash=${TOKEN_HASH}&type=magiclink&next=%2Fadmin`;
    expect(onlyMail(recorded).text).toContain(link);
  });

  it.each([
    ['the recovery link', {}, `token_hash=${RECOVERY_TOKEN_HASH}&type=recovery`],
    ['the sign-in link', { recovery: signInAnswer }, `token_hash=${TOKEN_HASH}&type=magiclink`]
  ] as Array<[string, Behaviour, string]>)(
    'mails %s of a request that names no app with no `next`',
    async (_kind, behaviour, query) => {
      const { deps, recorded } = harness(behaviour);
      await issueRecoveryLink(recoveryRequest(), deps);
      const mail = onlyMail(recorded);
      expect(mail.text).toContain(`${ORIGIN}/fi/auth/confirm?${query}`);
      expect(mail.text).not.toContain('next=');
    }
  );

  it('mails the sign-in link of a link request with no `next`', async () => {
    const { deps, recorded } = harness();
    await issueSignInLink(request(), deps);
    expect(onlyMail(recorded).text).toContain(`${ORIGIN}/fi/auth/confirm?token_hash=${TOKEN_HASH}&type=magiclink`);
    expect(onlyMail(recorded).text).not.toContain('next=');
  });
});

describe('the origin a link starts with, by its app', () => {
  const PROJECT_ORIGIN = 'http://p1.localhost:5173';
  const ADMIN_ORIGIN = 'http://admin.localhost:5173';
  const origins: Behaviour = { origin: PROJECT_ORIGIN, adminOrigin: ADMIN_ORIGIN };

  it("starts an Admin App recovery link with the Admin App's origin and asks about that origin's confirm page", async () => {
    const { deps, recorded } = harness(origins);
    await issueRecoveryLink(recoveryRequest({ app: 'admin' }), deps);
    expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${ADMIN_ORIGIN}/fi/auth/confirm`]);
    expect(onlyMail(recorded).text).toContain(
      `${ADMIN_ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery&next=%2Fadmin`
    );
    expect(onlyMail(recorded).text).not.toContain(PROJECT_ORIGIN);
  });

  it("starts the sign-in link an Admin App recovery request earns with the Admin App's origin", async () => {
    const { deps, recorded } = harness({ ...origins, recovery: signInAnswer });
    await issueRecoveryLink(recoveryRequest({ app: 'admin' }), deps);
    expect(onlyMail(recorded).text).toContain(
      `${ADMIN_ORIGIN}/fi/auth/confirm?token_hash=${TOKEN_HASH}&type=magiclink&next=%2Fadmin`
    );
  });

  it("starts a Contestant App recovery link with the project's origin and asks about that origin's confirm page", async () => {
    const { deps, recorded } = harness(origins);
    await issueRecoveryLink(recoveryRequest(), deps);
    expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${PROJECT_ORIGIN}/fi/auth/confirm`]);
    expect(onlyMail(recorded).text).toContain(
      `${PROJECT_ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery`
    );
    expect(onlyMail(recorded).text).not.toContain(ADMIN_ORIGIN);
  });

  it("starts a sign-in link of a link request with the project's origin", async () => {
    const { deps, recorded } = harness(origins);
    await issueSignInLink(request(), deps);
    expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${PROJECT_ORIGIN}/fi/auth/confirm`]);
    expect(onlyMail(recorded).text).toContain(
      `${PROJECT_ORIGIN}/fi/auth/confirm?token_hash=${TOKEN_HASH}&type=magiclink`
    );
  });
});

describe('the origin a link starts with, in each mode', () => {
  const SITE_ORIGIN = 'http://127.0.0.1:5173';

  it("starts every link with SITE_URL's origin in single mode, the Admin App's included", async () => {
    const single: Behaviour = { origin: SITE_ORIGIN, adminOrigin: SITE_ORIGIN };
    const contestant = harness(single);
    await issueRecoveryLink(recoveryRequest(), contestant.deps);
    expect(onlyMail(contestant.recorded).text).toContain(
      `${SITE_ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery`
    );
    const admin = harness(single);
    await issueRecoveryLink(recoveryRequest({ app: 'admin' }), admin.deps);
    expect(onlyCall(admin.recorded, 'redirectAdmitted').args).toEqual([`${SITE_ORIGIN}/fi/auth/confirm`]);
    expect(onlyMail(admin.recorded).text).toContain(
      `${SITE_ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery&next=%2Fadmin`
    );
  });

  it("mails each of two projects' requests a link on its own origin, and the Admin App's on the central one", async () => {
    const ADMIN = 'http://admin.localhost:5173';
    const first = harness({ origin: 'http://p1.localhost:5173', adminOrigin: ADMIN });
    const second = harness({ origin: 'http://p2.localhost:5173', adminOrigin: ADMIN });
    await issueSignInLink(request(), first.deps);
    await issueSignInLink(request(), second.deps);
    expect(onlyMail(first.recorded).text).toContain('http://p1.localhost:5173/fi/auth/confirm?');
    expect(onlyMail(first.recorded).text).not.toContain('p2.localhost');
    expect(onlyMail(second.recorded).text).toContain('http://p2.localhost:5173/fi/auth/confirm?');
    expect(onlyMail(second.recorded).text).not.toContain('p1.localhost');
    const admin = harness({ origin: 'http://p1.localhost:5173', adminOrigin: ADMIN });
    await issueRecoveryLink(recoveryRequest({ app: 'admin' }), admin.deps);
    expect(onlyMail(admin.recorded).text).toContain(`${ADMIN}/fi/auth/confirm?`);
    expect(onlyMail(admin.recorded).text).toContain('next=%2Fadmin');
    expect(onlyMail(admin.recorded).text).not.toContain('http://p1.localhost:5173/');
  });
});

describe('every line of a served request carries its project', () => {
  const SERVED = '22222222-3333-4444-5555-666666666666';

  /** A logger bound to the served project the way the handler binds it, over one that records every line. */
  function boundRecorder(): { log: Log; lines: Array<[string, LogFields | undefined]> } {
    const lines: Array<[string, LogFields | undefined]> = [];
    return { log: bindLog((message, fields) => lines.push([message, fields]), { project: SERVED }), lines };
  }

  const FAILURES: Array<[string, Behaviour]> = [
    ['a deployment whose sign-up is not closed', { signUpClosed: async () => false }],
    ['a confirm page URL the auth service refuses', { redirectAdmitted: async () => false }],
    [
      'mail settings that cannot be read',
      {
        mailSettings: async () => {
          throw failure('mailSettings');
        }
      }
    ],
    ['a failed token issue', { failAt: 'mintMagicLink' }],
    ['a failed send', { failAt: 'sendMail' }],
    ['a failed send whose release rejects', { failAt: 'sendMail', releaseRejects: true }],
    ['a witness that rejects', { witnessRejects: true }],
    [
      'an eligibility question that rejects',
      {
        eligibility: async () => {
          throw failure('eligibility');
        }
      }
    ]
  ];

  it.each(FAILURES)('writes every line with the project after %s', async (_label, behaviour) => {
    const recorder = boundRecorder();
    const { deps } = harness({ ...behaviour, log: recorder.log });
    await issueSignInLink(request({ witness: WITNESS }), deps);
    await issueRecoveryLink(recoveryRequest({ witness: WITNESS }), deps);
    expect(recorder.lines.length).toBeGreaterThan(0);
    for (const [message, fields] of recorder.lines) expect(fields?.project, message).toBe(SERVED);
  });
});

describe("each send: the project's identity and one mail line", () => {
  const P1 = '22222222-3333-4444-5555-666666666666';
  const P2 = '33333333-4444-5555-6666-777777777777';
  const NAMED: MailSettings = { ...EMPTY_MAIL_SETTINGS, senderName: 'P1', adminContact: 'c@p1.example' };

  it("hands the transport the project's display name and contact", async () => {
    const { deps, recorded } = harness({ mailSettings: async () => NAMED });
    await issueSignInLink(request(), deps);
    expect(recorded.sendSettings).toHaveLength(1);
    expect(recorded.sendSettings[0]).toMatchObject({ senderName: 'P1', adminContact: 'c@p1.example' });
  });

  it('hands the transport no display name and no contact when the settings cannot be read', async () => {
    const { deps, recorded } = harness({
      mailSettings: async () => {
        throw failure('mailSettings');
      }
    });
    await issueRecoveryLink(recoveryRequest(), deps);
    expect(recorded.sendSettings).toHaveLength(1);
    expect(recorded.sendSettings[0]).toMatchObject({ senderName: null, adminContact: null });
  });

  it.each([
    ['a link request', () => issueSignInLink, {}, 'contestant', 'signIn'],
    ['a recovery request', () => issueRecoveryLink, {}, 'contestant', 'recovery'],
    [
      'a recovery request earning the sign-in mail',
      () => issueRecoveryLink,
      { recovery: signInAnswer },
      'contestant',
      'signIn'
    ],
    ['an Admin App recovery request', () => issueRecoveryLink, {}, 'admin', 'adminRecovery'],
    [
      'an Admin App recovery request earning the sign-in mail',
      () => issueRecoveryLink,
      { recovery: signInAnswer },
      'admin',
      'adminSignIn'
    ]
  ] as Array<[string, () => typeof issueRecoveryLink, Behaviour, 'contestant' | 'admin', string]>)(
    'writes one sent mail line for %s, naming the project, the mail and its locale',
    async (_label, issuer, behaviour, app, kind) => {
      const { deps, recorded } = harness(behaviour);
      await expect(issuer()(recoveryRequest({ app }), deps)).resolves.toBe('sent');
      expect(recorded.mailLines).toEqual([
        { project: PROJECT, event: 'mail', mail: kind, locale: 'fi', outcome: 'sent' }
      ]);
    }
  );

  it('writes one failed mail line when the transport rejects, and none when nothing was handed to it', async () => {
    const failed = harness({ failAt: 'sendMail' });
    await issueSignInLink(request(), failed.deps);
    expect(failed.recorded.mailLines).toEqual([
      { project: PROJECT, event: 'mail', mail: 'signIn', locale: 'fi', outcome: 'failed' }
    ]);
    for (const behaviour of [
      { failAt: 'mintMagicLink' },
      { redirectAdmitted: async () => false }
    ] as Array<Behaviour>) {
      const { deps, recorded } = harness(behaviour);
      await issueSignInLink(request(), deps);
      expect(recorded.mailLines).toEqual([]);
    }
  });

  it('writes no address, code or token into a mail line', async () => {
    for (const behaviour of [{}, { failAt: 'sendMail' }] as Array<Behaviour>) {
      const { deps, recorded } = harness(behaviour);
      await issueSignInLink(request({ witness: WITNESS }), deps);
      const written = JSON.stringify(recorded.mailLines);
      expect(written).not.toContain('@');
      for (const secret of [CODE, TOKEN_HASH, 'token_hash', WITNESS, ORIGIN]) expect(written).not.toContain(secret);
    }
  });

  it("writes each of two projects' mail lines with its own project", async () => {
    const first = harness();
    const second = harness();
    await issueSignInLink(request({ projectId: P1 }), first.deps);
    await issueRecoveryLink(recoveryRequest({ projectId: P2 }), second.deps);
    expect(first.recorded.mailLines.map((line) => line.project)).toEqual([P1]);
    expect(second.recorded.mailLines.map((line) => line.project)).toEqual([P2]);
  });
});

describe('isMissingFunction', () => {
  it.each([[{ code: 'PGRST202', message: 'Could not find the function' }], [{ code: '42883' }]])(
    'is true for %j, a call of a function the database does not hold',
    (error) => {
      expect(isMissingFunction(error)).toBe(true);
    }
  );

  it.each([
    [{ code: '42501' }],
    [{ code: 'PGRST301' }],
    [{ code: 42883 }],
    [{}],
    [null],
    ['PGRST202'],
    [new Error('x')]
  ])('is false for %j', (error) => {
    expect(isMissingFunction(error)).toBe(false);
  });

  it('reads no inherited code', () => {
    expect(isMissingFunction(Object.create({ code: 'PGRST202' }))).toBe(false);
  });
});

describe("the project's mail settings", () => {
  const BRANDED = parseMailSettings({
    defaultLocale: 'fi',
    overrides: { 'dynamic.appName': { sv: 'Unga valkompassen' } }
  });

  it("are read once, for the request's project, after the sign-up check and before the confirm page is asked about", async () => {
    const { deps, recorded } = harness();
    await issueSignInLink(request(), deps);
    expect(callsOf(recorded, 'mailSettings').map((call) => call.args)).toEqual([[PROJECT]]);
    expect(steps(recorded).slice(0, 3)).toEqual(['signUpClosed', 'mailSettings', 'redirectAdmitted']);
  });

  it('are not read for a request the sign-up check refuses', async () => {
    const { deps, recorded } = harness({ signUpClosed: async () => false });
    await issueSignInLink(request(), deps);
    expect(callsOf(recorded, 'mailSettings')).toEqual([]);
  });

  it.each([
    ['the sign-in mail', (deps: LinkIssueDeps) => issueSignInLink(request({ locale: 'sv' }), deps)],
    ['the recovery mail', (deps: LinkIssueDeps) => issueRecoveryLink(recoveryRequest({ locale: 'sv' }), deps)]
  ])("name %s with the project's app name in the request's locale", async (_label, issue) => {
    const { deps, recorded } = harness({ mailSettings: async () => BRANDED });
    await expect(issue(deps)).resolves.toBe('sent');
    expect(recorded.mails[0].subject.startsWith('Unga valkompassen: ')).toBe(true);
    expect(recorded.mails[0].locale).toBe('sv');
  });

  it("give the project's default locale to a request with no locale, for the confirm page and the mail", async () => {
    const { deps, recorded } = harness({ mailSettings: async () => BRANDED });
    await issueRecoveryLink(recoveryRequest({ locale: undefined }), deps);
    expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${ORIGIN}/fi/auth/confirm`]);
    const [mail] = recorded.mails;
    expect(mail.locale).toBe('fi');
    expect(mail.subject).toBe(renderRecoveryMail('fi', '').subject);
    expect(mail.text).toContain(`${ORIGIN}/fi/auth/confirm?token_hash=${RECOVERY_TOKEN_HASH}&type=recovery`);
  });

  it.each([
    ['the sign-in mail', (deps: LinkIssueDeps) => issueSignInLink(request({ locale: 'sv' }), deps), renderSignInMail],
    [
      'the recovery mail',
      (deps: LinkIssueDeps) => issueRecoveryLink(recoveryRequest({ locale: 'sv' }), deps),
      renderRecoveryMail
    ]
  ])(
    "send %s requested in a locale outside the project's subset in the project's default, with that locale's confirm page",
    async (_label, issue, render) => {
      const settings = parseMailSettings({ defaultLocale: 'fi', locales: ['fi', 'en'], overrides: {} });
      const { deps, recorded } = harness({ mailSettings: async () => settings });
      await expect(issue(deps)).resolves.toBe('sent');
      expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${ORIGIN}/fi/auth/confirm`]);
      const [mail] = recorded.mails;
      expect(mail.locale).toBe('fi');
      expect(mail.subject).toBe(render('fi', '').subject);
      expect(mail.text).toContain(`${ORIGIN}/fi/auth/confirm?token_hash=`);
    }
  );

  it('sends a mail in the requested locale when the project stores no subset', async () => {
    const settings = parseMailSettings({ defaultLocale: 'fi', locales: null, overrides: {} });
    const { deps, recorded } = harness({ mailSettings: async () => settings });
    await expect(issueSignInLink(request({ locale: 'sv' }), deps)).resolves.toBe('sent');
    expect(onlyCall(recorded, 'redirectAdmitted').args).toEqual([`${ORIGIN}/sv/auth/confirm`]);
    const [mail] = recorded.mails;
    expect(mail.locale).toBe('sv');
    expect(mail.subject).toBe(renderSignInMail('sv', '').subject);
  });

  it('that cannot be read leave the mail as shipped and write one fixed log line', async () => {
    const { deps, recorded } = harness({
      mailSettings: async () => {
        throw failure('mailSettings');
      }
    });
    await expect(issueSignInLink(request({ locale: 'fi', witness: WITNESS }), deps)).resolves.toBe('sent');
    expect(recorded.mails).toHaveLength(1);
    expect(recorded.mails[0].subject).toBe(renderSignInMail('fi', '').subject);
    expect(recorded.logs).toEqual([
      [
        'the mail settings could not be read; the shipped texts are used',
        { name: 'AuthApiError', code: 'unexpected_failure' }
      ]
    ]);
    const written = JSON.stringify(recorded.logs);
    for (const secret of [ADDRESS, CODE, TOKEN_HASH, WITNESS, ORIGIN, 'fi']) expect(written).not.toContain(secret);
  });

  it('that cannot be read, with a logger that throws, still send the mail', async () => {
    const { deps, recorded } = harness({
      logThrows: true,
      mailSettings: async () => {
        throw failure('mailSettings');
      }
    });
    await expect(issueRecoveryLink(recoveryRequest(), deps)).resolves.toBe('sent');
    expect(recorded.mails).toHaveLength(1);
    expect(recorded.logs).toHaveLength(1);
  });
});

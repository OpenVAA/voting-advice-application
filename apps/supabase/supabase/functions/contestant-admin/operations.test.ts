/**
 * The operations of contestant-admin but those of a mailing (`mailings.test.ts`) over fake dependencies: the arguments each SQL function is called with, the actor, the refusals passed through, the order of the address change and of a link, the slot given back after a failure, the outcome notices and the announcement mailed once per recipient, and logs that carry no address, link, token, identifier, name or reason.
 */

import { describe, expect, it } from 'vitest';
import { ANNOUNCEMENT_CLAIM_LIMIT, NOTICE_CLAIM_LIMIT, PAGE_SIZE } from './contract.ts';
import { runContestantAdminOperation } from './operations.ts';
import { bindLog } from '../_shared/failureDetail.ts';
import { EMPTY_MAIL_SETTINGS, renderAdminRecoveryMail, renderAdminSignInMail } from '../_shared/mailTemplates.ts';
import type { Log, LogFields } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type {
  AnnounceRequest,
  ChangeAddressRequest,
  ContestantAdminRequest,
  LinkRequest,
  NotifyRequest
} from './contract.ts';
import type { ContestantAdminDeps, ContestantAdminRpc } from './operations.ts';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const ENTITY = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';
const INVITATION = '33333333-3333-3333-3333-333333333333';
const ACTOR = '44444444-4444-4444-4444-444444444444';
const OLD = 'old.address@example.test';
const NEW = 'new.address@example.test';
const TOKEN = 'token-hash-0123456789';
const IDENTIFIER = '010190-123X';
const MASK = Object.freeze({ keepStart: 2, keepEnd: 1, mask: '#' });
const BATCH = '55555555-5555-5555-5555-555555555555';
const SECOND_ENTITY = '66666666-6666-6666-6666-666666666666';

/** One recorded call of a fake dependency. */
type Call = [string, ...Array<unknown>];

interface Fake {
  deps: ContestantAdminDeps;
  calls: Array<Call>;
  mails: Array<OutgoingMail>;
  /** Every argument list passed to `log`, but the `mail` lines. */
  logs: Array<Array<unknown>>;
  /** The members of every `mail` line, in order. */
  mailLines: Array<LogFields>;
  /** The settings each send was handed, in order. */
  sendSettings: Array<unknown>;
}

interface FakeOptions {
  rpc?: Partial<Record<ContestantAdminRpc, unknown>>;
  rpcError?: Partial<Record<ContestantAdminRpc, Error>>;
  /** How many calls of a SQL function throw before the next one answers. */
  rpcFailures?: Partial<Record<ContestantAdminRpc, number>>;
  updateUserEmail?: 'updated' | 'email-exists' | Error;
  accountLocale?: string | null;
  mintFails?: boolean;
  sendFailsTo?: Array<string>;
  settings?: MailSettings | Error;
  signUpClosed?: boolean;
  redirectAdmitted?: boolean;
  /** The project origin the deps carry; null is a project with no verified primary host. */
  origin?: string | null;
  /** The logger the deps carry. Without it every line is recorded. */
  log?: Log;
}

function fake(options: FakeOptions = {}): Fake {
  const calls = new Array<Call>();
  const mails = new Array<OutgoingMail>();
  const logs = new Array<Array<unknown>>();
  const mailLines = new Array<LogFields>();
  const sendSettings = new Array<unknown>();
  const deps: ContestantAdminDeps = {
    origin: options.origin === undefined ? 'https://vaa.example.test' : options.origin,
    mask: MASK,
    async rpc(name, args) {
      calls.push(['rpc', name, args]);
      const error = options.rpcError?.[name];
      if (error) throw error;
      const failures = options.rpcFailures?.[name] ?? 0;
      if (failures > 0) {
        options.rpcFailures = { ...options.rpcFailures, [name]: failures - 1 };
        throw Object.assign(new Error('the database is busy'), { code: '40001' });
      }
      return options.rpc?.[name] ?? null;
    },
    async updateUserEmail(userId, email) {
      calls.push(['updateUserEmail', userId, email]);
      const outcome = options.updateUserEmail ?? 'updated';
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
    async accountLocale(userId) {
      calls.push(['accountLocale', userId]);
      return options.accountLocale ?? null;
    },
    async accountAddress(userId) {
      calls.push(['accountAddress', userId]);
      return null;
    },
    dailyLimit: 10000,
    async signUpClosed() {
      calls.push(['signUpClosed']);
      return options.signUpClosed ?? true;
    },
    async redirectAdmitted(confirmPageUrl) {
      calls.push(['redirectAdmitted', confirmPageUrl]);
      return options.redirectAdmitted ?? true;
    },
    async createPasswordlessUser(email) {
      calls.push(['createPasswordlessUser', email]);
    },
    async mintMagicLink(email) {
      calls.push(['mintMagicLink', email]);
      if (options.mintFails)
        throw Object.assign(new Error(`could not mint for ${email}`), { code: 'unexpected_failure' });
      return TOKEN;
    },
    async mintRecoveryToken(email) {
      calls.push(['mintRecoveryToken', email]);
      if (options.mintFails)
        throw Object.assign(new Error(`could not mint for ${email}`), { code: 'unexpected_failure' });
      return TOKEN;
    },
    async sendMail(mail, settings) {
      calls.push(['sendMail', mail.to]);
      sendSettings.push(settings);
      if (options.sendFailsTo?.includes(mail.to)) throw new Error(`refused ${mail.to}`);
      mails.push(mail);
    },
    async release(slot) {
      calls.push(['release', slot]);
    },
    async mailSettings(projectId, { branded }) {
      calls.push(['mailSettings', projectId, { branded }]);
      if (options.settings instanceof Error) throw options.settings;
      return options.settings ?? EMPTY_MAIL_SETTINGS;
    },
    log:
      options.log ??
      ((...args) => {
        if (args[0] === 'mail') mailLines.push(args[1] ?? {});
        else logs.push(args);
      })
  };
  return { deps, calls, mails, logs, mailLines, sendSettings };
}

/** The names of the calls, an rpc call named by its SQL function. */
function names(calls: Array<Call>): Array<string> {
  return calls.map(([name, rpcName]) => (name === 'rpc' ? `rpc:${rpcName}` : name));
}

/** The arguments of the first call of a SQL function. */
function rpcArgs(calls: Array<Call>, rpcName: string): Record<string, unknown> | undefined {
  return calls.find(([name, called]) => name === 'rpc' && called === rpcName)?.[2] as
    Record<string, unknown> | undefined;
}

const MINTING = ['createPasswordlessUser', 'mintMagicLink', 'mintRecoveryToken', 'sendMail'];

/** The calls a link request makes before it asks the database: the two deployment checks, and the mail settings and, for an account, its preferred locale, which the confirm page's locale comes from. */
function linkChecks(request: LinkRequest): Array<string> {
  return request.target.kind === 'account'
    ? ['signUpClosed', 'mailSettings', 'accountLocale', 'redirectAdmitted']
    : ['signUpClosed', 'mailSettings', 'redirectAdmitted'];
}

/** The names of the calls after the deployment checks of a link request. */
function afterChecks(calls: Array<Call>, request: LinkRequest = linkRequest()): Array<string> {
  const all = names(calls);
  const checks = linkChecks(request);
  expect(all.slice(0, checks.length)).toEqual(checks);
  return all.slice(checks.length);
}

function changeAddress(overrides: Partial<ChangeAddressRequest> = {}): ChangeAddressRequest {
  return {
    operation: 'change-address',
    projectId: PROJECT,
    entityType: 'candidate',
    entityId: ENTITY,
    userId: USER,
    email: NEW,
    ...overrides
  };
}

function linkRequest(overrides: Partial<LinkRequest> = {}): LinkRequest {
  return {
    operation: 'send-link',
    projectId: PROJECT,
    entityType: 'candidate',
    entityId: ENTITY,
    target: { kind: 'account', userId: USER, mail: 'recovery' },
    ...overrides
  };
}

describe('list', () => {
  it('asks for one page at the page size, with the filters as the SQL names them, the mask and the locale', async () => {
    const page = { total: 0, rows: [], elections: [], constituencies: [] };
    const { deps, calls } = fake({ rpc: { admin_contestant_page: page } });
    const answer = await runContestantAdminOperation(
      {
        operation: 'list',
        projectId: PROJECT,
        entityType: 'organization',
        query: 'virta',
        filters: { account_state: 'invited', confirmed: false, election_id: ENTITY, constituency_id: INVITATION },
        page: 3,
        locale: 'fi'
      },
      ACTOR,
      deps
    );
    expect(answer).toStrictEqual({ ok: true, result: page });
    expect(rpcArgs(calls, 'admin_contestant_page')).toStrictEqual({
      p_project_id: PROJECT,
      p_entity_type: 'organization',
      p_query: 'virta',
      p_filters: { account_state: 'invited', confirmed: false, election_id: ENTITY, constituency_id: INVITATION },
      p_limit: PAGE_SIZE,
      p_offset: 2 * PAGE_SIZE,
      p_mask: MASK,
      p_locale: 'fi'
    });
  });

  it('sends no filter that is absent, and page 1 from offset 0', async () => {
    const { deps, calls } = fake({ rpc: { admin_contestant_page: { total: 0, rows: [] } } });
    await runContestantAdminOperation(
      {
        operation: 'list',
        projectId: PROJECT,
        entityType: 'candidate',
        query: null,
        filters: {},
        page: 1,
        locale: null
      },
      ACTOR,
      deps
    );
    const args = rpcArgs(calls, 'admin_contestant_page');
    expect(args?.p_filters).toStrictEqual({});
    expect(args?.p_offset).toBe(0);
    expect(args?.p_query).toBeNull();
    expect(args?.p_locale).toBeNull();
  });

  it('answers the internal error for a page that is not an object, and when the call fails', async () => {
    const request: ContestantAdminRequest = {
      operation: 'list',
      projectId: PROJECT,
      entityType: 'candidate',
      query: null,
      filters: {},
      page: 1,
      locale: null
    };
    expect(await runContestantAdminOperation(request, ACTOR, fake().deps)).toStrictEqual({ error: 'internal' });
    const failing = fake({ rpcError: { admin_contestant_page: Object.assign(new Error(NEW), { code: 'XX000' }) } });
    expect(await runContestantAdminOperation(request, ACTOR, failing.deps)).toStrictEqual({ error: 'internal' });
    expect(failing.logs).toEqual([[expect.any(String), { name: 'Error', code: 'XX000' }]]);
  });
});

describe('account', () => {
  const request: ContestantAdminRequest = {
    operation: 'account',
    projectId: PROJECT,
    entityType: 'candidate',
    entityId: ENTITY
  };

  it('returns the summary, read with the mask', async () => {
    const summary = { accounts: [], invitations: [], history: [] };
    const { deps, calls } = fake({ rpc: { admin_contestant_account: summary } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ ok: true, result: summary });
    expect(rpcArgs(calls, 'admin_contestant_account')).toMatchObject({
      p_project_id: PROJECT,
      p_entity_type: 'candidate',
      p_entity_id: ENTITY,
      p_mask: MASK
    });
  });

  it('refuses not-found when the SQL answers NULL', async () => {
    expect(await runContestantAdminOperation(request, ACTOR, fake().deps)).toStrictEqual({
      ok: false,
      refused: 'not-found'
    });
  });
});

describe('reveal', () => {
  const request: ContestantAdminRequest = {
    operation: 'reveal',
    projectId: PROJECT,
    entityType: 'candidate',
    entityId: ENTITY,
    userId: USER
  };

  it('returns the value, with the verified caller as the actor', async () => {
    const { deps, calls, logs } = fake({
      rpc: { admin_identifier_reveal: { value: IDENTIFIER, identifiers: { birth_date: '1990-01-15' } } }
    });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { value: IDENTIFIER, identifiers: { birth_date: '1990-01-15' } }
    });
    expect(rpcArgs(calls, 'admin_identifier_reveal')).toStrictEqual({
      p_project_id: PROJECT,
      p_entity_type: 'candidate',
      p_entity_id: ENTITY,
      p_user_id: USER,
      p_actor: ACTOR
    });
    expect(JSON.stringify(logs)).not.toContain(IDENTIFIER);
  });

  it('returns a null value for an account with no identifier', async () => {
    const { deps } = fake({ rpc: { admin_identifier_reveal: { value: null, identifiers: {} } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { value: null, identifiers: {} }
    });
  });

  it('passes a refusal through', async () => {
    const { deps } = fake({ rpc: { admin_identifier_reveal: { refused: 'privileged' } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ ok: false, refused: 'privileged' });
  });

  it('answers the internal error for a refusal reason outside the closed set', async () => {
    const { deps } = fake({ rpc: { admin_identifier_reveal: { refused: 'nope' } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
  });
});

describe('change-address', () => {
  const allowed = { old_email: OLD, preferred_locale: 'sv' };

  it.each(['in-use', 'placeholder', 'privileged', 'not-found'] as const)(
    'passes the check refusal %s through and calls no auth API and sends nothing',
    async (refused) => {
      const { deps, calls } = fake({ rpc: { admin_address_change_check: { refused } } });
      expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({ ok: false, refused });
      expect(names(calls)).toEqual(['rpc:admin_address_change_check']);
    }
  );

  it('checks, updates, records and then notifies the old and the new address in the account locale', async () => {
    const { deps, calls, mails } = fake({ rpc: { admin_address_change_check: allowed } });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { email: NEW, notice_failed: false, audit_failed: false }
    });
    expect(names(calls)).toEqual([
      'rpc:admin_address_change_check',
      'updateUserEmail',
      'rpc:admin_audit_record',
      'mailSettings',
      'sendMail',
      'sendMail'
    ]);
    expect(rpcArgs(calls, 'admin_address_change_check')).toStrictEqual({
      p_project_id: PROJECT,
      p_entity_type: 'candidate',
      p_entity_id: ENTITY,
      p_user_id: USER,
      p_new_email: NEW
    });
    expect(calls[1]).toEqual(['updateUserEmail', USER, NEW]);
    expect(rpcArgs(calls, 'admin_audit_record')).toStrictEqual({
      p_project_id: PROJECT,
      p_actor: ACTOR,
      p_entity_type: 'candidate',
      p_entity_id: ENTITY,
      p_action: 'address.change',
      p_fields: ['email']
    });
    expect(mails.map(({ to, locale }) => [to, locale])).toEqual([
      [OLD, 'sv'],
      [NEW, 'sv']
    ]);
    for (const mail of mails) {
      expect(`${mail.subject}${mail.text}${mail.html}`).not.toMatch(/http|@/);
    }
  });

  it('notifies only the new address when the old one is a placeholder, in the project locale when the account has none', async () => {
    const { deps, mails } = fake({
      rpc: { admin_address_change_check: { old_email: null, preferred_locale: null } },
      settings: { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'fi' }
    });
    await runContestantAdminOperation(changeAddress(), ACTOR, deps);
    expect(mails.map(({ to, locale }) => [to, locale])).toEqual([[NEW, 'fi']]);
  });

  it('reports a failed notice and keeps the change', async () => {
    const { deps, logs, mails } = fake({ rpc: { admin_address_change_check: allowed }, sendFailsTo: [OLD] });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { email: NEW, notice_failed: true, audit_failed: false }
    });
    expect(mails.map(({ to }) => to)).toEqual([NEW]);
    expect(logs.length).toBeGreaterThan(0);
  });

  it('notifies in the shipped texts when the mail settings cannot be read', async () => {
    const { deps, mails } = fake({ rpc: { admin_address_change_check: allowed }, settings: new Error('down') });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toMatchObject({ ok: true });
    expect(mails).toHaveLength(2);
  });

  it('records the change on a later attempt when the first record fails', async () => {
    const { deps, calls, logs } = fake({
      rpc: { admin_address_change_check: allowed },
      rpcFailures: { admin_audit_record: 2 }
    });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { email: NEW, notice_failed: false, audit_failed: false }
    });
    expect(names(calls).filter((name) => name === 'rpc:admin_audit_record')).toHaveLength(3);
    expect(JSON.stringify(logs)).not.toContain('audit-missing');
  });

  it('answers the change with audit_failed, logs audit-missing and still notifies when no record can be written', async () => {
    const { deps, calls, logs, mails } = fake({
      rpc: { admin_address_change_check: allowed },
      rpcError: { admin_audit_record: Object.assign(new Error('down'), { code: '57P01' }) }
    });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { email: NEW, notice_failed: false, audit_failed: true }
    });
    expect(names(calls).filter((name) => name === 'rpc:admin_audit_record')).toHaveLength(3);
    expect(JSON.stringify(logs)).toContain('audit-missing: the address.change');
    expect(mails).toHaveLength(2);
  });

  it('refuses in-use when the auth API says the address exists, and records nothing', async () => {
    const { deps, calls } = fake({
      rpc: { admin_address_change_check: allowed },
      updateUserEmail: 'email-exists'
    });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({
      ok: false,
      refused: 'in-use'
    });
    expect(names(calls)).toEqual(['rpc:admin_address_change_check', 'updateUserEmail']);
  });

  it('answers the internal error when the auth API fails otherwise, and sends nothing', async () => {
    const { deps, calls } = fake({
      rpc: { admin_address_change_check: allowed },
      updateUserEmail: new Error(`cannot set ${NEW}`)
    });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(names(calls)).not.toContain('sendMail');
  });
});

describe('send-link and copy-link', () => {
  it('mails a Contestant App recovery link for an account, in its locale', async () => {
    const { deps, calls, mails } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      accountLocale: 'da'
    });
    expect(await runContestantAdminOperation(linkRequest(), ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mail: 'recovery' }
    });
    expect(rpcArgs(calls, 'admin_link_request')).toStrictEqual({
      p_project_id: PROJECT,
      p_entity_type: 'candidate',
      p_entity_id: ENTITY,
      p_user_id: USER,
      p_invitation_id: null,
      p_kind: 'send'
    });
    expect(names(calls)).not.toContain('createPasswordlessUser');
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe(OLD);
    expect(mails[0].locale).toBe('da');
    expect(mails[0].subject).toBe(renderAdminRecoveryMail('da', '').subject);
    const link = new URL(mails[0].text.split('\n').find((line) => line.startsWith('https://'))!);
    expect(link.pathname).toBe('/da/auth/confirm');
    expect(link.searchParams.get('type')).toBe('recovery');
    expect(link.searchParams.get('token_hash')).toBe(TOKEN);
    expect(link.searchParams.has('next')).toBe(false);
  });

  it.each(['send-link', 'copy-link'] as const)(
    'makes the sign-in link an administrator asks for, for an account: %s',
    async (operation) => {
      const { deps, calls, mails } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'recovery' } } });
      const answer = await runContestantAdminOperation(
        linkRequest({ operation, target: { kind: 'account', userId: USER, mail: 'sign-in' } }),
        ACTOR,
        deps
      );
      expect(answer).toMatchObject({ ok: true, result: { mail: 'sign-in' } });
      expect(names(calls)).toContain('mintMagicLink');
      expect(names(calls)).not.toContain('mintRecoveryToken');
      expect(rpcArgs(calls, 'admin_audit_record')).toMatchObject({ p_fields: ['sign-in'] });
      if (operation === 'copy-link') {
        const { link } = (answer as { result: { link: string } }).result;
        expect(new URL(link).searchParams.get('type')).toBe('magiclink');
        expect(mails).toEqual([]);
      } else {
        expect(mails).toHaveLength(1);
        expect(mails[0].subject).toBe(renderAdminSignInMail(mails[0].locale, '').subject);
        expect(mails[0].text).toContain('type=magiclink');
      }
    }
  );

  it('creates the passwordless user before minting a sign-in link for an invitation, in the project locale', async () => {
    const { deps, calls, mails } = fake({
      rpc: { admin_link_request: { email: NEW, mail: 'sign-in' } },
      settings: { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'sv' }
    });
    const answer = await runContestantAdminOperation(
      linkRequest({ target: { kind: 'invitation', invitationId: INVITATION } }),
      ACTOR,
      deps
    );
    expect(answer).toStrictEqual({ ok: true, result: { mail: 'sign-in' } });
    expect(rpcArgs(calls, 'admin_link_request')).toMatchObject({ p_user_id: null, p_invitation_id: INVITATION });
    expect(names(calls).filter((name) => MINTING.includes(name))).toEqual([
      'createPasswordlessUser',
      'mintMagicLink',
      'sendMail'
    ]);
    expect(names(calls).at(-1)).toBe('rpc:admin_audit_record');
    expect(names(calls)).not.toContain('accountLocale');
    expect(mails[0].locale).toBe('sv');
    expect(mails[0].subject).toBe(renderAdminSignInMail('sv', '').subject);
    expect(mails[0].text).toContain('type=magiclink');
  });

  it('returns the link for copy-link, mails nothing and asks the SQL for a copy', async () => {
    const { deps, calls, mails, logs } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'recovery' } } });
    const answer = await runContestantAdminOperation(linkRequest({ operation: 'copy-link' }), ACTOR, deps);
    expect(answer).toMatchObject({ ok: true, result: { mail: 'recovery' } });
    const { link } = (answer as { result: { link: string } }).result;
    expect(new URL(link).searchParams.get('token_hash')).toBe(TOKEN);
    expect(rpcArgs(calls, 'admin_link_request')?.p_kind).toBe('copy');
    expect(rpcArgs(calls, 'admin_audit_record')).toStrictEqual({
      p_project_id: PROJECT,
      p_actor: ACTOR,
      p_entity_type: 'candidate',
      p_entity_id: ENTITY,
      p_action: 'link.copy',
      p_fields: ['recovery']
    });
    expect(mails).toEqual([]);
    expect(JSON.stringify(logs)).not.toContain(TOKEN);
  });

  it('records a sent link as the verified caller once it was mailed', async () => {
    const { deps, calls } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'recovery' } } });
    await runContestantAdminOperation(linkRequest(), ACTOR, deps);
    const order = names(calls);
    expect(order.indexOf('rpc:admin_audit_record')).toBeGreaterThan(order.indexOf('sendMail'));
    expect(rpcArgs(calls, 'admin_audit_record')).toMatchObject({
      p_actor: ACTOR,
      p_action: 'link.send',
      p_fields: ['recovery']
    });
  });

  it('records nothing for a link that could not be minted or mailed', async () => {
    for (const options of [{ mintFails: true }, { sendFailsTo: [OLD] }]) {
      const { deps, calls } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'recovery' } }, ...options });
      await runContestantAdminOperation(linkRequest(), ACTOR, deps);
      expect(names(calls)).not.toContain('rpc:admin_audit_record');
    }
  });

  it('keeps a sent link that cannot be recorded, logs audit-missing and keeps the slots', async () => {
    const { deps, calls, logs } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      rpcError: { admin_audit_record: Object.assign(new Error('down'), { code: '57P01' }) }
    });
    expect(await runContestantAdminOperation(linkRequest(), ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mail: 'recovery' }
    });
    expect(names(calls).filter((name) => name === 'rpc:admin_audit_record')).toHaveLength(3);
    expect(names(calls)).not.toContain('release');
    expect(JSON.stringify(logs)).toContain('audit-missing: the link.send');
  });

  it('withholds a copied link that cannot be recorded and gives its slots back', async () => {
    const { deps, calls, logs } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      rpcError: { admin_audit_record: Object.assign(new Error('down'), { code: '57P01' }) }
    });
    expect(await runContestantAdminOperation(linkRequest({ operation: 'copy-link' }), ACTOR, deps)).toStrictEqual({
      error: 'internal'
    });
    expect(calls.at(-1)).toEqual(['release', { projectId: PROJECT, address: OLD }]);
    expect(JSON.stringify(logs)).toContain('audit-missing: the link.copy');
    expect(JSON.stringify(logs)).not.toContain(TOKEN);
  });

  it.each([
    ['an account', linkRequest()],
    ['an invitation', linkRequest({ target: { kind: 'invitation', invitationId: INVITATION } })],
    [
      'a copy for an invitation',
      linkRequest({ operation: 'copy-link', target: { kind: 'invitation', invitationId: INVITATION } })
    ]
  ])('passes a privileged refusal for %s through and mints and mails nothing', async (_label, request) => {
    const { deps, calls } = fake({ rpc: { admin_link_request: { refused: 'privileged' } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ ok: false, refused: 'privileged' });
    expect(afterChecks(calls, request)).toEqual(['rpc:admin_link_request']);
  });

  it.each(['throttled', 'no-address', 'not-found'] as const)('passes %s through and mints nothing', async (refused) => {
    const { deps, calls } = fake({ rpc: { admin_link_request: { refused } } });
    expect(await runContestantAdminOperation(linkRequest(), ACTOR, deps)).toStrictEqual({ ok: false, refused });
    expect(afterChecks(calls)).toEqual(['rpc:admin_link_request']);
  });

  it('gives the slot back and answers the internal error when minting fails', async () => {
    const { deps, calls } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'recovery' } }, mintFails: true });
    expect(await runContestantAdminOperation(linkRequest(), ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(calls.at(-1)).toEqual(['release', { projectId: PROJECT, address: OLD }]);
  });

  it('gives the slot back and answers the internal error when the mail fails', async () => {
    const { deps, calls } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      sendFailsTo: [OLD]
    });
    expect(await runContestantAdminOperation(linkRequest(), ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(calls.at(-1)).toEqual(['release', { projectId: PROJECT, address: OLD }]);
  });

  it.each([
    ['send-link', linkRequest()],
    ['copy-link', linkRequest({ operation: 'copy-link' })]
  ])(
    'answers %s with the internal error and asks the database nothing while public sign-up is open',
    async (_label, request) => {
      const { deps, calls, logs } = fake({
        rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
        signUpClosed: false
      });
      expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
      expect(names(calls)).toEqual(['signUpClosed']);
      expect(logs).toEqual([['public sign-up is not disabled on this deployment; no link issued']]);
    }
  );

  it.each([
    ['send-link', linkRequest()],
    ['copy-link', linkRequest({ operation: 'copy-link' })]
  ])(
    'answers %s with the internal error and asks the database nothing while the redirect allowlist refuses the confirm page',
    async (_label, request) => {
      const { deps, calls, logs } = fake({
        rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
        redirectAdmitted: false
      });
      expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
      expect(names(calls)).toEqual(linkChecks(request));
      expect(logs).toEqual([['the project origin is not admitted by the auth redirect allowlist; no link issued']]);
    }
  );

  it.each([
    ['send-link', true],
    ['copy-link', false]
  ] as const)('reads the project’s branding for %s: %s', async (operation, branded) => {
    const { deps, calls } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'recovery' } } });
    await runContestantAdminOperation(linkRequest({ operation }), ACTOR, deps);
    expect(calls.filter(([name]) => name === 'mailSettings')).toEqual([['mailSettings', PROJECT, { branded }]]);
  });

  it('asks the redirect allowlist about the confirm page of the locale the link is built in, the account’s own', async () => {
    const { deps, calls } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      settings: { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'sv' },
      accountLocale: 'da'
    });
    await runContestantAdminOperation(linkRequest(), ACTOR, deps);
    expect(calls.filter(([name]) => name === 'redirectAdmitted')).toEqual([
      ['redirectAdmitted', 'https://vaa.example.test/da/auth/confirm']
    ]);
  });

  it('asks about the confirm page in English when the project’s settings cannot be read', async () => {
    const { deps, calls } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      settings: new Error('down')
    });
    await runContestantAdminOperation(linkRequest(), ACTOR, deps);
    expect(calls.filter(([name]) => name === 'redirectAdmitted')).toEqual([
      ['redirectAdmitted', 'https://vaa.example.test/en/auth/confirm']
    ]);
  });

  it('answers the internal error for an eligible answer of another shape, and mints nothing', async () => {
    const { deps, calls } = fake({ rpc: { admin_link_request: { email: OLD, mail: 'magic' } } });
    expect(await runContestantAdminOperation(linkRequest(), ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(names(calls).filter((name) => MINTING.includes(name))).toEqual([]);
  });
});

describe('the log', () => {
  it('never receives an address, a link, a token hash, an identifier or a request body', async () => {
    const forbidden = [OLD, NEW, TOKEN, IDENTIFIER, 'vaa.example.test', '@'];
    const scenarios: Array<[ContestantAdminRequest, FakeOptions]> = [
      [linkRequest(), { rpc: { admin_link_request: { email: OLD, mail: 'recovery' } }, mintFails: true }],
      [linkRequest(), { rpc: { admin_link_request: { email: OLD, mail: 'recovery' } }, sendFailsTo: [OLD] }],
      [linkRequest({ operation: 'copy-link' }), { rpc: { admin_link_request: { email: OLD, mail: 'recovery' } } }],
      [
        changeAddress(),
        { rpc: { admin_address_change_check: { old_email: OLD, preferred_locale: null } }, sendFailsTo: [OLD, NEW] }
      ],
      [changeAddress(), { rpc: { admin_address_change_check: { old_email: OLD } }, updateUserEmail: new Error(NEW) }],
      [
        { operation: 'reveal', projectId: PROJECT, entityType: 'candidate', entityId: ENTITY, userId: USER },
        { rpcError: { admin_identifier_reveal: Object.assign(new Error(IDENTIFIER), { code: 'P0001' }) } }
      ]
    ];
    let logged = 0;
    for (const [request, options] of scenarios) {
      const { deps, logs, mailLines } = fake(options);
      await runContestantAdminOperation(request, ACTOR, deps);
      logged += logs.length;
      const text = JSON.stringify([logs, mailLines]);
      for (const value of forbidden) expect(text).not.toContain(value);
      expect(text).not.toContain(USER);
      expect(text).not.toContain(ENTITY);
    }
    expect(logged).toBeGreaterThan(0);
  });
});

describe('the origin every link starts with', () => {
  it('starts the mailed link, the copied link and the redirect question with the project origin', async () => {
    const origin = 'http://p1.localhost:5173';
    const options: FakeOptions = {
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      accountLocale: 'fi',
      origin
    };
    const sent = fake(options);
    await runContestantAdminOperation(linkRequest(), ACTOR, sent.deps);
    expect(sent.calls.find(([name]) => name === 'redirectAdmitted')).toEqual([
      'redirectAdmitted',
      `${origin}/fi/auth/confirm`
    ]);
    expect(sent.mails[0].text).toContain(`${origin}/fi/auth/confirm?token_hash=${TOKEN}&type=recovery`);

    const copied = fake(options);
    const answer = await runContestantAdminOperation(linkRequest({ operation: 'copy-link' }), ACTOR, copied.deps);
    const { link } = (answer as { result: { link: string } }).result;
    expect(new URL(link).origin).toBe(origin);
  });
});

describe('a project with no verified primary host', () => {
  it.each([
    ['send-link', linkRequest()],
    ['copy-link', linkRequest({ operation: 'copy-link' })]
  ])('answers %s with the internal error before any check, and asks the database nothing', async (_label, request) => {
    const { deps, calls, logs } = fake({ origin: null, rpc: { admin_link_request: { email: OLD, mail: 'recovery' } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(calls).toEqual([]);
    expect(logs).toEqual([['the project has no verified primary host; no link issued']]);
  });

  it('changes an address and mails its notices, which carry no link', async () => {
    const { deps, mails } = fake({
      origin: null,
      rpc: { admin_address_change_check: { old_email: OLD, preferred_locale: 'fi' } }
    });
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toMatchObject({ ok: true });
    expect(mails.map((mail) => mail.to)).toEqual([OLD, NEW]);
  });
});

describe("each send: the project's identity and one mail line", () => {
  const NAMED: MailSettings = { ...EMPTY_MAIL_SETTINGS, senderName: 'P1', adminContact: 'c@p1.example' };
  const LINK: FakeOptions = { rpc: { admin_link_request: { email: OLD, mail: 'recovery' } }, accountLocale: 'fi' };
  const CHANGE: FakeOptions = { rpc: { admin_address_change_check: { old_email: OLD, preferred_locale: 'fi' } } };
  const NOTIFY: FakeOptions = {
    rpc: {
      admin_request_notice_claim: {
        contestants: [
          {
            entity_type: 'candidate',
            entity_id: ENTITY,
            recipients: [{ email: OLD, preferred_locale: 'fi' }],
            notices: [{ kind: 'name', outcome: 'approved', requested: null, parent_name: null, reason: null }]
          }
        ],
        remaining: 0
      }
    }
  };
  const notify: NotifyRequest = { operation: 'notify', projectId: PROJECT, batchId: BATCH };

  it.each([
    ['send-link', () => linkRequest() as ContestantAdminRequest, LINK, 'adminRecovery'],
    ['change-address', () => changeAddress() as ContestantAdminRequest, CHANGE, 'addressChangeNotice'],
    ['notify', () => notify as ContestantAdminRequest, NOTIFY, 'requestOutcomeNotice']
  ] as Array<[string, () => ContestantAdminRequest, FakeOptions, string]>)(
    "hands every %s send the project's settings and writes one sent mail line per send",
    async (_operation, request, options, kind) => {
      const { deps, sendSettings, mailLines } = fake({ ...options, settings: NAMED });
      await runContestantAdminOperation(request(), ACTOR, deps);
      expect(sendSettings.length).toBeGreaterThan(0);
      for (const settings of sendSettings) {
        expect(settings).toMatchObject({ senderName: 'P1', adminContact: 'c@p1.example' });
      }
      expect(mailLines).toHaveLength(sendSettings.length);
      for (const line of mailLines) {
        expect(line).toEqual({ event: 'mail', mail: kind, locale: 'fi', outcome: 'sent' });
      }
    }
  );

  it('names the sign-in mail an invitation earns, and passes no display name or contact when the settings cannot be read', async () => {
    const { deps, sendSettings, mailLines } = fake({
      rpc: { admin_link_request: { email: NEW, mail: 'sign-in' } },
      settings: new Error('unreadable')
    });
    await runContestantAdminOperation(
      linkRequest({ target: { kind: 'invitation', invitationId: INVITATION } }),
      ACTOR,
      deps
    );
    expect(sendSettings[0]).toMatchObject({ senderName: null, adminContact: null });
    expect(mailLines.map((line) => line.mail)).toEqual(['adminSignIn']);
  });

  it('writes a failed mail line for a send the transport rejects, and none for a copied link', async () => {
    const failed = fake({ ...CHANGE, sendFailsTo: [OLD] });
    await runContestantAdminOperation(changeAddress(), ACTOR, failed.deps);
    expect(failed.mailLines.map((line) => line.outcome)).toEqual(['failed', 'sent']);
    expect(failed.mailLines[0]).toMatchObject({ name: 'Error' });
    const copied = fake(LINK);
    await runContestantAdminOperation(linkRequest({ operation: 'copy-link' }), ACTOR, copied.deps);
    expect(copied.mailLines).toEqual([]);
  });
});

describe('every line of a served request carries its project', () => {
  const SERVED = '88888888-8888-8888-8888-888888888888';
  const LINK = { admin_link_request: { email: OLD, mail: 'recovery' } };

  it.each([
    ['a refused redirect', linkRequest(), { rpc: LINK, redirectAdmitted: false }],
    ['a project origin that cannot carry a link', linkRequest(), { rpc: LINK, origin: 'https://vaa.example/app' }],
    ['a failed mint', linkRequest(), { rpc: LINK, mintFails: true }],
    ['a rejecting send', linkRequest(), { rpc: LINK, sendFailsTo: [OLD] }],
    ['unreadable settings', linkRequest(), { rpc: LINK, settings: new Error('unreadable') }],
    [
      'a rejecting notice',
      changeAddress(),
      { rpc: { admin_address_change_check: { old_email: OLD } }, sendFailsTo: [OLD, NEW] }
    ]
  ] as Array<[string, ContestantAdminRequest, FakeOptions]>)(
    'writes every line with the project after %s',
    async (_label, request, options) => {
      const lines: Array<[string, LogFields | undefined]> = [];
      const log = bindLog((message, fields) => lines.push([message, fields]), { project: SERVED });
      const { deps } = fake({ ...options, log });
      await runContestantAdminOperation(request, ACTOR, deps);
      expect(lines.length).toBeGreaterThan(0);
      for (const [message, fields] of lines) expect(fields?.project, message).toBe(SERVED);
    }
  );
});

describe('a logger that throws', () => {
  it('does not change the answer', async () => {
    const { deps } = fake({ rpc: { admin_address_change_check: { old_email: OLD } }, sendFailsTo: [OLD] });
    deps.log = () => {
      throw new Error('log down');
    };
    expect(await runContestantAdminOperation(changeAddress(), ACTOR, deps)).toMatchObject({
      ok: true,
      result: { notice_failed: true }
    });
  });
});

describe('announce', () => {
  const request: AnnounceRequest = {
    operation: 'announce',
    projectId: PROJECT,
    entityType: 'candidate',
    requestId: BATCH,
    entityIds: [ENTITY, SECOND_ENTITY]
  };
  const recipients = [
    { email: OLD, preferred_locale: 'sv' },
    { email: NEW, preferred_locale: null }
  ];

  it('claims the addresses as the verified caller and mails each where to ask for a link, with no token', async () => {
    const { deps, calls, mails, mailLines } = fake({
      rpc: { admin_announcement_claim: { recipients, remaining: 3 } },
      settings: { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'fi' }
    });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 2, failed: 0, more: true }
    });
    expect(names(calls)).toEqual(['rpc:admin_announcement_claim', 'mailSettings', 'sendMail', 'sendMail']);
    expect(rpcArgs(calls, 'admin_announcement_claim')).toStrictEqual({
      p_actor: ACTOR,
      p_project_id: PROJECT,
      p_request_id: BATCH,
      p_entity_type: 'candidate',
      p_ids: [ENTITY, SECOND_ENTITY],
      p_limit: ANNOUNCEMENT_CLAIM_LIMIT
    });
    expect(mails.map(({ to, locale }) => [to, locale])).toEqual([
      [OLD, 'sv'],
      [NEW, 'fi']
    ]);
    for (const { text, locale } of mails) {
      expect(text).toContain(`https://vaa.example.test/${locale}/contestant/register?mode=email`);
      expect(text).not.toMatch(/token|auth\/confirm/);
    }
    expect(mailLines.map(({ mail }) => mail)).toEqual(['announcement', 'announcement']);
  });

  it('counts a failed send without naming the address, and mails the others', async () => {
    const { deps, logs, mails } = fake({
      rpc: { admin_announcement_claim: { recipients, remaining: 0 } },
      sendFailsTo: [OLD]
    });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 1, failed: 1, more: false }
    });
    expect(mails.map(({ to }) => to)).toEqual([NEW]);
    expect(JSON.stringify(logs)).not.toContain('@');
  });

  it('reads no settings when nobody is claimed', async () => {
    const { deps, calls } = fake({ rpc: { admin_announcement_claim: { recipients: [], remaining: 0 } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 0, failed: 0, more: false }
    });
    expect(names(calls)).toEqual(['rpc:admin_announcement_claim']);
  });

  it.each([[null], [{ recipients }], [{ recipients: [{ email: '' }], remaining: 0 }]])(
    'answers the internal error to the claim answer %j, mailing nobody',
    async (answer) => {
      const { deps, mails } = fake({ rpc: { admin_announcement_claim: answer } });
      expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
      expect(mails).toEqual([]);
    }
  );

  it('claims nothing without a project origin', async () => {
    const { deps, calls } = fake({ origin: null });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(calls).toEqual([]);
  });
});

describe('notify', () => {
  const EDITOR = 'editor@example.test';
  const OTHER_EDITOR = 'other.editor@example.test';
  const PARTY = 'Requested Party Name';
  const REASON = 'A reason only the contestant reads';

  const request: NotifyRequest = { operation: 'notify', projectId: PROJECT, batchId: BATCH };

  /** A claim of two contestants: the first with two editors and a rejected party request, the second with one editor and an approved name. */
  const claim = [
    {
      entity_type: 'candidate',
      entity_id: ENTITY,
      recipients: [
        { email: EDITOR, preferred_locale: 'sv' },
        { email: OTHER_EDITOR, preferred_locale: null }
      ],
      notices: [{ kind: 'parent', outcome: 'rejected', requested: PARTY, parent_name: null, reason: REASON }]
    },
    {
      entity_type: 'organization',
      entity_id: SECOND_ENTITY,
      recipients: [{ email: OLD, preferred_locale: 'xx' }],
      notices: [{ kind: 'name', outcome: 'approved', requested: null, parent_name: null, reason: null }]
    }
  ];

  /** The claim's answer: these contestants, and this many of the batch remaining. */
  function page(contestants: unknown, remaining = 0) {
    return { contestants, remaining };
  }

  it('claims the batch as the verified caller and mails each recipient once, in their locale, else the project default', async () => {
    const { deps, calls, mails } = fake({
      rpc: { admin_request_notice_claim: page(claim) },
      settings: { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'fi' }
    });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 3, failed: 0, more: false }
    });
    expect(names(calls)).toEqual([
      'rpc:admin_request_notice_claim',
      'mailSettings',
      'sendMail',
      'sendMail',
      'sendMail'
    ]);
    expect(rpcArgs(calls, 'admin_request_notice_claim')).toStrictEqual({
      p_actor: ACTOR,
      p_project_id: PROJECT,
      p_batch_id: BATCH,
      p_limit: NOTICE_CLAIM_LIMIT
    });
    expect(mails.map(({ to, locale }) => [to, locale])).toEqual([
      [EDITOR, 'sv'],
      [OTHER_EDITOR, 'fi'],
      [OLD, 'fi']
    ]);
    expect(mails[0].text).toContain(PARTY);
    expect(mails[0].text).toContain(REASON);
    expect(mails[0].subject).not.toContain(PARTY);
    expect(mails[0].subject).not.toContain(REASON);
    expect(mails[2].text).not.toContain(PARTY);
  });

  it('mails a recipient listed twice for one contestant once', async () => {
    const twice = [
      { ...claim[0], recipients: [claim[0].recipients[0], { email: EDITOR.toUpperCase(), preferred_locale: 'en' }] }
    ];
    const { deps, mails } = fake({ rpc: { admin_request_notice_claim: page(twice) } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 1, failed: 0, more: false }
    });
    expect(mails.map(({ to }) => to)).toEqual([EDITOR]);
  });

  it('counts a send that fails, logs it without an address, and still mails the others', async () => {
    const one = [claim[0]];
    const { deps, logs, mails } = fake({ rpc: { admin_request_notice_claim: page(one) }, sendFailsTo: [EDITOR] });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 1, failed: 1, more: false }
    });
    expect(mails.map(({ to }) => to)).toEqual([OTHER_EDITOR]);
    expect(logs).toHaveLength(1);
    const text = JSON.stringify(logs);
    for (const value of [EDITOR, OTHER_EDITOR, PARTY, REASON, ENTITY, '@']) expect(text).not.toContain(value);
  });

  it('sends nothing for a contestant with no recipient, and answers an empty claim with nothing mailed', async () => {
    const silent = [{ ...claim[1], recipients: [] }];
    for (const answer of [silent, []]) {
      const { deps, calls } = fake({ rpc: { admin_request_notice_claim: page(answer) } });
      expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
        ok: true,
        result: { mailed: 0, failed: 0, more: false }
      });
      expect(names(calls)).toEqual(['rpc:admin_request_notice_claim']);
    }
  });

  it('answers the internal error when the claim fails, and sends nothing', async () => {
    const { deps, calls, logs } = fake({
      rpcError: { admin_request_notice_claim: Object.assign(new Error(`no batch for ${EDITOR}`), { code: 'P0001' }) }
    });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(names(calls)).toEqual(['rpc:admin_request_notice_claim']);
    expect(JSON.stringify(logs)).not.toContain(EDITOR);
  });

  it('passes a refusal of the claim through and sends nothing', async () => {
    const { deps, calls } = fake({ rpc: { admin_request_notice_claim: { refused: 'not-found' } } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ ok: false, refused: 'not-found' });
    expect(names(calls)).toEqual(['rpc:admin_request_notice_claim']);
  });

  it('answers more while contestants of the batch remain unclaimed', async () => {
    const { deps } = fake({ rpc: { admin_request_notice_claim: page([claim[1]], 3) } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 1, failed: 0, more: true }
    });
    const silent = fake({ rpc: { admin_request_notice_claim: page([{ ...claim[1], recipients: [] }], 1) } });
    expect(await runContestantAdminOperation(request, ACTOR, silent.deps)).toStrictEqual({
      ok: true,
      result: { mailed: 0, failed: 0, more: true }
    });
  });

  it.each([
    ['a claim that is a bare list', claim],
    ['a claim whose contestants are not a list', page({ rows: claim })],
    ['a claim of null', null],
    ['a claim with no remaining count', { contestants: claim }],
    ['a remaining count that is not a whole number', page(claim, 1.5)],
    ['a negative remaining count', page(claim, -1)],
    ['an entry with no recipient list', page([{ ...claim[0], recipients: undefined }])],
    ['a recipient with no address', page([{ ...claim[0], recipients: [{ email: '', preferred_locale: null }] }])],
    ['an entry with no notice', page([{ ...claim[0], notices: [] }])],
    ['an unknown outcome', page([{ ...claim[0], notices: [{ ...claim[0].notices[0], outcome: 'merged' }] }])],
    ['an outcome of the other kind', page([{ ...claim[1], notices: [{ ...claim[1].notices[0], outcome: 'linked' }] }])],
    ['a reason that is not text', page([{ ...claim[0], notices: [{ ...claim[0].notices[0], reason: 42 }] }])],
    [
      'a party name that is not an object',
      page([{ ...claim[0], notices: [{ ...claim[0].notices[0], parent_name: 'X' }] }])
    ],
    ['a malformed second entry', page([claim[0], { ...claim[1], entity_id: 7 }])]
  ])('answers the internal error for %s and sends nothing', async (_name, answer) => {
    const { deps, calls } = fake({ rpc: { admin_request_notice_claim: answer } });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({ error: 'internal' });
    expect(names(calls)).toEqual(['rpc:admin_request_notice_claim']);
  });

  it('mails the shipped texts when the mail settings cannot be read', async () => {
    const { deps, mails } = fake({
      rpc: { admin_request_notice_claim: page([claim[1]]) },
      settings: new Error('down')
    });
    expect(await runContestantAdminOperation(request, ACTOR, deps)).toStrictEqual({
      ok: true,
      result: { mailed: 1, failed: 0, more: false }
    });
    expect(mails.map(({ locale }) => locale)).toEqual(['en']);
  });
});

describe("the project's offered locales", () => {
  const SUBSET: MailSettings = { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'fi', locales: ['fi', 'en'] };
  const NO_SUBSET: MailSettings = { ...EMPTY_MAIL_SETTINGS, defaultLocale: 'fi', locales: null };

  it.each([
    ['the default fi, under a subset without sv', SUBSET, 'fi'],
    ['sv, with no subset', NO_SUBSET, 'sv']
  ])('write the address-change notice to an account whose locale is sv, in %s', async (_l, settings, locale) => {
    const { deps, mails } = fake({
      rpc: { admin_address_change_check: { old_email: OLD, preferred_locale: 'sv' } },
      settings
    });
    await runContestantAdminOperation(changeAddress(), ACTOR, deps);
    expect(mails.map((mail) => mail.locale)).toEqual([locale, locale]);
  });

  it.each([
    ['the default fi, under a subset without sv', SUBSET, 'fi'],
    ['sv, with no subset', NO_SUBSET, 'sv']
  ])('write the link mail to an account whose locale is sv, in %s', async (_l, settings, locale) => {
    const { deps, calls, mails } = fake({
      rpc: { admin_link_request: { email: OLD, mail: 'recovery' } },
      accountLocale: 'sv',
      settings
    });
    await runContestantAdminOperation(linkRequest(), ACTOR, deps);
    expect(mails[0].locale).toBe(locale);
    expect(mails[0].subject).toBe(renderAdminRecoveryMail(locale as 'fi' | 'sv', '').subject);
    expect(calls.find(([name]) => name === 'redirectAdmitted')).toEqual([
      'redirectAdmitted',
      `https://vaa.example.test/${locale}/auth/confirm`
    ]);
  });

  it.each([
    ['the default fi, under a subset without sv', SUBSET, 'fi'],
    ['sv, with no subset', NO_SUBSET, 'sv']
  ])('write the request-outcome notice to a recipient whose locale is sv, in %s', async (_l, settings, locale) => {
    const contestants = [
      {
        entity_type: 'candidate',
        entity_id: ENTITY,
        recipients: [{ email: OLD, preferred_locale: 'sv' }],
        notices: [{ kind: 'name', outcome: 'approved', requested: null, parent_name: null, reason: null }]
      }
    ];
    const { deps, mails } = fake({
      rpc: { admin_request_notice_claim: { contestants, remaining: 0 } },
      settings
    });
    await runContestantAdminOperation({ operation: 'notify', projectId: PROJECT, batchId: BATCH }, ACTOR, deps);
    expect(mails.map((mail) => mail.locale)).toEqual([locale]);
  });

  it("write the request-outcome notice in the default, and log it so, when a party has no name in the recipient's locale", async () => {
    const contestants = [
      {
        entity_type: 'candidate',
        entity_id: ENTITY,
        recipients: [{ email: OLD, preferred_locale: 'sv' }],
        notices: [
          { kind: 'parent', outcome: 'linked', requested: 'Asked', parent_name: { fi: 'Suomen puolue' }, reason: null }
        ]
      }
    ];
    const { deps, mails, mailLines } = fake({
      rpc: { admin_request_notice_claim: { contestants, remaining: 0 } },
      settings: NO_SUBSET
    });
    await runContestantAdminOperation({ operation: 'notify', projectId: PROJECT, batchId: BATCH }, ACTOR, deps);
    expect(mails.map((mail) => mail.locale)).toEqual(['fi']);
    expect(mailLines.map((line) => line.locale)).toEqual(['fi']);
  });
});

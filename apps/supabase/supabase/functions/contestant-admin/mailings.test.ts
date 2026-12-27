/**
 * The preview, the test copy and the start of a mass mail, and the announcement, over fake dependencies.
 */

import { describe, expect, it, vi } from 'vitest';
import { parseContestantAdminRequest } from './contract.ts';
import { runContestantAdminOperation } from './operations.ts';
import {
  MailingPreviewSchema,
  MASS_MAIL_VARIABLES as SHARED_VARIABLES
} from '../../../../../packages/app-shared/src/data/schemas/mailing.schema.ts';
import { EMPTY_MAIL_SETTINGS } from '../_shared/mailTemplates.ts';
import { MASS_MAIL_VARIABLES } from '../_shared/massMail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { ContestantAdminDeps, ContestantAdminRpc } from './operations.ts';

const PROJECT = '00000000-0000-4000-8000-0000000000a1';
const MAILING = '00000000-0000-4000-8000-0000000000b1';
const ACTOR = '00000000-0000-4000-8000-0000000000c1';
const UPDATED = '2026-12-24T10:00:00.123456+00:00';
const DIGEST = 'a'.repeat(32);

function row(name: string, more: Record<string, unknown> = {}) {
  return {
    key: name,
    email: `${name}@example.test`,
    entity_id: name,
    has_account: true,
    preferred_locale: 'en',
    variables: { 'candidate.first_name': name, 'candidate.last_name': 'X' },
    ...more
  };
}

const AUDIENCE = {
  templates: { en: { subject: 'Hi {{candidate.first_name}}', body: 'Text' }, fi: { subject: 'Hei', body: 'Teksti' } },
  updated_at: UPDATED,
  entity_type: 'candidate',
  default_locale: 'en',
  locales: null,
  contestants: 4,
  unreached: 1,
  digest: DIGEST,
  recipients: [
    row('ada', { preferred_locale: 'fi' }),
    row('bob', { has_account: false }),
    row('cat', { variables: { 'candidate.first_name': null, 'candidate.last_name': 'X' } })
  ]
};

function run(
  operation: string,
  fields: Record<string, unknown> = {},
  {
    rpc = {},
    address = 'admin@example.test' as string | null,
    origin = 'https://vaa.example.test' as string | null
  } = {}
) {
  const answers: Partial<Record<ContestantAdminRpc, unknown>> = {
    admin_mailing_audience: AUDIENCE,
    mail_allowance: { left: 40, limit: 45, shared: true },
    mail_allowance_take: true,
    admin_mailing_start: { recipients: 2 },
    ...rpc
  };
  const mails = new Array<OutgoingMail>();
  const deps = {
    origin,
    mask: { keepStart: 2, keepEnd: 1, mask: '#' },
    dailyLimit: 50,
    rpc: vi.fn(async (name: ContestantAdminRpc) => answers[name]),
    accountAddress: async () => address,
    mailSettings: async () => EMPTY_MAIL_SETTINGS,
    sendMail: async (mail: OutgoingMail) => {
      mails.push(mail);
    },
    countMail: async () => undefined,
    log: () => undefined
  } as unknown as ContestantAdminDeps & { rpc: ReturnType<typeof vi.fn> };
  const parsed = parseContestantAdminRequest({ operation, project_id: PROJECT, mailing_id: MAILING, ...fields });
  if (!parsed.ok) throw new Error('bad request');
  return { answer: runContestantAdminOperation(parsed.request, ACTOR, deps), deps, mails };
}

describe('mailing-preview', () => {
  it('counts the recipients and answers the copy asked for', async () => {
    expect(await run('mailing-preview', { recipient: 1 }).answer).toEqual({
      ok: true,
      result: {
        updated_at: UPDATED,
        digest: DIGEST,
        contestants: 4,
        unreached: 1,
        recipients: 2,
        incomplete: 1,
        without_account: 1,
        locales: { fi: 1, en: 1 },
        limit: 45,
        left: 40,
        shared: true,
        text_problems: [],
        people: [
          { name: 'ada X', email: 'ada@example.test' },
          { name: 'bob X', email: 'bob@example.test' },
          { name: 'X', email: 'cat@example.test' }
        ],
        sample: { locale: 'en', subject: 'Hi bob', text: 'Text\n', html: '<div lang="en"><p>Text</p></div>' }
      }
    });
  });

  it.each([true, false])('answers in the shape the Admin App reads, where the shared limit is %s', async (shared) => {
    const answer = await run('mailing-preview', {}, { rpc: { mail_allowance: { left: 40, limit: 45, shared } } })
      .answer;
    if (!('ok' in answer) || !answer.ok) throw new Error('refused');
    expect(MailingPreviewSchema.safeParse(answer.result).success).toBe(true);
    expect('shared' in answer.result).toBe(shared);
  });

  it.each([null, {}, { left: 40 }, { left: '40', limit: 45 }])(
    'answers the internal error to the mail allowance %j',
    async (allowance) => {
      expect(await run('mailing-preview', {}, { rpc: { mail_allowance: allowance } }).answer).toEqual({
        error: 'internal'
      });
    }
  );

  it('names every problem of the texts', async () => {
    const templates = { fi: { subject: 'Hei {{candidate.nick}} {{account.email}}', body: '' } };
    const answer = await run('mailing-preview', {}, { rpc: { admin_mailing_audience: { ...AUDIENCE, templates } } })
      .answer;
    if (!('ok' in answer) || !answer.ok) throw new Error('refused');
    expect(MailingPreviewSchema.parse(answer.result).text_problems).toEqual([
      { code: 'default-missing', locale: 'en' },
      { code: 'half-written', locale: 'fi' },
      { code: 'unknown-variable', locale: 'fi', variable: 'candidate.nick' },
      { code: 'needs-account', locale: 'fi', variable: 'account.email' }
    ]);
  });

  it("lists an organization by its name in the default language's family, else in the first it has", async () => {
    const audience = {
      ...AUDIENCE,
      entity_type: 'organization',
      default_locale: 'fi',
      recipients: [
        row('org', { variables: { 'organization.name': { sv: 'Partiet', 'fi-FI': 'Puolue' } } }),
        row('other', { variables: { 'organization.name': { en: ' ', sv: 'Andra' } } }),
        row('bare', { variables: { 'organization.name': {} } })
      ]
    };
    expect(await run('mailing-preview', {}, { rpc: { admin_mailing_audience: audience } }).answer).toMatchObject({
      result: { people: [{ name: 'Puolue' }, { name: 'Andra' }, { name: '' }] }
    });
  });

  it('answers no copy for a recipient there is not', async () => {
    expect(await run('mailing-preview', { recipient: 9 }).answer).toMatchObject({ result: { sample: null } });
  });

  it('refuses a draft the project does not have', async () => {
    expect(await run('mailing-preview', {}, { rpc: { admin_mailing_audience: null } }).answer).toEqual({
      ok: false,
      refused: 'not-found'
    });
  });
});

describe('MASS_MAIL_VARIABLES', () => {
  it('holds the variables the Admin App offers', () => {
    expect(MASS_MAIL_VARIABLES).toEqual(SHARED_VARIABLES);
  });
});

describe('announce', () => {
  const fields = { entity_type: 'candidate', request_id: MAILING, entity_ids: [ACTOR] };

  it('starts one mailing under the id of the request, as the verified caller and within the daily limit', async () => {
    const { answer, deps, mails } = run('announce', fields, { rpc: { admin_announcement_start: { recipients: 3 } } });
    expect(await answer).toEqual({ ok: true, result: { recipients: 3 } });
    expect(deps.rpc.mock.calls).toEqual([
      [
        'admin_announcement_start',
        {
          p_actor: ACTOR,
          p_project_id: PROJECT,
          p_request_id: MAILING,
          p_entity_type: 'candidate',
          p_ids: [ACTOR],
          p_limit: 50
        }
      ]
    ]);
    expect(mails).toEqual([]);
  });

  it.each(['empty', 'limit', 'changed', 'inactive'])('passes on the refusal %s', async (refused) => {
    const { answer } = run('announce', fields, { rpc: { admin_announcement_start: { refused } } });
    expect(await answer).toEqual({ ok: false, refused });
  });

  it.each([null, {}, { refused: 'other' }])('answers the internal error to %j', async (started) => {
    const { answer } = run('announce', fields, { rpc: { admin_announcement_start: started } });
    expect(await answer).toEqual({ error: 'internal' });
  });

  it('starts nothing for a project with no origin, which no link could point to', async () => {
    const { answer, deps } = run('announce', fields, { origin: null });
    expect(await answer).toEqual({ error: 'internal' });
    expect(deps.rpc).not.toHaveBeenCalled();
  });
});

describe('mailing-test', () => {
  it("mails the recipient's copy to the caller alone", async () => {
    const { answer, deps, mails } = run('mailing-test', { recipient: 1 });
    expect(await answer).toEqual({ ok: true, result: { email: 'admin@example.test' } });
    expect(mails.map(({ to, subject }) => [to, subject])).toEqual([['admin@example.test', 'Hi bob']]);
    expect(deps.rpc).toHaveBeenCalledWith('mail_allowance_take', { p_project_id: PROJECT, p_mails: 1, p_limit: 50 });
  });

  it.each([
    ['limit', {}, { rpc: { mail_allowance_take: false } }],
    ['no-address', {}, { address: null }],
    ['not-ready', { recipient: 2 }, {}]
  ])('refuses with %s, sending nothing', async (refused, fields, options) => {
    const { answer, mails } = run('mailing-test', fields, options);
    expect(await answer).toEqual({ ok: false, refused });
    expect(mails).toEqual([]);
  });
});

describe('mailing-start', () => {
  const confirmed = { digest: DIGEST, updated_at: UPDATED, recipients: 2 };

  it('starts what was confirmed, naming the caller and the recipients with no complete mail', async () => {
    const { answer, deps, mails } = run('mailing-start', confirmed);
    expect(await answer).toEqual({ ok: true, result: { recipients: 2 } });
    expect(deps.rpc).toHaveBeenLastCalledWith('admin_mailing_start', {
      p_actor: ACTOR,
      p_project_id: PROJECT,
      p_mailing_id: MAILING,
      p_mask: deps.mask,
      p_digest: DIGEST,
      p_expected_version: UPDATED,
      p_incomplete: ['cat'],
      p_limit: 50
    });
    expect(mails).toEqual([]);
  });

  it.each([
    ['another group', { ...confirmed, digest: 'b'.repeat(32) }],
    ['other texts', { ...confirmed, updated_at: '2026-12-24T09:00:00+00:00' }],
    ['another count', { ...confirmed, recipients: 3 }]
  ])('refuses %s than the preview showed', async (_, fields) => {
    const { answer, deps } = run('mailing-start', fields);
    expect(await answer).toEqual({ ok: false, refused: 'changed' });
    expect(deps.rpc).toHaveBeenCalledTimes(1);
  });

  it('refuses an account variable in a group where someone has no account', async () => {
    const audience = { ...AUDIENCE, templates: { en: { subject: 'Hi', body: '{{account.email}}' } } };
    const { answer, deps } = run('mailing-start', confirmed, { rpc: { admin_mailing_audience: audience } });
    expect(await answer).toEqual({ ok: false, refused: 'not-ready' });
    expect(deps.rpc).toHaveBeenCalledTimes(1);
  });

  it.each(['changed', 'empty', 'limit', 'inactive'])("passes on the database's refusal %s", async (refused) => {
    expect(await run('mailing-start', confirmed, { rpc: { admin_mailing_start: { refused } } }).answer).toEqual({
      ok: false,
      refused
    });
  });
});

describe('the requests', () => {
  it.each([
    ['mailing-preview', { mailing_id: 'x' }],
    ['mailing-preview', { mailing_id: MAILING, recipient: -1 }],
    ['mailing-test', { mailing_id: MAILING, recipient: '1' }],
    ['mailing-start', { mailing_id: MAILING }],
    ['mailing-start', { mailing_id: MAILING, digest: DIGEST, updated_at: 'now', recipients: 2 }],
    ['mailing-start', { mailing_id: MAILING, digest: DIGEST, updated_at: UPDATED }]
  ])('refuses a malformed %s', (operation, fields) => {
    expect(parseContestantAdminRequest({ operation, project_id: PROJECT, ...fields }).ok).toBe(false);
  });
});

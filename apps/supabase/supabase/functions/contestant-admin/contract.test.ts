/**
 * The request contract of contestant-admin: every operation's well-formed body parses to its typed request, and every malformed one to the fixed refusal.
 *
 * No mocks and no network: the parser is pure.
 */

import { describe, expect, it } from 'vitest';
import {
  CONTESTANT_ACCOUNT_STATES,
  CONTESTANT_ADMIN_OPERATIONS,
  CONTESTANT_ADMIN_REFUSALS,
  CONTESTANT_LAST_SIGN_INS,
  CONTESTANT_UNANSWERED,
  MAX_ANNOUNCED,
  parseContestantAdminRequest
} from './contract.ts';
import {
  CONTESTANT_ACCOUNT_STATES as SHARED_ACCOUNT_STATES,
  CONTESTANT_ADMIN_REFUSALS as SHARED_REFUSALS,
  CONTESTANT_ADMIN_RESULT_SCHEMAS,
  CONTESTANT_LAST_SIGN_INS as SHARED_LAST_SIGN_INS,
  CONTESTANT_UNANSWERED as SHARED_UNANSWERED
} from '../../../../../packages/app-shared/src/data/schemas/contestantAdminResult.schema.ts';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const ENTITY = '11111111-2222-4333-8444-555555555555';
const USER = '22222222-3333-4444-8555-666666666666';
const INVITATION = '33333333-4444-4555-8666-777777777777';
const ELECTION = '44444444-5555-4666-8777-888888888888';
const CONSTITUENCY = '55555555-6666-4777-8888-999999999999';
const BATCH = '66666666-7777-4888-8999-aaaaaaaaaaaa';

const BAD_REQUEST = { ok: false, error: 'bad-request' };

const LIST = { operation: 'list', project_id: PROJECT, entity_type: 'candidate' };
const ACCOUNT = { operation: 'account', project_id: PROJECT, entity_type: 'candidate', entity_id: ENTITY };
const REVEAL = { operation: 'reveal', project_id: PROJECT, entity_type: 'candidate', entity_id: ENTITY, user_id: USER };
const CHANGE_ADDRESS = {
  operation: 'change-address',
  project_id: PROJECT,
  entity_type: 'candidate',
  entity_id: ENTITY,
  user_id: USER,
  email: 'person@example.org'
};
const SEND_LINK = {
  operation: 'send-link',
  project_id: PROJECT,
  entity_type: 'candidate',
  entity_id: ENTITY,
  user_id: USER
};

describe('parity with @openvaa/app-shared', () => {
  it('refuses only with reasons the Admin App accepts', () => {
    expect([...CONTESTANT_ADMIN_REFUSALS].sort()).toEqual([...SHARED_REFUSALS].sort());
  });

  it('filters by the account states the Admin App offers', () => {
    expect([...CONTESTANT_ACCOUNT_STATES].sort()).toEqual([...SHARED_ACCOUNT_STATES].sort());
  });

  it('filters by the times since the last sign-in and by the unanswered questions the Admin App offers', () => {
    expect(CONTESTANT_LAST_SIGN_INS).toEqual(SHARED_LAST_SIGN_INS);
    expect(CONTESTANT_UNANSWERED).toEqual(SHARED_UNANSWERED);
  });

  it('serves exactly the operations the Admin App validates an answer of', () => {
    expect([...CONTESTANT_ADMIN_OPERATIONS].sort()).toEqual(Object.keys(CONTESTANT_ADMIN_RESULT_SCHEMAS).sort());
  });
});

describe('parseContestantAdminRequest: the envelope', () => {
  it.each([[null], [undefined], ['list'], [42], [[]], [[LIST]]])('refuses the body %j', (body) => {
    expect(parseContestantAdminRequest(body)).toEqual(BAD_REQUEST);
  });

  it.each([[undefined], [null], [''], ['not-a-uuid'], [42], [`${PROJECT}0`]])(
    'refuses the project id %j',
    (project) => {
      expect(parseContestantAdminRequest({ ...LIST, project_id: project })).toEqual(BAD_REQUEST);
    }
  );

  it.each([[undefined], ['delete'], ['List'], ['detach'], [7]])('refuses the operation %j', (operation) => {
    expect(parseContestantAdminRequest({ ...LIST, operation })).toEqual(BAD_REQUEST);
  });

  it.each([['alliance'], ['faction'], ['Candidate'], [undefined]])('refuses the entity type %j', (entityType) => {
    expect(parseContestantAdminRequest({ ...LIST, entity_type: entityType })).toEqual(BAD_REQUEST);
    expect(parseContestantAdminRequest({ ...ACCOUNT, entity_type: entityType })).toEqual(BAD_REQUEST);
  });

  it('lower-cases the uuids', () => {
    const parsed = parseContestantAdminRequest({
      ...REVEAL,
      project_id: PROJECT.toUpperCase(),
      entity_id: ENTITY.toUpperCase(),
      user_id: USER.toUpperCase()
    });
    expect(parsed).toEqual({
      ok: true,
      request: { operation: 'reveal', projectId: PROJECT, entityType: 'candidate', entityId: ENTITY, userId: USER }
    });
  });
});

describe('parseContestantAdminRequest: matches', () => {
  const MATCHES = { ...LIST, operation: 'matches' };

  it('parses the search and leaves the page and the locale out', () => {
    expect(
      parseContestantAdminRequest({
        ...MATCHES,
        query: ' Virtanen ',
        filters: { election_id: ELECTION },
        page: 3,
        locale: 'fi'
      })
    ).toEqual({
      ok: true,
      request: {
        operation: 'matches',
        projectId: PROJECT,
        entityType: 'candidate',
        query: 'Virtanen',
        filters: { election_id: ELECTION }
      }
    });
  });

  it.each([[{ query: 1 }], [{ filters: { confirmed: 'yes' } }], [{ entity_type: 'alliance' }]])(
    'refuses the malformed %j',
    (fields) => {
      expect(parseContestantAdminRequest({ ...MATCHES, ...fields })).toMatchObject({ ok: false });
    }
  );
});

describe('parseContestantAdminRequest: list', () => {
  it('parses the minimal body with its defaults', () => {
    expect(parseContestantAdminRequest(LIST)).toEqual({
      ok: true,
      request: {
        operation: 'list',
        projectId: PROJECT,
        entityType: 'candidate',
        query: null,
        filters: {},
        page: 1,
        locale: null
      }
    });
  });

  it('parses every field', () => {
    expect(
      parseContestantAdminRequest({
        ...LIST,
        entity_type: 'organization',
        query: '  Virtanen ',
        page: 3,
        locale: 'fi',
        filters: {
          account_state: 'identity-provider',
          last_sign_in: 'never',
          confirmed: false,
          nominated: true,
          required_info_missing: true,
          unanswered: 'any',
          election_id: ELECTION,
          constituency_id: CONSTITUENCY,
          organization_id: ENTITY
        },
        limit: 500,
        page_size: 500
      })
    ).toEqual({
      ok: true,
      request: {
        operation: 'list',
        projectId: PROJECT,
        entityType: 'organization',
        query: 'Virtanen',
        filters: {
          account_state: 'identity-provider',
          last_sign_in: 'never',
          confirmed: false,
          nominated: true,
          required_info_missing: true,
          unanswered: 'any',
          election_id: ELECTION,
          constituency_id: CONSTITUENCY,
          organization_id: ENTITY
        },
        page: 3,
        locale: 'fi'
      }
    });
  });

  it.each([[''], ['   '], [null]])('reads the query %j as none', (query) => {
    expect(parseContestantAdminRequest({ ...LIST, query })).toMatchObject({ ok: true, request: { query: null } });
  });

  it('keeps a query of 200 characters and refuses a longer one', () => {
    const query = 'a'.repeat(200);
    expect(parseContestantAdminRequest({ ...LIST, query: ` ${query} ` })).toMatchObject({
      ok: true,
      request: { query }
    });
    expect(parseContestantAdminRequest({ ...LIST, query: `${query}a` })).toEqual(BAD_REQUEST);
  });

  it('refuses a query that is not a string', () => {
    expect(parseContestantAdminRequest({ ...LIST, query: 42 })).toEqual(BAD_REQUEST);
  });

  it.each([
    [1, 1],
    [2, 2],
    [10000, 10000],
    [10001, 10000],
    [1e9, 10000]
  ])('reads the page %j as %i', (page, expected) => {
    expect(parseContestantAdminRequest({ ...LIST, page })).toMatchObject({ ok: true, request: { page: expected } });
  });

  it.each([[0], [-1], [1.5], ['2'], [Number.NaN], [Number.POSITIVE_INFINITY], [true]])(
    'refuses the page %j',
    (page) => {
      expect(parseContestantAdminRequest({ ...LIST, page })).toEqual(BAD_REQUEST);
    }
  );

  it.each([['none'], ['invited'], ['email'], ['identity-provider']])('accepts the account state %j', (state) => {
    expect(parseContestantAdminRequest({ ...LIST, filters: { account_state: state } })).toMatchObject({
      ok: true,
      request: { filters: { account_state: state } }
    });
  });

  it.each([
    [{ account_state: 'claimed' }],
    [{ account_state: '' }],
    [{ confirmed: 'true' }],
    [{ confirmed: 1 }],
    [{ election_id: 'x' }],
    [{ constituency_id: 42 }],
    [{ organization_id: 'x' }],
    [{ last_sign_in: 'yesterday' }],
    [{ nominated: 'yes' }],
    [{ required_info_missing: 1 }],
    [{ unanswered: 'none' }],
    [{ unanswered: true }]
  ])('refuses the filters %j', (filters) => {
    expect(parseContestantAdminRequest({ ...LIST, filters })).toEqual(BAD_REQUEST);
  });

  it.each([['candidates'], [[]], [42]])('refuses filters of the shape %j', (filters) => {
    expect(parseContestantAdminRequest({ ...LIST, filters })).toEqual(BAD_REQUEST);
  });

  it('ignores an unknown filter key and reads a null filter as absent', () => {
    expect(parseContestantAdminRequest({ ...LIST, filters: { party: 'x', confirmed: null } })).toMatchObject({
      ok: true,
      request: { filters: {} }
    });
  });

  it.each([['fi'], ['en'], ['sme'], ['pt-BR']])('accepts the locale %j', (locale) => {
    expect(parseContestantAdminRequest({ ...LIST, locale })).toMatchObject({ ok: true, request: { locale } });
  });

  it.each([['FI'], ['f'], ['fiii'], ['pt-br'], ['pt_BR'], ['fi '], [''], [7]])('refuses the locale %j', (locale) => {
    expect(parseContestantAdminRequest({ ...LIST, locale })).toEqual(BAD_REQUEST);
  });
});

describe('parseContestantAdminRequest: account and reveal', () => {
  it('parses an account request', () => {
    expect(parseContestantAdminRequest(ACCOUNT)).toEqual({
      ok: true,
      request: { operation: 'account', projectId: PROJECT, entityType: 'candidate', entityId: ENTITY }
    });
  });

  it('refuses an account request without an entity id', () => {
    expect(parseContestantAdminRequest({ ...ACCOUNT, entity_id: undefined })).toEqual(BAD_REQUEST);
    expect(parseContestantAdminRequest({ ...ACCOUNT, entity_id: 'x' })).toEqual(BAD_REQUEST);
  });

  it('refuses a reveal without a user id', () => {
    expect(parseContestantAdminRequest({ ...REVEAL, user_id: undefined })).toEqual(BAD_REQUEST);
    expect(parseContestantAdminRequest({ ...REVEAL, user_id: 'x' })).toEqual(BAD_REQUEST);
  });
});

describe('parseContestantAdminRequest: change-address', () => {
  it('trims and lower-cases the address', () => {
    expect(parseContestantAdminRequest({ ...CHANGE_ADDRESS, email: '  Person@Example.ORG ' })).toEqual({
      ok: true,
      request: {
        operation: 'change-address',
        projectId: PROJECT,
        entityType: 'candidate',
        entityId: ENTITY,
        userId: USER,
        email: 'person@example.org'
      }
    });
  });

  it('keeps an address of 254 characters and refuses a longer one', () => {
    const local = 'a'.repeat(254 - '@example.org'.length);
    expect(parseContestantAdminRequest({ ...CHANGE_ADDRESS, email: `${local}@example.org` })).toMatchObject({
      ok: true
    });
    expect(parseContestantAdminRequest({ ...CHANGE_ADDRESS, email: `${local}a@example.org` })).toEqual(BAD_REQUEST);
  });

  it.each([
    [undefined],
    [''],
    ['   '],
    ['person.example.org'],
    ['a@b@example.org'],
    ['@example.org'],
    ['person@'],
    ['per son@example.org'],
    [42]
  ])('refuses the address %j', (email) => {
    expect(parseContestantAdminRequest({ ...CHANGE_ADDRESS, email })).toEqual(BAD_REQUEST);
  });

  it('refuses a change without a user id', () => {
    expect(parseContestantAdminRequest({ ...CHANGE_ADDRESS, user_id: undefined })).toEqual(BAD_REQUEST);
  });
});

describe('parseContestantAdminRequest: send-link and copy-link', () => {
  it.each([['send-link'], ['copy-link']])('parses %s for an account', (operation) => {
    expect(parseContestantAdminRequest({ ...SEND_LINK, operation })).toEqual({
      ok: true,
      request: {
        operation,
        projectId: PROJECT,
        entityType: 'candidate',
        entityId: ENTITY,
        target: { kind: 'account', userId: USER, mail: 'recovery' }
      }
    });
  });

  it.each(['recovery', 'sign-in'])('reads the kind of link asked for an account: %s', (mail) => {
    expect(parseContestantAdminRequest({ ...SEND_LINK, mail })).toMatchObject({ request: { target: { mail } } });
  });

  it.each([[{ mail: 'magic' }], [{ mail: 7 }], [{ mail: 'recovery', user_id: undefined, invitation_id: INVITATION }]])(
    'refuses the kind of link in %j',
    (fields) => {
      expect(parseContestantAdminRequest({ ...SEND_LINK, ...fields })).toEqual(BAD_REQUEST);
    }
  );

  it.each([['send-link'], ['copy-link']])('parses %s for an invitation', (operation) => {
    expect(
      parseContestantAdminRequest({ ...SEND_LINK, operation, user_id: undefined, invitation_id: INVITATION })
    ).toEqual({
      ok: true,
      request: {
        operation,
        projectId: PROJECT,
        entityType: 'candidate',
        entityId: ENTITY,
        target: { kind: 'invitation', invitationId: INVITATION }
      }
    });
  });

  it.each([['send-link'], ['copy-link']])('refuses %s naming both an account and an invitation', (operation) => {
    expect(parseContestantAdminRequest({ ...SEND_LINK, operation, invitation_id: INVITATION })).toEqual(BAD_REQUEST);
  });

  it.each([['send-link'], ['copy-link']])('refuses %s naming neither', (operation) => {
    expect(parseContestantAdminRequest({ ...SEND_LINK, operation, user_id: undefined })).toEqual(BAD_REQUEST);
  });

  it('refuses a link request whose invitation id is not a uuid', () => {
    expect(parseContestantAdminRequest({ ...SEND_LINK, user_id: undefined, invitation_id: 'invitation' })).toEqual(
      BAD_REQUEST
    );
  });
});

describe('parseContestantAdminRequest: announce', () => {
  const ANNOUNCE = {
    operation: 'announce',
    project_id: PROJECT,
    entity_type: 'candidate',
    request_id: BATCH,
    entity_ids: [ENTITY]
  };

  it('lower-cases its uuids and names each contestant once', () => {
    expect(
      parseContestantAdminRequest({
        ...ANNOUNCE,
        request_id: BATCH.toUpperCase(),
        entity_ids: [ENTITY, ENTITY.toUpperCase(), INVITATION]
      })
    ).toEqual({
      ok: true,
      request: {
        operation: 'announce',
        projectId: PROJECT,
        entityType: 'candidate',
        requestId: BATCH,
        entityIds: [ENTITY, INVITATION]
      }
    });
  });

  it.each([
    ['no request id', { request_id: undefined }],
    ['a request id that is not a uuid', { request_id: 'request' }],
    ['no contestants', { entity_ids: undefined }],
    ['an empty list', { entity_ids: [] }],
    ['an id that is not a uuid', { entity_ids: [ENTITY, 'x'] }],
    ['too many contestants', { entity_ids: Array.from({ length: MAX_ANNOUNCED + 1 }, () => ENTITY) }],
    ['an entity type that is not a contestant', { entity_type: 'alliance' }]
  ])('refuses %s', (_label, fields) => {
    expect(parseContestantAdminRequest({ ...ANNOUNCE, ...fields })).toEqual(BAD_REQUEST);
  });
});

describe('parseContestantAdminRequest: notify', () => {
  const NOTIFY = { operation: 'notify', project_id: PROJECT, batch_id: BATCH };

  it('parses a body with no entity type and lower-cases its uuids', () => {
    expect(
      parseContestantAdminRequest({ ...NOTIFY, project_id: PROJECT.toUpperCase(), batch_id: BATCH.toUpperCase() })
    ).toEqual({ ok: true, request: { operation: 'notify', projectId: PROJECT, batchId: BATCH } });
  });

  it('ignores an entity type it does not read', () => {
    expect(parseContestantAdminRequest({ ...NOTIFY, entity_type: 'alliance' })).toEqual({
      ok: true,
      request: { operation: 'notify', projectId: PROJECT, batchId: BATCH }
    });
  });

  it.each([[undefined], [null], [''], ['not-a-uuid'], [42], [`${BATCH}0`]])('refuses the batch id %j', (batch) => {
    expect(parseContestantAdminRequest({ ...NOTIFY, batch_id: batch })).toEqual(BAD_REQUEST);
  });

  it('refuses a body without a project id', () => {
    expect(parseContestantAdminRequest({ ...NOTIFY, project_id: undefined })).toEqual(BAD_REQUEST);
  });
});

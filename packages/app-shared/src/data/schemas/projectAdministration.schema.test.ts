import { describe, expect, it } from 'vitest';
import {
  PendingTasksAcrossPageSchema,
  ProjectHistoryPageSchema,
  ProjectInvitationReplySchema,
  ProjectPeoplePageSchema,
  UserProjectsSchema
} from './projectAdministration.schema';

const TIME = '2026-12-01T10:00:00.123456+00:00';
const ELECTION = { id: 'e1', name: { en: 'Election' } };
const CONSTITUENCY = { id: 'k1', name: { en: 'North' } };

const USER_PROJECT = {
  project_id: 'p1',
  account_id: 'a1',
  name: 'Municipal election',
  status: 'archived',
  default_locale: 'en',
  role: { scope: 'entity', role: 'editor' },
  permissions: ['project.read_structure']
};

const GRANT_ROW = {
  grant_id: 'g1',
  user_id: 'u1',
  email: null,
  scope: 'project',
  role: 'editor',
  target_type: null,
  target_id: 'p1',
  created_at: TIME
};

const INVITATION_ROW = {
  id: 'i1',
  scope: 'entity',
  role: 'editor',
  target_type: 'candidate',
  target_id: 'c1',
  email: null,
  expires_at: null,
  expired: false,
  created_at: TIME
};

/** A people page holding the given grant and invitation rows. */
function people(grants: Array<unknown>, invitations: Array<unknown>) {
  return {
    grants: { rows: grants, total: grants.length },
    invitations: { rows: invitations, total: invitations.length }
  };
}

const UNCONFIRMED = {
  kind: 'unconfirmed',
  id: 'n7',
  sort_at: TIME,
  nomination_id: 'n7',
  version: TIME,
  entity_type: 'candidate',
  entity_id: 'c7',
  contestant_name: 'Bea Berg',
  entity_confirmed: true,
  election: ELECTION,
  constituency: CONSTITUENCY,
  parent_confirmed: true,
  election_symbol: null
};

const PROJECT_ENTRY = {
  id: 'p1',
  name: 'Municipal election',
  default_locale: 'en',
  may_resolve_nominations: true,
  may_resolve_names: true
};

const INVITATION_ITEM = {
  id: 'i1',
  scope: 'project',
  target_type: null,
  target_id: 'p1',
  role: 'admin',
  email: 'person@example.org',
  expires_at: TIME,
  code: null,
  entity_confirmed: null
};

describe('UserProjectsSchema', () => {
  it('accepts an empty list and an entry with every key', () => {
    expect(UserProjectsSchema.safeParse([]).success).toBe(true);
    const parsed = UserProjectsSchema.safeParse([USER_PROJECT]);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.[0].role).toEqual({ scope: 'entity', role: 'editor' });
  });

  it('refuses an extra key in the entry and in its role, an unknown status, an unknown scope and an unknown permission', () => {
    expect(UserProjectsSchema.safeParse([{ ...USER_PROJECT, extra: 1 }]).success).toBe(false);
    expect(
      UserProjectsSchema.safeParse([{ ...USER_PROJECT, role: { scope: 'entity', role: 'editor', x: 1 } }]).success
    ).toBe(false);
    expect(UserProjectsSchema.safeParse([{ ...USER_PROJECT, status: 'deleted' }]).success).toBe(false);
    expect(UserProjectsSchema.safeParse([{ ...USER_PROJECT, permissions: ['project.read_everything'] }]).success).toBe(
      false
    );
    expect(UserProjectsSchema.safeParse([{ ...USER_PROJECT, role: { scope: 'tenant', role: 'editor' } }]).success).toBe(
      false
    );
  });
});

describe('ProjectPeoplePageSchema', () => {
  it('accepts a grant without an address and an invitation without an address or an expiry', () => {
    expect(ProjectPeoplePageSchema.safeParse(people([GRANT_ROW], [INVITATION_ROW])).success).toBe(true);
    expect(ProjectPeoplePageSchema.safeParse(people([], [])).success).toBe(true);
  });

  it('refuses a grant row carrying a code hash and an invitation row carrying a pending address', () => {
    expect(ProjectPeoplePageSchema.safeParse(people([{ ...GRANT_ROW, code_hash: 'x' }], [])).success).toBe(false);
    expect(
      ProjectPeoplePageSchema.safeParse(people([], [{ ...INVITATION_ROW, pending_email: 'a@b.org' }])).success
    ).toBe(false);
  });

  it('refuses a scope outside the project', () => {
    expect(ProjectPeoplePageSchema.safeParse(people([{ ...GRANT_ROW, scope: 'account' }], [])).success).toBe(false);
  });

  it('refuses a project row with a target type and an entity row without one', () => {
    const entityGrant = { ...GRANT_ROW, scope: 'entity', target_type: 'candidate', target_id: 'c1' };
    const projectInvitation = { ...INVITATION_ROW, scope: 'project', target_type: null, target_id: 'p1' };
    expect(ProjectPeoplePageSchema.safeParse(people([entityGrant], [projectInvitation])).success).toBe(true);
    for (const [grants, invitations] of [
      [[{ ...GRANT_ROW, target_type: 'candidate' }], []],
      [[{ ...entityGrant, target_type: null }], []],
      [[], [{ ...projectInvitation, target_type: 'candidate' }]],
      [[], [{ ...INVITATION_ROW, target_type: null }]]
    ])
      expect(ProjectPeoplePageSchema.safeParse(people(grants, invitations)).success).toBe(false);
  });

  it('accepts an expired invitation and refuses one without the expired flag', () => {
    expect(
      ProjectPeoplePageSchema.safeParse(people([], [{ ...INVITATION_ROW, expires_at: TIME, expired: true }])).success
    ).toBe(true);
    const { expired: _expired, ...withoutExpired } = INVITATION_ROW;
    expect(ProjectPeoplePageSchema.safeParse(people([], [withoutExpired])).success).toBe(false);
  });
});

describe('PendingTasksAcrossPageSchema', () => {
  it('accepts the empty reply and a row of one project', () => {
    expect(PendingTasksAcrossPageSchema.safeParse({ rows: [], total: 0, projects: [] }).success).toBe(true);
    const parsed = PendingTasksAcrossPageSchema.safeParse({
      rows: [{ project_id: 'p1', task: UNCONFIRMED }],
      total: 1,
      projects: [PROJECT_ENTRY]
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.rows[0].task.kind).toBe('unconfirmed');
  });

  it('refuses a flat row and a project entry without may_resolve_names', () => {
    expect(
      PendingTasksAcrossPageSchema.safeParse({
        rows: [{ project_id: 'p1', ...UNCONFIRMED }],
        total: 1,
        projects: [PROJECT_ENTRY]
      }).success
    ).toBe(false);
    const { may_resolve_names: _mayResolveNames, ...withoutMayResolve } = PROJECT_ENTRY;
    expect(PendingTasksAcrossPageSchema.safeParse({ rows: [], total: 0, projects: [withoutMayResolve] }).success).toBe(
      false
    );
  });
});

describe('ProjectInvitationReplySchema', () => {
  it('accepts the one-item reply of a project-scope address invitation', () => {
    const parsed = ProjectInvitationReplySchema.safeParse([INVITATION_ITEM]);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.[0].id).toBe('i1');
  });

  it('refuses two items and an extra key', () => {
    expect(ProjectInvitationReplySchema.safeParse([INVITATION_ITEM, INVITATION_ITEM]).success).toBe(false);
    expect(ProjectInvitationReplySchema.safeParse([{ ...INVITATION_ITEM, extra: 1 }]).success).toBe(false);
  });
});

describe('ProjectHistoryPageSchema', () => {
  it('accepts an entry of either actor scope or none, and no other scope', () => {
    const entry = {
      id: 1,
      action: 'project.create',
      fields: [],
      details: {},
      created_at: TIME,
      actor_email: null,
      subject_email: null,
      program_name: null
    };
    for (const [actor_scope, accepted] of [
      ['deployment', true],
      ['account', true],
      [null, true],
      ['project', false]
    ])
      expect(ProjectHistoryPageSchema.safeParse({ rows: [{ ...entry, actor_scope }], total: 1 }).success).toBe(
        accepted
      );
  });

  it('accepts the name of the program that acted, and refuses an entry without the member', () => {
    const entry = {
      id: 1,
      action: 'program.change',
      fields: [],
      details: {},
      created_at: TIME,
      actor_email: 'admin@example.test',
      actor_scope: null,
      subject_email: null
    };
    function accepts(row: object): boolean {
      return ProjectHistoryPageSchema.safeParse({ rows: [row], total: 1 }).success;
    }
    expect(accepts({ ...entry, program_name: 'Helper' })).toBe(true);
    expect(accepts(entry)).toBe(false);
  });
});

/**
 * The act-as decision and the lock an admin acting as an entity works past.
 *
 * `isActAs` is true for each grant shape that opens the Admin App on a route naming an entity, and false when the route names none, when no such grant reaches the project, or when the user holds the editor grant of that very entity. `contestantLockOf` names the lock that holds for the entity's own users, `open` for none, the closed app winning over the editing lock.
 */

import { describe, expect, it } from 'vitest';
import { contestantLockOf, isActAs } from './actAs';
import type { GrantClaim } from './roles';

const PROJECT_ADMIN: GrantClaim = { scope: 'project', target_type: null, target_id: 'project-1', role: 'admin' };
const ACCOUNT_ADMIN: GrantClaim = { scope: 'account', target_type: null, target_id: 'account-1', role: 'admin' };
const GLOBAL_ADMIN: GrantClaim = { scope: 'global', target_type: null, target_id: null, role: 'admin' };
const PROJECT_EDITOR: GrantClaim = { scope: 'project', target_type: null, target_id: 'project-1', role: 'editor' };
const CANDIDATE_EDITOR: GrantClaim = { scope: 'entity', target_type: 'candidate', target_id: 'cand-1', role: 'editor' };
const OTHER_CANDIDATE_EDITOR: GrantClaim = {
  scope: 'entity',
  target_type: 'candidate',
  target_id: 'cand-2',
  role: 'editor'
};
const SAME_ID_ORGANIZATION_EDITOR: GrantClaim = {
  scope: 'entity',
  target_type: 'organization',
  target_id: 'cand-1',
  role: 'editor'
};
const ENTITY_ADMIN: GrantClaim = { scope: 'entity', target_type: 'candidate', target_id: 'cand-1', role: 'admin' };

describe('isActAs', () => {
  it.each([
    ['a project admin grant', [PROJECT_ADMIN]],
    ['an account admin grant', [ACCOUNT_ADMIN]],
    ['a global admin grant', [GLOBAL_ADMIN]],
    ['a project editor grant', [PROJECT_EDITOR]],
    ['an admin grant and the editor grant of another entity', [PROJECT_ADMIN, OTHER_CANDIDATE_EDITOR]],
    [
      'an admin grant and an editor grant on the same id under another type',
      [PROJECT_ADMIN, SAME_ID_ORGANIZATION_EDITOR]
    ]
  ])('is true for %s on a route naming the entity', (_kind, grants) => {
    expect(isActAs(grants, 'candidate', 'cand-1')).toBe(true);
  });

  it.each([
    ['an admin grant and the editor grant of the entity', [PROJECT_ADMIN, CANDIDATE_EDITOR]],
    ['a project editor grant and the editor grant of the entity', [PROJECT_EDITOR, CANDIDATE_EDITOR]],
    ['the editor grant of the entity alone', [CANDIDATE_EDITOR]],
    ['an entity-scope admin grant, which opens nothing', [ENTITY_ADMIN]],
    ['no grant', []]
  ])('is false for %s', (_kind, grants) => {
    expect(isActAs(grants, 'candidate', 'cand-1')).toBe(false);
  });

  it.each([
    ['no entity type', undefined, 'cand-1'],
    ['no entity id', 'candidate', undefined],
    ['neither', undefined, undefined],
    ['an empty entity id', 'candidate', '']
  ])('is false for an admin on a route naming %s', (_kind, entityType, entityId) => {
    expect(isActAs([GLOBAL_ADMIN], entityType, entityId)).toBe(false);
  });
});

describe('contestantLockOf', () => {
  it.each([
    ['closed, whatever the editing lock', { access: { contestantApp: false, contestantEditing: 'locked' } }, 'closed'],
    ['closed with editing open', { access: { contestantApp: false, contestantEditing: 'open' } }, 'closed'],
    ['locked', { access: { contestantApp: true, contestantEditing: 'locked' } }, 'locked'],
    ['nominationsLocked', { access: { contestantEditing: 'nominationsLocked' } }, 'nominationsLocked'],
    ['open', { access: { contestantApp: true, contestantEditing: 'open' } }, 'open'],
    ['nothing stored', {}, 'open']
  ] as const)('answers %s', (_kind, settings, expected) => {
    expect(contestantLockOf(settings)).toBe(expected);
  });
});

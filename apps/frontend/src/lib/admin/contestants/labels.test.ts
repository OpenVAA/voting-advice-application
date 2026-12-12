/**
 * The labels of the contestant page, and their parity with the audit actions the database admits.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONTESTANT_ADMIN_REFUSALS, CONTESTANT_AUDIT_ACTIONS } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { ALLIANCE_ACTION_KEYS, FIELD_KEYS, HISTORY_ACTION_KEYS, historyActionKey, refusalKey } from './labels';

/** The schema file whose check constraint lists the actions the audit log records. */
const AUDIT_LOG_SCHEMA = fileURLToPath(
  new URL('../../../../../supabase/supabase/schema/110-admin-audit-log.sql', import.meta.url)
);

/**
 * The actions the `admin_audit_log_action_check` constraint admits, read from the schema file.
 * @returns The quoted values of the constraint's `action IN (…)` list.
 */
function checkedAuditActions(): Array<string> {
  const sql = readFileSync(AUDIT_LOG_SCHEMA, 'utf8');
  const list = /admin_audit_log_action_check\s+CHECK\s*\(\s*action\s+IN\s*\(([^)]*)\)/.exec(sql)?.[1];
  if (!list) throw new Error('The audit action check constraint was not found');
  return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

describe('HISTORY_ACTION_KEYS', () => {
  it('labels every action the audit log records, and no other', () => {
    expect(Object.keys(HISTORY_ACTION_KEYS).sort()).toEqual([...CONTESTANT_AUDIT_ACTIONS].sort());
  });

  it.each(CONTESTANT_AUDIT_ACTIONS)('gives %s a key of the history actions', (action) => {
    expect(historyActionKey(action, 'organization')).toMatch(/^adminApp\.contestants\.history\.actions\./);
    expect(historyActionKey(action, 'alliance')).toMatch(/^adminApp\.contestants\.history\.actions\./);
  });

  it('lists exactly the actions the database check constraint admits', () => {
    const checked = checkedAuditActions();
    expect(checked.length).toBeGreaterThan(0);
    expect(new Set(checked)).toEqual(new Set(CONTESTANT_AUDIT_ACTIONS));
    expect(checked).toHaveLength(CONTESTANT_AUDIT_ACTIONS.length);
  });

  it('labels a name-change approval and rejection and a party creation', () => {
    expect(historyActionKey('name.approve', 'candidate')).toBe('adminApp.contestants.history.actions.nameApprove');
    expect(historyActionKey('name.reject', 'candidate')).toBe('adminApp.contestants.history.actions.nameReject');
    expect(historyActionKey('entity.create', 'organization')).toBe('adminApp.contestants.history.actions.entityCreate');
  });

  it('labels a profile write', () => {
    expect(historyActionKey('profile.write', 'candidate')).toBe('adminApp.contestants.history.actions.profileWrite');
  });

  it('names the type of the unconfirmed parent a merge or delete was done on', () => {
    expect(historyActionKey('nomination.delete', 'organization')).toBe(
      'adminApp.contestants.history.actions.nominationDeleteParty'
    );
    expect(historyActionKey('nomination.merge', 'organization')).toBe(
      'adminApp.contestants.history.actions.nominationMergeParty'
    );
    expect(historyActionKey('nomination.delete', 'alliance')).toBe(
      'adminApp.contestants.history.actions.nominationDeleteAlliance'
    );
    expect(historyActionKey('nomination.merge', 'alliance')).toBe(
      'adminApp.contestants.history.actions.nominationMergeAlliance'
    );
  });

  it('gives an alliance its own label only for an action whose wording names the type', () => {
    expect(Object.keys(ALLIANCE_ACTION_KEYS).sort()).toEqual(['nomination.delete', 'nomination.merge']);
    expect(historyActionKey('entity.update', 'alliance')).toBe(HISTORY_ACTION_KEYS['entity.update']);
  });

  it('knows no action outside the list, nor a name every object inherits', () => {
    expect(historyActionKey('entity.delete', 'organization')).toBeUndefined();
    expect(historyActionKey('toString', 'alliance')).toBeUndefined();
  });
});

describe('refusalKey', () => {
  it.each(CONTESTANT_ADMIN_REFUSALS)('gives the refusal %s a key of its own', (reason) => {
    expect(refusalKey(reason)).toMatch(/^adminApp\.contestants\.refusals\./);
    expect(refusalKey(reason)).not.toBe('adminApp.contestants.refusals.failure');
  });

  it('names an address in use and an invitation on hold', () => {
    expect(refusalKey('in-use')).toBe('adminApp.contestants.refusals.inUse');
    expect(refusalKey('suspended')).toBe('adminApp.contestants.refusals.suspended');
  });

  it('falls back to the generic failure for a reason it does not know', () => {
    expect(refusalKey('taken')).toBe('adminApp.contestants.refusals.failure');
    expect(refusalKey(undefined)).toBe('adminApp.contestants.refusals.failure');
  });
});

describe('FIELD_KEYS', () => {
  it.each(['first_name', 'last_name', 'name', 'short_name', 'image', 'color'])(
    'labels the column %s a profile write can name',
    (column) => {
      expect(FIELD_KEYS[column]).toMatch(/^adminApp\.contestants\.fields\./);
    }
  );
});

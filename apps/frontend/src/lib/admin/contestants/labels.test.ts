/**
 * The labels of the contestant page, and their parity with the audit actions the database admits.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONTESTANT_ADMIN_REFUSALS, CONTESTANT_AUDIT_ACTIONS } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import {
  ALLIANCE_ACTION_KEYS,
  FIELD_KEYS,
  HISTORY_ACTION_KEYS,
  historyActionKey,
  refusalKey,
  RESET_ACTION_KEYS
} from './labels';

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
  it('lists exactly the actions the database check constraint admits', () => {
    const checked = checkedAuditActions();
    expect(checked.length).toBeGreaterThan(0);
    expect(new Set(checked)).toEqual(new Set(CONTESTANT_AUDIT_ACTIONS));
    expect(checked).toHaveLength(CONTESTANT_AUDIT_ACTIONS.length);
  });

  it("gives an alliance's merge or delete its own label and falls back to the common one otherwise", () => {
    expect(historyActionKey('nomination.delete', 'alliance')).toBe(ALLIANCE_ACTION_KEYS['nomination.delete']);
    expect(historyActionKey('nomination.delete', 'organization')).toBe(HISTORY_ACTION_KEYS['nomination.delete']);
    expect(historyActionKey('entity.update', 'alliance')).toBe(HISTORY_ACTION_KEYS['entity.update']);
  });

  it('names a link that was sent or copied by its kind', () => {
    expect(historyActionKey('link.send', 'candidate', ['recovery'])).toBe(RESET_ACTION_KEYS['link.send']);
    expect(historyActionKey('link.copy', 'candidate', ['recovery'])).toBe(RESET_ACTION_KEYS['link.copy']);
    expect(historyActionKey('link.send', 'candidate', ['sign-in'])).toBe(HISTORY_ACTION_KEYS['link.send']);
    expect(historyActionKey('link.send', 'candidate', [])).toBe(HISTORY_ACTION_KEYS['link.send']);
  });

  it('knows no action outside the list, nor a name every object inherits', () => {
    expect(historyActionKey('entity.unknown', 'organization')).toBeUndefined();
    expect(historyActionKey('toString', 'alliance')).toBeUndefined();
  });
});

describe('refusalKey', () => {
  /** The refusals of a mass mail, whose page has its own sentences. */
  const MAIL_REFUSALS: ReadonlyArray<string> = ['not-ready', 'changed', 'empty', 'limit'];

  it.each(CONTESTANT_ADMIN_REFUSALS.filter((reason) => !MAIL_REFUSALS.includes(reason)))(
    'gives the refusal %s a key of its own',
    (reason) => {
      expect(refusalKey(reason)).toMatch(/^adminApp\.contestants\.refusals\./);
      expect(refusalKey(reason)).not.toBe('adminApp.contestants.refusals.failure');
    }
  );

  it('falls back to the generic failure for a reason it does not know', () => {
    expect(refusalKey('taken')).toBe('adminApp.contestants.refusals.failure');
    expect(refusalKey(undefined)).toBe('adminApp.contestants.refusals.failure');
  });
});

describe('FIELD_KEYS', () => {
  it.each(['first_name', 'last_name', 'name', 'short_name', 'image', 'color'])(
    'labels the column %s a profile write can name',
    (column) => {
      expect(FIELD_KEYS[column]).toMatch(/^(common\.|adminApp\.contestants\.history\.fields\.)/);
    }
  );
});

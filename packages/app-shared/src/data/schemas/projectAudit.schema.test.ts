import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PROJECT_AUDIT_ACTIONS } from './projectAudit.schema';

/** The schema file whose check constraint lists the actions of a row without an entity. */
const AUDIT_LOG_SCHEMA = fileURLToPath(
  new URL('../../../../../apps/supabase/supabase/schema/110-admin-audit-log.sql', import.meta.url)
);

/** The actions the `admin_audit_log_scope_action_check` constraint admits, read from the schema file. */
function checkedScopeActions(): Array<string> {
  const sql = readFileSync(AUDIT_LOG_SCHEMA, 'utf8');
  const list = /admin_audit_log_scope_action_check\s+CHECK\s*\([\s\S]*?action\s+IN\s*\(([^)]*)\)/.exec(sql)?.[1];
  if (!list) throw new Error('The audit log scope action check constraint was not found');
  return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

describe('PROJECT_AUDIT_ACTIONS', () => {
  it('lists the actions the database admits on a row without an entity, but those on an account', () => {
    const checked = checkedScopeActions();
    expect(checked).toContain('account.create');
    expect([...PROJECT_AUDIT_ACTIONS].sort()).toEqual(
      checked.filter((action) => !action.startsWith('account.')).sort()
    );
  });
});

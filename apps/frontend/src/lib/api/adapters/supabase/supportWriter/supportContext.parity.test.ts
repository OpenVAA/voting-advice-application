/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  SUPPORT_CLIENT_ERROR_KINDS,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_CONTEXT_KEYS,
  SUPPORT_TICKET_FAILURES,
  SupportTicketContextSchema
} from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { CLIENT_ERROR_KINDS } from '#lib/clientErrors/clientErrorReport.ts';

/**
 * The support ticket vocabulary is written twice, in `@openvaa/app-shared` and in `public.file_support_ticket`, so these tests hold the two equal: the context keys, the categories and the failure codes. The SQL lists are the one-line `text[]` constants marked `-- parity: <name>`; this test reads them and never edits the file.
 */
const SCHEMA_FILE = fileURLToPath(
  new URL('../../../../../../../supabase/supabase/schema/513-support-ticket-rpcs.sql', import.meta.url)
);

const SQL = readFileSync(SCHEMA_FILE, 'utf8');

/**
 * The quoted items of the `ARRAY[...]` literal on the line marked `-- parity: <name>`.
 * @param name - The marker's name.
 * @returns The items in their order.
 * @throws When no line, or more than one, carries the marker, or the line holds no array literal.
 */
function parityList(name: string): Array<string> {
  const lines = SQL.split('\n').filter((line) => line.trimEnd().endsWith(`-- parity: ${name}`));
  if (lines.length !== 1) throw new Error(`Expected one line marked "-- parity: ${name}", found ${lines.length}`);
  const literal = /ARRAY\[([^\]]*)\]/.exec(lines[0]);
  if (!literal) throw new Error(`The line marked "-- parity: ${name}" holds no ARRAY[...] literal`);
  return [...literal[1].matchAll(/'([^']*)'/g)].map((match) => match[1]);
}

describe('the support vocabulary of app-shared equals the database', () => {
  it('names the context keys the database admits, in its order', () => {
    expect(Object.keys(SupportTicketContextSchema.shape)).toEqual(parityList('support-context-keys'));
    expect([...SUPPORT_TICKET_CONTEXT_KEYS]).toEqual(parityList('support-context-keys'));
  });

  it('names the categories the database admits, in its order', () => {
    expect([...SUPPORT_TICKET_CATEGORIES]).toEqual(parityList('support-categories'));
  });

  it('names the failure codes the database admits, in its order', () => {
    expect([...SUPPORT_TICKET_FAILURES]).toEqual(parityList('support-failures'));
  });

  it('fails by name when a marker is missing', () => {
    expect(() => parityList('support-no-such-list')).toThrow('-- parity: support-no-such-list');
  });

  it('names the client error kinds the client error reporter sends', () => {
    expect([...SUPPORT_CLIENT_ERROR_KINDS]).toEqual([...CLIENT_ERROR_KINDS]);
  });
});

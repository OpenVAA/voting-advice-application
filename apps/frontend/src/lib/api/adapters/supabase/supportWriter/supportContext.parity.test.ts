/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  SUPPORT_CONTEXT_MAX_BYTES,
  SUPPORT_MESSAGE_MAX_LENGTH,
  SUPPORT_REPLY_EMAIL_MAX_LENGTH,
  SUPPORT_RESOLUTION_NOTE_MAX_LENGTH,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_FAILURES,
  SUPPORT_TICKET_NOTIFY_STATES,
  SUPPORT_TICKET_STATUSES,
  SupportTicketContextSchema,
  USER_AGENT_MAX_LENGTH
} from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';

/**
 * The support ticket vocabulary is written twice, in `@openvaa/app-shared` and in `513-support-ticket-rpcs.sql`, so these tests hold the two equal: the context keys and the failure codes of `public.file_support_ticket`, and the categories of `private.support_ticket_categories`. The SQL lists are the one-line `ARRAY` literals marked `-- parity: <name>`; this test reads them and never edits the file. The statuses, the notify states and the caps are restated in the CHECK constraints of `support_tickets`, and the tests hold those equal too.
 */
const SQL = readSchema('513-support-ticket-rpcs.sql');

/** The definition of `public.support_tickets`. */
const TABLE_SQL = readSchema('113-support-tickets.sql');

/**
 * The text of a declarative schema file.
 * @param name - The file's name.
 */
function readSchema(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`../../../../../../../supabase/supabase/schema/${name}`, import.meta.url)),
    'utf8'
  );
}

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
  return quotedItems(literal[1]);
}

/**
 * The single-quoted items of an SQL list.
 * @param list - The text between the list's brackets.
 */
function quotedItems(list: string): Array<string> {
  return [...list.matchAll(/'([^']*)'/g)].map((match) => match[1]);
}

/**
 * What the pattern of a column's CHECK captures in the definition of `support_tickets`.
 * @param column - The column, named in the error.
 * @param pattern - The pattern of the whole constraint, with one capture group.
 * @returns The captured text.
 * @throws When the constraint is not found.
 */
function columnCheck(column: string, pattern: RegExp): string {
  const match = pattern.exec(TABLE_SQL);
  if (!match) throw new Error(`The CHECK of support_tickets.${column} was not found`);
  return match[1];
}

describe('the support vocabulary of app-shared equals the database', () => {
  it('names the context keys the database admits, in its order', () => {
    expect(Object.keys(SupportTicketContextSchema.shape)).toEqual(parityList('support-context-keys'));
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

  it('names the statuses the table admits, in its order', () => {
    const list = columnCheck('status', /\bstatus text [^(]*CHECK \(\s*status IN \(([^)]*)\)\s*\)/);
    expect([...SUPPORT_TICKET_STATUSES]).toEqual(quotedItems(list));
  });

  it('names the notify states the table admits, in its order', () => {
    const list = columnCheck(
      'notify_state',
      /\bnotify_state text CHECK \(\s*notify_state IS NULL\s+OR notify_state IN \(([^)]*)\)\s*\)/
    );
    expect([...SUPPORT_TICKET_NOTIFY_STATES]).toEqual(quotedItems(list));
  });

  it.each([
    [
      'message',
      SUPPORT_MESSAGE_MAX_LENGTH,
      /\bmessage text CHECK \(\s*message IS NULL\s+OR char_length\(message\) BETWEEN 1 AND (\d+)\s*\)/
    ],
    [
      'reply_email',
      SUPPORT_REPLY_EMAIL_MAX_LENGTH,
      /\breply_email text CHECK \(\s*reply_email IS NULL\s+OR char_length\(reply_email\) <= (\d+)\s*\)/
    ],
    [
      'user_agent',
      USER_AGENT_MAX_LENGTH,
      /\buser_agent text CHECK \(\s*user_agent IS NULL\s+OR char_length\(user_agent\) <= (\d+)\s*\)/
    ],
    [
      'resolution_note',
      SUPPORT_RESOLUTION_NOTE_MAX_LENGTH,
      /\bresolution_note text CHECK \(\s*resolution_note IS NULL\s+OR char_length\(resolution_note\) <= (\d+)\s*\)/
    ],
    [
      'context',
      SUPPORT_CONTEXT_MAX_BYTES,
      /\bcontext jsonb [^(]*CHECK \(\s*jsonb_typeof\(context\) = 'object'\s+AND octet_length\(context::text\) <= (\d+)\s*\)/
    ]
  ])('caps %s as the table does', (column, cap, pattern) => {
    expect(cap).toBe(Number(columnCheck(column, pattern)));
  });

  it('fails by name when a constraint is missing', () => {
    expect(() => columnCheck('no_such_column', /no_such_column text CHECK \((.*)\)/)).toThrow(
      'support_tickets.no_such_column'
    );
  });
});

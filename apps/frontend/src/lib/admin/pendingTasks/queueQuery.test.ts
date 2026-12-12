/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PENDING_TASK_KINDS } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import {
  parsePendingTasksQuery,
  PENDING_TASKS_PAGE_SIZE,
  pendingTasksPageCount,
  serializePendingTasksQuery,
  writerQueryOf
} from './queueQuery';
import type { PendingTasksListQuery } from './queueQuery';

const ELECTION = '11111111-1111-4111-8111-111111111111';

/** The schema file that defines `admin_pending_tasks`. */
const QUEUE_SCHEMA = fileURLToPath(
  new URL('../../../../../supabase/supabase/schema/509-admin-nomination-review-rpcs.sql', import.meta.url)
);

/** Parse a query string as the address bar hands it over. */
function parse(search: string): PendingTasksListQuery {
  return parsePendingTasksQuery(new URLSearchParams(search));
}

describe('parsePendingTasksQuery', () => {
  it('answers the defaults for an empty address', () => {
    expect(parse('')).toEqual({ page: 1 });
  });

  it('reads every known key', () => {
    expect(parse(`kind=name-change&election=${ELECTION}&q=Uusi&page=3`)).toEqual({
      kind: 'name-change',
      election: ELECTION,
      q: 'Uusi',
      page: 3
    });
  });

  it.each(PENDING_TASK_KINDS)('keeps the kind %s', (kind) => {
    expect(parse(`kind=${kind}`).kind).toBe(kind);
  });

  it('drops every hostile value to its default', () => {
    expect(parse('kind=bogus&election=not-a-uuid&page=-2&q=%20%20&tab=x')).toEqual({ page: 1 });
  });

  it.each(['constructor', 'toString', '__proto__'])('ignores the inherited name %s as a kind', (name) => {
    expect(parse(`kind=${name}`)).toEqual({ page: 1 });
  });

  it('trims the search and cuts it to 200 characters', () => {
    expect(parse('q=%20Puolue%20').q).toBe('Puolue');
    expect(parse(`q=${'a'.repeat(1000)}`).q).toHaveLength(200);
  });

  it.each(['0', '1.5', 'abc', '1e3', '', ' 2', '0x10'])('reads page %j as the first page', (page) => {
    expect(parse(`page=${encodeURIComponent(page)}`).page).toBe(1);
  });

  it('clamps an enormous page', () => {
    expect(parse('page=99999999999').page).toBe(10000);
  });

  it('lower-cases an upper-case election uuid', () => {
    expect(parse(`election=${ELECTION.toUpperCase()}`).election).toBe(ELECTION);
  });
});

describe('serializePendingTasksQuery', () => {
  it('answers "?" alone for the defaults', () => {
    expect(serializePendingTasksQuery({ page: 1 })).toBe('?');
  });

  it('round-trips every valid key', () => {
    const query: PendingTasksListQuery = { kind: 'requested-party', election: ELECTION, q: 'A & B', page: 4 };
    expect(parse(serializePendingTasksQuery(query))).toEqual(query);
  });

  it('writes the keys the parser reads and never a page size', () => {
    const params = new URLSearchParams(serializePendingTasksQuery({ kind: 'provisional', page: 2 }));
    expect([...params.keys()].sort()).toEqual(['kind', 'page']);
  });

  it('serializes a parse of hostile input to the defaults', () => {
    expect(serializePendingTasksQuery(parse('kind=x&page=0&limit=1000'))).toBe('?');
  });
});

describe('writerQueryOf', () => {
  it("names the writer's options and nothing else", () => {
    expect(writerQueryOf({ kind: 'unconfirmed', election: ELECTION, q: 'x', page: 2 })).toEqual({
      kind: 'unconfirmed',
      electionId: ELECTION,
      search: 'x',
      page: 2
    });
    expect(writerQueryOf(parse('limit=1000&offset=5&p_project_id=x'))).toEqual({ page: 1 });
  });
});

describe('pendingTasksPageCount', () => {
  it('fills one page for an empty queue and for a full one, and a second for one row more', () => {
    expect(pendingTasksPageCount(0)).toBe(1);
    expect(pendingTasksPageCount(PENDING_TASKS_PAGE_SIZE)).toBe(1);
    expect(pendingTasksPageCount(PENDING_TASKS_PAGE_SIZE + 1)).toBe(2);
  });

  it("agrees with admin_pending_tasks' clamp of the page size", () => {
    const sql = readFileSync(QUEUE_SCHEMA, 'utf8');
    expect(sql).toContain(
      `LEAST(GREATEST(COALESCE(p_limit, ${PENDING_TASKS_PAGE_SIZE}), 1), ${PENDING_TASKS_PAGE_SIZE})`
    );
  });
});

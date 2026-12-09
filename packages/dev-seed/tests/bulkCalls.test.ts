/**
 * How a seed's rows are split across `bulk_import` and `bulk_delete` calls (`src/bulkCalls.ts`).
 *
 * A dataset of at most `BULK_CALL_MAX_ROWS` rows keeps the one call, the same object, so it stays one transaction. A larger one is split in an order every reference and foreign key still resolves in. `BULK_IMPORT_ORDER` is held to `bulk_import`'s `processing_order` read from the schema file.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BULK_CALL_MAX_ROWS,
  BULK_IMPORT_ORDER,
  orderNominationsForDelete,
  planImportCalls,
  planTeardownDeletes,
  SPLIT_DELETE_ORDER,
  sumImportResults
} from '../src/bulkCalls';
import { ALLOWED_TEARDOWN_TABLES } from '../src/cli/teardown';
import { runPipeline } from '../src/pipeline';
import { BUILT_IN_OVERRIDES, BUILT_IN_TEMPLATES } from '../src/templates';

const SCHEMA_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'apps/supabase/supabase/schema/501-bulk-operations.sql'
);

/** `count` rows of a collection, each naming its own position. */
function rows(collection: string, count: number): Array<{ external_id: string }> {
  return Array.from({ length: count }, (_, i) => ({ external_id: `${collection}-${i}` }));
}

/** The rows of every call for one collection, in call order. */
function rowsAcross(calls: Array<Record<string, Array<unknown>>>, collection: string): Array<unknown> {
  return calls.flatMap((call) => call[collection] ?? []);
}

function rowCount(call: Record<string, Array<unknown>>): number {
  return Object.values(call).reduce((sum, list) => sum + list.length, 0);
}

describe('BULK_IMPORT_ORDER', () => {
  it("equals bulk_import's processing_order in the schema file", () => {
    const sql = readFileSync(SCHEMA_PATH, 'utf8');
    const match = /processing_order\s+text\[\]\s*:=\s*ARRAY\[([\s\S]*?)\]/.exec(sql);
    if (!match) throw new Error('processing_order declaration not found in 501-bulk-operations.sql');
    expect([...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual([...BULK_IMPORT_ORDER]);
  });
});

describe('planImportCalls', () => {
  it('returns the payload itself as the one call at exactly BULK_CALL_MAX_ROWS rows', () => {
    const payload = { candidates: rows('candidates', BULK_CALL_MAX_ROWS - 10), nominations: rows('nominations', 10) };
    const calls = planImportCalls(payload);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBe(payload);
  });

  it('splits at one row more than BULK_CALL_MAX_ROWS', () => {
    const payload = { candidates: rows('candidates', BULK_CALL_MAX_ROWS - 10), nominations: rows('nominations', 11) };
    const calls = planImportCalls(payload);
    expect(calls).toHaveLength(2);
    expect(calls.map(rowCount)).toEqual([BULK_CALL_MAX_ROWS, 1]);
  });

  it('keeps every built-in template except the election-scale ones in one call', () => {
    const skip = new Set(['accounts', 'projects', 'feedback', 'app_settings']);
    const split: Array<string> = [];
    for (const [name, template] of Object.entries(BUILT_IN_TEMPLATES)) {
      const output = runPipeline(template, BUILT_IN_OVERRIDES[name] ?? {});
      const payload = Object.fromEntries(Object.entries(output).filter(([collection]) => !skip.has(collection)));
      if (planImportCalls(payload).length > 1) split.push(name);
    }
    expect(split.sort()).toEqual(['load', 'load-served', 'smoke']);
  });

  it('sends every row once, in collection order and in array order, at most BULK_CALL_MAX_ROWS a call', () => {
    const payload = {
      nominations: rows('nominations', 2400),
      candidates: rows('candidates', 2400),
      questions: rows('questions', 22),
      question_categories: rows('question_categories', 2),
      organizations: rows('organizations', 8),
      elections: rows('elections', 1),
      constituency_groups: rows('constituency_groups', 1),
      constituencies: rows('constituencies', 1)
    };
    const calls = planImportCalls(payload, 500);

    for (const call of calls) expect(rowCount(call)).toBeLessThanOrEqual(500);
    for (const [collection, list] of Object.entries(payload)) expect(rowsAcross(calls, collection)).toEqual(list);

    const sequence = calls.flatMap((call) => BULK_IMPORT_ORDER.filter((collection) => call[collection]?.length));
    const positions = sequence.map((collection) => BULK_IMPORT_ORDER.indexOf(collection));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('puts the elections, constituency groups and constituencies whole in the first call, even past the limit', () => {
    const payload = {
      elections: rows('elections', 2),
      constituency_groups: rows('constituency_groups', 3),
      constituencies: rows('constituencies', 30),
      candidates: rows('candidates', 30)
    };
    const calls = planImportCalls(payload, 20);

    expect(calls[0].elections).toEqual(payload.elections);
    expect(calls[0].constituency_groups).toEqual(payload.constituency_groups);
    expect(calls[0].constituencies).toEqual(payload.constituencies);
    expect(calls.slice(1).every((call) => !call.elections && !call.constituency_groups && !call.constituencies)).toBe(
      true
    );
    expect(rowsAcross(calls, 'candidates')).toEqual(payload.candidates);
  });

  it('puts a collection bulk_import does not accept in the first call, so the RPC refuses it before any write', () => {
    const payload = { candidates: rows('candidates', 30), feedback: rows('feedback', 1) };
    const calls = planImportCalls(payload, 20);
    expect(calls[0].feedback).toEqual(payload.feedback);
    expect(calls.slice(1).some((call) => call.feedback)).toBe(false);
  });
});

describe('sumImportResults', () => {
  it("adds up each collection's created and updated counts", () => {
    expect(
      sumImportResults([
        { candidates: { created: 3, updated: 1 }, elections: { created: 1, updated: 0 } },
        { candidates: { created: 2, updated: 0 }, nominations: { created: 5, updated: 0 } }
      ])
    ).toEqual({
      candidates: { created: 5, updated: 1 },
      elections: { created: 1, updated: 0 },
      nominations: { created: 5, updated: 0 }
    });
  });
});

describe('SPLIT_DELETE_ORDER', () => {
  it('names exactly the tables a teardown clears', () => {
    expect([...SPLIT_DELETE_ORDER].sort()).toEqual([...ALLOWED_TEARDOWN_TABLES].sort());
  });

  it('deletes the answering entities before the questions', () => {
    for (const entity of ['candidates', 'organizations', 'factions', 'alliances'] as const) {
      expect(SPLIT_DELETE_ORDER.indexOf(entity)).toBeLessThan(SPLIT_DELETE_ORDER.indexOf('questions'));
    }
  });
});

describe('planTeardownDeletes', () => {
  const tables = ALLOWED_TEARDOWN_TABLES;

  it('makes the one prefix call naming every table at exactly BULK_CALL_MAX_ROWS rows', () => {
    const calls = planTeardownDeletes(tables, { candidates: idRows('c', BULK_CALL_MAX_ROWS) }, 'load_');
    expect(calls).toEqual([Object.fromEntries(tables.map((table) => [table, { prefix: 'load_' }]))]);
  });

  it('makes the one prefix call when nothing matches', () => {
    expect(planTeardownDeletes(tables, {}, 'seed_')).toHaveLength(1);
  });

  it('splits at one row more, by ids, one table a call, in SPLIT_DELETE_ORDER', () => {
    const rowsByTable = {
      questions: idRows('q', 1),
      candidates: idRows('c', BULK_CALL_MAX_ROWS),
      elections: idRows('e', 0)
    };
    const calls = planTeardownDeletes(tables, rowsByTable, 'load_');
    expect(calls).toEqual([
      { candidates: { ids: rowsByTable.candidates.map((row) => row.id) } },
      { questions: { ids: ['q-0'] } }
    ]);
  });

  it('chunks a table into calls of at most maxRows ids and covers every id once', () => {
    const candidates = idRows('c', 25);
    const calls = planTeardownDeletes(tables, { candidates }, 'load_', 10);
    expect(calls.map((call) => call.candidates.ids!.length)).toEqual([10, 10, 5]);
    expect(calls.flatMap((call) => call.candidates.ids)).toEqual(candidates.map((row) => row.id));
  });

  it('deletes child nominations in a call no later than their parents', () => {
    const nominations = [
      { id: 'org-1', parent_nomination_id: null },
      { id: 'org-2', parent_nomination_id: null },
      ...Array.from({ length: 20 }, (_, i) => ({ id: `cand-${i}`, parent_nomination_id: `org-${(i % 2) + 1}` }))
    ];
    const calls = planTeardownDeletes(tables, { nominations }, 'load_', 7);
    const callOf = new Map(calls.flatMap((call, index) => call.nominations.ids!.map((id) => [id, index] as const)));
    for (const row of nominations) {
      if (row.parent_nomination_id)
        expect(callOf.get(row.id)!).toBeLessThanOrEqual(callOf.get(row.parent_nomination_id)!);
    }
  });
});

describe('orderNominationsForDelete', () => {
  it('orders the deepest first and keeps the given order within a depth', () => {
    expect(
      orderNominationsForDelete([
        { id: 'alliance', parent_nomination_id: null },
        { id: 'org', parent_nomination_id: 'alliance' },
        { id: 'cand-a', parent_nomination_id: 'org' },
        { id: 'lone', parent_nomination_id: null },
        { id: 'cand-b', parent_nomination_id: 'org' }
      ])
    ).toEqual(['cand-a', 'cand-b', 'org', 'alliance', 'lone']);
  });

  it('counts a parent outside the set as no parent', () => {
    expect(
      orderNominationsForDelete([
        { id: 'a', parent_nomination_id: 'elsewhere' },
        { id: 'b', parent_nomination_id: 'a' }
      ])
    ).toEqual(['b', 'a']);
  });

  it('refuses nominations that stand under one another in a circle', () => {
    expect(() =>
      orderNominationsForDelete([
        { id: 'a', parent_nomination_id: 'b' },
        { id: 'b', parent_nomination_id: 'a' }
      ])
    ).toThrow(/circle/);
  });
});

function idRows(prefix: string, count: number): Array<{ id: string }> {
  return Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}` }));
}

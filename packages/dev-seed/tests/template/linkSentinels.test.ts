/**
 * `importLinksFor` — the pure reader of `LINK_SENTINELS`.
 *
 * ## What this file is for
 *
 * `importLinksFor` turns every rule of `LINK_SENTINELS` into the `bulk_import` link key `SupabaseAdminClient.bulkImport` sends: the join keys of an election and a constituency group, and the scope keys of a question category and a question. It exists so the resolution rules can be exercised with no database at all, and so `LINK_SENTINELS` is the array the resolver **iterates** rather than a list maintained beside hand-written blocks.
 *
 * ## The behaviour-preservation properties
 *
 * Each `it` in the `behaviour preservation` block below pins one property of the resolution the seed depends on, so a rewrite cannot lose one silently — only the E2E suite would otherwise see such a regression, loudly and late.
 */

import { describe, expect, it } from 'vitest';
import { importLinksFor, LINK_SENTINELS } from '../../src/template/linkSentinels';
import type { LinkSentinelRule } from '../../src/template/linkSentinels';

/** The one link a row is sent with, or `undefined` when it is sent with none; fails when there are several. */
function importLinkFor(
  collection: string,
  row: Record<string, unknown>
): ReturnType<typeof importLinksFor>[number] | undefined {
  const links = importLinksFor(collection, row);
  expect(links.length).toBeLessThanOrEqual(1);
  return links[0];
}

describe('importLinksFor — behaviour preservation', () => {
  it('1. first-non-nullish key precedence: the sentinel form wins over the bare form', () => {
    const link = importLinkFor('elections', {
      external_id: 'el-1',
      _constituencyGroups: { externalId: ['cg-sentinel'] },
      constituency_groups: [{ external_id: 'cg-bare' }]
    });
    expect(link).toEqual({ key: 'constituency_groups', refs: [{ external_id: 'cg-sentinel' }] });
  });

  it('1b. key order inside a rule is `??`-precedence order, not cosmetic', () => {
    const link = importLinkFor('elections', {
      external_id: 'el-1',
      constituencyGroups: [{ external_id: 'cg-camel' }],
      constituency_groups: [{ external_id: 'cg-snake' }]
    });
    expect(link?.refs).toEqual([{ external_id: 'cg-camel' }]);
  });

  it('2. two payload normalisers, one output — object form and bare-array form agree', () => {
    const fromObject = importLinkFor('constituency_groups', {
      external_id: 'cg-1',
      _constituencies: { external_id: ['co-1', 'co-2'] }
    });
    const fromArray = importLinkFor('constituency_groups', {
      external_id: 'cg-1',
      constituencies: [{ external_id: 'co-1' }, { externalId: 'co-2' }]
    });
    expect(fromObject).toEqual({ key: 'constituencies', refs: [{ external_id: 'co-1' }, { external_id: 'co-2' }] });
    expect(fromArray).toEqual(fromObject);
  });

  it('2b. a bare-array ref carrying neither external_id nor externalId is skipped, not defaulted', () => {
    const link = importLinkFor('constituency_groups', {
      external_id: 'cg-1',
      constituencies: [{ external_id: 'co-1' }, { name: 'nope' }]
    });
    expect(link?.refs).toEqual([{ external_id: 'co-1' }]);
  });

  it('3. a malformed payload is SKIPPED, not thrown on — join and scope rules alike', () => {
    expect(importLinkFor('elections', { external_id: 'el-1', constituency_groups: 'not-an-array' })).toBeUndefined();
    expect(importLinkFor('questions', { external_id: 'qu-1', _elections: 'not-an-object' })).toBeUndefined();
  });

  it('5. an empty sentinel on a scope rule sends no scope key — never `[]`, which would mean every election', () => {
    expect(importLinkFor('questions', { external_id: 'qu-1', _elections: { externalId: [] } })).toBeUndefined();
    expect(
      importLinkFor('question_categories', { external_id: 'qc-1', _constituencies: { external_id: [] } })
    ).toBeUndefined();
  });

  it('5b. an empty array on a join site sends no link key', () => {
    expect(
      importLinkFor('elections', { external_id: 'el-1', _constituencyGroups: { externalId: [] } })
    ).toBeUndefined();
  });

  it('6. a row covered by two rules is sent both link keys, in LINK_SENTINELS order', () => {
    expect(
      importLinksFor('questions', {
        external_id: 'qu-1',
        _constituencies: { externalId: ['co-1'] },
        _elections: { externalId: ['el-1', 'el-2'] }
      })
    ).toEqual([
      { key: 'elections', refs: [{ external_id: 'el-1' }, { external_id: 'el-2' }] },
      { key: 'constituencies', refs: [{ external_id: 'co-1' }] }
    ]);
  });

  it('names the bulk_import link key each rule is sent under', () => {
    expect(
      importLinkFor('elections', { external_id: 'el-1', _constituencyGroups: { externalId: ['cg-1'] } })?.key
    ).toBe('constituency_groups');
    expect(
      importLinkFor('constituency_groups', { external_id: 'cg-1', _constituencies: { externalId: ['co-1'] } })?.key
    ).toBe('constituencies');
    expect(importLinkFor('question_categories', { external_id: 'qc-1', _elections: { externalId: ['el-1'] } })?.key).toBe(
      'elections'
    );
    expect(importLinkFor('questions', { external_id: 'qu-1', _constituencies: { externalId: ['co-1'] } })?.key).toBe(
      'constituencies'
    );
  });
});

// -----------------------------------------------------------------------------
// The derivation guarantee
// -----------------------------------------------------------------------------

/**
 * ⚠ **`EXPECTED_PAIRS` is HAND-ENUMERATED, deliberately, and must stay so.**
 *
 * Deriving it from `LINK_SENTINELS` would make every assertion below TAUTOLOGICAL — they would pass for any const at all, including an empty one.
 * Hand-enumeration is the whole mechanism: adding a pair to the const turns these RED and forces the author to state the addition here as well.
 *
 * ## The guarantee's honest scope, stated rather than implied
 *
 * The obvious phrasing — "adding a sentinel to the types without handling it in the pipeline fails a test" — describes a PARALLEL-LIST world.
 * The shape chosen makes that world impossible: `importLinksFor` ITERATES `LINK_SENTINELS`, so **adding a pair to the const cannot leave it unhandled — the resolver will handle it.** There is no test to write for that direction, because the failure mode is structurally impossible.
 *
 * What these cases catch is the OTHER direction: **the const growing (or shrinking) silently.** That is a real and reachable regression, and the hand-enumerated expectation is the only thing standing between it and a green suite. Read the cases as policing the declaration, not the dispatch.
 *
 * ## The three bare non-underscore forms
 *
 * They MUST be asserted against `LINK_SENTINELS` SPECIFICALLY, never against the four-source permitted-key union: `COLLECTION_NON_COLUMNS` supplies `elections: {constituencyGroups, constituency_groups}` and `constituency_groups: {constituencies}` independently, so a regression that empties the bare forms out of this const alone rejects **0** key occurrences and is invisible from the union — and from Pass 0. The first case below reads the const directly for exactly that reason.
 *
 * Count re-derived from `LINK_SENTINELS` at this HEAD, not copied: 4 + 2 + 2 + 2 = **10** distinct pairs (7 `_`-prefixed + 3 bare).
 */
const EXPECTED_PAIRS: ReadonlyArray<string> = [
  'elections/_constituencyGroups',
  'elections/_constituency_groups',
  'elections/constituencyGroups',
  'elections/constituency_groups',
  'constituency_groups/_constituencies',
  'constituency_groups/constituencies',
  'question_categories/_elections',
  'questions/_elections',
  'question_categories/_constituencies',
  'questions/_constituencies'
];

/** The payload shape a key form actually accepts — see `firstDeclaredKey`. */
function payloadFor(key: string): unknown {
  return key.startsWith('_') ? { externalId: ['x'] } : [{ external_id: 'x' }];
}

describe('LINK_SENTINELS is the array the resolver iterates', () => {
  it('flattens to exactly the hand-enumerated ten (collection, key) pairs — asserted against the CONST', () => {
    const flattened: Array<string> = [];
    for (const rule of LINK_SENTINELS as ReadonlyArray<LinkSentinelRule>) {
      for (const collection of rule.collections) {
        for (const key of rule.keys) flattened.push(`${collection}/${key}`);
      }
    }
    expect([...flattened].sort()).toEqual([...EXPECTED_PAIRS].sort());
    expect(flattened).toHaveLength(10);
  });

  it('importLinksFor dispatches exactly the hand-enumerated pairs — no more, no fewer', () => {
    // One row per declared pair, each declaring ONLY its own key. Built FROM the const so a pair added there shows up in `observed`; compared AGAINST the hand-written list so it shows up as a FAILURE.
    const observed: Array<string> = [];
    for (const rule of LINK_SENTINELS as ReadonlyArray<LinkSentinelRule>) {
      for (const collection of rule.collections) {
        for (const key of rule.keys) {
          const row = { external_id: `${collection}~${key}`, [key]: payloadFor(key) };
          if (importLinkFor(collection, row)) observed.push(`${collection}/${key}`);
        }
      }
    }
    expect(observed.sort()).toEqual([...EXPECTED_PAIRS].sort());
  });

  it('a pair the resolver does NOT read sends no link key — the must-NOT-fire control', () => {
    // `_constituencies` is read on constituency_groups, question_categories and questions — never on elections. `_elections` is read on question_categories and questions — never on candidates.
    expect(
      importLinkFor('elections', { external_id: 'el-1', _constituencies: { externalId: ['co-1'] } })
    ).toBeUndefined();
    expect(importLinkFor('candidates', { external_id: 'ca-1', _elections: { externalId: ['el-1'] } })).toBeUndefined();
  });

  it('questions._elections IS read, and is sent as the elections scope key', () => {
    expect(importLinksFor('questions', { external_id: 'qu-1', _elections: { externalId: ['el-1'] } })).toEqual([
      { key: 'elections', refs: [{ external_id: 'el-1' }] }
    ]);
  });
});

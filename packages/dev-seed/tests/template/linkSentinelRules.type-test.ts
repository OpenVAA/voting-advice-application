/**
 * Standing type-only negative control for `LinkSentinelRule`'s collection/target pairing.
 *
 * ## This file's only job is to be TYPE-CHECKED. It is never executed.
 *
 * `-test.ts`, not `.test.ts`: vitest's include glob is `*.{test,spec}.?(c|m)[jt]s?(x)`, which does not match this name, while `packages/dev-seed/tsconfig.json`'s `include` covers
 * `tests/**` and therefore does. Same contract as `strictRowTypes.type-test.ts`; see its
 * header for the gate commands and for why deleting a line here turns the gate red (an unused `@ts-expect-error` is itself a diagnostic, `TS2578`).
 *
 * ## What it controls for
 *
 * Widen `LinkSentinelRule.collections` to `ReadonlyArray<CollectionKey>`, all twelve, and a rule naming a collection whose `bulk_import` items do not carry its link key compiles clean, and `bulkImport` sends a key `bulk_import` does not read there.
 *
 * `LinkSentinelRule` is a union over join and scope rules, so `collections` and `target` are checked as a pair at the DECLARATION. The two illegal rules below are the control; the two legal ones beside them are what stops a green from meaning "the type rejects everything".
 */

import { LINK_SENTINELS } from '../../src/template/linkSentinels';
import type { LinkSentinelRule } from '../../src/template/linkSentinels';

/**
 * The shipped const still satisfies the tightened rule type. This line is not decoration: a pairing rule strict enough to reject the four real rules would be useless, and this is what says so on every gate run.
 */
export const shippedRulesStillSatisfy: ReadonlyArray<LinkSentinelRule> = LINK_SENTINELS;

/**
 * The exemplar: `organizations` items carry no `bulk_import` link key, so pairing the collection with a join key must fail HERE.
 */
export const illegalJoinRule = {
  // @ts-expect-error TS2322 — 'organizations' is not a JoinParentCollection; a join key may only be declared on 'elections' or 'constituency_groups'.
  collections: ['organizations'],
  keys: ['_foo'],
  target: { linkKey: 'constituency_groups' }
} as const satisfies LinkSentinelRule;

/**
 * The mirror case: a scope key on a collection whose items carry none. `bulk_import` reads `elections` only on a question-category or question item.
 */
export const illegalScopeRule = {
  collections: ['elections'],
  keys: ['_elections'],
  target: { linkKey: 'elections' }
  // ⚠ The directive sits on the `satisfies` line, not beside `collections`, because that is where the compiler reports THIS one: the pair matches neither member on two properties, so the mismatch surfaces as a whole-expression `TS1360` rather than as a per-property `TS2322`.
  // @ts-expect-error TS1360 — 'elections' is not a ScopeParentCollection; the scope key 'elections' may only be declared on 'question_categories' or 'questions'.
} as const satisfies LinkSentinelRule;

/** Legality case — a correctly paired join rule carries no directive and must compile. */
export const legalJoinRule = {
  collections: ['constituency_groups'],
  keys: ['_constituencies'],
  target: { linkKey: 'constituencies' }
} as const satisfies LinkSentinelRule;

/** Legality case — a correctly paired scope rule, over BOTH collections the real one covers. */
export const legalScopeRule = {
  collections: ['question_categories', 'questions'],
  keys: ['_elections'],
  target: { linkKey: 'elections' }
} as const satisfies LinkSentinelRule;

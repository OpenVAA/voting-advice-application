/**
 * `LINK_SENTINELS` — the declarative description of every link sentinel a seed writes.
 *
 * Every rule is sent to `bulk_import` by `SupabaseAdminClient.bulkImport` as a link key of the declaring item ({@link importLinksFor}):
 *
 * - the two join rules, an election's constituency groups and a constituency group's constituencies, which `bulk_import` writes to the join tables before any nomination;
 * - the two scope rules, the elections and constituencies of a question category or a question, which `bulk_import` resolves inside the item's project and writes to `election_ids` / `constituency_ids` before the upsert.
 *
 * ## What this const is for
 *
 * `bulkImport` drives its link keys from THIS array, through {@link importLinksFor}, rather than from hard-coded resolution blocks. That is what makes the derivation guarantee real: **a `(collection, key)` pair cannot be permitted without also being handled**, because the same loop that permits it is the loop that resolves it.
 *
 * {@link importLinksFor} is **pure**: no Supabase import, no network, no env, so `yarn test:unit` exercises every rule with no database.
 *
 * ## Two invariants that are easy to break by accident
 *
 * 1. **Key order inside a rule is `??`-precedence order and is observable.**
 *    `importLinksFor` reads `_constituencyGroups ?? _constituency_groups ??
 *    constituencyGroups ?? constituency_groups`; a row carrying two forms resolves the first. Re-ordering `keys` changes behaviour for such a row.
 * 2. **The three bare, non-underscore forms are not decorative.** Every
 *    hand-authored election and constituency-group row in the built-in templates uses `elections.constituency_groups` or `constituency_groups.constituencies`.
 *    They survive only because `COLLECTION_NON_COLUMNS` strips them before the RPC sees them. Dropping them here moves them outside this const's authority — permitted somewhere no loop resolves.
 *
 * Declared `as const satisfies ReadonlyArray<LinkSentinelRule>` so every collection and link key stays a narrow literal: a typo becomes a compile error here rather than a `bulk_import` error at seed time.
 */

import type { BULK_IMPORT_LINK_KEYS, CollectionKey } from './permittedKeys';

/**
 * The payload shapes a sentinel key may carry. Both are already accepted in-tree, so this union is a description rather than a new contract.
 *
 * - The `_`-prefixed form carries an object of external-id string arrays.
 * - The bare form carries an array of reference objects.
 */
export type SentinelPayload =
  { externalId?: Array<string>; external_id?: Array<string> } | Array<{ external_id?: string; externalId?: string }>;

/**
 * The collections a join rule may declare — the collections whose `bulk_import` items carry a join link key.
 *
 * ⚠ This list is not decoration: `bulk_import` reads a join key only on these two collections' items. Widen `LinkSentinelRule.collections` back to `ReadonlyArray<CollectionKey>` — all twelve — and a rule declaring a collection outside this list compiles clean, then sends a link key `bulk_import` refuses or ignores.
 */
export const JOIN_PARENT_COLLECTIONS = ['elections', 'constituency_groups'] as const;

/**
 * The collections a scope rule may declare — the tables whose `bulk_import` items carry the scope keys `elections` and `constituencies`.
 */
export const SCOPE_PARENT_COLLECTIONS = ['question_categories', 'questions'] as const;

/** A collection a join rule may declare. */
export type JoinParentCollection = (typeof JOIN_PARENT_COLLECTIONS)[number];
/** A collection a scope rule may declare. */
export type ScopeParentCollection = (typeof SCOPE_PARENT_COLLECTIONS)[number];

/** The join link keys `bulk_import` reads: `constituency_groups` on an election item, `constituencies` on a constituency-group item. */
export type JoinLinkKey = (typeof BULK_IMPORT_LINK_KEYS)[JoinParentCollection][number];
/** The scope keys `bulk_import` reads on a question-category or question item: `elections` and `constituencies`. */
export type ScopeLinkKey = (typeof BULK_IMPORT_LINK_KEYS)[ScopeParentCollection][number];
/** Every link key `bulk_import` reads. Derived from `BULK_IMPORT_LINK_KEYS`, so the two cannot drift. */
export type ImportLinkKey = JoinLinkKey | ScopeLinkKey;

/** Where a resolved sentinel goes: the key of the declaring row's `bulk_import` item that carries the references. */
export interface LinkTarget {
  readonly linkKey: ImportLinkKey;
}

/** The half of a rule that does not vary with the collection. */
interface LinkSentinelRuleBase {
  /** Every key form the resolver reads, in `??`-precedence order. */
  readonly keys: ReadonlyArray<string>;
}

/**
 * One resolution rule: which collections, which key forms, which link key.
 *
 * ⚠ **A UNION, so `collections` and `target` are checked as a PAIR.** Collapse it back into one interface with `collections: ReadonlyArray<CollectionKey>` and a new rule such as `{ collections: ['organizations'], target: { linkKey: 'constituency_groups' } }` satisfies `as const satisfies ReadonlyArray<LinkSentinelRule>` and compiles clean — `bulkImport` then sends a link key `bulk_import` does not read on that collection.
 *
 * As a union, a mismatched pair matches neither member and fails at the DECLARATION, which is where such errors belong.
 * `tests/template/linkSentinelRules.type-test.ts` holds a `@ts-expect-error` on exactly that shape.
 */
export type LinkSentinelRule =
  | (LinkSentinelRuleBase & {
      /** Collections this rule applies to — canonical resolved snake_case table names. */
      readonly collections: ReadonlyArray<JoinParentCollection>;
      readonly target: { readonly linkKey: JoinLinkKey };
    })
  | (LinkSentinelRuleBase & {
      /** Collections this rule applies to — canonical resolved snake_case table names. */
      readonly collections: ReadonlyArray<ScopeParentCollection>;
      readonly target: { readonly linkKey: ScopeLinkKey };
    });

/**
 * The four rules: elections → constituency groups → `_elections` (categories and questions) → `_constituencies` (categories and questions). Flattened, they are ten `(collection, key)` pairs.
 */
export const LINK_SENTINELS = [
  {
    collections: ['elections'],
    keys: ['_constituencyGroups', '_constituency_groups', 'constituencyGroups', 'constituency_groups'],
    target: { linkKey: 'constituency_groups' }
  },
  {
    collections: ['constituency_groups'],
    keys: ['_constituencies', 'constituencies'],
    target: { linkKey: 'constituencies' }
  },
  {
    collections: ['question_categories', 'questions'],
    keys: ['_elections'],
    target: { linkKey: 'elections' }
  },
  {
    collections: ['question_categories', 'questions'],
    keys: ['_constituencies'],
    target: { linkKey: 'constituencies' }
  }
] as const satisfies ReadonlyArray<LinkSentinelRule>;

/** A matched key together with the external ids its payload normalised to. */
interface KeyHit {
  readonly key: string;
  readonly ids: Array<string>;
}

/**
 * The `??` chain, generalised over a rule's key list.
 *
 * Walks `keys` in array order — which is why key order inside a rule is `??`-precedence order and not cosmetic — and stops at the first key whose payload normalises to a list of external ids. Two normalisers, one output:
 *
 *  - a `_`-prefixed key carries `{ externalId | external_id: string[] }`;
 *  - a bare key carries `Array<{ external_id | externalId }>`, and a reference object carrying neither is SKIPPED rather than defaulted.
 *
 * A key present but not normalising to an array yields nothing and the walk continues, so a `_`-prefixed object without an id array falls through to the bare forms. A malformed payload is therefore skipped, never thrown on.
 *
 * @param row - The declaring row.
 * @param keys - The rule's key forms, in precedence order.
 * @returns The matched key and its ids, or `undefined` when no key matched.
 */
export function firstDeclaredKey(row: Record<string, unknown>, keys: ReadonlyArray<string>): KeyHit | undefined {
  for (const key of keys) {
    const raw = row[key];
    if (raw == null) continue;
    if (key.startsWith('_')) {
      const payload = raw as { externalId?: Array<string>; external_id?: Array<string> };
      const ids = payload.externalId ?? payload.external_id;
      if (!Array.isArray(ids)) continue;
      return { key, ids: [...ids] };
    }
    if (!Array.isArray(raw)) continue;
    const refs = raw as Array<{ external_id?: string; externalId?: string }>;
    const ids: Array<string> = [];
    for (const ref of refs) {
      const id = ref?.external_id ?? ref?.externalId;
      if (!id) continue;
      ids.push(id);
    }
    return { key, ids };
  }
  return undefined;
}

/**
 * The `bulk_import` link keys and references a row is sent with, one per rule covering its collection, in `LINK_SENTINELS` order.
 *
 * This is the one reader of `LINK_SENTINELS` at write time, so the key form a template may write is the key form that is sent. A rule the row names no link for, or an empty list of them, contributes nothing: on a scope rule, sending `[]` would store "every election, later ones too" where the author wrote no scope.
 *
 * @param collection - Canonical snake_case collection of the row.
 * @param row - The row as the template wrote it.
 * @returns Each link key with its references by external id.
 */
export function importLinksFor(
  collection: string,
  row: Record<string, unknown>
): Array<{ key: ImportLinkKey; refs: Array<{ external_id: string }> }> {
  const links: Array<{ key: ImportLinkKey; refs: Array<{ external_id: string }> }> = [];
  for (const rule of LINK_SENTINELS as ReadonlyArray<LinkSentinelRule>) {
    if (!(rule.collections as ReadonlyArray<string>).includes(collection)) continue;
    const hit = firstDeclaredKey(row, rule.keys);
    if (!hit || hit.ids.length === 0) continue;
    links.push({ key: rule.target.linkKey, refs: hit.ids.map((id) => ({ external_id: id })) });
  }
  return links;
}

/**
 * The full key list of the rule that declares `(collection, key)`.
 *
 * This is the derivation `pipeline.ts`'s `attachSentinels` consumes, so the set of keys that **suppresses** the full-fanout default is the set the resolver **reads**, because both read this array.
 *
 * ⚠ This derives the key SET only. Which collections get a fanout default at all is `attachSentinels`' own hand-written policy.
 *
 * Throws on a miss rather than returning an empty list: an empty list would make `hasDeclaredScope` always report "not declared" and silently replace every author's explicit scoping with full fanout.
 *
 * @param collection - Canonical snake_case collection.
 * @param key - Any one key form the rule declares.
 * @returns The rule's complete key list, in `??`-precedence order.
 * @throws Error if no rule declares the pair.
 */
export function sentinelKeysFor(collection: CollectionKey, key: string): ReadonlyArray<string> {
  const rule = (LINK_SENTINELS as ReadonlyArray<LinkSentinelRule>).find(
    (candidate) => (candidate.collections as ReadonlyArray<string>).includes(collection) && candidate.keys.includes(key)
  );
  if (!rule) throw new Error(`sentinelKeysFor: no LINK_SENTINELS rule declares ${collection}/${key}`);
  return rule.keys;
}

---
spike: 043
name: ordered-selection-behaviour
type: standard
validates: "Given one rune class for pool/selected/order, when it backs both the ranking input and Input's select-multiple, then the existing select-multiple and reorder tests stay green"
verdict: VALIDATED
related: [041, 042, 044]
tags: [svelte5, runes, behaviour, refactor, input, select-multiple, preference-order]
---

# Spike 043: Ordered selection behaviour

## What This Validates
One `.svelte.ts` class carries the selection-and-order logic of every multi-item input.

## How to Run
- Class + unit tests: `apps/frontend/src/routes/spike/preference-order/orderedSelection.svelte.ts`, `cd apps/frontend && npx vitest run src/routes/spike` (7 tests).
- The `Input` rebuild: `git apply .planning/spikes/043-ordered-selection-behaviour/input-rebuild.patch`, then `npx vitest run src/lib/components/input src/lib/components/questions`.

## Shape
```ts
const selection = new OrderedSelection<AnyChoice>({
  items: () => options,            // getters: controlled, holds no state of its own
  value: () => value,
  onChange: (ids) => { value = ids; onChange?.(ids); },
  options: () => ({ ordered, removable })
});
selection.selected / selection.pool / selection.complete   // $derived class fields
selection.add(id, index?) / addAll() / remove(id) / move(id, index) / moveBy(id, delta)   // return the new index or -1
```
Getters rather than values: the props are reassigned (`value = ids`), so the class must re-read the binding (CONVENTIONS pattern 1, mechanism 2).

## Investigation Trail
1. Built for 041; both ranking variants and both drag variants (042) run on it unchanged — `add(id, gap)` is the drop-from-pool, `move(id, index)` the drop-within.
2. Rebuilt `Input`'s `select-multiple`: the `$effect` that copied `value` into two `$state` arrays (and carried a comment about the self-invalidating-cycle trap) becomes two `$derived` fields; the three handlers shrink to one line each. −40/+20 lines.
3. First run of the rebuild exposed a semantic gap: unordered `Input` shows the chosen options **in the options' order whatever the order of `value`**; the class first followed `value`. Fixed in the class (`selected` sorts by `items` when unordered) and pinned by a unit test.
4. `remove` keeps `Input`'s behaviour of not clearing the error; `add`/`moveBy` callers clear it themselves — the class stays error-agnostic.

## Results
- Rebuild: **363/363** tests across `components/input`, `components/questions` and the spike, including `Input.reorder`, `Input.selectMultiple`, `Input.selectMultipleKeyboard`, `Input.select`. `svelte-check`: 0 errors.
- **VALIDATED.** The class drops into `Input` as-is; the ranking input adds `removable: false`.
- Not covered: `MultipleTextPart` (multi-text kinds) has rows but no selection pool, so it shares only `move`/`moveBy` — reuse there is optional. `QuestionChoices` (voter multi-choice checkboxes) is a fixed list and needs no pool. No E2E run (contestant `select-multiple` projects) — the build plan's targeted run covers it.
- For the build: move the class to `apps/frontend/src/lib/utils/orderedSelection.svelte.ts` (or `components/input/`), not into `@openvaa/data` — it is UI state.

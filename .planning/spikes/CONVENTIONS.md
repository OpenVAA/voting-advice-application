# Spike Conventions

Patterns and stack choices established across the runes-test spike sessions.
New spikes follow these unless the question requires otherwise.

## Stack

- **Frontend**: SvelteKit 2 + Svelte 5 (runes mode). All spike code is
  ESM TypeScript with no transpilation step beyond what SvelteKit/Vite
  does already.
- **Demo route**: `/runes-test/*` — co-located spike code (contexts +
  components) lives next to the demo `+page.svelte` files. Deletion of
  the route tree deletes all spike code.
- **Backend**: real Supabase against the seeded `default` template
  (327 candidates, 1 election, 5 constituencies, 24 questions). No
  fixtures — spikes exercise the production data path.

## Banned Idioms (in all rune-native spike code)

The whole point of these spikes is to eliminate the bridge layer between
runes and legacy stores. The following are NEVER permitted in spike files:

- `import { * } from 'svelte/store'` — no `writable`, `readable`, `derived`,
  `get`, `toStore`, `fromStore`, `Readable`, `Writable`, `Unsubscriber`.
- Template `$store.X` auto-subscribe.
- `get(store)` imperative reads.
- `store.subscribe(cb)` consumer-side subscriptions.

Type-only imports of `Readable`/`Writable` are also avoided — there's no
reason to leak the legacy interface shape into rune code.

## Patterns

### 1. Reactive context exposure via getter

```ts
export function initFooRune(): FooRune {
  let value = $state<FooShape>(initial);
  return setContext(KEY, {
    get current() { return value; }  // tracking dependency at call site
  });
}
```

Template consumers read `ctx.current.X` (no `$ctx`). `.ts` consumers
optionally alias via `const x = $derived(ctx.current.X)` for ergonomics.
The destructure trap (CLAUDE.md "Context Destructuring Rule") still
applies — never destructure reactive accessors.

**Why a getter at all (Spike 018b):** reactivity is *re-executing a read
inside a tracking scope* — never a property of the value. Every `$state`
read is a dead snapshot at the instant it runs; liveness comes from the
reading code (template / `$derived` / `$effect`) being re-run. A read
survives a producer/consumer boundary by one of two means:

1. **Pass the stable `$state` proxy**, read its properties lazily in the
   consumer's tracking scope — works ONLY for **mutate-in-place** state
   (the per-property proxy signal is what gets tracked).
2. **Pass a thunk/getter** (`get current()`, `() => T`, `{ get value() }`)
   that re-reads the source *binding* — REQUIRED when the source is a
   **reassigned variable** (`x = pureMerge(...)`) or a `$derived` primitive
   (a primitive carries no per-property signal to defer-read off).

The getter idiom is mechanism 2. `.current` / `() => T` / `{ get value() }`
are interchangeable spellings of it; they differ only in which one collides
with the Phase-103 `.current`-fold regex (Spike 018).

### 2. Split read/write handles for mutation-stable singletons

When a singleton's identity is stable but its internal state mutates
(e.g. DataRoot.provide* methods), expose TWO handles:

```ts
{
  get current() { void version; return root; },  // reactive (via version $state)
  get instance() { return root; }                // non-reactive
}
```

Consumers use `current`. Producers (effects that mutate) use `instance`
to avoid establishing a read dependency on the version counter. Pattern
established in Spike 002.

**Refinement (Spike 017): collapse `{ current, instance }` to a read/write
split.** The `instance` handle exists ONLY to give producers a non-reactive
read. If the mutation is exposed as a `setX(updater)` method that internalizes
the `untrack`, the public `instance` handle becomes dead:

```ts
return {
  get dataRoot() { void version; return root; },         // READ  — reactive, bare
  setDataRoot(updater) { untrack(() => updater(root)); }  // WRITE — non-reactive path, encapsulated
};
```

Producers call `ctx.setDataRoot(dr => dr.update(() => dr.provide*(...)))` — no
`.instance`, and the hand-written `untrack` at the call site
(`+layout.svelte:115-132`, currently belt-AND-braces with `.instance`)
disappears. Verified in Spike 017: reactivity survives the bare getter, the
producer effect runs once (no loop), and the reactive-read contrast still throws
`effect_update_depth_exceeded` — proving the setter's internal `untrack` is what
removes the hazard. **Caveat:** this wins on the WRITE side only. Dropping
`.current` for a bare read getter re-exposes the destructure trap (see
Anti-Patterns → "Bare getter is the trap-prone shape", Spike 019).

### 3. `untrack()` around write-after-read in $effect-scoped helpers

When a rune-wrapped collection is mutated by an `$effect`-scoped helper
(e.g. `slots = [...slots, newItem]`), the spread reads the same `$state`
the assignment writes. This creates an immediate `effect_update_depth_exceeded`
loop AND breaks the global effect scheduler, silently blocking subsequent
components' $effects.

**Fix:** wrap the read-side in `untrack()`:

```ts
function push(value) {
  untrack(() => { slots = [...slots, value]; });
}
```

Applies to: any helper used inside an `$effect` body that needs to
read-then-write the same `$state`. Established in Spike 002 (dataRoot
producer), re-encountered and confirmed in Spike 006 (overlay registry).

### 4. Rune-native localStorage persistence

`runeLocalStorage<T>(key, default) → { current, set, update }` from
Spike 003 is the canonical replacement for `localStorageWritable` +
`fromStore` bridges. Version-wrapper payload format matches production
(`{ version: number, data: T }`).

### 5. Token-keyed registry > index-based stack

For multi-component overlays (layout settings, popups, modal stacks),
prefer a registry keyed by a unique token (returned from `push()`) over
an index-based stack. Indexes drift when mounts/unmounts interleave;
tokens don't. Established in Spike 006.

### 6. Declarative `use*()` consumer API for scoped overlays

When the lifetime of an effect should match a component's lifetime,
expose a one-liner helper that internalizes `$effect`:

```ts
function use(overlay) {
  $effect(() => push(overlay));  // push returns the revert function
}
```

Callers do not import `onDestroy`, do not manage tokens, do not snapshot
indexes. Established in Spike 006.

### 7. Synchronous-init for SSR-aware contexts

When a context's value depends on `page.data` (or any other load-driven
input that's available during SSR), read it SYNCHRONOUSLY at `$state` init
— do not rely on `$effect` for the initial merge, because `$effect` does
not run on the server.

```ts
// WRONG — $effect doesn't run during SSR; HTML renders default value only
let value = $state(mergeAppSettings(staticSettings, dynamicSettings));
$effect(() => {
  if (page.data?.appSettingsData) value = mergeAppSettings(value, page.data.appSettingsData);
});

// CORRECT — synchronous init reads page.data on both server and client
const initialDb = page.data?.appSettingsData;
let initial = pureMerge(staticSettings, dynamicSettings);
if (initialDb && !(initialDb instanceof Error)) {
  initial = pureMerge(initial, initialDb);
}
let value = $state(initial);
// $effect now ONLY handles the page.data-changed-after-nav case
$effect(() => { /* re-merge only if page.data changes */ });
```

Established in Spike 008. The production `appContext.svelte.ts:74-100` has
the bug (and Spike 001's first draft inherited it).

### 8. Pure merge for shared module singletons

When merging settings or other objects sourced from module singletons
(e.g. `staticSettings`, `dynamicSettings`), prefer pure spread-based
merging over `Object.assign(target, ...)`. Mutating shared module objects
leaks across context initializations.

```ts
// WRONG — mutates target (production mergeAppSettings does this)
function mergeAppSettings(target, additional): AppSettings {
  return Object.assign(target, nonNull);
}

// CORRECT — pure
function pureMerge(target, additional) {
  const nonNull = Object.fromEntries(Object.entries(additional).filter(([, v]) => v != null));
  return { ...target, ...nonNull };
}
```

Established in Spike 008 (discovered while writing the SSR test — two
variants polluted each other's `$state` through the shared `staticSettings`
reference until the spike switched to a local pure merge).

### 9. `$derived.by` over per-field reads for reference-stable `$state` proxies

When a `$state` proxy's **object reference is stable** but its **internal
fields mutate** (the canonical example: SvelteKit's `$app/state.page`),
read the proxy field-by-field inside a `$derived.by` callback. Never read
the proxy as a single value inside a tracking scope.

```ts
// WRONG — tags the dependency at the proxy-object level; ref-stability
// short-circuits propagation.
const builder = $derived.by(() => {
  const p = page;
  return (opts) => buildRoute(opts, p);
});

// CORRECT — per-field reads; one fine-grained dependency per field.
const builder = $derived.by(() => {
  const { params, route, url } = page;
  return (opts) => buildRoute(opts, { params, route, url });
});
```

The trap was originally surfaced via `derived(toStore(() => page), …)` in
production's `getRoute.svelte.ts:18-30`: `toStore` wraps the getter in an
internal `render_effect` whose `set(value)` short-circuits on
`Object.is(prev, next)`, and the page-proxy reference never changes. The
same logical hazard applies — at a different mechanism — to any
`$derived` that captures `page` as a single value: subsequent reads
through the captured handle may or may not establish per-field deps
depending on usage context, and the safe default is to read fields
explicitly inside the tracking scope.

Production migration target: `apps/frontend/src/lib/contexts/app/getRoute.svelte.ts`.
Established in Spike 012 — multi-step nav verified clean, defensive
`afterNavigate` republish proven structurally redundant (matched the
no-defensive variant on every observed step).

## Anti-Patterns

### Destructure trap (CLAUDE.md → Context Destructuring Rule)

```ts
// WRONG — captures init-time value, never updates
const { selectedElections, opinionQuestions } = getVoterContext();

// CORRECT — read at call site each time
const ctx = getVoterContext();
const elections = $derived(ctx.selectedElections);
const questions = $derived(ctx.opinionQuestions);
```

Established by Phase 61 production fix; reproduced & verified in Spike 007.
Spike 009's codemod has a destructure-trap audit pass that flags every
matching callsite.

### Spread-of-context (sibling of destructure trap)

```ts
// WRONG — spread invokes each getter ONCE at spread time, captures VALUES
const adminContext = { ...appContext, ...authContext, jobs };

// CORRECT — re-declare the getters in the composing context
const adminContext = {
  // explicit forwarding preserves the getter chain
  get isAuthenticated() { return authContext.isAuthenticated; },
  get t() { return authContext.t; },
  ...
};
// OR — keep auth as a separate handle the caller pulls explicitly
return { auth: authContext, jobs };
```

Discovered in Spike 009 — `apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts:97`
uses spread, which de-reactivates the auth context's `$derived` accessors.
This is a sibling-trap that the codemod's destructure audit picks up
indirectly (via the visible consumer-side `const { isAuthenticated } = getAdminContext()`).

### Bare getter is the trap-PRONE shape; `{ current }` was a firewall (Spike 019)

The destructure trap is a property of **getter-based reads + JS destructuring**,
orthogonal to any read/write split. Flattening `{ current }` to a bare getter is
the move that re-exposes it:

```ts
// FIREWALL — destructures the stable handle OBJECT; foo.current stays reactive
const { foo } = ctx; //  foo = { get current() }
$effect(() => use(foo.current)); //  reactive through the destructure

// TRAP — destructures a bare getter; binds a frozen value
const { foo } = ctx; //  foo = ctx.foo invoked ONCE
$effect(() => use(foo)); //  stale forever
```

Consequence for the `.current`-fold codemod (Phase 103): PASS 1 (fold `.current`)
MUST be paired with PASS 3 (`const { foo } = ctx` → `const foo = $derived(ctx.foo)`)
and PASS 4 (audit). A read/write split cannot shortcut this — it makes PASS 3 more
essential, not less. A `setFoo(updater)` write side does nothing for the trap
(Spike 019 proves the write fires while the destructured read stays stale).

### Intermediate `$derived` alias over a stable-ref accessor → downstream-skip (Spike 024)

Distinct from the destructure trap (which captures an init-time value): this trap
fires on an alias that DOES recompute but yields a referentially-identical value,
so Svelte 5 skips downstream notification.

```ts
// TRAP — alias over the identity-stable, #version-backed dataRoot
const dataRoot = $derived(ctx.dataRoot);                  // recomputes, SAME object ref
const elections = $derived.by(() => dataRoot.elections);  // downstream SKIPPED on version bump
// → stale on cold direct-URL entry (data provided after mount); masked when data
//   is already present before first compute (intro→Continue path).

// SAFE — read the accessor DIRECTLY inside the consuming thunk; re-tracks #version
const elections = $derived.by(() => ctx.dataRoot.elections);
```

**Bounded scope (Spike 024, 4/4 tests):** the hazard applies ONLY when the accessor
is an **identity-stable, mutated-in-place** source (the `#version`-bridge shape —
`dataRoot` is the prime instance; `answers`/sub-store version-bridge handles share
it). Accessors whose value's reference is **replaced** (`appSettings`, scalar
`locale`, array `selectedElections`/`opinionQuestions`/`matches`) propagate through
the alias normally — for those, `const X = $derived(ctx.X)` stays correct. This is
CONVENTIONS §9 (page-proxy) recurring at the alias layer; a `$derived(ctx.dataRoot)`-
targeted fix is sufficient — do NOT codemod all `$derived(ctx.X)` sites.

## Class-as-Context (Spikes 020-023)

The documented Svelte 5 idiom — *"use classes with `$state` fields to share reactivity
between components, instead of using stores"* — applies to OpenVAA's context factories.
Spikes 020-023 mapped the audit groups (see `CONTEXT-MEMBER-AUDIT.md`) onto a class
shape. Rules for the migration:

### 17. Reassigned object/array fields need NO `{ current }` handle
A `$state` **field** reassigned wholesale (`this.settings = {...}`) stays reactive when
read as `instance.settings` — the prototype getter/setter tracks. This is the core win
over the factory shape, where a reassigned **`let`** went stale and forced a getter
handle. Groups A (objects/arrays), B (primitives), D (`$derived` fields), G (delegation
getters) all collapse to plain fields/getters. (Spike 020.)

### 18. Methods that cross the context boundary MUST be arrow-function fields
A regular class method loses `this` when detached (`const { logout } = ctx`,
`onclick={ctx.logout}`) and throws. Per Svelte docs ($state#Classes), use arrow-function
fields for anything destructured/passed:

```ts
class VoterContext {
  reset = () => { this.answers = {}; };   //  survives detach
  // reset() { this.answers = {}; }        //  `this` lost on detach
}
```

This is a NET NEW discipline the class shape introduces (factories closed over methods,
so detach was a non-issue). Context methods are routinely destructured → apply
universally. (Spike 020.)

### 19. The destructure trap survives unchanged
`const { x } = ctx` snapshots a class `$state`/`$derived`/`get` field exactly as it
snapshots today's bare getter. The CLAUDE.md Context Destructuring Rule + Phase-103
PASS 3/PASS 4 remain mandatory. Classes neither fix nor worsen it. (Spike 020 confirms
019 holds.)

### 20. Initialization/merge goes in field initializers or `$derived` — NEVER `$effect`
`$effect` does not run during SSR (CONVENTIONS §7), and a class calling `$effect` in its
constructor throws `effect_orphan` when constructed outside an effect context (module
scope / `initXxxContext()` factory). So:
- Initial values depending on `page.data`/`load()` → synchronous field initializer.
- Reactive projections → `$derived` field.
- `$effect` is reserved for post-construction reactions, and only when the class is
  instantiated inside a component (`setContext(KEY, new Ctx())` in `<script>` is fine;
  a bare module/factory singleton is not).
(Spikes 021, 023.)

### 21. localStorage/persistence stays imperative (arrow `set`/`update`), not `$effect`
Persisted fields persist inside arrow `set`/`update` methods (Spike 021), preserving
both SSR-safety and factory-constructability. Mirrors the production `persistedState`
imperative-persist decision.

### 22. Version-bridge classes keep the bridge — and the `untrack` guards a SILENT loop
Foreign mutable singletons (DataRoot, FilterGroup) become a class with private `#root` +
private `#version` `$state` + reactive `get` + arrow `setX(updater)` that internalizes
`untrack` (Spike 017 split, class-shaped — Spike 022). This group does NOT simplify away.
**Caveat:** with a class private `#version`, a producer that reads the reactive getter
then mutates self-perpetuates *without* tripping Svelte's `effect_update_depth_exceeded`
guard (017 threw loudly; the class spins silently). The `setX`/`untrack` encapsulation is
therefore even more load-bearing — there is no loud failure to catch a misuse.

### Suggested migration order (low → high blast radius)
1. Formalize already-class-shaped factories (Group F): `PopupStore`, `VideoController`,
   `SettingsOverlay`, persistence helper.
2. Leaf contexts: `darkMode`, `component`, `auth`, `data`, `filter`.
3. Orchestrators last: `app`, `voter`, `candidate`.
Re-confirm SSR (Spike 008) and HMR (Spike 011) at each tier under the class shape.

## HMR Considerations (Spike 011)

- `$state` in `.svelte` files resets on HMR — this is correct behavior.
- `runeLocalStorage` survives HMR cycles via storage-rehydration on remount.
- Class-instance singletons (DataRoot) held by parent layout context
  survive — child HMR doesn't trigger parent remount.
- **The destructure trap is silently masked during HMR** — the trap
  consumer re-captures at remount with current values. Do not assume
  HMR-driven manual testing has validated destructure-trap absence; run
  the Spike 009 codemod audit pass instead.

## Tools & Libraries

- `untrack` from `svelte` — used for breaking read-write cycles in
  $effect-scoped helpers. Pattern repeats across spikes 002 and 006.
- `@openvaa/app-shared`'s `mergeSettings` — deep-merge utility used by
  layout overlay registry. Associative, which is what makes the registry
  approach equivalent to the strict-LIFO stack approach.
- `@openvaa/data`'s `Updatable.subscribe()` — domain abstraction for
  DataRoot mutation notifications, kept intact and bridged to runes via
  a version counter in Spike 002.

## File Layout

- Spike artifacts (READMEs, investigation trails): `.planning/spikes/NNN-*/`
- Runnable spike code: `apps/frontend/src/routes/runes-test/` (deletable)
- Sub-routes for isolated context scopes: `runes-test/<spike-area>/+layout.svelte`
  (e.g. `runes-test/layout-overlay/` has its own layout context)
- Mount/destroy forensics helper: `runes-test/nav-forensics/mountLedger.svelte.ts`
  + `LedgerPanel.svelte` — reusable across navigation/layout spikes
  (013-016 share it)

### Medium shift for reactive-graph FACT spikes (017+)

The `/runes-test` route was deleted once the runes migration shipped, so the
"build a demo route" convention no longer has a home. For spikes whose question
is a reactive-graph **fact** ("does propagation survive this seam? does this loop?
does destructure snapshot?") rather than a **feeling**, the better medium —
established by Phase 103's own `appContext.poc.svelte.test.ts` — is a headless
`*.svelte.test.ts` using `$effect.root(() => …)` + `flushSync()` (+ `vi.mock` for
`$app/*` deps as needed). Runnable via `yarn vitest run <file>`, deterministic,
and discovered by vitest's default glob (the svelte plugin compiles `.svelte.test.ts`
runes). Spikes 017-019 live as a deletable unit at
`apps/frontend/src/lib/contexts/_spikes-017-019/*.spike.svelte.test.ts`. Per the
spike-workflow's own rule, stdout/test verification is the correct fallback for
binary yes/no questions; these three are exactly that.

## Navigation & Layout Patterns (Spikes 013-016)

### 10. SvelteKit `+page.svelte` reuses across param-only URL changes

When a navigation matches the SAME route file but with different URL
params (e.g. `/questions/q1 → /questions/q2`), SvelteKit does NOT
remount the component. The same `+page.svelte` instance persists; only
reactive values derived from `page.params.X` update.

**Implication for layouts:**
- `let counter = $state(0)` inside `[id]/+page.svelte` survives a
  `/foo/a → /foo/b` navigation
- `onDestroy` does NOT fire on param change (only on leaving the route)
- Focus management must be EXPLICIT — no remount-driven focus reset

Established in Spike 014a iteration 2. Confirmed via DOM `data-mount-id`
identity stability across navigation.

### 11. Unified-layout-with-empty-leaf pattern (014b shape)

When the rendered content varies by URL but the structural shell does
not, prefer the production results pattern at
`apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte`:

- `+layout.svelte` owns ALL rendering (chrome AND content)
- `+page.svelte` is an empty stub (required by SvelteKit's leaf
  contract)
- Active content is `$derived(page.params.X)` per per-field reads
  (Pattern §9)
- `{#key page.params.X}` is a runtime opt-in for force-remount when
  state-reset semantics are required (Spike 014b KEY mode)

Established in Spike 014b. Recommended for the questions branch
migration based on head-to-head with 014a.

### 12. `{#key question.type}` for mixed-variant remount

When a single component slot can render multiple component variants
based on a property (e.g. Likert vs open-text vs slider opinion
inputs), key on the VARIANT property rather than the unique ID:

```svelte
{#key question.type}
  <DynamicQuestionInput {question} />
{/key}
```

- Within a run of same-variant questions (Likert → Likert), the input
  stays mounted; local `$state` persists
- When switching variants (Likert → open-text), the input remounts
  cleanly, dirty subscriptions teardown
- Avoids the all-or-nothing trade-off of `{#key question.id}` (full
  remount every Q) vs no-key (state can leak across variants)

Established in Spike 014b iteration 4 (head-to-head analysis).

### 13. `onNavigate` → `document.startViewTransition` coupling

```ts
import { onNavigate } from '$app/navigation';

onNavigate((navigation) => {
  if (!shouldAnimate(navigation.to?.url)) return;
  return new Promise((resolve) => {
    document.startViewTransition(async () => {
      resolve();
      await navigation.complete;
    });
  });
});
```

Key invariants:
- Read `navigation.to?.url`, NOT `page.url` — the latter still
  reflects the source URL during onNavigate
- Return a Promise from onNavigate to make SvelteKit wait for the
  transition before completing nav
- Inside startViewTransition, resolve the outer Promise to release
  SvelteKit's swap, then await `navigation.complete` so the View
  Transitions API sees the new DOM before snapshot-after

Established in Spike 015.

### 14. View Transitions reduced-motion (belt + braces)

```ts
function shouldAnimate(url: URL | undefined): boolean {
  if (typeof document === 'undefined') return false;
  if (!document.startViewTransition) return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}
```

```css
@media (prefers-reduced-motion: reduce) {
  :global(::view-transition-group(*)),
  :global(::view-transition-old(*)),
  :global(::view-transition-new(*)) {
    animation: none !important;
  }
}
```

**Svelte CSS parser caveat:** `:global(@media …)` is REJECTED. The
`@media` rule must wrap `:global(…)` selectors, not the other way around.
Established in Spike 015 iteration 2.

### 15. Focus-on-nav via `afterNavigate` + `requestAnimationFrame`

```ts
afterNavigate(() => {
  if (typeof document === 'undefined') return;
  requestAnimationFrame(() => {
    const target =
      document.querySelector<HTMLElement>('[data-focus-on-nav]') ??
      document.querySelector<HTMLElement>('h1');
    target?.focus({ preventScroll: true });
  });
});
```

Key invariants:
- `preventScroll: true` is MANDATORY — without it, focus() triggers
  scroll-into-view that fights `goto({ noScroll: true })`
- The `requestAnimationFrame` defer ensures the new DOM has settled
  before focus is set
- The focused element should have `tabindex="-1"` so it's focusable but
  not in the tab order
- Fires on initial cold-load (`type=enter`) too — no special casing
  needed

The captured timing for a Q→Q nav under View Transitions: focus lands
at ~+23ms from click, ~250ms before the animation completes — feels
deliberate. Established in Spike 016.

### 16. aria-live route announcer beats svelte:head title for SR announcements

```svelte
<div aria-live="polite" aria-atomic="true" class="sr-only">
  {page.params.questionId ? `Question ${page.params.questionId}` : 'Questions list'}
</div>
```

Screen reader support for `<title>` change announcements on SPA route
changes is inconsistent (VoiceOver announces; NVDA + JAWS often
don't). A dedicated aria-live region whose text derives reactively
from `page.params.X` is the universal fix.

Established in Spike 016.

---

# Database / RLS Performance Spikes (grant-model-read-cost, spikes 025–028)

These held across all four spikes and apply to any future spike that measures policy cost.

## Stack

- **psql + bash drivers** for SQL-level measurement; **node `.mjs`** for HTTP-level (real PostgREST) and
  for `@supabase/ssr` behaviour, resolving packages from `apps/frontend` via `createRequire`.
- Local Supabase only. Keys come from `yarn workspace @openvaa/supabase exec supabase status -o env`.
  Never read the root `.env`.

## Patterns

1. **Fixture inside one transaction, rolled back.** `BEGIN; <fixture>; <measure>; ROLLBACK;`, so nothing
   persists. When PostgREST must see the data (HTTP benches), commit it deliberately (`load.sh`) and
   `yarn db:reset` at the end.
2. **Fingerprint inside the timing transaction.** Print the md5 of the policy quals and relevant function
   bodies next to every timing (D-36 § 9). Verify the shipped fingerprints after the final reset.
3. **Measure PostgREST's own query shape**: `SELECT coalesce(json_agg(_t), '[]') FROM (<query>) _t`.
   **Never** a bare `count(*)` wrapper: it flips `get_nominations` to a nested-loop plan (> 80 s).
4. **SQL and HTTP both.** SQL gives the uncapped database cost; HTTP gives what is deployed (`max_rows`,
   role `statement_timeout`, JSON-parameter plans). They disagree in instructive ways.
5. **Readers as minted JWTs** (HS256 with the local `JWT_SECRET`) whose `grants` claim has exactly the
   access-token hook's shape. **Sanity-check that tokens are honoured**: a grant holder must see a row
   anon cannot.
6. **Every time carries its row count**, and every fix carries a correctness column: `EXCEPT ALL` both
   directions + a truth-probe grid with negative cases (closed project, unconfirmed, other-project,
   terms-of-use, child-nominee chains). An all-visible fixture cannot prove correctness.
7. **Perturb to prove a check has teeth.** A green estate proves nothing until the guard's known
   perturbations are replayed on top of the change and go red.

## Gotchas

- **Locale:** this host prints decimals with a comma (`12,481 ms` = 12.5 ms). Export `LC_NUMERIC=C` in
  drivers, and read psql `\timing` output with care.
- **Host load:** other projects share this machine. Record `vm.loadavg` at start and end; gate
  whole-project cells on 1-min load < 8; discard, do not average, contaminated runs.
- `auto_explain` is **not** loadable on the local stack; reproduce a function's plan with
  `PREPARE` + `plan_cache_mode = force_generic_plan` instead.
- `nominations.entity_type` is a **generated column**: never insert it.
- `session_replication_role = replica` skips validation triggers for bulk fixture loads (constraints still apply).

## Live-testable UI spikes (results-redraw, 031–034)

- **Separate worktree + branch + port** when another session owns the source branch: `git worktree add -b spike/<x>
  ../voting-advice-application-spike <base>`, host Vite on its own port (`npx vite dev --port 5180 --strictPort`),
  same local Supabase (read-only use — never `db:reset` a shared DB). `.env` copies must be done by the user (secret
  guard hook).
- **Redraw-lab pattern:** one `lib/spike/<name>Lab.svelte.ts` class singleton holding the toggles (`$state`, persisted
  to localStorage, read eagerly in the constructor so loads can consult it) + an event ledger exposed on `window`,
  and a fixed-position panel mounted in the root layout. Production files only get `// SPIKE` marked call sites that
  consult the lab. Once a fix is proven, make the FIX the default and keep the toggle only to restore the old
  behaviour for comparison.
- **`log()` must `untrack` its own read of the event array** — it is called from inside `$effect`s (mount ledger), and a
  tracked read-then-write loops.
- **Headless forensics:** Playwright against the spike port with per-config `addInitScript` localStorage, the lab
  panel hidden via an init-script stylesheet (it intercepts clicks), a `slowmo` class that stretches VT animations to
  2 s, and screenshots at +150 ms / +1000 ms to see what is painted mid-transition. Capture `pageerror` — an exception
  mid-flush looks like "state didn't update", not like an error.
- **Beware Playwright auto-scroll**: clicking an off-screen element scrolls first; don't read that as an app scroll.
- **macOS is case-insensitive:** `Foo.svelte` and `foo.svelte.ts` in one folder collide in svelte-check/TS.

## Input-behaviour spikes (041–044)

- **Demo route** `/spike/<name>` (needs `openvaa-stack-up` + `yarn dev`); spike code co-located; deleted with the spike.
- **Probes** are Playwright `.mjs` files in the spike directory, run from the repo root (so `playwright` resolves), writing `probe-output.json`. Wait for `networkidle` + 1.5 s before the first key press: dev-mode hydration is slow and an early press is silently lost.
- **Touch**: drive with CDP `Input.dispatchTouchEvent` in ~10 px steps; `Input.synthesizeScrollGesture` with `touch` scrolls nothing headless and is not a valid control.
- **Event log**: a `$state` array exported as JSON and mirrored on `window.__spikeLog` for probes.
- **Lists the user reorders are rendered by position, not keyed** (041): a keyed reorder can move the focused node, which blurs it.
- **Controlled behaviour classes** take getters (`items`, `value`, `options`) and an `onChange`, and expose `$derived` class fields (043).

## Test beds of the app's own components (048, 052 to 056)

- **One Vite page beside the README** on the app's real components, with contexts and `$app/*` stubbed by aliases. `run.sh` serves it, `build.sh` makes one HTML file, `checks.cjs` drives that file. Copy the newest bed.
- **`src/knobs.ts` lists every option**, the first value being the default, kept in `localStorage`, so that a check sets them with `addInitScript`.
- **Swapping one component for all its users**: a `resolveId` plugin sends the component's file to a switch that reads a Svelte context, so that today's and the new one stand side by side (053).
- **Trying a change on the real page without editing it**: `page.route` on the served module in the test browser (054).
- **Whether something moves is measured on frames** (`getAnimations()`, positions), not on the final order: a list that jumps ends in the right order too (054).

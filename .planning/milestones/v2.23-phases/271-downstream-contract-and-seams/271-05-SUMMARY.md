---
phase: 271-downstream-contract-and-seams
plan: 05
subsystem: i18n, admin-extension
tags: [downstream, messages, ext-namespace, paraglide, admin-nav]
requires:
  - extensionContract.js MESSAGE_NAMESPACE_PREFIX (271-02)
  - the admin-extension scanner and plugin (271-02, 271-03)
  - AdminNav's downstream entries (271-04)
provides:
  - ext.<namespace> message namespaces in instance/messages/<locale>.json, classified by flattened key
  - one generated catalogue file per namespace and compiled locale, filled from the default locale
  - extensionMessageKeys() and readInstanceMessages() in scripts/i18n/instanceMessages.ts
  - $extension's t (src/lib/extension/translate.ts)
  - the nav-label presence check (nav.json label must be an overlay ext. key)
  - upstreamNamespaces.test.ts (no upstream ext. namespace)
affects: [271-08, 271-09, 271-10, 271-11]
tech-stack:
  added: []
  patterns:
    - "listMessageNodes keeps every spelling of a key, so a key given twice is detected (flattenMessageNodes collapses it)"
key-files:
  created:
    - apps/frontend/src/lib/extension/translate.ts
    - apps/frontend/src/lib/extension/translate.test.ts
    - apps/frontend/scripts/i18n/upstreamNamespaces.test.ts
  modified:
    - apps/frontend/scripts/i18n/instanceMessages.ts (+test)
    - apps/frontend/scripts/i18n/messageCatalog.ts
    - apps/frontend/scripts/extension/adminExtension.ts (+test)
    - apps/frontend/vite.adminExtension.ts (+test)
    - apps/frontend/vite.config.ts
    - apps/frontend/paraglide.options.ts
    - apps/frontend/src/lib/extension/index.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte (+test)
decisions:
  - "readInstanceMessages returns { overrides, extensions }; validateInstanceMessages keeps its signature and returns the overrides, so existing callers and tests are unchanged"
  - "The default locale a namespace must be in is the static default (defaultLocaleCode(staticSettings.supportedLocales)), passed to both instanceInlangProject and the plugin; the frontend project's baseLocale when omitted"
  - "Generated namespace files nest every key fully below the namespace and sort keys, so nested, namespace-dotted and fully dotted spellings write byte-equal files"
  - "Leaf/prefix and double-spelling refusals apply to ext. keys only; overrides keep today's rules"
  - "An ext. key that is a key of the frontend catalogue is refused (shadowing), on top of the upstream reservation test"
  - "Placeholder sets are compared across locales for ext. messages; HTML tags are not (the downstream's own text, T-271-10 accepted)"
  - "AdminNav imports $extension's t as translateExtension for downstream labels; upstream items keep the context's t"
metrics:
  completed: 2026-12-18
  tasks: 2
---

# Phase 271 Plan 05: Downstream message namespaces Summary

A downstream now ships its own messages under the reserved `ext.` prefix in the existing `instance/messages/<locale>.json` files. Each message is classified by its **flattened** key, so `{"ext": {"fixture": {"title": …}}}`, `{"ext.fixture": {"title": …}}` and `{"ext.fixture.title": …}` are the same message and generate byte-equal files. A namespace must be in the default locale's file. Every other file that holds it must have the same keys with the same placeholders. A compiled locale without the namespace gets the default locale's texts. The generated inlang project lists `./messages/{locale}/ext.<name>.json` for each namespace. An override-only overlay produces exactly the project it produced before.

`$extension` exports `t(key: TranslationKey | ExtensionMessageKey, params?)`, which calls `#lib/i18n`'s `t` (overrides, then the compiled message, else the key). A `nav.json` label must be a key of the overlay's `ext.` messages, or the plugin refuses the configuration, naming `nav.json` and the label. `AdminNav` translates downstream labels with `$extension`'s `t`, and the 271-04 cast is gone.

**Pending operator review.** Every choice listed under `decisions` can be reversed.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | `ext.` namespaces in the overlay and the generated project | `ab6f4df1f` | `instanceMessages.ts` (+test), `messageCatalog.ts`, `upstreamNamespaces.test.ts`, `paraglide.options.ts` (doc) |
| 2 | `$extension`'s `t` and the navigation-label check | `7c44ae222` | `translate.ts` (+test), `extension/index.ts`, `adminExtension.ts` (+test), `vite.adminExtension.ts` (+test), `vite.config.ts`, `AdminNav.svelte` (+test) |

## Red first

- **`instanceMessages.test.ts`:** 18 of 19 new cases were red before the change. Among them: the default-locale-only namespace, the three spellings byte-equal, a locale keeping its own text, the missing/extra key and placeholder refusals, a namespace absent from the default locale, the bare `ext` / `ext.<ns>` leaf refusals (3), the double spelling, leaf/prefix, override plus namespace, `validateInstanceMessages` returning overrides only, `extensionMessageKeys` (2) and the removed-namespace cleanup. The 19th, "a key outside the ext. prefix is an override, refused as unknown as before", passed before and after, as it must. Result: 49/49 in the file, and 73/73 in `scripts/i18n`.
- **`upstreamNamespaces.test.ts`:** green on the tree (3/3). Planted control: a scratch `messages/en/ext.x.json` holding `{"ext.x": …}` made 2 cases red (the file name and the top-level key). The file was removed, and `git status` was clean.
- **`translate.test.ts`:** red on the missing module, then 4/4 (compiled `ext.` message, override first, missing key → key, upstream key equal to `#lib/i18n`'s `t`).
- **`adminExtension.test.ts`:** "a nav label that is not a key of the overlay's ext. messages" was red, then green.
- **`vite.adminExtension.test.ts`:** "refuses a navigation label missing from the overlay's messages, naming nav.json and the label" was red, then green. Two companion cases are green: a label whose message is nested is accepted, and the label is checked against `defaultLocale`.
- **`AdminNav.svelte.test.ts`:** `#lib/extension/translate.ts` is mocked to answer `downstream:<key>`. The two entry-label cases were red (they rendered the raw key through the context's `t`), then green, 9/9.

## A5 settled (Paraglide accepts extra namespace catalogues)

The scratch overlay `apps/frontend/.instance/scratch-a5/instance/messages/` (gitignored) held `en.json` nested (`{"ext":{"fixture":{"title":"Fixture overview","greeting":"Hello {name}"}}}`) and `fi.json` fully dotted.

```
OPENVAA_INSTANCE_DIR=$PWD/.instance/scratch-a5/instance yarn paraglide:compile
node probe.mjs   # imports src/lib/paraglide/messages.js and runtime.js
en "Fixture overview" "Hello A"
fi "Kiinnike-yleiskatsaus" "Hei A"
sv "Fixture overview" "Hello A"      # filled from the default locale
upstream Sivua ei löytynyt, anteeksi!  # error.404 in fi, unchanged
```

The generated settings listed `./messages/{locale}/ext.fixture.json`. Afterwards the scratch overlay was removed, `yarn paraglide:compile` was run without it (0 `ext` message modules in `src/lib/paraglide/messages/`), and the stale gitignored `.instance/{messages,project.inlang}` were deleted. Nothing was committed.

## Gates (on `7c44ae222`'s tree)

- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks, fully green (frontend 16090 passed, 51 skipped). The same run was green before Task 1's commit.
- `yarn workspace @openvaa/frontend build`: green, plain build, no overlay.
- `yarn lint:check` (includes `typecheck`, `typecheck:tests` and every assert): green. `yarn format:check`: green. `yarn workspace @openvaa/frontend typecheck`: 0 errors.
- E2E: none, by the operator's E2E policy of 2026-12-18. Without an overlay the message compile is unchanged, and the scratch fixture test of 271-10 proves the change live. The existing projects that render `AdminNav` (`admin-*`, `admin-a11y-scan`) see no downstream entries without an overlay.

## Deviations from Plan

**1. [Rule 3] `vite.config.ts` (outside `files_modified`).** The plugin needs the frontend directory to read the overlay's messages against `project.inlang`, and it needs the static default locale. `adminExtension` gained a required `frontendDir` and an optional `defaultLocale` option, and `vite.config.ts` passes `defaultLocaleCode(staticSettings.supportedLocales)`.

**2. [Rule 2] `paraglide.options.ts` doc (outside `files_modified`).** One sentence now says that each downstream namespace becomes a catalogue file of its own. The rest of the docblock was accurate and is unchanged.

**3. Test harness of `translate.test.ts`.** Vitest's module mock throws on any name its factory does not return. The Paraglide mock is therefore a `Proxy` that reports every name as present, so a missing key reads as `undefined`, as it does from the generated module.

**4. Shadowing refusal added.** An `ext.` key that is also a key of the frontend catalogue is refused. This cannot happen while the upstream reservation holds, but it keeps the rule local to the validator.

## Known Stubs

None.

## Hand-over

- **271-08 (contract / guard):** `$extension` now also exports `t`. The guard's surface lines must list it with its printed type `(key: TranslationKey | ExtensionMessageKey, params?: Record<string, unknown>) => string` (or however the guard prints a function). The message rule to state is: flattened key; the namespace `ext.<first segment>`; a message below it (`ext.<ns>.<key>`); in the default locale; equal keys and placeholders wherever else present; filled from the default locale; no double spelling or leaf/prefix clash. `upstreamNamespaces.test.ts` already enforces "no upstream `ext.` namespace" as a unit test. The guard may reuse its logic or keep its own check.
- **271-09 (fixture):** each `nav.json` label must exist in the fixture's default-locale (`en`) messages, or the plugin refuses the configuration. Write the fixture's messages in both spellings across locales (nested in one file, dotted in another) to exercise W-07.
- **271-11 (docs):** `instance/README.md` § messages needs the `ext.` rule above. `adminExtension` takes `frontendDir` and `defaultLocale`.

## Self-Check: PASSED

- FOUND: `apps/frontend/src/lib/extension/translate.ts`, `translate.test.ts`, `apps/frontend/scripts/i18n/upstreamNamespaces.test.ts`
- FOUND: commits `ab6f4df1f`, `7c44ae222`

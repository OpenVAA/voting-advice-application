---
phase: 271-downstream-contract-and-seams
plan: 11
subsystem: docs (developers' guide), agent skills
tags: [downstream, docs, skills, seam-01, seam-02, seam-03]
requires:
  - the contract page and guard (271-04..06)
  - the downstream fixture (271-09) and its scratch E2E project (271-10)
provides:
  - "the downstream seams in the Admin App, routing, supported-locales, app-settings and static-settings guides"
  - "a worked example drawn from tests/downstream-fixture/ on the contract page, with the opt-in run command"
  - "the components skill's § Downstream seams in the Admin App"
  - "the proposed CLAUDE.md text (below), for the main session to apply"
affects: [271-12, 274]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/routing/+page.md
    - apps/docs/src/routes/(content)/developers-guide/localization/supported-locales/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md
    - .claude/skills/components/SKILL.md
decisions:
  - "The worked example sits on the contract page before § How the contract changes, so the guarded block stays the page's last section"
  - "The proposed CLAUDE.md text calls $extension and $extension-server Vite aliases (vite.extensionAliases.ts), not SvelteKit aliases as the plan wrote: the code defines them as Vite resolve.alias entries"
  - "The routing page states the central-host landing for any Admin path, not only ext pages, because landingPath keeps every plain sub-path"
metrics:
  completed: 2026-12-20
  tasks: 2
  files: 7
---

# Phase 271 Plan 11: Docs and skills for the downstream seams Summary

The developers' guide now names every downstream seam where a developer already looks (the Admin App, routing, supported locales, app settings, static settings), the contract page has a worked example drawn from `tests/downstream-fixture/` with the opt-in E2E command, the components skill tells an agent editing `AdminNav` or the dispatcher how the registry feeds them, and the CLAUDE.md text is proposed below rather than applied.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Docs pages and the contract's worked example | `a87e184ad` | the six docs pages |
| 2 | The components skill and the CLAUDE.md proposal | `30bcea040` | `.claude/skills/components/SKILL.md` (the proposal is this SUMMARY) |

### Task 1: the docs pages

- **Admin App** (`admin-app/+page.md`): new § Downstream pages: pages under `instance/admin/pages/<page>/` served at `/admin/[<project>/]ext/<page>` behind the protected layout and admin gate, `instance/admin/lib/`, `nav.json`, `ProjectSelection.svelte`, the two public modules, the guard and a link to the contract and its example.
- **Routing** (`frontend/routing/+page.md`): a route-tree row for `admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/` (`ROUTE.AdminAppExtension`); the central-host landing that keeps a plain sub-path and search string and prefers a project that is not archived; the `extPage` matcher, `extRest` as `rest`, and the reserved `ext` segment held by the guard.
- **Supported locales**: the `ext.` namespace rule (a new namespace, not an override; no shadowing; in the default locale's file; same keys and placeholders elsewhere; default-locale texts filled in; upstream uses none).
- **App settings**: `ext` (not in the key table; arbitrary JSON, open inner keys, passed through, read as `appSettings.ext`; public, never a secret, which mitigates T-271-22; the write route linked).
- **Static settings**: `staticSettings.json` always read from the repository's own `instance/`; `OPENVAA_INSTANCE_DIR` moves the other overlay files and a `staticSettings.json` there is refused; the overlay paragraph reworded to "the overlay's `static/`" and "its `messages/<locale>.json`".
- **Contract** (`configuration/downstream-contract/+page.md`): new § A worked example: the fixture's tree, `nav.json`, an abridged `page.server.ts` and `Page.svelte`, the project selection's link rule, the three message spellings, the fixture checks and build, and the opt-in run `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 tests/scripts/e2e-run.sh … --project scratch-downstream-fixture` with what its tests assert (checked against the spec's nine test titles).

### Task 2: the components skill

New § Downstream seams in the Admin App: `AdminNav` draws entries and the `ProjectSelection` slot from `virtual:openvaa/admin-extension-nav`, which are module imports and must never be moved into or destructured from a context; `projectChoices` read via `page.data`; the dispatcher page's null-prototype registry; the server module's registry; the two public modules (re-export only, upstream imports neither); an upstream change to a re-exported kit component or its `*Props` fails the guard, with the `--print` procedure; the vitest stubs and `virtual.d.ts`. A freshness entry is added.

## Gates

- `yarn assert:downstream-contract`: `247 surface line(s) match` (after `yarn build`; the stale package build had broken the guard's typecheck step before it).
- `yarn format:check`: green.
- `yarn workspace @openvaa/docs build`: green; the worked example's Svelte block renders as highlighted code.
- Hygiene grep `\bphase 271\b|\bSEAM-0|\bD-[0-9]{2}\b|\b271-[0-9]{2}\b` over the six pages: no match.
- `bash .claude/scripts/audit-skill-links.sh components`: 0 dangling.
- `git diff --quiet -- CLAUDE.md`: CLAUDE.md unchanged.
- E2E: none, as Revision 2 sets for this plan (docs and skill only; no source, spec or fixture change). Project test-count deltas against the last full run (`270.1-full-4`): 0 in every project.

## Proposed CLAUDE.md text (for the main session, verbatim)

**(a) Under § Frontend (SvelteKit) → Path aliases**, after the bulleted list of the three aliases (`#types`, `#contestant`, `#layouts`), add this paragraph:

```markdown
**Downstream import surface** — two further names, `$extension` (`apps/frontend/src/lib/extension/index.ts`, client-safe) and `$extension-server` (`apps/frontend/src/lib/server/extension/index.ts`, server-only), are Vite aliases defined in `apps/frontend/vite.extensionAliases.ts`. They are the only upstream modules a downstream's overlay files import, and both only re-export; upstream code does not import them, and uses the `#` aliases above. Changing what they export is a contract change: see the [downstream contract](/apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md).
```

**(b) Under § Architecture → Settings Architecture**, as a third bullet after the `DynamicSettings` bullet:

```markdown
- **Downstream additions** - a deployment's own repository adds Admin App pages (`instance/admin/pages/<page>/`, with modules the pages share under `instance/admin/lib/`), navigation entries (`instance/admin/nav.json`), `ext.` message namespaces (`instance/messages/<locale>.json`), the `ext` member of the stored settings (public, never a secret), static assets under `instance/static/ext/` (served at `/ext/`) and the Admin App's project selection (`instance/admin/ProjectSelection.svelte`) by adding files under `instance/` only, never by editing an upstream file. The rules are the downstream contract page, `apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md`, held to the code by `yarn assert:downstream-contract` (in `lint:check`); `tests/downstream-fixture/instance/` uses every seam
```

**(c) Under § Frontend (SvelteKit) → Routing**, as a bullet after "Contestant app: …":

```markdown
- Downstream Admin pages: one dispatcher route, `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/` (`ROUTE.AdminAppExtension`), serves every page of the overlay's `admin/pages/`; the Admin route segment `ext` is reserved for it
```

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Stale package build broke the contract guard**
- **Found during:** Task 1 verification
- **Issue:** `yarn assert:downstream-contract` failed in its typecheck step (`@openvaa/app-shared` had no `isEqualJson`, `ImportSource`, `QuestionImportPatch`): the built packages predated the 2026-12-20 rebase.
- **Fix:** `yarn build` (14/14); the guard then passed. No source change.

**2. [Rule 3 - Blocking] Skill link audit**
- **Found during:** Task 2
- **Issue:** `audit-skill-links.sh components` reported the three virtual module ids, `instance/admin/` and `data.ext` as dangling, plus one pre-existing citation, `src/lib/i18n/routingImports.test.ts`, missing its `apps/frontend/` prefix.
- **Fix:** `skill-link-allow` markers for the five new tokens; the pre-existing path made repository-relative. Audit 0 dangling.
- **Commit:** `30bcea040`

**3. [Accuracy] "SvelteKit aliases" in the plan**
- The plan's proposed CLAUDE.md wording (a) calls `$extension` and `$extension-server` SvelteKit aliases. They are Vite `resolve.alias` entries from `apps/frontend/vite.extensionAliases.ts` (SvelteKit's `alias` option is deprecated, and subpath imports do not resolve outside the frontend workspace). The proposed text says Vite aliases.

## For operator review

- The three CLAUDE.md passages above, applied by the main session.
- The contract's worked example names the scratch project `scratch-downstream-fixture` in its run command; when Phase 274 moves the spec into the canonical suite, it must update that command too.

## Self-Check: PASSED

- All seven modified files exist; commits `a87e184ad` and `30bcea040` are in `git log`.

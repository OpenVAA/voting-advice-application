# v2.21 stack sweep — checklist disposition

Source branch `feat/admin-content-editing`, base `origin/akita-ship-wip` (77965c408). Swept from e244c6869. Slices as in `/mnt/project-files/v2.21-stack/partition.tsv`: s1 db, s2 interchange, s3 kit, s4 questions, s5 import, s6 e2e, s7 docs, s8 planning. The partition claims every changed path, with no path claimed twice (checked by pathspec before the sweep).

Items: G = `.agents/code-review-checklist.md` general list, L = § Shipping a Large Branch, E = § E2E Tests, B = § Supabase Backend, A = § Supabase Adapter, F = § Edge Functions, C = CLAUDE.md invariants, P = the openvaa-pr test-prune step. Status: met / fixed / n/a / not swept. "Not swept" names its reason; nothing a gate never visited is recorded as met.

| Item | Slice | Status | Reason |
| --- | --- | --- | --- |
| G1 Solves the issue it targets | s1 db | met | read against the v2.21 roadmap: drafts (s1), interchange (s2), Admin kit (s3), question management (s4), import/export (s5); the build, typecheck, 14,582 frontend and 1,412 dev-seed unit tests and 4,148 pgTAP assertions are green |
| G1 Solves the issue it targets | s2 interchange | met | read against the v2.21 roadmap: drafts (s1), interchange (s2), Admin kit (s3), question management (s4), import/export (s5); the build, typecheck, 14,582 frontend and 1,412 dev-seed unit tests and 4,148 pgTAP assertions are green |
| G1 Solves the issue it targets | s3 kit | met | read against the v2.21 roadmap: drafts (s1), interchange (s2), Admin kit (s3), question management (s4), import/export (s5); the build, typecheck, 14,582 frontend and 1,412 dev-seed unit tests and 4,148 pgTAP assertions are green |
| G1 Solves the issue it targets | s4 questions | met | read against the v2.21 roadmap: drafts (s1), interchange (s2), Admin kit (s3), question management (s4), import/export (s5); the build, typecheck, 14,582 frontend and 1,412 dev-seed unit tests and 4,148 pgTAP assertions are green |
| G1 Solves the issue it targets | s5 import | met | read against the v2.21 roadmap: drafts (s1), interchange (s2), Admin kit (s3), question management (s4), import/export (s5); the build, typecheck, 14,582 frontend and 1,412 dev-seed unit tests and 4,148 pgTAP assertions are green |
| G1 Solves the issue it targets | s6 e2e | met | E2E specs cover each feature; not run in this sweep (operator ruling: only the final full run counts) |
| G1 Solves the issue it targets | s7 docs | met | docs describe the shipped features |
| G1 Solves the issue it targets | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G2 OWASP top 10 | s1 db | met | RLS decides authority on the admin session (no service role in the frontend writes); SECURITY DEFINER helpers set search_path = ''; no {@html}/innerHTML added; import bounded by MAX_IMPORT_BYTES (5 MiB) and MAX_IMPORT_ROWS (5,000), path keys checked by isSafePathKey; XLSX parsed in the browser only |
| G2 OWASP top 10 | s2 interchange | met | RLS decides authority on the admin session (no service role in the frontend writes); SECURITY DEFINER helpers set search_path = ''; no {@html}/innerHTML added; import bounded by MAX_IMPORT_BYTES (5 MiB) and MAX_IMPORT_ROWS (5,000), path keys checked by isSafePathKey; XLSX parsed in the browser only |
| G2 OWASP top 10 | s3 kit | met | RLS decides authority on the admin session (no service role in the frontend writes); SECURITY DEFINER helpers set search_path = ''; no {@html}/innerHTML added; import bounded by MAX_IMPORT_BYTES (5 MiB) and MAX_IMPORT_ROWS (5,000), path keys checked by isSafePathKey; XLSX parsed in the browser only |
| G2 OWASP top 10 | s4 questions | met | RLS decides authority on the admin session (no service role in the frontend writes); SECURITY DEFINER helpers set search_path = ''; no {@html}/innerHTML added; import bounded by MAX_IMPORT_BYTES (5 MiB) and MAX_IMPORT_ROWS (5,000), path keys checked by isSafePathKey; XLSX parsed in the browser only |
| G2 OWASP top 10 | s5 import | met | RLS decides authority on the admin session (no service role in the frontend writes); SECURITY DEFINER helpers set search_path = ''; no {@html}/innerHTML added; import bounded by MAX_IMPORT_BYTES (5 MiB) and MAX_IMPORT_ROWS (5,000), path keys checked by isSafePathKey; XLSX parsed in the browser only |
| G2 OWASP top 10 | s6 e2e | met | test credentials are generated per run (randomUUID), none fixed |
| G2 OWASP top 10 | s7 docs | n/a | prose |
| G2 OWASP top 10 | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G3 Code style guide | s1 db | met | yarn lint:check and yarn format:check green; reviewed by grep for legacy props/slots: none |
| G3 Code style guide | s2 interchange | met | yarn lint:check and yarn format:check green; reviewed by grep for legacy props/slots: none |
| G3 Code style guide | s3 kit | met | yarn lint:check and yarn format:check green; reviewed by grep for legacy props/slots: none |
| G3 Code style guide | s4 questions | met | yarn lint:check and yarn format:check green; reviewed by grep for legacy props/slots: none |
| G3 Code style guide | s5 import | met | yarn lint:check and yarn format:check green; reviewed by grep for legacy props/slots: none |
| G3 Code style guide | s6 e2e | met | eslint tests (in lint:check) green; every eslint-disable carries a `reason:` line |
| G3 Code style guide | s7 docs | met | prettier green |
| G3 Code style guide | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G4 No `any` | s1 db | met | grep of added lines for `any` types: none; the four @ts-expect-error lines are in tests, each with its reason |
| G4 No `any` | s2 interchange | met | grep of added lines for `any` types: none; the four @ts-expect-error lines are in tests, each with its reason |
| G4 No `any` | s3 kit | met | grep of added lines for `any` types: none; the four @ts-expect-error lines are in tests, each with its reason |
| G4 No `any` | s4 questions | met | grep of added lines for `any` types: none; the four @ts-expect-error lines are in tests, each with its reason |
| G4 No `any` | s5 import | met | grep of added lines for `any` types: none; the four @ts-expect-error lines are in tests, each with its reason |
| G4 No `any` | s6 e2e | met | none added |
| G4 No `any` | s7 docs | n/a |  |
| G4 No `any` | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G5 No repeated code | s1 db | met | one get_questions definition per migration as CREATE OR REPLACE; no duplicated SQL helpers |
| G5 No repeated code | s2 interchange | met | spot-checked: no duplicate helpers found against app-shared |
| G5 No repeated code | s3 kit | met | scanned for duplicate function names across the slice |
| G5 No repeated code | s4 questions | met | small private one-liners repeated across files (sameId in semanticDiff.ts and import/mergeItem.ts, uuidOf, textOf) left as judgement calls: each is one or two lines with file-local types |
| G5 No repeated code | s5 import | fixed | fieldChanges.ts and mergeItem.ts each declared a private isPlainObject that @openvaa/app-shared already exports; replaced by the shared one (commit 17e63b3e7) |
| G5 No repeated code | s6 e2e | not swept | duplication across the 2,988-line admin-questions spec and its fixture was not audited line by line |
| G5 No repeated code | s7 docs | n/a |  |
| G5 No repeated code | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G6 New entities documented | s1 db | met | every new .svelte component has an @component block and a co-located .type.ts; exported TS symbols checked by script: the only undocumented exports are SvelteKit load/actions and a dev-seed template constant, which follow the house convention (undocumented in base too) |
| G6 New entities documented | s2 interchange | met | every new .svelte component has an @component block and a co-located .type.ts; exported TS symbols checked by script: the only undocumented exports are SvelteKit load/actions and a dev-seed template constant, which follow the house convention (undocumented in base too) |
| G6 New entities documented | s3 kit | met | every new .svelte component has an @component block and a co-located .type.ts; exported TS symbols checked by script: the only undocumented exports are SvelteKit load/actions and a dev-seed template constant, which follow the house convention (undocumented in base too) |
| G6 New entities documented | s4 questions | met | every new .svelte component has an @component block and a co-located .type.ts; exported TS symbols checked by script: the only undocumented exports are SvelteKit load/actions and a dev-seed template constant, which follow the house convention (undocumented in base too) |
| G6 New entities documented | s5 import | met | every new .svelte component has an @component block and a co-located .type.ts; exported TS symbols checked by script: the only undocumented exports are SvelteKit load/actions and a dev-seed template constant, which follow the house convention (undocumented in base too) |
| G6 New entities documented | s6 e2e | met | spec and fixture docblocks present |
| G6 New entities documented | s7 docs | n/a |  |
| G6 New entities documented | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G7 Repo markdown updated | s1 db | met | packages/supabase-types/RPC-NULLABILITY.md updated with the new RPCs |
| G7 Repo markdown updated | s2 interchange | met | packages/README.md, app-shared and dev-seed READMEs updated |
| G7 Repo markdown updated | s3 kit | met | no README under apps/frontend/src/lib cites the removed controller components |
| G7 Repo markdown updated | s4 questions | met |  |
| G7 Repo markdown updated | s5 import | met | .env.example documents BODY_SIZE_LIMIT |
| G7 Repo markdown updated | s6 e2e | met | tests/README.md updated |
| G7 Repo markdown updated | s7 docs | fixed | database skill called the probed OV007 mapping open (20bd53e19); components skill had 6 dangling citations (396fa8ac2); openvaa-pr freshness record added (738b4a239). OPEN: CLAUDE.md § Key directories does not list apps/frontend/src/lib/admin/; not edited because CLAUDE.md is in no slice pathspec |
| G7 Repo markdown updated | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G8 Tracking events for user functions | s1 db | n/a | backend |
| G8 Tracking events for user functions | s2 interchange | n/a | no user-facing function |
| G8 Tracking events for user functions | s3 kit | met | the Admin App emits no analytics events for actions (as before this branch); pageviews are registered |
| G8 Tracking events for user functions | s4 questions | met | five Admin question routes added to PAGEVIEW_ROUTES with NO_PARAMS, so no id is sent |
| G8 Tracking events for user functions | s5 import | met | import/export are Admin actions; no event, consistent with the rest of the Admin App |
| G8 Tracking events for user functions | s6 e2e | n/a |  |
| G8 Tracking events for user functions | s7 docs | n/a |  |
| G8 Tracking events for user functions | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G9 Svelte component guidelines | s1 db | n/a |  |
| G9 Svelte component guidelines | s2 interchange | n/a |  |
| G9 Svelte component guidelines | s3 kit | met | runes props from .type.ts, snippets, no export let or <slot>; restProps passed through to Modal/MainContent, which apply their own classes |
| G9 Svelte component guidelines | s4 questions | met | same |
| G9 Svelte component guidelines | s5 import | met | same |
| G9 Svelte component guidelines | s6 e2e | n/a |  |
| G9 Svelte component guidelines | s7 docs | n/a |  |
| G9 Svelte component guidelines | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G10 Errors handled and logged | s1 db | met | RPCs raise with SQLSTATEs (42501, 22023, OV007, OV012, OV013) the writer maps |
| G10 Errors handled and logged | s2 interchange | met | parsers return refusals rather than throw |
| G10 Errors handled and logged | s3 kit | met | admin writer reads log through reportRpcFailure |
| G10 Errors handled and logged | s4 questions | met | writer catches log the SQLSTATE with reportRpcFailure and return a typed failure |
| G10 Errors handled and logged | s5 import | met | judgement: ExportDialog.svelte catches a failed blob build and shows `export.failed` without logging it; left, as the failure is client-side and shown to the user |
| G10 Errors handled and logged | s6 e2e | n/a |  |
| G10 Errors handled and logged | s7 docs | n/a |  |
| G10 Errors handled and logged | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G11 Failing checks troubleshooted | s1 db | met | every local gate green (see the gates table) |
| G11 Failing checks troubleshooted | s2 interchange | met | every local gate green (see the gates table) |
| G11 Failing checks troubleshooted | s3 kit | met | every local gate green (see the gates table) |
| G11 Failing checks troubleshooted | s4 questions | met | every local gate green (see the gates table) |
| G11 Failing checks troubleshooted | s5 import | met | every local gate green (see the gates table) |
| G11 Failing checks troubleshooted | s6 e2e | not swept | E2E not run in this sweep by operator ruling |
| G11 Failing checks troubleshooted | s7 docs | met | format:check green, the docs file included |
| G11 Failing checks troubleshooted | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G12 Shared dependencies not unduly affected | s1 db | met | pgTAP 92 files / 4,148 assertions green; schema equivalence EQUAL |
| G12 Shared dependencies not unduly affected | s2 interchange | met | app-shared, data and dev-seed unit suites green |
| G12 Shared dependencies not unduly affected | s3 kit | met | Button change and the removal of components/controller: no other importer (grep) |
| G12 Shared dependencies not unduly affected | s4 questions | met |  |
| G12 Shared dependencies not unduly affected | s5 import | met | root package.json / yarn.lock / infra changes: build, infra unit tests (in test:unit) green |
| G12 Shared dependencies not unduly affected | s6 e2e | not swept | the playwright.config.ts dependency graph changes are proven only by the final full run |
| G12 Shared dependencies not unduly affected | s7 docs | n/a |  |
| G12 Shared dependencies not unduly affected | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G13 WCAG A/AA | s1 db | n/a |  |
| G13 WCAG A/AA | s2 interchange | n/a |  |
| G13 WCAG A/AA | s3 kit | met | three accepted a11y_no_noninteractive_tabindex warnings, each with a svelte-warning: accepted rationale (scrollable region must take focus, axe scrollable-region-focusable) |
| G13 WCAG A/AA | s4 questions | not swept | beyond source reading, axe coverage is the admin-a11y-scan E2E project, not run in this sweep |
| G13 WCAG A/AA | s5 import | not swept | as s4 |
| G13 WCAG A/AA | s6 e2e | met | admin-a11y-scan project added and wired (assert:a11y-scan-wiring green) |
| G13 WCAG A/AA | s7 docs | n/a |  |
| G13 WCAG A/AA | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G14 Keyboard and screen reader | s1 db | n/a |  |
| G14 Keyboard and screen reader | s2 interchange | n/a |  |
| G14 Keyboard and screen reader | s3 kit | met | scrollable regions focusable; reorder has keyboard Move up/down; read from source |
| G14 Keyboard and screen reader | s4 questions | not swept | not exercised by hand; E2E covers keyboard reorder |
| G14 Keyboard and screen reader | s5 import | not swept | not exercised by hand |
| G14 Keyboard and screen reader | s6 e2e | n/a |  |
| G14 Keyboard and screen reader | s7 docs | n/a |  |
| G14 Keyboard and screen reader | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G15 No hard-coded default locale | s1 db | met | SQL reads the project default locale |
| G15 No hard-coded default locale | s2 interchange | met | grep: no `'en'` default outside tests |
| G15 No hard-coded default locale | s3 kit | met | grep: none outside tests |
| G15 No hard-coded default locale | s4 questions | fixed | projectLocales() read `isDefault` of the static settings itself; it now puts getDefaultLocale() first (b5b7e79f2) |
| G15 No hard-coded default locale | s5 import | fixed | the import components' usage examples passed defaultLocale="en"; now getDefaultLocale() (b5b7e79f2) |
| G15 No hard-coded default locale | s6 e2e | met | tests name locales explicitly |
| G15 No hard-coded default locale | s7 docs | n/a |  |
| G15 No hard-coded default locale | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G16 Tests assert behaviour, not incidentals | s1 db | met | spot-checked new unit tests: no counts that grow with the codebase found; not every one of the new test files read |
| G16 Tests assert behaviour, not incidentals | s2 interchange | met | spot-checked new unit tests: no counts that grow with the codebase found; not every one of the new test files read |
| G16 Tests assert behaviour, not incidentals | s3 kit | met | spot-checked new unit tests: no counts that grow with the codebase found; not every one of the new test files read |
| G16 Tests assert behaviour, not incidentals | s4 questions | met | spot-checked new unit tests: no counts that grow with the codebase found; not every one of the new test files read |
| G16 Tests assert behaviour, not incidentals | s5 import | met | spot-checked new unit tests: no counts that grow with the codebase found; not every one of the new test files read |
| G16 Tests assert behaviour, not incidentals | s6 e2e | not swept | the 2,988-line spec was not read whole for incidental assertions |
| G16 Tests assert behaviour, not incidentals | s7 docs | n/a |  |
| G16 Tests assert behaviour, not incidentals | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G17 Docs site updated | s1 db | met | covered by s7's pages |
| G17 Docs site updated | s2 interchange | met | covered by s7's pages |
| G17 Docs site updated | s3 kit | met | covered by s7's pages |
| G17 Docs site updated | s4 questions | met | covered by s7's pages |
| G17 Docs site updated | s5 import | met | covered by s7's pages |
| G17 Docs site updated | s6 e2e | met | covered by s7's pages |
| G17 Docs site updated | s7 docs | met | developers' guide: admin-app, question-interchange-format (new), data import, env vars (BODY_SIZE_LIMIT), deployment, routing; publishers' guide: statements page names the Admin App editing, import and drafts |
| G17 Docs site updated | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G18 Comment hygiene | s1 db | met | `yarn assert:comment-hygiene` exit 0; the plan-reference scan has no hit in a comment of this slice (test-title and runtime-string hits are left by rule, see open findings 3 and 4); sampled reading of added comments found no narrative or reviewer notes |
| G18 Comment hygiene | s2 interchange | met | `yarn assert:comment-hygiene` exit 0; the plan-reference scan has no hit in a comment of this slice (test-title and runtime-string hits are left by rule, see open findings 3 and 4); sampled reading of added comments found no narrative or reviewer notes |
| G18 Comment hygiene | s3 kit | met | `yarn assert:comment-hygiene` exit 0; the plan-reference scan has no hit in a comment of this slice (test-title and runtime-string hits are left by rule, see open findings 3 and 4); sampled reading of added comments found no narrative or reviewer notes |
| G18 Comment hygiene | s4 questions | met | `yarn assert:comment-hygiene` exit 0; the plan-reference scan has no hit in a comment of this slice (test-title and runtime-string hits are left by rule, see open findings 3 and 4); sampled reading of added comments found no narrative or reviewer notes |
| G18 Comment hygiene | s5 import | fixed | yarn assert:comment-hygiene exit 0; plan-reference scan: 17 hits, 5 TSDoc lines in planPolicy.ts fixed (8624b8cef); the rest are test titles (D-01…D-19, IO-01, IO-05, EDIT-02) and a runtime console.log in assert-a11y-scan-wiring.mjs, left by rule; sampled reading of added comments found no narrative or reviewer notes |
| G18 Comment hygiene | s6 e2e | met | plan-reference scan clean in comments |
| G18 Comment hygiene | s7 docs | n/a | agent-facing docs are exempt |
| G18 Comment hygiene | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G19 Commit history clean and linear | s1 db | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s2 interchange | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s3 kit | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s4 questions | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s5 import | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s6 e2e | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s7 docs | n/a | decided by the cut: the slices are rebuilt from paths, so the source history is not what ships |
| G19 Commit history clean and linear | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G20 No fixes of itself | s1 db | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s2 interchange | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s3 kit | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s4 questions | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s5 import | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s6 e2e | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s7 docs | n/a | decided by the cut, as G19 |
| G20 No fixes of itself | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G21 Formatting-only changes in their own commit | s1 db | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s2 interchange | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s3 kit | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s4 questions | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s5 import | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s6 e2e | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s7 docs | met | yarn lint:fix and yarn format changed nothing, so no style commit was needed |
| G21 Formatting-only changes in their own commit | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| G22 [db] tag on database commits | s1 db | met | the slice subject is feat[db] |
| G22 [db] tag on database commits | s2 interchange | n/a | no database change |
| G22 [db] tag on database commits | s3 kit | n/a | no database change |
| G22 [db] tag on database commits | s4 questions | n/a | no database change |
| G22 [db] tag on database commits | s5 import | n/a | no database change |
| G22 [db] tag on database commits | s6 e2e | n/a | no database change |
| G22 [db] tag on database commits | s7 docs | n/a | no database change |
| G22 [db] tag on database commits | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| L1 Planning, docs and tests each in one commit | s1 db | n/a | code slices |
| L1 Planning, docs and tests each in one commit | s2 interchange | n/a | code slices |
| L1 Planning, docs and tests each in one commit | s3 kit | n/a | code slices |
| L1 Planning, docs and tests each in one commit | s4 questions | n/a | code slices |
| L1 Planning, docs and tests each in one commit | s5 import | n/a | code slices |
| L1 Planning, docs and tests each in one commit | s6 e2e | met | tests are slice s6 |
| L1 Planning, docs and tests each in one commit | s7 docs | met | docs are slice s7 |
| L1 Planning, docs and tests each in one commit | s8 planning | met | planning is slice s8 |
| L2 Top reproduces the source byte for byte | s1 db | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s2 interchange | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s3 kit | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s4 questions | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s5 import | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s6 e2e | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s7 docs | not swept | proven at cut time, after this sweep |
| L2 Top reproduces the source byte for byte | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| E1 New page-object fixture under ~150 effective lines | s1 db | n/a | no tests/ change |
| E1 New page-object fixture under ~150 effective lines | s2 interchange | n/a | no tests/ change |
| E1 New page-object fixture under ~150 effective lines | s3 kit | n/a | no tests/ change |
| E1 New page-object fixture under ~150 effective lines | s4 questions | n/a | no tests/ change |
| E1 New page-object fixture under ~150 effective lines | s5 import | n/a | no tests/ change |
| E1 New page-object fixture under ~150 effective lines | s6 e2e | not swept | OPEN FINDING: adminQuestions.fixture.ts has 1,254 effective lines (adminQuestionImport.ts 161, adminContestants.fixture.ts 675 grew from 658). Splitting it is a test refactor beyond a small correction; listed, not changed |
| E1 New page-object fixture under ~150 effective lines | s7 docs | n/a | no tests/ change |
| E1 New page-object fixture under ~150 effective lines | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| E2 Single-spec steps live in that spec | s1 db | n/a |  |
| E2 Single-spec steps live in that spec | s2 interchange | n/a |  |
| E2 Single-spec steps live in that spec | s3 kit | n/a |  |
| E2 Single-spec steps live in that spec | s4 questions | n/a |  |
| E2 Single-spec steps live in that spec | s5 import | n/a |  |
| E2 Single-spec steps live in that spec | s6 e2e | not swept | not audited step by step; tied to E1 |
| E2 Single-spec steps live in that spec | s7 docs | n/a |  |
| E2 Single-spec steps live in that spec | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B1 Content tables: common columns, no publication flag | s1 db | met | no new table; `draft` on questions/question_categories is the checklist's named exception (the checklist item was amended by this branch, s7) |
| B1 Content tables: common columns, no publication flag | s2 interchange | n/a |  |
| B1 Content tables: common columns, no publication flag | s3 kit | n/a |  |
| B1 Content tables: common columns, no publication flag | s4 questions | n/a |  |
| B1 Content tables: common columns, no publication flag | s5 import | n/a |  |
| B1 Content tables: common columns, no publication flag | s6 e2e | n/a |  |
| B1 Content tables: common columns, no publication flag | s7 docs | n/a |  |
| B1 Content tables: common columns, no publication flag | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B2 RLS 5-policy pattern on new tables | s1 db | met | no new table; the four SELECT policies replaced keep TO anon / TO authenticated |
| B2 RLS 5-policy pattern on new tables | s2 interchange | n/a |  |
| B2 RLS 5-policy pattern on new tables | s3 kit | n/a |  |
| B2 RLS 5-policy pattern on new tables | s4 questions | n/a |  |
| B2 RLS 5-policy pattern on new tables | s5 import | n/a |  |
| B2 RLS 5-policy pattern on new tables | s6 e2e | n/a |  |
| B2 RLS 5-policy pattern on new tables | s7 docs | n/a |  |
| B2 RLS 5-policy pattern on new tables | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s1 db | met | grep of 00033–00039: no bare auth.uid()/auth.jwt(); policies wrap user_can and helpers in SELECT |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s2 interchange | n/a |  |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s3 kit | n/a |  |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s4 questions | n/a |  |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s5 import | n/a |  |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s6 e2e | n/a |  |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s7 docs | n/a |  |
| B3 (SELECT auth.uid()/jwt()) scalar subqueries | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B4 Policies name TO anon / TO authenticated | s1 db | met |  |
| B4 Policies name TO anon / TO authenticated | s2 interchange | n/a |  |
| B4 Policies name TO anon / TO authenticated | s3 kit | n/a |  |
| B4 Policies name TO anon / TO authenticated | s4 questions | n/a |  |
| B4 Policies name TO anon / TO authenticated | s5 import | n/a |  |
| B4 Policies name TO anon / TO authenticated | s6 e2e | n/a |  |
| B4 Policies name TO anon / TO authenticated | s7 docs | n/a |  |
| B4 Policies name TO anon / TO authenticated | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B5 SECURITY DEFINER sets search_path = '' | s1 db | met | question_category_is_draft, question_is_draft, validate_question_category_project: all `SET search_path = ''`; the RPCs are SECURITY INVOKER |
| B5 SECURITY DEFINER sets search_path = '' | s2 interchange | n/a |  |
| B5 SECURITY DEFINER sets search_path = '' | s3 kit | n/a |  |
| B5 SECURITY DEFINER sets search_path = '' | s4 questions | n/a |  |
| B5 SECURITY DEFINER sets search_path = '' | s5 import | n/a |  |
| B5 SECURITY DEFINER sets search_path = '' | s6 e2e | n/a |  |
| B5 SECURITY DEFINER sets search_path = '' | s7 docs | n/a |  |
| B5 SECURITY DEFINER sets search_path = '' | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B6 B-tree indexes on project_id and FKs | s1 db | met | no new table or FK; db:lint:sql's three unindexed-FK warnings are on tables this branch does not touch (pre-existing) |
| B6 B-tree indexes on project_id and FKs | s2 interchange | n/a |  |
| B6 B-tree indexes on project_id and FKs | s3 kit | n/a |  |
| B6 B-tree indexes on project_id and FKs | s4 questions | n/a |  |
| B6 B-tree indexes on project_id and FKs | s5 import | n/a |  |
| B6 B-tree indexes on project_id and FKs | s6 e2e | n/a |  |
| B6 B-tree indexes on project_id and FKs | s7 docs | n/a |  |
| B6 B-tree indexes on project_id and FKs | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B7 Trigger naming | s1 db | met | validate_question_category_project, enforce_row_version |
| B7 Trigger naming | s2 interchange | n/a |  |
| B7 Trigger naming | s3 kit | n/a |  |
| B7 Trigger naming | s4 questions | n/a |  |
| B7 Trigger naming | s5 import | n/a |  |
| B7 Trigger naming | s6 e2e | n/a |  |
| B7 Trigger naming | s7 docs | n/a |  |
| B7 Trigger naming | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s1 db | met | 80–84 each open BEGIN, end ROLLBACK and call create_test_data() |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s2 interchange | n/a |  |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s3 kit | n/a |  |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s4 questions | n/a |  |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s5 import | n/a |  |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s6 e2e | n/a |  |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s7 docs | n/a |  |
| B8 pgTAP BEGIN/ROLLBACK + create_test_data() | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| B9 pgTAP assertion patterns | s1 db | met | read for throws_ok on refusals and lives_ok+is on silent RLS denial |
| B9 pgTAP assertion patterns | s2 interchange | n/a |  |
| B9 pgTAP assertion patterns | s3 kit | n/a |  |
| B9 pgTAP assertion patterns | s4 questions | n/a |  |
| B9 pgTAP assertion patterns | s5 import | n/a |  |
| B9 pgTAP assertion patterns | s6 e2e | n/a |  |
| B9 pgTAP assertion patterns | s7 docs | n/a |  |
| B9 pgTAP assertion patterns | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| A1 Adapter mixin with init({fetch}) | s1 db | n/a |  |
| A1 Adapter mixin with init({fetch}) | s2 interchange | n/a |  |
| A1 Adapter mixin with init({fetch}) | s3 kit | n/a |  |
| A1 Adapter mixin with init({fetch}) | s4 questions | met | SupabaseAdminWriter extends supabaseAdapterMixin(UniversalAdapter) |
| A1 Adapter mixin with init({fetch}) | s5 import | n/a |  |
| A1 Adapter mixin with init({fetch}) | s6 e2e | n/a |  |
| A1 Adapter mixin with init({fetch}) | s7 docs | n/a |  |
| A1 Adapter mixin with init({fetch}) | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s1 db | n/a |  |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s2 interchange | n/a |  |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s3 kit | n/a |  |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s4 questions | met | judgement: the admin writer validates rows with zod schemas on snake_case columns rather than mapping to camelCase, as the existing admin writer methods do |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s5 import | n/a |  |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s6 e2e | n/a |  |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s7 docs | n/a |  |
| A2 COLUMN_MAP/PROPERTY_MAP row mapping | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| A3 safeGetSession() in guards | s1 db | n/a |  |
| A3 safeGetSession() in guards | s2 interchange | n/a |  |
| A3 safeGetSession() in guards | s3 kit | met | no getSession() added |
| A3 safeGetSession() in guards | s4 questions | met | no getSession()/getUser() added |
| A3 safeGetSession() in guards | s5 import | n/a |  |
| A3 safeGetSession() in guards | s6 e2e | n/a |  |
| A3 safeGetSession() in guards | s7 docs | n/a |  |
| A3 safeGetSession() in guards | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| F1–F3 Edge Functions | s1 db | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s2 interchange | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s3 kit | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s4 questions | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s5 import | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s6 e2e | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s7 docs | n/a | no apps/supabase/supabase/functions change |
| F1–F3 Edge Functions | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| C1 Context destructuring rule | s1 db | n/a |  |
| C1 Context destructuring rule | s2 interchange | n/a |  |
| C1 Context destructuring rule | s3 kit | met | every added destructure of get*Context() takes only stable refs (t, getRoute, abortJob); locale read as ctx.locale |
| C1 Context destructuring rule | s4 questions | met | same; localeNames derived from ctx.locale inside $derived; no $derived(ctx.dataRoot) alias |
| C1 Context destructuring rule | s5 import | met | same |
| C1 Context destructuring rule | s6 e2e | n/a |  |
| C1 Context destructuring rule | s7 docs | n/a |  |
| C1 Context destructuring rule | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| C2 Results-navigation invariants | s1 db | n/a | no (voters) route or View Transition change |
| C2 Results-navigation invariants | s2 interchange | n/a | no (voters) route or View Transition change |
| C2 Results-navigation invariants | s3 kit | met | no view-transition-name or startViewTransition added; Layout.svelte untouched (v2.20) |
| C2 Results-navigation invariants | s4 questions | n/a | no (voters) route or View Transition change |
| C2 Results-navigation invariants | s5 import | n/a | no (voters) route or View Transition change |
| C2 Results-navigation invariants | s6 e2e | n/a | no (voters) route or View Transition change |
| C2 Results-navigation invariants | s7 docs | n/a | no (voters) route or View Transition change |
| C2 Results-navigation invariants | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| C3 PUBLIC_PROJECT_ID no fallback | s1 db | met | grep: no PUBLIC_PROJECT_ID read or projectId ?? fallback added; docker-compose.dev.yml's default is pre-existing |
| C3 PUBLIC_PROJECT_ID no fallback | s2 interchange | met | grep: no PUBLIC_PROJECT_ID read or projectId ?? fallback added; docker-compose.dev.yml's default is pre-existing |
| C3 PUBLIC_PROJECT_ID no fallback | s3 kit | met | grep: no PUBLIC_PROJECT_ID read or projectId ?? fallback added; docker-compose.dev.yml's default is pre-existing |
| C3 PUBLIC_PROJECT_ID no fallback | s4 questions | met | grep: no PUBLIC_PROJECT_ID read or projectId ?? fallback added; docker-compose.dev.yml's default is pre-existing |
| C3 PUBLIC_PROJECT_ID no fallback | s5 import | met | grep: no PUBLIC_PROJECT_ID read or projectId ?? fallback added; docker-compose.dev.yml's default is pre-existing |
| C3 PUBLIC_PROJECT_ID no fallback | s6 e2e | met |  |
| C3 PUBLIC_PROJECT_ID no fallback | s7 docs | n/a |  |
| C3 PUBLIC_PROJECT_ID no fallback | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |
| P1 Test prune (flag_prunable_tests.py) | s1 db | fixed | assert-project-scoped-queries.mjs and assert-rpc-return-nullability.mjs flagged as guards with no KEEP-GUARD; both kept and marked (e5bd7a0d8) |
| P1 Test prune (flag_prunable_tests.py) | s2 interchange | met | no flag |
| P1 Test prune (flag_prunable_tests.py) | s3 kit | fixed | assert-a11y-scan-wiring.mjs, assert-admin-kit-markup.mjs, assert-admin-literals.mjs flagged; kept and marked (e5bd7a0d8) |
| P1 Test prune (flag_prunable_tests.py) | s4 questions | met | no flag |
| P1 Test prune (flag_prunable_tests.py) | s5 import | met | no flag |
| P1 Test prune (flag_prunable_tests.py) | s6 e2e | met | no flag; see E1 for the oversized fixture |
| P1 Test prune (flag_prunable_tests.py) | s7 docs | n/a |  |
| P1 Test prune (flag_prunable_tests.py) | s8 planning | n/a | planning records, exempt from code review (CLAUDE.md § Comment Hygiene exemption); read only by the secret scan |

## Gates

Run at 8624b8cef (every code change of the sweep committed); the later commits change only `.claude/` markdown, after which `yarn format:check` and `yarn assert:comment-hygiene` were re-run at 738b4a239 (both exit 0). Each exit was read directly.

| Gate | Exit | Result |
| --- | --- | --- |
| `yarn lint:fix` | 0 | no file changed (warnings only, pre-existing: 15 in dev-seed, 1 frontend, 1 tests) |
| `yarn format` | 0 | no file changed |
| `yarn build` | 0 | 14/14 tasks |
| `yarn typecheck` | 0 | 25/25 tasks |
| `yarn lint:check` | 0 | turbo lint, eslint tests, typecheck:tests, typecheck and every chained `assert:*` |
| `yarn format:check` | 0 | green, **not** the expected red: `apps/docs/src/routes/(content)/developers-guide/contributing/workflows/+page.md` now passes Prettier, so the one pre-existing red is gone |
| `yarn workspace @openvaa/supabase typecheck` (deno check) | 0 | Deno warmed with `DENO_CERT=/root/.ccr/ca-bundle.crt` |
| `yarn test:unit` | 0 | 27/27 turbo tasks; frontend 530 files / 14,582 passed, 33 skipped; dev-seed 1,412; supabase 1,802; app-shared 811; data 343; repo-gates 389 (+1 skipped); tests 614; infra 1,050; the `ESM Build failed` lines are tsup.config.test.ts's expected-failure cases |
| `yarn assert:comment-hygiene` | 0 | 0 violations |
| `yarn assert:unit-coverage` | 0 | 0 violations |
| `yarn assert:e2e-coverage-tags` | 0 | 1,169 tests in the default run; 6 of 6 tags have a test |
| `yarn check:shutdown-exit` | 0 | pass |
| `yarn check:env-local` | 1 | environment, not the branch: this cloud box has no `apps/supabase/supabase/functions/.env` |
| `yarn check:migration-drift` (local PG*) | 1 | history holds; the schema "drift" is exactly the pgTAP helper functions `test:db` installs (create_test_data, test_id, set_test_user, …), so not applicable to a local database after pgTAP. It is built for a hosted database |
| `yarn check:seed`, `check:deployment-settings`, `check:proxy-topology` | not run | hosted-database / deployment checks; a local stack fails them by design |
| `yarn assert:schema-migration-parity` | n/a | no such script in the root package.json; `check:schema-equivalence` is the parity check |
| `yarn db:reset` | 0 | |
| `yarn db:types` | 0 | no diff in `packages/supabase-types` |
| `yarn db:lint:sql` | 0 | 0 errors, 3 warnings: unindexed FKs on constituency_group_constituencies, election_constituency_groups and nominations, which this branch does not touch |
| `yarn check:schema-equivalence` | 0 | EQUAL (schema files ≡ migrations) |
| `yarn workspace @openvaa/supabase test:db` (pgTAP) | 0 | 92 files, 4,148 tests, PASS |
| E2E | not run | operator ruling: only the final full run on the swept tip counts |

## Fixed

| Commit | Slice | Fix |
| --- | --- | --- |
| b5b7e79f2 | s4, s5 | `projectLocales()` puts `getDefaultLocale()` first instead of reading `isDefault`; import component usage examples drop `defaultLocale="en"` |
| 17e63b3e7 | s5 | `fieldChanges.ts`, `mergeItem.ts`: app-shared's `isPlainObject` replaces two private copies |
| e5bd7a0d8 | s1, s3 | `KEEP-GUARD:` notes on the five guards the prune script flagged |
| 8624b8cef | s5 | planning ids dropped from five TSDoc lines in `planPolicy.ts` |
| 20bd53e19 | s7 | database skill: the OV007 mapping over a table update is probed, not open |
| 396fa8ac2 | s7 | components skill: 6 dangling citations resolved (0 left) |
| 738b4a239 | s7 | openvaa-pr skill freshness record |

## Open findings (not changed)

1. **E1, s6:** `tests/tests/fixtures/admin/adminQuestions.fixture.ts` is 1,254 effective lines against the checklist's ~150. Splitting it, and moving single-spec steps into `admin-questions.spec.ts`, is a test refactor beyond a small correction.
2. **G7, partition:** CLAUDE.md § Key directories does not list `apps/frontend/src/lib/admin/` (the Admin kit and question management). Not edited, because `CLAUDE.md` is claimed by no slice pathspec; if it is to change, s7's pathspec must add `CLAUDE.md`.
3. **G18, test titles:** `planPolicy.test.ts` describe titles carry decision ids (`D-01` … `D-19`, `IO-05`), and `packages/dev-seed/tests/integration/interchange.integration.test.ts` and `semanticDiff.test.ts` carry `IO-01` and `EDIT-02`. Left by rule (test titles are not rewritten by the hygiene pass); a reviewer may still ask for them.
4. **G18, runtime string:** `scripts/assert-a11y-scan-wiring.mjs` prints `(phase 147: CSCAN-02, CSCAN-03; phase 241)`; a runtime string, left by rule.
5. **Database skill dangling citations:** 71 remain, all present on the base too (none introduced by this branch after the sweep); data skill 23, likewise pre-existing.

## Judgement calls

- Small private helpers repeated across files (`sameId`, `uuidOf`, `textOf`, `categoryTypeOf` with three different signatures) were left: each is one or two lines over file-local types, and sharing them would add an import edge for no reader's benefit.
- The `` `t` is a stable reference; `locale` is a reactive accessor… `` comments beside each `getAppContext()` read were kept: they record why the context is not destructured, which the code cannot say.
- `ExportDialog.svelte`'s catch of a failed blob build shows the failure without logging it; left.
- The admin writer validates rows with zod schemas instead of COLUMN_MAP, as the existing admin writer methods do (A2).

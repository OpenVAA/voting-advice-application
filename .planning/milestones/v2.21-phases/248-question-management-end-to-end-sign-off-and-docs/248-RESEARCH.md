# Phase 248: Question Management End to End — Sign-off and Docs - Research

**Researched:** 2026-12-16
**Domain:** E2E sign-off (Playwright perm chain), i18n completeness (Paraglide catalogues + Admin literals), docs site and project skills, milestone close (migration numbers, v2.20 boundary, full run)
**Confidence:** HIGH (everything below was read from the repository or from `git` on the fetched remotes in this session; no external library is introduced)

<user_constraints>
## User Constraints

No `248-CONTEXT.md` exists (the operator did not run discuss-phase; mode `yolo`). The constraints below are copied from the locked sources the phase inherits: `ROADMAP.md` § Phase 248, `REQUIREMENTS.md` (CLOSE-01..04), `STATE.md` and the root `CLAUDE.md`.

### Locked Decisions (from ROADMAP / REQUIREMENTS / STATE / CLAUDE.md)

- **Success criteria (ROADMAP § Phase 248), verbatim:**
  1. An E2E project drives category and question management, the editor and a CSV and JSON round trip, mutating only rows it owns; voter and contestant E2E specs prove a draft question, and a question in a draft category, never appears to a voter or a candidate.
  2. Every user-facing string the milestone added exists in all seven locales in the namespaced Admin message files; no Admin page shows an English literal in fi or sv.
  3. The docs site and the project skills (`database`, `components`, and wherever the draft rule and the interchange format belong) describe question management, the interchange format and the draft rule.
  4. After the last rebase, the migration numbers and the v2.20 boundary are re-checked against `feat/voter-production-readiness`, and one complete full E2E run (`tests/scripts/e2e-run.sh`, not void) is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas.
- **Rebases** use `git rebase --onto <new-base> <old-base>`, the old base tip recorded in STATE.md; the akita restack was done as a merge because the branch is shared (`restack/RESTACK.md`). Never mid-phase.
- **v2.20 ownership table (STATE.md § v2.20 ownership)** is binding: v2.20 owns the Admin front page (`routes/admin/(protected)/+page.svelte`), `Header.svelte`, `Layout.svelte`, `adminApp.common.json`, `app_settings` keys; admin-content owns `AdminNav.svelte` and its own namespaced message files. Migration numbers after `00026`: whichever branch merges first; the other renumbers.
- **No editor settings are added to `app_settings` without coordination.**
- **E2E Hard Rule (CLAUDE.md):** a failing or did-not-run test is a cardinal failure; no flaky exemptions; a VOID run (exit 8, `VOID-host-suspend.txt`) is not evidence.
- **Operator ruling 2026-11-09 (CLAUDE.md):** inside a phase, plans make targeted one-project runs only (each new/rewritten test red first, then green; one targeted green run per touched project after the plan's last code commit; record test-count deltas and title pins against the last full run). The phase's final plan makes the one complete full-suite run and judges it against the last full run plus the summed deltas.
- **Comment hygiene (CLAUDE.md):** no historical narrative, no `.planning/` paths, `D-NN` ids or plan numbers in comments under `apps/`, `packages/`, `tests/`, `infra/`; `see phase N` only.
- **Commits:** explicit paths; trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01SWZj9FzFfhgxWJ6CnLvsvR`; `git pull --rebase origin feat/admin-content-editing && git push origin HEAD:feat/admin-content-editing`; never stash, never force-push.

### Claude's Discretion

Everything not fixed above: the shape of the new voter/contestant draft E2E, the fi/sv literal check's mechanism, the docs page layout, how the `refusals` warning is closed, plan decomposition.

### Deferred Ideas (OUT OF SCOPE)

From REQUIREMENTS § Future / Out of scope: audit trail of question edits (D3), the rest of the "Admin UI, first update" todo (app-settings editor, translation overrides, contestant-user fixes), a rolled-back server dry run (D7).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLOSE-01 | An E2E project drives category and question management, the editor and a CSV/JSON round trip, mutating only rows it owns; voter and contestant E2E prove drafts never appear. | The management/editor/round-trip half **already exists**: `admin-questions`, 92 tests green in `247-full` (§ CLOSE-01 inventory). The voter/contestant half **does not exist anywhere in E2E** (242 proved it with pgTAP 80 and unit tests only) → new perm triad `perm-question-drafts` (§ Pattern 1). |
| CLOSE-02 | Every new user-facing string exists in all seven locales, in namespaced Admin message files. | Catalogue side is already gated by `apps/frontend/src/lib/i18n/tests/translations.test.ts` (key parity, placeholder parity, same-as-English allowlist). Measured gaps: one hard-coded `text="Jobs Monitoring"` on the v2.20-owned front page, English `error(404,'Not found')` / `error(500,'Internal server error')` on the four milestone question routes (rendered verbatim by `routes/+error.svelte`), and `'Unknown error'`/`err.message` banners on question-info and argument-condensation. No literal guard exists → new `assert:admin-literals` + fi/sv rendered scan (§ Pattern 2). Native review is a human item (§ Carry-overs). |
| CLOSE-03 | The docs site and the project skills describe question management, the interchange format and the draft rule. | Database skill already carries the draft rule, 00033–00038; it lacks 00039 (`admin_import_questions`, `admin_question_answers_fit`, the two private helpers). Docs site has **nothing** on question management, drafts or the interchange format; `data-import-and-deletion` omits the `draft` key; `app-shared/README.md` lacks the import patch, `#CLEAR`, formula neutralising and XLSX (§ CLOSE-03 gap table). |
| CLOSE-04 | One complete full E2E run is green at milestone close, and the migration number and the v2.20 boundary are re-checked after the last rebase. | Numbers re-checked on fetched tips in this session (§ CLOSE-04): free on v2.20 and akita; `feat/multi-tenant-foundations` now `4fc3bd9a5` collides on `00038`, `00039`, pgTAP `84` (and is **stacked on this branch at 246-18**, which settles the natural merge order). v2.20 added a Branding item to `AdminNav.svelte` and the front page (`0426f2985`, 2026-12-15): a boundary finding. Baseline full run `tests/e2e-runs/247-full` (1140) is present in this container. |
</phase_requirements>

## Summary

Phase 248 is mostly verification and writing, with two pieces of real test code. The management, editor and import/export E2E that CLOSE-01 asks for already exist: `admin-questions` (one spec, `tests/tests/specs/admin/admin-questions.spec.ts`, 2,910 lines) ran 92/92 in `247-full`, and it covers list, filters, publish/unpublish, delete, category CRUD, reorder, the editor across all eight types, conflicts, the answer-aware confirm, and JSON/CSV(x3)/XLSX/Nordic-CSV round trips with owned rows under `test-e2e-admin-questions-`. What does **not** exist is any E2E proof that a draft never reaches a voter or a candidate. Phase 242 proved the rule in pgTAP (`80-question-drafts.test.sql`, six-identity matrix) and unit tests, and wrote no spec. The `admin-questions` spec deliberately keeps every write inside draft categories so voters never see them. It therefore cannot double as the voter proof without endangering the concurrent voter journeys in the base project. The established home for such a proof is a new **perm-chain triad** (own template, own prefix, own settings row, own sessions). It should pair every absence assertion with a seeded published sibling as its positive control, the F9 pattern the perm specs already use.

CLOSE-02's catalogue half is already enforced by `translations.test.ts`: key parity in all seven locales, the same placeholders and HTML tags, and no string equal to English except an allowlist. The keys the milestone added are in `adminApp.questions` (274 keys), `adminApp.import` (187) and `adminApp.kit` (10), with additions to `adminApp.contestants` and `adminApp.jobs`. They are present in all seven locales. The page half ("no Admin page shows an English literal in fi or sv") has **no tool**. A Svelte-AST survey run in this session over all 68 Admin `.svelte` files found exactly one static English literal in markup: `text="Jobs Monitoring"` on the v2.20-owned front page, which renders English in fi/sv because the catalogue's `adminApp.jobs.title` *is* translated. A script-level grep found English strings that reach the screen. The four milestone question routes throw `error(404, 'Not found')` / `error(500, 'Internal server error')`, which `routes/+error.svelte` shows verbatim. Question-info and argument-condensation show `'Unknown error'`/`err.message` in a banner. The phase needs a committed literal guard, fixes for these, and a rendered fi/sv scan.

CLOSE-03 is writing work against a clear gap list. CLOSE-04 is the established 247-16 procedure (gates, applied-gate, number re-check, expectation JSON, `e2e-hold.sh` full run, `project-pins.mjs` verdict) against baseline `247-full` = 1140. One live decision belongs to the operator: whether to restack onto akita's current tip `77965c408` before the close. It is 328 commits past our base `42560169a` and adds no migrations, but it reworks i18n plumbing and touches 22 files this branch also changed.

**Primary recommendation:** Add one perm triad `perm-question-drafts` (voter, candidate and admin-publish positive control). Add an `assert:admin-literals` guard plus a fi/sv rendered-English scan, and fix the four found English leaks. Close the `refusals` dead field by removing it. Write the docs/skills gap list. Then close on `248-full` judged against `247-full` + the phase's deltas, and present the akita-restack and merge-order questions to the operator rather than deciding them.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Draft invisibility (voter, candidate) | Database / Storage (RLS `anon_select_questions`, `authenticated_select_questions`, `get_questions`, `validate_answers_jsonb` OV011) | API (Supabase data provider calls `get_questions`) | The rule is enforced in SQL for every caller; the frontend has no draft filter of its own (the server local adapter that had one was deleted by akita's `f12ab7745`, SRV-1). E2E must therefore observe the **rendered** voter and contestant apps, not a frontend function. |
| Management/editor/import E2E | Browser / Client (Admin pages) | Frontend Server (SvelteKit actions `importActions.server.ts`, `+page.server.ts`) | Already covered by `admin-questions`. |
| String completeness | Frontend Server (Paraglide compile, `t()`) | Browser (rendered text) | Catalogue parity is a unit gate; literals are a source scan; rendered English is an E2E observation. |
| Docs | CDN / Static (`apps/docs`, SvelteKit static) | — | Markdown pages + `navigation.config.ts`; no E2E project serves the docs site. |
| Skills | Agent infrastructure (`.claude/skills/**`) | — | Exempt from comment hygiene; follows each skill's freshness record convention. |
| Number / boundary re-check | Repository (git refs) | Database (applied versions via `applied-gate.sh`) | Pure git comparison plus the local applied-version gate. |

## Standard Stack

No new library. Every tool below is already in the repository and was used by phases 241–247.

### Core
| Tool | Version | Purpose | Why Standard |
|------|---------|---------|--------------|
| `@playwright/test` (via `tests/playwright.config.ts`) | repo pin | E2E, perm-chain triads | The project's only E2E runner; `dataTriad()` builds setup/teardown/spec projects. [VERIFIED: tests/playwright.config.ts] |
| `@openvaa/dev-seed` templates (`packages/dev-seed/src/templates/e2e/perm/*`) | workspace | Seeding a perm dataset with `draft` rows | `permittedKeys.ts` already admits `draft` on both tables (lines 228, 251). [VERIFIED: grep] |
| `svelte/compiler` `parse(src, { modern: true })` | frontend's `svelte` | AST literal guard | Parses all 68 Admin `.svelte` files with TS script blocks (measured this session; the `default.parse` export path is needed under Node ESM import). [VERIFIED: scratch run] |
| `scripts/lib/text-guard.mjs` (`trackedFiles`, `compareWithExpected`) | repo | Guard skeleton with self-test fixture | Pattern of `assert-admin-kit-markup.mjs`. [VERIFIED: scripts/assert-admin-kit-markup.mjs] |
| Vitest | repo pin | `translations.test.ts`, unit tests | Existing. |
| `translation-review:export` / `:apply` (`apps/frontend/scripts/translation-review/`) | repo | fi/sv native review sheets | `reviewScope.ts` already scopes `adminApp.*` leaves added since `--since <rev>`. [VERIFIED: reviewScope.ts] |
| Phase scripts in `phases/247-question-import-and-export/scripts/` (`e2e-hold.sh`, `project-pins.mjs`, `applied-gate.sh`, `measure.mjs`, `voter-grep.mjs`) | repo | Run holds, title pins, applied-version gate, bundle check | Copy into `phases/248-…/scripts/` and repoint `P247`→`P248` and `DEFAULT_BASELINE` → `tests/e2e-runs/247-full`. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| New perm triad for draft visibility | Add voter assertions inside `admin-questions` | `admin-questions` runs in the base phase beside `voter-journey`, which counts questions in the same project; a draft in a *published* base category would break concurrent voter specs the moment the rule regressed (cross-project failure, misleading). Rejected. |
| New perm triad | Extend `perm-candidate-editing` (37 tests, has candidate + admin sessions) | Cheaper, but that dataset's specs assert exact question sets on profile/questions pages; adding drafts changes its contract and its README paragraph. Acceptable fallback only. |
| AST literal guard | ESLint `svelte/no-raw-text`-style rule | Not configured in the repo; the repo's convention for Admin-scope markup rules is a standalone `assert:*` script with a self-test (`assert-admin-kit-markup.mjs`). |

**Installation:** none.

## Package Legitimacy Audit

This phase installs no external package. slopcheck not run (nothing to check).

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| — | — | — | — | — | — | No package added |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram (what the new E2E observes)

```
 dev-seed template perm-question-drafts (prefix e2e-perm-qdrafts-)
   ├─ qc-pub  (published category)  ─┬─ qu-pub-1   published  ◄── positive control (must appear)
   │                                  └─ qu-draft-1 draft      ◄── must never appear
   └─ qc-draft (draft category)     ─── qu-in-draft-cat published ◄── must never appear
                │  bulk writer (service role) → questions / question_categories (draft col)
                ▼
 Postgres: RLS anon/authenticated SELECT  +  get_questions (excludes drafts for every caller)
                │
     ┌──────────┴───────────────┬──────────────────────────────┐
     ▼                          ▼                              ▼
 Voter (anon)               Candidate session              Admin session (project admin)
 /questions walk,           Contestant App: questions      Admin App: publish qu-draft-1
 results → entity           list, profile, preview         ──► voter now sees it (end-to-end
 opinions tab                                              positive control) ──► unpublish,
     │                          │                          voter no longer sees it
     ▼                          ▼
 assert names absent +      assert names absent +
 sibling present            sibling present
```

### Recommended file layout (new files only)

```
packages/dev-seed/src/templates/e2e/perm/perm-question-drafts.ts   # template (+ register in templates/index.ts, both lists)
tests/tests/setup/perm/perm-question-drafts.setup.ts               # setupFromTemplate + candidate session (+ admin session)
tests/tests/setup/perm/perm-question-drafts.teardown.ts            # runTeardownAsserted(PREFIX) + unregister users + unlink states
tests/tests/specs/perm/perm-question-drafts.spec.ts                # voter / candidate / admin-publish describes
scripts/assert-admin-literals.mjs                                  # AST guard (+ fixtures/… input + .violations, self-test)
tests/tests/utils/englishLeakScan.ts                               # rendered fi/sv scan helper (if the E2E scan is chosen)
apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md # new "Questions" section
apps/docs/src/routes/(content)/developers-guide/…/question-interchange-format/+page.md  # new page (+ navigation.config.ts)
.planning/workstreams/admin-content/phases/248-…/scripts/          # copies of 247 scripts, repointed
```

### Pattern 1: A perm triad for draft invisibility (CLOSE-01)

**What:** `dataTriad({ name: 'perm-question-drafts' })` appended to `PERM_CHAIN` in `tests/playwright.config.ts`. Appending makes it the new `PERM_CHAIN_TAIL`, so `data-setup-perm-analytics-tracking` waits on it automatically. Its setup calls `setupFromTemplate('perm-question-drafts', { extraTeardownPrefix: ['test-', 'e2e-perm-'] })` and stores a candidate session with `registerAndStoreSession`. It can also store an Admin App session the way `perm-candidate-editing.setup.ts` does (`client.forceRegisterAdmin` + `createAdminLoginPage` + `expectAdminHome`).

**Prefix rule:** the config load **throws** on teardown prefix collision or string-prefix overlap (`playwright.config.ts` ~lines 156–180). `e2e-perm-qdrafts-` overlaps no existing prefix (check the list in `tests/tests/setup/perm/*.teardown.ts`). Declare it as a plain `const PREFIX = '…'` literal, or the parser refuses.

**Cases (each pairs absence with presence):**
- voter: walking `/questions` (`navigateToFirstQuestion` + advance) never shows `qu-draft-1` or `qu-in-draft-cat`; `qu-pub-1` is shown. The question count on the intro/questions header equals the published count. On the results page, the candidate's opinions/answers tab lists `qu-pub-1` and not the drafts. Seed candidate answers to all three questions **before** the questions turn draft. Writing an answer to a draft is refused with OV011, so the template must seed the questions published and the setup must flip `draft` with the service role after the answers exist. That also exercises MODEL-04 retention.
- candidate: the Contestant App's questions list and the profile/info list show only published questions. An info question in the draft category must not appear on the profile. Use the fixture `tests/tests/fixtures/contestant/contestantQuestionPage.fixture.ts` and the profile fixture.
- admin → voter, end to end: the admin publishes `qu-draft-1` in the Admin App list (`adminQuestionsList` fixture). A fresh anonymous context then sees it on `/questions`. The admin unpublishes it, it disappears again, and `finally` restores the seeded draft state with the service role.

**Where the sets differ:** an admin signed in and viewing the voter app sees exactly what anon sees (MODEL-03, `get_questions` for every caller). An optional fourth case opens `/questions` under the admin session and asserts the same set.

**Docs to update with it:** `tests/README.md` § perm chain paragraph and project table (lines ~587–627 list each link), `packages/dev-seed/src/templates/index.ts` (import, map entry, re-export), and any template census test (`packages/dev-seed/tests/pipeline.test.ts` / `permittedKeys.test.ts` enumerate templates; run them).

**Example (template skeleton; shapes from `perm-candidate-editing.ts` / `shared.ts`):**
```typescript
// Source: packages/dev-seed/src/templates/e2e/perm/perm-candidate-editing.ts (shape), permittedKeys.ts (draft key)
const P = 'e2e-perm-qdrafts-';
export const permQuestionDraftsTemplate: Template = {
  seed: 42,
  externalIdPrefix: P,
  generateTranslationsForAllLocales: false,
  // elections / constituency_groups / constituencies / candidates / nominations as perm-candidate-editing
  question_categories: {
    fixed: [
      { external_id: 'qc-pub', name: { en: '[QC-PUB] Published' }, category_type: 'opinion', sort_order: 0 },
      { external_id: 'qc-draft', name: { en: '[QC-DRAFT] Draft' }, category_type: 'opinion', sort_order: 1 }
      // draft flipped by the setup after answers are written, or `draft: true` here when no answer is needed
    ]
  }
  // questions: qu-pub-1, qu-draft-1 (category qc-pub), qu-in-draft-cat (category qc-draft)
};
```

### Pattern 2: Two-layer English-literal check (CLOSE-02)

**Layer A, source guard `scripts/assert-admin-literals.mjs`:** scope `apps/frontend/src/routes/admin/**`, `apps/frontend/src/lib/admin/**` and `AdminNav.svelte`, tracked files only, the same scope as the kit-markup guard. Rules:
- (1) a template `Text` node with two or more letters;
- (2) a static `Text` value of a user-facing attribute (`aria-label`, `title`, `placeholder`, `alt`, `label`, `text`, `heading`, `description`, `hint`, `summary`, `aria-description`) on elements **and** components;
- (3) in `.ts`/`<script>`: an `error(4xx|5xx, '<letters>')` call whose message is a string literal, and an `'Unknown error'`-style fallback assigned to a displayed variable. The `error()` rule is mechanical; leave the displayed-variable heuristic to review rather than encode a fragile rule.

Wire the guard into `lint:check` next to `assert:admin-kit-markup` and give it a fixture with a `.violations` file, as the kit-markup guard has.

Measured in this session with the AST rules 1–2 over 68 files: **one finding**, `routes/admin/(protected)/+page.svelte:39 text="Jobs Monitoring"`.

**Layer B, rendered scan (E2E):** a helper that, on a page loaded at `/fi/admin/...` or `/sv/admin/...`, collects visible text nodes plus `aria-label`/`title`/`placeholder`/`alt`. It fails on any string equal to an English catalogue value that differs from that locale's value at the same key, which `SAME_AS_BASE_LOCALE` in `translations.test.ts` already allowlists. This catches `t()` resolving to English and server-thrown English messages; Layer A catches literals. Natural hosts:
- the nine protected pages `admin-a11y-scan` already visits (it signs in its own admin), as new `locale:` tests in fi and sv;
- in `admin-questions`, the milestone surfaces reached only by action: the editor, the category page, the import preview and the export dialog, in fi.

Base settings serve `en`, `fi` and `sv` (`staticSettings.supportedLocales`), and non-base locales carry a path prefix (`admin-questions` "menu:" test shows `/fi${buildRoute(...)}`).

**Fixes the scan will demand (measured):**
- `questions/[questionId=uuid]/+page.server.ts:51,54`, `questions/categories/[categoryId=uuid]/+page.server.ts:54,57`, `questions/categories/new/+page.server.ts:38`, `questions/new/+page.server.ts:51`: `error(404, 'Not found')` / `error(500, 'Internal server error')`. `routes/+error.svelte` shows a load's own message verbatim and translates only a message equal to the bare status (`handleError` returns `{ message: String(status) }`). Kit 3.4.0's `error(status)` with no message yields `"Error: 404"`, which would **also** show verbatim. Use the voter loads' precedent `error(500, t('error.default'))` (`routes/(voters)/elections/+page.ts:33`), or `t('error.404')`. Confirm that `t()` in a `+page.server.ts` load resolves the request's locale before choosing.
- `routes/admin/(protected)/contestants/[…]/+page.server.ts:76,326`: `error(404, 'Not found')`. Not milestone code, but the same page rule.
- `question-info/+page.svelte:116` and `argument-condensation/+page.svelte:72`: `questionError = err instanceof Error ? err.message : 'Unknown error'` reaches a `StatusBanner`. Map it to a catalogue key; `adminApp.questionInfo`/`argumentCondensation` already have error keys to reuse, or add one in their own namespace.
- Front page `text="Jobs Monitoring"`: a **v2.20-owned file** (operator item, § Open Questions Q2).

### Pattern 3: Phase close (CLOSE-04), the 247-16 procedure

1. Tree gates at the last code commit: `yarn build`, `yarn lint:check`, `yarn format:check`, `yarn workspace @openvaa/frontend check`, `yarn test:unit`, every `assert:*`, and `deno check .` from `apps/supabase/supabase/functions` first (warms the Deno cache: turbo strips `DENO_CERT`).
2. DB gates in one stack-lock hold: `yarn db:reset`, `yarn workspace @openvaa/supabase test:db` (expect Files=92, Tests=4148 unless 248 adds pgTAP), `yarn db:lint:sql` (3 pre-existing unindexed-FK warnings), `yarn check:schema-equivalence`, `applied-gate.sh … last 00039`.
3. Number re-check with `git fetch origin` and `git ls-tree --name-only <ref> apps/supabase/supabase/migrations/` and `…/tests/database/` for `origin/feat/voter-production-readiness`, `origin/akita-ship-wip` and `origin/feat/multi-tenant-foundations`; record the hashes.
4. v2.20 boundary re-check: diff each owned file between `merge-base(HEAD, v2.20)` and both tips (§ CLOSE-04 table).
5. Bundle re-check: `measure.mjs` + `voter-grep.mjs` (no import/XLSX marker in voter chunks).
6. Expectation JSON generated with `node -e` from `tests/e2e-runs/247-full/summary.json` `byProject` + the 248 deltas, committed and pushed **before** the run.
7. `bash $P248/scripts/e2e-hold.sh 248-full` (complete suite, `--no-db-reset --no-watch`, 3 workers under `E2E_SLOW_HOST=1`, ~91 min in `247-full`).
8. Verdict: counts equal the expectation, 0 failed/flaky/did-not-run, not void, every project equal, then `project-pins.mjs tests/e2e-runs/248-full <changed projects> --baseline tests/e2e-runs/247-full` (exit 0, 0 REMOVED, ADDED = the recorded titles).

### Anti-Patterns to Avoid
- **Absence-only assertions** (`toHaveCount(0)` alone): a page that renders no questions passes. Always pair absence with a seeded published sibling (the perm F9 positive-control pattern).
- **Writing answers to a question already marked draft in a template**: OV011 refuses every writer. Seed published, answer, then flip `draft`.
- **Putting draft-visibility assertions in `admin-questions` against base categories**: it shares the project with concurrent voter journeys.
- **Changing a v2.20-owned file without a recorded exception**: Phase 240 set the precedent (`bc53df3f1` removed the factor-analysis button and recorded it in the ownership table).
- **Running a plan-level full suite**: forbidden by the 2026-11-09 ruling; only the final plan runs it.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Key parity, placeholder parity, untranslated detection | A new parity script | `apps/frontend/src/lib/i18n/tests/translations.test.ts` (already gates all seven locales) and the README's parity snippet | Already strict, with an allowlist that is itself checked for staleness. |
| Svelte template parsing | Regex over `.svelte` | `svelte/compiler` `parse(src, { modern: true })` | Expressions, snippets and attribute values are ambiguous to regex; the AST survey ran clean on all 68 files. |
| Guard scaffolding and self-test | Ad-hoc script | `scripts/lib/text-guard.mjs` (`trackedFiles`, `compareWithExpected`) | Matches every `assert:*` guard's contract (`--report`, `--self-test`, exit codes). |
| Perm dataset lifecycle | Custom seeding and cleanup in the spec | `setupFromTemplate`, `registerAndStoreSession`, `runTeardownAsserted`, `dataTriad` | Prefix uniqueness is enforced at config load; teardown accounting runs with `retries: 0`. |
| Voter walk to a question | Hand-rolled clicks | `navigateToFirstQuestion` (`tests/tests/utils/voterNavigation.ts`) | Its docblock records why hand-rolled walks timed out. |
| Native review sheets | Hand-made spreadsheets | `yarn workspace @openvaa/frontend translation-review:export --locale fi --since 146c14b1d --out <dir>` (and `sv`) | Scope already includes changed `adminApp.*` leaves; `:apply` refuses mismatched placeholders. |
| Run accounting | Manual counting | `tests/scripts/e2e-evidence.mjs` (via `e2e-hold.sh`) and `project-pins.mjs` | The 247-16 verdict format. |

**Key insight:** CLOSE-01 and CLOSE-02 look broad, but the repository already proves most of them. The work is to name the existing proof precisely and add only the two missing observations: rendered draft invisibility and rendered English leaks.

## Runtime State Inventory

Not a rename phase. It becomes relevant only if the operator orders a renumber (Q3) or a restack (Q1) inside 248:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | The local DB records applied versions `00001…00039` (`247-applied-versions.txt`); a renumber changes version strings. | `yarn db:reset` after any renumber; `applied-gate.sh` verifies. |
| Live service config | None. No hosted Supabase project is migrated from this branch. | None (verified: no deploy workflow targets this branch). |
| OS-registered state | None. | None. |
| Secrets/env vars | Root `.env` keys may be blank in a fresh container. | Refill from `supabase status -o env` after `openvaa-stack-up` if the publishable or secret key is empty. |
| Build artifacts | `apps/supabase/supabase/migrations.manifest.json` hashes, `packages/supabase-types` generated types, and references to migration and pgTAP numbers in skills and planning. | Regenerate the manifest and types and grep the references, as `8f5f8c7af` did at the restack. |

## CLOSE-01 inventory (what exists)

- **Project:** `admin-questions` (`tests/playwright.config.ts:836–850`): a leaf depending on `data-setup-base`, `fullyParallel: false`, in `PERM_CHAIN_ANCHOR`, no teardown project (its own hooks clean up and assert).
- **Spec:** `tests/tests/specs/admin/admin-questions.spec.ts`. Fixtures: `tests/tests/fixtures/admin/adminQuestions.fixture.ts` (1,713 lines; `createAdminQuestionsList`, `createAdminQuestionEditorPage`, `createAdminQuestionCategoryPage`, `signInToAdminApp`) and `tests/tests/fixtures/admin/adminQuestionImport.ts` (export/import dialogs). Data: `tests/tests/utils/adminQuestionsData.ts` (`OWNED`, `ownedExternalId`, `UI_NAME_MARKER = [admin-questions]`).
- **Owned-row convention:** external ids under `test-e2e-admin-questions-`; every owned category is a draft. A question is published only inside a draft category, and a category only when all its questions are drafts. Base rows are only read; their `sort_order` is recorded and restored, asserted after each test and after all. One project admin lives under a run-scoped address prefix. Import tests seed rows in the project's locales, because export refuses unserved-locale text otherwise.
- **Coverage (92):**
  - list (1);
  - filters (1);
  - publish (5);
  - delete (5);
  - category (5);
  - reorder (7);
  - menu/home (2);
  - editor (12, all eight types created);
  - import/export (16 functional + 10 axe scans): JSON, CSV under each Columns setting, XLSX (the default), Nordic CSV, formula neutralising, edit and clear with `#CLEAR`, unserved locales (2), invalid row, missing category created as a draft, draft rules, `sort_order`, acknowledgement, fits refusal, stale, absent rows;
  - axe scans of the dialogs in both themes.
- **Missing:** any voter or contestant observation of drafts (Pattern 1). This also leaves 242's MODEL-02/03 E2E-unproven at the rendered layer; `242-VERIFICATION.md` cites only pgTAP and unit tests.

## CLOSE-03 gap table

| Surface | Has now | Missing |
|---------|---------|---------|
| `apps/docs/.../developers-guide/admin-app/+page.md` (115 lines) | Access, Contestants, Acting as, Pending tasks, Nominations panel, Name-change requests, Tools (argument condensation, question info, jobs) | A **Questions** section: list/filters/answer counts, categories, publish/unpublish and the draft rule (hidden from voters, candidates and organization editors; a draft category hides its questions; admins viewing the voter app see what anon sees; answers to a draft refused, kept across unpublish), reorder (order keys, `admin_reorder_questions`, OV013), delete consequences, the editor (types, locales, stable choice ids, answer-aware confirm, OV012 refusals, OV007 conflict, unsaved guard), import/export (formats, preview sections, merge semantics, `#CLEAR`, new rows as drafts, missing categories created as drafts, all-or-nothing commit, unserved locales, 5 MB / 5,000 rows, `BODY_SIZE_LIMIT`). The intro sentence ("three experimental tools") is out of date. |
| New page: question interchange format v1 | none on the docs site; `packages/app-shared/README.md` § Question interchange format (envelope, forbidden keys, error codes, table form, CSV) | A docs-site page (developers-guide, beside `backend/data-import-and-deletion` or under `admin-app`): `format: openvaa-questions`, `format_version`, kinds, external-id references, the column layout, choices JSON cell and per-choice label columns, `custom_data`/`settings` dotted columns, `#CLEAR`, formula neutralising (`'` prefix), BOM/`;`/decimal comma, XLSX, dev-seed `--template file.json/.csv`. Regenerate `navigation.config.ts` with `yarn workspace @openvaa/docs generate:navigation`. |
| `.../backend/data-import-and-deletion/+page.md` | `bulk_import` collections, entity_type, scope links, choice ids, ranking | The `draft` key on `question_categories`/`questions` (default published; `bulk_import` writes it as given) and a pointer to `admin_import_questions` (SECURITY INVOKER, `project.edit_questions`, version map, OV007, one `bulk_import`). |
| `publishers-guide/preparing/the-statements-or-questions-posed/+page.md` | Statement design | Optional short pointer: questions can be entered and translated in the Admin App or imported from a spreadsheet. |
| `.claude/skills/database/*` | Draft rule, OV011/OV012/OV013, 00033–00038, `admin_question_answer_counts`, `admin_reorder_questions`, RLS map | **00039**: `admin_import_questions`, `admin_question_answers_fit` (STABLE INVOKER), `private.question_change_rechecks_answers`, `private.answer_fits_question_change` (shared by the trigger and the fits check), pgTAP 84; check whether 07's private census (`'11/0/11'`) changed; update the Freshness Record. |
| `.claude/skills/components/*` | `admin-kit.md` (kit components, bits-ui decision, budgets) | A short "Question management components" note: `lib/admin/questions/components/*` (QuestionForm, ChoiceEditor, TypeSettings, SemanticChanges, ReorderControls, CategoryForm) and `lib/admin/questions/import/components/*` (Import/Export dialogs, preview), the error-summary id-base convention, `postAction` + `deserialize` for the dialogs. |
| `.claude/skills/data/*` | interchange note (244-05), `DataRoot.questions` category order (246-02) | Confirm the draft rule is stated where `DataRoot` consumers look: the data model never sees drafts because the provider never returns them. One sentence. |
| `packages/app-shared/README.md` | v1 format, table, CSV; line 23 says "CSV, and later XLSX" | The import patch (`QuestionImportPatchSchema`, `rowIssues: 'report'`), `#CLEAR` and `neutraliseCell`/`restoreCell`, `unservedLocales: 'drop'`, XLSX now shipped (browser-only in the frontend). |
| `packages/dev-seed/README.md` | Loading an interchange file | Probably complete; re-read against 247's changes. |
| `apps/frontend/messages/README.md` | Review sheets section | Optional: note that milestone Admin strings are reviewed with `--since 146c14b1d`. |

Docs gates: `yarn workspace @openvaa/docs check`, `yarn workspace @openvaa/docs validate:links`, `yarn format:check` (247-16 tripped on a docs table), `yarn workspace @openvaa/docs test:unit` (navigation and route-map generators are unit-tested).

## CLOSE-04 numbers and boundary (fetched 2026-12-16)

| Ref | Tip | Merge base with HEAD | Highest migration | Highest pgTAP | `00038`/`00039`/`84` |
|-----|-----|----------------------|-------------------|---------------|----------------------|
| HEAD (`feat/admin-content-editing`) | `e229672fa` | — | `00039_admin_import_questions` | `84-admin-import-questions` | ours |
| `origin/feat/voter-production-readiness` (v2.20) | `5fa1bc683` (moved from `8a34b0bbe`) | `990f5f4ee` (pre-akita) | `00028_account_mail_branding` | `78-account-mail-branding` | free |
| `origin/akita-ship-wip` | `77965c408` (+328 commits past our restack base `42560169a`) | `42560169a` | `00032_merge_question_custom_data_locale` | `79-admin-job-store` | free; **no new migration since the restack** |
| `origin/feat/multi-tenant-foundations` | `4fc3bd9a5` (moved from `6cdbfd79a`) | `f297d2c68` (our 246-18) | `00042_per_project_locales` (new since 247-16) | `95-project-locales` (new) | **collide**: their `00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `84-project-domains` |

- `multi-tenant-foundations` **contains** our `00033`–`00037` and pgTAP `80`–`83`: it is stacked on this branch at 246-18. Merging v2.21 first and renumbering mtf's `00038…00042` → `00040…00044` and pgTAP `84…95` → `85…96` follows the stacking. The reverse would renumber our `00038`/`00039`/`84` after theirs. Recommend; do not decide (Q3).
- mtf's `00042_per_project_locales` intersects 247's unserved-locale logic (export and the import check drop text in locales the project does not serve). Whoever merges second must re-check `questionInterchangeFromStoredRows(..., unservedLocales: 'drop')` against per-project locales.
- v2.20's `00026`–`00028` differ from akita's (`00026_feedback_limit…`, `00027_contestant_production_review`, `00028_preference_order_questions`): that collision is v2.20's to resolve against akita, not ours. Our `00033`–`00039` and pgTAP `80`–`84` are free on v2.20.
- **Boundary findings (v2.20 commits since `990f5f4ee`):** `0426f2985` (2026-12-15, `feat(220-10)`) adds a Branding `NavItem` to `AdminNav.svelte`, which admin-content owns ("adds no item without coordination"), and a Branding button to the front page (v2.20's own file). At merge, keep both the Questions and the Branding items. v2.20's front page still has the factor-analysis link and hard-coded "Jobs Monitoring" (the table's rebase instruction stands). This branch's own changes to shared files since akita: `AdminNav.svelte` (240, 245), the front page (240 exception, 245 Questions card), `adminApp.common.json` (the restack dropped akita's `pager` keys in favour of the kit's pagination; v2.20 never had them). `Header.svelte` and `Layout.svelte` are unchanged by this branch. No `app_settings` key was added (`packages/app-shared/src/settings/` unchanged since `42560169a`).
- **akita overlap if restacked:** 22 non-planning files changed on both sides since `42560169a`, among them `apps/frontend/project.inlang/settings.json`, `LanguageSelector.svelte`, `FeatureJobs.svelte`, `jobs/+page.svelte`, `adminWriter.ts`, `lint-schema.mjs`, `tests/playwright.config.ts`, `tests/README.md`, `.claude/skills/database/SKILL.md`, `yarn.lock` and `packages/app-shared/package.json`. akita's i18n rework ("one catalogue walker", vendored inlang plugins, instance overrides merged into copies) would land under the CLOSE-02 work.
- **Milestone deltas for the judgment:** `240-full` 1028 → `restack-full` 1044 (akita) → `245-full` 1088 → `246-full` 1114 → `247-full` 1140. `248-full` must equal 1140 plus the 248 deltas (the new perm triad's setup, teardown and spec counts, new `admin-a11y-scan`/`admin-questions` locale tests, any other project touched), every other project equal to `247-full`.

## Carry-overs (human items and warnings)

| Source | Item | Recommendation for 248 |
|--------|------|------------------------|
| 247-VERIFICATION | Native review of `adminApp.import.json` (187 keys per locale) in da, et, fi, fr, lb and sv, and the dialogs in fi/sv | Export fi/sv sheets with `translation-review:export --since 146c14b1d`; da/et/fr/lb have no tool (`REVIEW_LOCALES = ['fi','sv']`): list them as human items. Record in a `248-HUMAN-UAT.md`. |
| 247-VERIFICATION | Long-preview layout (light/dark, desktop/mobile) | Human item; optionally automate a screenshot artefact, not a gate. |
| 247-VERIFICATION | Body limit above 512 KB on a production build (`docker-compose.dev.yml`) | Human or operator item: the dev server ignores `BODY_SIZE_LIMIT`, and terraform is absent here. A `docker compose -f docker-compose.dev.yml` smoke is possible in the container if time allows; it must end with `docker builder prune -af` per the operator's rules (deploy repo) and is optional. |
| 247-VERIFICATION warning | `checkImport` always answers `refusals: {}` (`importActions.server.ts:132`). The planner consumes it (`planPolicy.ts:137`), and the catalogue carries `refused_invalid` / `refused_category` issue messages (`adminApp.import.json:345–346`) that can never show. `refused_category` cannot arise: external ids resolve within the project, so a foreign category id is "missing" and auto-created. | **Remove** the field from the reply contract and the planner input, drop the two issue codes and their seven-locale catalogue keys, and keep the commit-time `refusedInvalid` banner. Pros: an honest contract, two fewer unreviewed strings. Unit tests to update: `planPolicy.test.ts:395`, the fixtures in `importFiles.ts:99`, `importMessages` typed tables. Alternative: keep it and document it as reserved (weaker). |
| 246-VERIFICATION / 246-HUMAN-UAT | Native review of the editor keys (127 per locale) in `adminApp.questions.json`; the answered-question editor walk-through | Same sheets (the `--since` export includes them); the walk-through stays human. |
| 245 | "The six non-English catalogues are drafts and need the usual native review" | Covered by the same sheets (all of `adminApp.questions` and `adminApp.kit`). |
| 241-VERIFICATION | One select/input/button look across pages; theme colours under v2.20 branding | Human; the branding check becomes possible only after v2.20 merges. |
| 243/244 | pgTAP and dev-seed re-runs (done in later phase gates: 247-16 `test:db` 4148 PASS) | Closed by the 248 DB gates; the CSV CLI smoke (244) can be run once in the gate plan. |
| 247 open product question | A project holding stored text in a locale it does not serve could not export; resolved by 247-17 (`unservedLocales: 'drop'`) | Docs must state the behaviour. |
| Planning | `phases/247-…/evidence/247-16-numbers.md` and STATE "Last full run on record" | Update STATE.md's "Last full run" to `248-full` at close. |

## Common Pitfalls

### Pitfall 1: Absence assertions that pass on an empty page
**What goes wrong:** `expect(page.getByText(draftName)).toHaveCount(0)` passes when the questions page fails to render.
**How to avoid:** always assert the published sibling's presence in the same view first, and the exact count where the UI shows one.
**Warning signs:** a red-first run that never goes red when the draft is temporarily published.

### Pitfall 2: OV011 when seeding answers to drafts
**What goes wrong:** the setup refuses to write a candidate answer to a question seeded `draft: true` (a draft, or a question in a draft category).
**How to avoid:** seed published, write the answers, then flip `draft` with the service-role client in the setup.

### Pitfall 3: Teardown prefix collision or overlap
**What goes wrong:** `playwright.config.ts` throws at load, so every project fails to list.
**How to avoid:** pick a prefix that no other teardown's `PREFIX` starts with or is a prefix of, declared as a plain `const PREFIX = '…'`.

### Pitfall 4: Perm chain tail moves
**What goes wrong:** appending to `PERM_CHAIN` changes `PERM_CHAIN_TAIL`, and README text that names `perm-candidate-editing` as "its last link" goes stale.
**How to avoid:** update `tests/README.md` § perm chain in the same commit.

### Pitfall 5: The error page shows a load's message verbatim
**What goes wrong:** replacing `'Not found'` with a bare `error(404)` still shows English (`"Error: 404"` in kit 3.4.0).
**How to avoid:** pass a translated message (precedent `error(500, t('error.default'))`), or exactly `String(status)` so `+error.svelte` translates it; verify in fi with the rendered scan.

### Pitfall 6: Cold Deno cache and stripped `DENO_CERT`
**What goes wrong:** `yarn lint:check` and `yarn test:unit` go red on `@openvaa/supabase#typecheck` and `edgeFunctionPins.test.ts` (247-16).
**How to avoid:** run `deno check .` in `apps/supabase/supabase/functions` (or `yarn workspace @openvaa/supabase typecheck`) once before the turbo gates.

### Pitfall 7: Stray `svelte-kit sync` output fails `format:check`
**What goes wrong:** untracked `frontend/.svelte-kit/` and `docs/.svelte-kit/` at the repo root (247-16).
**How to avoid:** move them to the scratchpad (never delete tracked files).

### Pitfall 8: Restacking mid-phase
**What goes wrong:** the operator's rule is never to merge or rebase mid-phase, and the full run must follow the last rebase.
**How to avoid:** if Q1 = restack, make it the phase's first plan, before any 248 code, then re-baseline: a restack changes project counts (akita's suite has moved), so `247-full` stops being the comparison point and a post-restack expectation is needed.

### Pitfall 9: A v2.20-owned file edited silently
**What goes wrong:** a merge conflict and a broken ownership contract.
**How to avoid:** if the front-page literal is fixed here, record it in STATE.md § v2.20 ownership as an exception row, as 240 did. Keep the English text identical ("Jobs Monitoring" is `adminApp.jobs.title` in `en`), so the E2E fixtures that find the admin home by that link name keep working.

## Code Examples

### AST literal survey (the measurement behind Pattern 2)
```javascript
// Source: scratch script run in this session against svelte/compiler (frontend's svelte)
const mod = await import(require.resolve('svelte/compiler'));
const parse = mod.parse ?? mod.default?.parse;            // ESM import exposes parse on default
const ast = parse(src, { modern: true });
// walk ast.fragment; skip keys 'attributes','instance','module','css','metadata','expression';
// report node.type === 'Text' with /\p{L}{2,}/u, and Attribute (aria-label|title|placeholder|alt|label|text|…)
// whose value array holds a Text with letters.
// Result over 68 Admin files: 1 finding — routes/admin/(protected)/+page.svelte:39 text="Jobs Monitoring"
```

### Perm setup with a candidate session (shape to copy)
```typescript
// Source: tests/tests/setup/perm/perm-disable-allow-open.setup.ts
await setupFromTemplate('perm-question-drafts', { extraTeardownPrefix: ['test-', 'e2e-perm-'] });
await registerAndStoreSession(page, {
  entityGrants: [{ entityType: 'candidate', externalId: `${PREFIX}cand-1` }],
  email: `${PREFIX}cand-1@test.openvaa.local`,
  password: TEST_PASSWORD,
  storageStatePath: STORAGE_STATE_PATH,
  acceptTermsOfUse: true
});
```

### Translated load error (precedent)
```typescript
// Source: apps/frontend/src/routes/(voters)/elections/+page.ts:33
if (!selectionData) error(500, t('error.default'));
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Server-side local adapter filtered drafts (`withoutDrafts`, 242-02) | Deleted with the static-file data mode (`f12ab7745`, akita SRV-1); drafts are filtered only by RLS and `get_questions` | Restack 2026-12-13 | Docs and skills must not mention a local-adapter draft path; MODEL-02's local-adapter arm is moot. |
| CSV/JSON only | XLSX is the Export dialog's default (247-15, `read-excel-file` 9.3.25 / `write-excel-file` 4.1.9, browser-only) | 2026-12-16 | The app-shared README's "later XLSX" is stale. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `t()` called in a `+page.server.ts` load resolves the request's locale (the voter precedent is a universal `+page.ts`) | Pattern 2 fixes | The 404/500 message could be English on the server render; fallback: throw `String(status)` so `+error.svelte` translates. |
| A2 | The Contestant App's questions and profile pages read questions through `get_questions` (Supabase provider), so drafts are absent for a candidate session | Pattern 1 | If some contestant surface reads the `questions` table directly, RLS still hides drafts for a candidate (no `project.edit_questions`); low risk. |
| A3 | No other teardown prefix starts with `e2e-perm-qd` | Pattern 1 | The config load throws, visible at once; choose another. |
| A4 | The 248 perm triad adds about 1 setup + 1 teardown + 3–5 spec tests, and the locale scans about 2–20 tests | CLOSE-04 deltas | Only affects the expectation arithmetic, which is generated, not hand-written. |

## Open Questions (for the operator) (RESOLVED)

1. **Restack onto akita's current tip before the close?**
   - What we know: akita is at `77965c408`, 328 commits past our restack base `42560169a`, with no new migration. It reworks i18n (vendored inlang plugins, a catalogue walker, instance overrides) and overlaps 22 of our files. The roadmap says CLOSE-04 re-checks "after the last rebase"; the only ordered restack ("`42560169a` or later") is done.
   - Recommendation: **no restack in 248 unless the operator orders it.** If ordered, it is the phase's first plan (merge, as before; never mid-phase), and the full-run baseline becomes a post-restack expectation instead of `247-full`.
   - RESOLVED: D-01 in `248-CONTEXT.md` (no restack in 248; close on today's base against `247-full`; 248-07 stops at its gate if a restack is ordered).
2. **The front page's hard-coded "Jobs Monitoring" (v2.20-owned file).** It is the one English literal an Admin page shows in fi/sv, so SC2 cannot be met without touching it.
   - Recommendation: change that one line to `t('adminApp.jobs.title')` (en text identical, so fixtures are unaffected) and record it as a second exception row in § v2.20 ownership, following 240's precedent. Alternative: leave it to v2.20 and accept SC2 as met "except the v2.20-owned front page".
   - RESOLVED: D-07 (change that one line, recorded as a second exception row; 248-02).
3. **Merge order with `feat/multi-tenant-foundations`** (`00038`, `00039`, pgTAP `84`; plus their new `00042`/`95`).
   - Recommendation: v2.21 merges first, since mtf is stacked on this branch at 246-18, and mtf renumbers `00038…00042` → `00040…00044` and pgTAP `84…95` → `85…96`. Operator decides; 248 records it and does not renumber.
   - RESOLVED: D-11 (recommend v2.21 first and multi-tenant renumbers; recorded in 248-07, no renumber here).
4. **v2.20's unannounced AdminNav Branding item (`0426f2985`).**
   - Recommendation: accept it and keep both items at merge; record it in STATE.md § Coordination items. No action in 248 code.
   - RESOLVED: D-11 (recorded as an observed boundary event in 248-07; the item is not removed).
5. **`refusals` field:** remove it (recommended) or document it as reserved. Claude's discretion; note it in the plan.
   - RESOLVED: D-09 (removed; 248-04).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker + local Supabase (`openvaa-local`) | DB gates, every E2E run | ✓ (containers up at research time) | Docker 29.9.3 | `openvaa-stack-up` from the repo root if down (after any `supabase stop --no-backup` or volume prune) |
| `openvaa-stack-up` | Stack start, Edge Function cache warm-up, `.env` fill | ✓ `/usr/local/bin` | — | Refill `.env` publishable and secret keys from `supabase status -o env` if blank |
| Node | Everything | ✓ | v24.21.0 | — |
| Yarn | Scripts | ✓ `/opt/node22/bin/yarn` | 4.x | — |
| Deno (npm devDependency) | `deno check .`, `edgeFunctionPins.test.ts` | ✓ `node_modules/.bin/deno` | pinned | Warm the cache with a standalone `deno check .` before turbo gates |
| Supabase CLI | `db:*` | ✓ `/usr/local/bin/supabase` | — | — |
| terraform / tofu | D-20 infra check (carry-over) | ✗ | — | `yarn test:unit:infra` (text assertions); the apply check stays human |
| CPUs | E2E workers | 4; `E2E_SLOW_HOST=1` → 3 workers, 180 s per test | — | `247-full` took 90.9 min |
| Stack lock | Shared stack | `/tmp/claude-0/openvaa-stack.lock` via `e2e-hold.sh` | — | — |

**Missing dependencies with no fallback:** none that block the phase. terraform affects only the human carry-over.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Playwright (E2E, `tests/playwright.config.ts`); Vitest (unit, per workspace); pgTAP (`yarn workspace @openvaa/supabase test:db`); Node guard scripts with self-tests |
| Config file | `tests/playwright.config.ts`; `apps/frontend/vitest.config.ts`; `scripts/vitest.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend test:unit src/lib/i18n/tests/translations.test.ts src/lib/admin/questions/import` and `node scripts/assert-admin-literals.mjs` |
| Targeted E2E | `bash $P248/scripts/e2e-hold.sh 248-<plan>-<state> <project>` (one project per run; the wrapper keeps only the last `--project`) |
| Full suite command | `bash $P248/scripts/e2e-hold.sh 248-full` (the final plan only) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CLOSE-01 | Management, editor and round trip on owned rows | e2e | `e2e-hold.sh 248-… admin-questions` | ✅ `admin-questions.spec.ts` (92) |
| CLOSE-01 | Draft question and question in a draft category absent for a voter, sibling present | e2e | `e2e-hold.sh 248-… perm-question-drafts` (with `data-setup-perm-question-drafts --no-deps` per the config's isolation note) | ❌ Wave 0: template, setup, teardown, spec |
| CLOSE-01 | Same for a candidate (questions list, profile) | e2e | same project | ❌ Wave 0 |
| CLOSE-01 | Admin publish → voter sees it; unpublish → gone | e2e | same project | ❌ Wave 0 |
| CLOSE-02 | Key and placeholder parity, untranslated detection, seven locales | unit | `yarn workspace @openvaa/frontend test:unit src/lib/i18n/tests/translations.test.ts` | ✅ |
| CLOSE-02 | No static English literal in Admin markup or `error()` messages | guard | `node scripts/assert-admin-literals.mjs` (+ `--self-test`) | ❌ Wave 0: script + fixture + `lint:check` wiring |
| CLOSE-02 | No English catalogue string rendered on Admin pages in fi/sv | e2e | `e2e-hold.sh 248-… admin-a11y-scan` (and `admin-questions` for the dialogs) | ❌ Wave 0: `englishLeakScan.ts` + `locale:` tests |
| CLOSE-02 | `refusals` removed: planner, messages and catalogue consistent | unit | `yarn workspace @openvaa/frontend test:unit src/lib/admin/questions/import src/routes/admin` | ✅ (update `planPolicy.test.ts`, fixtures) |
| CLOSE-03 | Docs build, links, navigation | build/unit | `yarn workspace @openvaa/docs check && yarn workspace @openvaa/docs validate:links && yarn workspace @openvaa/docs test:unit && yarn format:check` | ✅ tooling; ❌ content |
| CLOSE-03 | Skills accurate | manual review | reviewer reads the diffs against the code; comment-hygiene does not apply to `.claude/` | manual |
| CLOSE-04 | Numbers and boundary re-check | script/manual | `git fetch origin` + `git ls-tree` per ref; diffs of owned files | manual record (`248-numbers.md`) |
| CLOSE-04 | Green complete full run equal to the expectation | e2e | `e2e-hold.sh 248-full`; `project-pins.mjs tests/e2e-runs/248-full <projects> --baseline tests/e2e-runs/247-full` | ✅ scripts to copy |

### Sampling Rate
- **Per task commit:** the quick unit command plus the relevant guard.
- **Per plan close:** one targeted green `e2e-hold.sh` run per touched project, red-first records for new tests, and `project-pins.mjs` against `247-full`.
- **Phase gate:** all tree and DB gates, then `248-full` green and equal to the generated expectation, before `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `packages/dev-seed/src/templates/e2e/perm/perm-question-drafts.ts` and its registration in `templates/index.ts`. Covers CLOSE-01.
- [ ] `tests/tests/setup/perm/perm-question-drafts.{setup,teardown}.ts`, the `PERM_CHAIN` entry, and the `tests/README.md` paragraph and table rows.
- [ ] `tests/tests/specs/perm/perm-question-drafts.spec.ts`.
- [ ] `scripts/assert-admin-literals.mjs` + `scripts/fixtures/assert-admin-literals.input.svelte` + `.violations`, wired into `lint:check`.
- [ ] `tests/tests/utils/englishLeakScan.ts` + the `locale:` tests.
- [ ] `phases/248-…/scripts/` copies of `e2e-hold.sh`, `project-pins.mjs` (baseline `247-full`), `applied-gate.sh`, `measure.mjs` and `voter-grep.mjs`.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (no auth change) | — |
| V3 Session Management | no | — |
| V4 Access Control | yes (re-proved) | RLS draft arms on `project.edit_questions`; `get_questions` excludes drafts for every caller; the new E2E proves it from anon and candidate sessions |
| V5 Input Validation | yes (unchanged) | zod interchange schemas in `@openvaa/app-shared`; server re-parse in `commitImport`; the `refusals` removal must not weaken the commit-time checks |
| V6 Cryptography | no | — |
| V7 Error handling / information leak | yes | Error pages and banners show catalogue text, never raw `err.message`; the refusal banners name no candidate (246/247 rule) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Draft content leaking to the public before publication | Information disclosure | RLS + `get_questions`; E2E observation (new) beside pgTAP 80 |
| Raw server error text in UI (`err.message`) | Information disclosure | Map to catalogue keys (Pattern 2 fixes) |
| Test datasets leaking across projects | Tampering (test integrity) | Prefix uniqueness enforced at config load; `runTeardownAsserted` |

## Sources

### Primary (HIGH confidence, read in this session)
- `.planning/workstreams/admin-content/{ROADMAP,REQUIREMENTS,STATE}.md`, `restack/RESTACK.md`, `phases/24{0..7}-*/…-VERIFICATION.md`, `246-HUMAN-UAT.md`, `247-08-SUMMARY.md`, `247-CONTEXT.md`, `evidence/247-16-{numbers,gates,full-run}.md`
- `tests/playwright.config.ts` (`dataTriad`, `PERM_CHAIN`, `PERM_CHAIN_ANCHOR`, prefix checks), `tests/tests/specs/admin/admin-questions.spec.ts`, `tests/tests/setup/perm/*`, `tests/README.md`
- `tests/e2e-runs/247-full/summary.json` (1140/1140, 140 projects, admin-questions 92, wall clock 90.9 min)
- `apps/frontend/src/lib/i18n/tests/translations.test.ts`, `apps/frontend/messages/README.md`, `apps/frontend/scripts/translation-review/reviewScope.ts`, `scripts/assert-i18n-catalog-namespaces.mjs`, `scripts/assert-admin-kit-markup.mjs`
- `apps/frontend/src/routes/+error.svelte`, `hooks.server.ts` `handleError`, `node_modules/@sveltejs/kit` 3.4.0 `error()`
- `routes/admin/(protected)/questions/importActions.server.ts`, `lib/admin/questions/import/planPolicy.ts`, `importPlan.type.ts`, `messages/en/adminApp.import.json`
- `apps/docs/src/routes/(content)/**` (admin-app, data-import-and-deletion, seed-data), `.claude/skills/{database,components,data}/*`, `packages/app-shared/README.md`, `packages/dev-seed/README.md`
- `git fetch` + `git ls-tree` / `git log` / `git diff` on `origin/feat/voter-production-readiness` `5fa1bc683`, `origin/akita-ship-wip` `77965c408`, `origin/feat/multi-tenant-foundations` `4fc3bd9a5`

### Secondary / Tertiary
- None. No web sources were needed; the phase introduces no external technology.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. All tools are in the repo and were used by phases 241–247.
- Architecture (perm triad, guard + scan): HIGH for the mechanisms (copied from working siblings); MEDIUM for exact test counts (A4).
- Pitfalls: HIGH. Each is drawn from a recorded incident in 247-16 or from code read here.
- CLOSE-04 numbers: HIGH as of 2026-12-16 fetch; the remotes move daily, so re-fetch at the gate plan.

**Research date:** 2026-12-16
**Valid until:** 2026-12-23 (three active remote branches moved within this session; re-run the number re-check at close regardless)

# Phase 248: Question Management End to End — Sign-off and Docs - Context

**Gathered:** 2026-12-16 (planner, from the orchestrator's decisions; mode `yolo`, no discuss-phase)
**Status:** Ready for execution

<domain>
## Phase Boundary

Prove the v2.21 milestone end to end, complete its strings, document it, and close it on a green full suite with the v2.20 boundary intact (CLOSE-01 … CLOSE-04). No new product feature. The research (`248-RESEARCH.md`) holds the gap analysis every decision below rests on.
</domain>

<decisions>
## Implementation Decisions

### Base and baseline
- **D-01:** No restack onto `origin/akita-ship-wip` in this phase (recommended; the operator confirms on a card). The phase closes on today's base. The full-run baseline is `tests/e2e-runs/247-full` (1140 passed, 140 projects, present in this container). If the operator orders a restack before 248-06 starts, 248-06 stops at its first task: the restack becomes its own plan, inserted before the close, and the baseline becomes a post-restack expectation.

### CLOSE-01 — end-to-end proof
- **D-02:** The management, editor and CSV/JSON round-trip half of CLOSE-01 is the existing `admin-questions` project (92 tests in `247-full`, owned rows under `test-e2e-admin-questions-`). No new management test is written; 248-06 traces it.
- **D-03:** New perm-chain triad `perm-question-drafts` (dev-seed template, setup, teardown, spec; prefix `e2e-perm-qdrafts-`) proves that a draft question, a question in a draft category and a draft info question never reach a voter or a candidate. Every absence is paired with a shown published sibling in the same view. An Admin App publish and unpublish of a question and of a category reaches the anonymous voter, and the seeded draft state is restored in `finally`. The template seeds every question published; the setup writes the candidate's answers through the template and then flips `draft` with the service role (OV011 refuses an answer to a draft).
- **D-04 (planner's choice, Claude's discretion):** the triad is inserted as the **first** `PERM_CHAIN` entry, not appended. A targeted `--project perm-question-drafts` run then pulls only `PERM_CHAIN_ANCHOR` and its dependencies, not the whole chain, and `PERM_CHAIN_TAIL` (with the README text that names it) is unchanged. Each perm setup clears the whole `e2e-perm-` family before seeding, so the position does not change any other link's state. The cost is that every comment and README line naming `perm-1e1cg1co` as the first link or head is rewritten in 248-01.

### CLOSE-02 — strings
- **D-05:** Two layers, two plans. (A, 248-02) `scripts/assert-admin-literals.mjs`, an AST guard over the Admin scope (`svelte/compiler` `parse(..., { modern: true })`, tracked files, self-test fixture, wired into `lint:check` beside `assert:admin-kit-markup`). (B, 248-03) A rendered fi/sv scan helper `tests/tests/utils/englishLeakScan.ts` (scanned namespaces `adminApp.`, `common.`, `error.`, `components.`; data regions excluded by test id; a commented seed-text allowlist) used by new `locale:` tests: two in `admin-a11y-scan` (fi, sv; the nine protected pages) and one in `admin-questions` (fi; the editor, the new-question page, the category page, the new-category page, the import preview, the export dialog and the 404 page of an unknown question).
- **D-06:** Fix the Admin App's English leaks: the eight `error(404, 'Not found')` / `error(500, 'Internal server error')` calls in the four question routes and the contestant page become `t('error.404')` / `t('error.500')` (248-02); the question-info and argument-condensation banners stop showing `'Unknown error'` / a raw `err.message` and show a catalogue string in their own namespace (248-03).
- **D-07:** The v2.20-owned Admin front page: only the line `text="Jobs Monitoring"` changes, to `text={t('adminApp.jobs.title')}` (the English text is identical, so fixtures that find the admin home by that link name keep working). It is recorded as a second exception row in STATE.md § v2.20 ownership, as Phase 240's was.
- **D-08:** Native review of the non-English strings stays a human item. The fi and sv review sheets are generated with `translation-review:export --locale <fi|sv> --since 146c14b1d`; da, et, fr and lb have no tool and are listed in `248-HUMAN-UAT.md`.
- **D-09 (247 verification warning, 248-04):** remove `checkImport`'s always-empty `refusals` field: the reply field, `ImportRefusal`, the planner input, the `refused_invalid` / `refused_category` issue codes and their seven-locale catalogue keys. The commit-time `refusedInvalid` banner stays.

### CLOSE-03 — docs and skills
- **D-10:** Write the research's gap table (docs site 248-05, skills and READMEs 248-06): a Questions section on the docs site's Admin App page, a new docs page for the question interchange format v1, the `draft` key and `admin_import_questions` on the data-import page, an optional publishers' pointer; the `database` skill (migration 00039, pgTAP 84, Freshness Record), the `components` skill (question-management components), one `data` skill sentence on drafts, `packages/app-shared/README.md` (import patch, `#CLEAR`, formula neutralising, unserved locales, XLSX shipped), a re-read of `packages/dev-seed/README.md`.

### CLOSE-04 — close
- **D-11:** Re-check migration and pgTAP numbers and the v2.20 boundary against the current remote tips (`origin/feat/voter-production-readiness`, `origin/akita-ship-wip`, `origin/feat/multi-tenant-foundations`). v2.20's Branding `NavItem` in `AdminNav.svelte` (`0426f2985`) is recorded as an observed boundary event for the operator and is **not** removed. The multi-tenant-foundations collision (`00038`, `00039`, pgTAP `84`, plus their newer files) is recorded with the recommendation that v2.21 merges first and multi-tenant-foundations renumbers; **no renumber in this phase**.
- **D-12:** The final plan (248-07) runs every gate, then one complete full E2E run judged against `247-full` plus the summed 248 deltas, then writes the milestone-close readiness record.

### Execution environment and rules
- **D-13:** Cloud container. `openvaa-stack-up` from the repo root before any DB or E2E command; if `.env`'s `SUPABASE_SECRET_KEY` or `PUBLIC_SUPABASE_PUBLISHABLE_KEY` is empty or a placeholder, refill it from `supabase status -o env` (never print a value). `deno check .` in `apps/supabase/supabase/functions` before turbo gates. `E2E_SLOW_HOST=1` gives 3 workers; a full run takes about 1.5 h.
- **D-14:** Commits with explicit paths and the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01SWZj9FzFfhgxWJ6CnLvsvR`; no model ids anywhere else; push after every commit with `git pull --rebase origin feat/admin-content-editing && git push origin HEAD:feat/admin-content-editing`; never stash, never force-push. Plans run one at a time on the main tree.

### Claude's Discretion
The spec's exact case split, key names inside each page's own namespace, docs page placement under `developers-guide`, the guard's rule names.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/248-RESEARCH.md` — gap analysis, patterns, numbers table, carry-overs
- `.planning/workstreams/admin-content/STATE.md` § v2.20 ownership — the binding ownership table
- `.planning/workstreams/admin-content/phases/247-question-import-and-export/247-16-PLAN.md` and `evidence/247-16-*.md` — the close procedure this phase repeats
- `tests/playwright.config.ts` — `dataTriad`, `PERM_CHAIN`, `PERM_CHAIN_ANCHOR`, the teardown-prefix checks
- `tests/e2e-runs/247-full/summary.json` — the baseline
</canonical_refs>

<deferred>
## Deferred Ideas

- Restack onto akita's current tip (operator's call, D-01).
- Renumbering either branch against multi-tenant-foundations (operator's call at merge, D-11).
- Audit trail of question edits, the rest of the "Admin UI, first update" todo, a rolled-back server dry run (REQUIREMENTS § Future).
</deferred>

---

*Phase: 248-question-management-end-to-end-sign-off-and-docs*
*Context gathered: 2026-12-16*

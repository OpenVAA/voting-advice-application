---
phase: 240-admin-component-audit-and-library-decision
plan: 02
subsystem: admin-app components
tags: [audit, bits-ui, bundle, css, skills]
requirements-completed: [KIT-01]
provides:
  - 240-AUDIT.md: every Admin control by pattern with its kit replacement, Phase 241's checklist
  - the bits-ui verdict (none) with a per-control evidence table
  - a repeatable app.css / voter-chunk baseline
  - .claude/skills/components/admin-kit.md, linked from SKILL.md
affects: [241, 245, 246, 247, 248]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/240-admin-component-audit-and-library-decision/240-AUDIT.md
    - .claude/skills/components/admin-kit.md
  modified:
    - .claude/skills/components/SKILL.md
    - .claude/skills/components/context-reactivity.md
key-decisions:
  - "bits-ui: none. Zero ad-hoc popovers/menus/comboboxes today; every known need of 245–247 has an accessible native, DaisyUI or in-repo form (shared Select's WAI combobox, fieldset checkbox groups, sortable.svelte.ts, disclosure for row actions). No ESLint boundary is added (D-06)."
  - "Measurement reads the adapter output (build/server/nodes/*.js imports + stylesheets), not .vite/manifest.json, which a concurrently started dev server deletes"
completed: 2026-12-12
---

# Phase 240 Plan 02: Audit and library decision (KIT-01) Summary

**Every Admin control is inventoried by pattern with its `file:line` and kit replacement; `bits-ui` is not adopted, on evidence; the baseline is `app.css` 188,070 B raw / 30,748 B gzip and a voter JS closure of 1,916,663 B raw / 584,551 B gzip (86 files), with no `bits-ui` anywhere in the client build.**

## Task Commits

1–3. Audit, measurement and verdict, skill note — `1a5d0a42b` `docs(240-02): admin component audit, bits-ui decision and the admin-kit skill note`

## Results

- 240-AUDIT.md: 24 `##` sections (pattern sections Button, Text input, Select, Textarea, Checkbox and radio, Dialog, Table, Status and alert, Tabs, Menu/popover/dropdown, Empty state, Pagination, Form-error display, Multilingual input, Loading, Badge/card/stats, Page shell; plus Reuse candidates, bits-ui decision, Measurement, Findings outside the kit, Phase 241 checklist, and a per-file index of all 35 scope files + AdminNav).
- Recorded greps and counts (scope `find routes/admin lib/admin -name '*.svelte'`, 35 files, tree `bc53df3f1`): raw `btn` class 16, `<button` 12, `<input` 48 (12 text/file + 1 multilingual + 8 checkbox + 3 radio + 24 hidden), `<select` 10, `<textarea` 4, `Modal` 5, `ButtonWithConfirmation` 11, `Button` 37, `aria-live` 7, alert/status 16, `alert()` 2, menus/popovers/comboboxes/`<dialog>` 0. Each list in the audit matches its grep.
- Verdict: none. `admin-kit.md` carries the kit list, the verdict's reasons, the baseline and the rules.
- `bash .claude/scripts/audit-skill-links.sh components`: exit 0 (64 checked, 0 dangling).

## Baseline (build of `8a68b5fa6`)

| Measure | Files | Raw | Gzip |
|---|---|---|---|
| `app.css` (root layout stylesheets) | 2 | 188,070 | 30,748 |
| All client CSS | 4 | 188,578 | 31,080 |
| Voter JS closure | 86 | 1,916,663 | 584,551 |
| Admin-only JS | 37 | 225,840 | 76,917 |
| All client JS | 244 | 2,371,665 | 757,703 |

## Deviations

- The plan and research said 34 scope files; the tree has 35 (19 + 16). The audit uses 35.
- The plan's manifest-based measurement was replaced by the adapter-output method (above): the `.vite/manifest.json` was deleted by another agent's dev server minutes after the build.
- Two citations in the components skill that predate this phase were dangling (`lib/testing/axe.ts` written without its `apps/frontend/src/` prefix; `taskState.tasks`, a symbol): the first was given its full path and the second an allow marker, so the link audit exits 0 as the plan requires.
- No E2E run: this plan changes no product code, spec or fixture.

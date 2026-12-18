---
phase: 240
slug: admin-component-audit-and-library-decision
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-12
---

# Phase 240 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (unit), svelte-check (typecheck), Playwright (E2E) |
| **Config file** | `apps/frontend/vite.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/lib/routes/routeConsistency.test.ts` |
| **Full suite command** | `flock /tmp/claude-0/openvaa-stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/240-full --no-db-reset --no-watch` |
| **Estimated runtime** | quick ~20 s; targeted `admin-contestants` run ~5–10 min; `admin-access`/`perm-closed-project` pull long chains; full ~42 min |

---

## Sampling Rate

- **After every task commit:** the quick unit command, plus `yarn workspace @openvaa/frontend check` for a `.svelte` change
- **After every plan:** one targeted `--project` E2E run per affected project (CLAUDE.md ruling 2026-11-09)
- **Phase end:** one complete, non-void, green full run judged against the last full run on record with summed deltas
- **Max feedback latency:** 60 s for unit/typecheck

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 240-01-01 | 01 | 1 | KIT-05 | — | N/A | E2E (red first) | `flock … e2e-run.sh --run-dir tests/e2e-runs/240-01-red --no-db-reset --no-watch --project admin-contestants --grep "menu:"` | ✅ spec exists | ⬜ pending |
| 240-01-02 | 01 | 1 | KIT-05 | T-240-01 | nav offers no link to a missing page | unit + typecheck + E2E green | `vitest run src/lib/routes/routeConsistency.test.ts`; `check`; `e2e-run.sh … --project <p>` for admin-contestants, admin-nomination-review, admin-account-flows, admin-access, perm-closed-project | ✅ | ⬜ pending |
| 240-02-01 | 02 | 2 | KIT-01 | — | N/A | doc reconciliation | the audit's recorded grep commands reproduce its counts | ❌ created by task | ⬜ pending |
| 240-02-02 | 02 | 2 | KIT-01 | T-240-02 | no `bits-ui` in voter chunks | build + manifest script | recorded in `240-AUDIT.md` § Measurement | ❌ created by task | ⬜ pending |
| 240-02-03 | 02 | 2 | KIT-01 | — | N/A | skill link audit | `bash .claude/scripts/audit-skill-links.sh components` | ✅ | ⬜ pending |
| 240-03-01 | 03 | 3 | KIT-01, KIT-05 | — | N/A | source assertion | `grep -n "Owner" .planning/workstreams/admin-content/STATE.md` | ✅ | ⬜ pending |
| 240-03-02 | 03 | 3 | KIT-01, KIT-05 | — | N/A | E2E full | full suite command above | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements (`createNavMenu` and `messageOf` already exist).

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The audit is complete enough to serve as Phase 241's migration checklist | KIT-01 | completeness of a document is judged by reading; the recorded greps make the raw-control part mechanical | re-run the audit's grep block; every hit appears in a pattern section |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s (unit/typecheck)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-12

---
phase: 262
plan: 06
requirements: [TEN-01, TEN-02, TEN-03, TEN-04, TEN-06]
status: complete
completed: 2026-12-13
---

# 262-06 Summary: E2E on the integrated tip

Run by the orchestrator on `feat/multi-tenant-foundations` at `363314e97` (phases 262, 263 and 264 merged), on a quiet host.

- `yarn db:reset` applied 29 migrations; `public.project_domains` exists.
- Full run `tests/e2e-runs/264-full`: **1034 passed**, 0 failed, 0 did not run, exit 0, no void marker. This one run serves phases 262, 263 and 264.
- Consent-free invocation `tests/e2e-runs/264-full-consent-free`: 7 passed, exit 0.
- Delta for this phase: 0, as expected. The whole delta of the run (+6 against 1028) is Phase 264's `auth-service-contract` spec.

**Deviation.** The plan's seven separate targeted runs were not made; the full run on the integrated tip covers every project they name.

**Baseline.** A run on the unchanged tip, `tests/e2e-runs/262-baseline-2`, was red: `contestant-journey` › "full contestant journey end-to-end" hit its 240 s ceiling and 530 tests did not run, with the host's load average near 15 from three executors working at once. The same test passed in `264-full`. The load is the likely cause and was not proven; no code was changed for it.

**Carried forward.** Migration `00029` must be renumbered at the next rebase. The suspended state for signed-in grant holders, a suspended-project E2E spec and the literal `projectClosed` member wait for the XC-4 fix.

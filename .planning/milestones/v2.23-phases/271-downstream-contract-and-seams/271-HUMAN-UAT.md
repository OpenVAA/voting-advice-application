---
status: partial
phase: 271-downstream-contract-and-seams
source: [271-VERIFICATION.md]
started: 2026-12-20T19:19:27Z
updated: 2026-12-20T19:48:30Z
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  gap_snapshot: "partial::scenarios=0"
---

## Current Test

[deferred by the operator on 2026-12-20; revisit before milestone close (Phase 274)]

## Tests

### 1. Merge judgement calls from the 2026-12-20 move onto akita-ship-wip
expected: Each accepted or sent back: Support in ADMIN_FEATURE_PAGES (shown on the Admin home and in the nav); argument condensation offers the project's own locales; bodySizeHandle exemptions keyed by the [[project=uuid]] route ids; rpcRefusalOf calls pass ['forbidden', 'invalid']; ImportRow names a row from any locale's text (271-12-SUMMARY.md § Pending operator review)
result: deferred (operator, 2026-12-20: review later; does not block Phase 272/273); 2026-12-22: left for the milestone close, no answer in the Phase 274 round

### 2. Phase 271's close choices and executor choices
expected: Each accepted or sent back, notably the out-of-plan fixes 96ef43754 and a88ddaa02; admin-account-flows as a fourth scoped run and titles compared with --list on the tip; $extension/$extension-server as Vite aliases; hrefFor deciding host vs single mode from page.params.project; projectChoices failing closed outside host mode; the CLAUDE.md wording applied in aee7de343 (271-12-SUMMARY.md § Pending operator review and § Executor choices)
result: deferred (operator, 2026-12-20: review later; does not block Phase 272/273); 2026-12-22: left for the milestone close, no answer in the Phase 274 round

### 3. Visual check of the downstream seams
expected: With the fixture overlay (OPENVAA_INSTANCE_DIR=tests/downstream-fixture/instance yarn dev), /admin/ext/overview on a phone and a desktop, light and dark: the downstream nav entry sits after upstream's entries and before the language selection; the project selection sits above the signed-in group and reads as part of the menu; the fixture page's tables and banner use the Admin kit's look
result: deferred (operator, 2026-12-20: review later; does not block Phase 272/273); 2026-12-22: left for the milestone close, no answer in the Phase 274 round

## Summary

total: 3
passed: 0
issues: 0
pending: 0
skipped: 3
blocked: 0

## Gaps

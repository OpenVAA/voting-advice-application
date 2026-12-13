# Phase 244 deferred items

Out-of-scope discoveries made while executing Phase 244's plans. Not fixed here.

## From 244-03

- **`apps/frontend/src/lib/components/labelWrap.test.ts` fails on the branch** ("the label wrap rule > is not copied into any component as a utility beside `label`"). It lists `apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte` and `FormField.svelte`, which Phase 241's `eac400c41` (241-01, admin kit FormField and CheckboxGroup) added. Seen in the frontend's whole unit suite on 2026-12-13 at `21c641351`; 244-03 touches neither file. Owner: Phase 241.
- **One `@openvaa/dev-seed` unit run showed 2 failed and 9 skipped tests in one file** while the shared stack was likely being reset by a parallel worktree; the three runs after it were 1288/1288 green. The failing titles were not captured. If it recurs, capture the titles: a file whose tests skip without the stack and fail during a reset points at a stack-dependent test outside a hold.

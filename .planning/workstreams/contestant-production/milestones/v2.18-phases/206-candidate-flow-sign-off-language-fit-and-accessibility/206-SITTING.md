# Phase 206: the sitting

The operator's block of plan 206-10, as held. The agenda's parts, in order:

1. **Native review hand-back.** Sheets `206-review/fi.csv` and `206-review/sv.csv`, with `206-review/README.md` and `206-review/shots/`. Returned: no text changes (OD-206-10-2), so no `fi.returned.csv` / `sv.returned.csv` is kept and plan 11 applies nothing.
2. **The walk** in `206-WALK.md`: fi then en, keyboard then screen reader, sections 1–11 and carried rows C.1–C.20. Setup: `yarn tsx tests/scripts/manual-walk-setup.ts`; afterwards `--teardown` and `--check`.
3. **Browser-suggested passwords** (Chrome, Firefox, Safari and a password manager on set-password and reset, plus C.7–C.9): skipped by operator decision (OD-206-10-1).
4. **Visual and edge sign-off** (P200-a, P200-b): C.1 and C.2, with the four baselines in `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/`.
5. **Rulings 1 and 2** in `206-WALK.md` § Rulings.

Privacy: no passwords, codes, mailed URLs or names are written into any file.

**Pack currency.** The sheets were exported at `18be0dbeb`. By HEAD `8ffec9705`, 22 in-scope fi/sv catalogue and mail files had changed (88 insertions, 30 deletions), but the sheets were not re-exported because the review returned no corrections. Strings added since the export are not covered by this review; they fall under the todos the gap round closes or keeps open (CONTEXT § Todos).

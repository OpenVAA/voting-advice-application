# Phase 190.1 deferred items (out of scope of the plan that found them)

- **190.1-01, 2026-11-30:** `yarn format:check` exits 1 on one file no plan of this phase has touched:
  `apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md` (last changed by `27a691549`,
  "fix(scripts): refuse a legacy JWT in SUPABASE_SECRET_KEY before it fails a run"). Prettier reports code style
  issues in it; every file 190.1-01 changed passes. Fix: `yarn workspace @openvaa/docs prettier --write` on that
  page, in whichever plan next edits the docs site, or at phase close.
  **Closed by 190.1-02, 2026-11-30:** the page reformatted with the docs workspace's Prettier (table padding only),
  since 190.1-02 is the next plan that edits the docs site; `yarn format:check` exits 0 after it.

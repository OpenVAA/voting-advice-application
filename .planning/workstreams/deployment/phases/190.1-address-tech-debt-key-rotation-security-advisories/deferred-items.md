# Phase 190.1 deferred items (out of scope of the plan that found them)

- **190.1-01, 2026-11-30:** `yarn format:check` exits 1 on one file no plan of this phase has touched:
  `apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md` (last changed by `27a691549`,
  "fix(scripts): refuse a legacy JWT in SUPABASE_SECRET_KEY before it fails a run"). Prettier reports code style
  issues in it; every file 190.1-01 changed passes. Fix: `yarn workspace @openvaa/docs prettier --write` on that
  page, in whichever plan next edits the docs site, or at phase close.
  **Closed by 190.1-02, 2026-11-30:** the page reformatted with the docs workspace's Prettier (table padding only),
  since 190.1-02 is the next plan that edits the docs site; `yarn format:check` exits 0 after it.

- **190.1-10, 2026-11-30:** Supabase CLI 3.3.0 prints, on every command that loads `config.toml`,
  `WARN: auth.email.enable_signup is deprecated and will be removed in v4, use auth.email.enabled instead.` and the
  same for `auth.sms.enable_signup`. The keys still work in v3 with their old meaning (the provider switch). Fix: rename
  both to `enabled` in `apps/supabase/supabase/config.toml`, together with the readers that pin the key by name:
  `scripts/assert-auth-signup-closed.mjs` (its `[auth.email] enable_signup = true` requirement and its fixtures),
  `apps/supabase/README.md`, the authentication and email pages of the docs site, the `database` skill, and the
  staging root README's hosted-settings row. Not done in 190.1-10: outside its files, and the assertion is a security
  guard that deserves its own change.

# API Coverage — Supabase Management API (API keys, function secrets, logs, advisors) and the npm bulk advisory endpoint

> Full coverage by default. Opt-outs are explicit, reasoned decisions.

The phase calls these external endpoints from evidence scripts (plans 03, 05, 11, 12) and from `yarn audit:deps` (plan 02). The rows below are the capabilities of those endpoint families that bear on the phase's work.

| capability | decision | reason |
|---|---|---|
| `api-keys.list` (`GET /v1/projects/{ref}/api-keys?reveal=false`) | INTEGRATE | |
| `api-keys.reveal` (`GET /v1/projects/{ref}/api-keys?reveal=true`) | INTEGRATE | |
| `api-keys.create-publishable` (`POST /v1/projects/{ref}/api-keys`, `type: publishable`) | INTEGRATE | |
| `api-keys.create-secret` (`POST /v1/projects/{ref}/api-keys`, `type: secret`, `secret_jwt_template`) | INTEGRATE | |
| `api-keys.delete` (`DELETE /v1/projects/{ref}/api-keys/{id}`) | INTEGRATE | |
| `api-keys.update` (rename or edit a key) | OPT-OUT | not needed: a rotation creates a key under a new name and deletes the old one; no key is ever edited |
| `api-keys.legacy` (read or toggle the legacy keys) | OPT-OUT | explicitly out of scope: the legacy keys are switched by Terraform's `legacy_api_keys_enabled` (phase 189.1.2); the probe already reads their state |
| `secrets.list` (`GET /v1/projects/{ref}/secrets`, names only) | INTEGRATE | |
| `secrets.create` / `secrets.delete` | OPT-OUT | explicitly out of scope: Terraform's `supabase_edge_function_secrets.this` is the one writer of the function secrets (D-04) |
| `analytics.logs-query` (`GET /v1/projects/{ref}/analytics/endpoints/logs`) | INTEGRATE | |
| `advisors.security` (`GET /v1/projects/{ref}/advisors/security`) | INTEGRATE | |
| `advisors.performance` | OPT-OUT | not needed: D-02 reads the security advisor only |
| `npm.advisories-bulk` (`POST registry.npmjs.org/-/npm/v1/security/advisories/bulk`) | INTEGRATE | |

# v2.21 stack sweep — secret scan

Scope: every line `git diff origin/akita-ship-wip...HEAD` adds, `.planning/` included (166,335 added lines across 935 paths, swept at 738b4a239), plus the changed path names. Method: an independent regex sweep, one rule at a time, over the added lines with their file and line number. No off-the-shelf scanner (gitleaks, trufflehog, detect-secrets) is installed in this environment, so this is the only scanner; a second, independent one should run before the planning slice is published.

The scan file and this record carry no matched values: a hit is identified by file and line.

## Path names

| Rule | Hits | Judgement |
| --- | --- | --- |
| `.env`, `credentials`, `*.pem`, `*.key`, `id_rsa`, `*.p12`, `settings.local.json` | 1: `.env.example` | Template only. The branch adds one commented line, `# BODY_SIZE_LIMIT=16M`, with its description. No value of any key. |

## Content rules

| Rule | Pattern (summary) | Hits | Judgement |
| --- | --- | --- | --- |
| JWT | `eyJ…` header and payload segments | 0 | — |
| Supabase secret key | `sb_secret_` followed by a value | 0 | — |
| Supabase publishable key | `sb_publishable_` followed by a value | 0 | — |
| `service_role` | the word | 39 | All are the Postgres role name: `GRANT … TO service_role`, `set_config('role', 'service_role', true)` in pgTAP, and prose in the database skill, migrations and planning records. None sits next to a token-shaped string (checked: no 32+ character token on any of the 39 lines other than SQL identifiers and file names). |
| AWS access key id | `AKIA` / `ASIA` + 16 | 0 | — |
| AWS secret | `aws_secret_access_key`, `AWS_SECRET_ACCESS_KEY=` + value | 0 | — |
| Private key | `-----BEGIN … PRIVATE KEY-----` | 0 | — |
| GitHub token | `gh[pousr]_` + 30 | 0 | — |
| Slack token | `xox[baprs]-` | 0 | — |
| Google API key | `AIza` + 35 | 0 | — |
| Stripe key | `sk_live_` / `sk_test_` | 0 | — |
| Anthropic / OpenAI key | `sk-ant-…`, `sk-…` 32+ | 0 | — |
| Postgres URL with password | `postgres://user:pass@` | 0 | — |
| URL with credentials | `https://user:pass@` | 0 | — |
| Hosted Supabase project ref | `<20 letters>.supabase.co` | 0 | — |
| `.env` assignment of a secret | `SUPABASE_SECRET_KEY=`, `SERVICE_ROLE_KEY=`, `IDENTITY_CALLBACK_SERVER_SECRET=`, `*CLIENT_SECRET=`, `*API_KEY=`, `*PASSWORD=`, `LLM_*KEY=` with a value | 0 | — |
| Bearer token | `Bearer` + 20 | 0 | — |
| Generic secret literal | `secret/password/token/api_key` `=`/`:` a 12+ character quoted literal | 1: `apps/frontend/src/lib/admin/questions/import/importMessages.test.ts:145` | A translation-key assertion naming the interchange clear token (`near_clear_token`), not a credential. |
| Password literal | `password:` + quoted value | 1: `tests/tests/specs/admin/admin-a11y-scan.spec.ts:59` | A per-run password built from `randomUUID()` for an account the spec creates on the local stack; no fixed value. |
| Long mixed-case tokens | 40+ characters of `[A-Za-z0-9+/_-]` with upper, lower and digits | 5 distinct | One `sha512-…` integrity hash in `yarn.lock` (public package checksum); two path fragments (`SB/migrations/00036_admin_reorder_questions`, `SB/tests/database/83-admin-reorder-questions`); two E2E external ids (`test-e2e-base-qu-info-…Categorical`). None is a secret. |

## Result

No secret, key, token or `.env` content is in the diff. The repository's local `.env` (filled by `openvaa-stack-up` with the local stack's keys) is untracked and was neither printed nor committed.

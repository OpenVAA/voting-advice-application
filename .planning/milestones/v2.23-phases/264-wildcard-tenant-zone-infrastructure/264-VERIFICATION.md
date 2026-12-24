---
phase: 264-wildcard-tenant-zone-infrastructure
verified: 2026-12-13T16:25:42Z
status: gaps_found
score: 8/10 must-haves verified
overrides_applied: 1
gaps:
  - truth: "The wildcard redirect entries admit only the confirm page of a one-label subdomain of the zone, and no host outside it"
    status: failed
    reason: "Measured on the running local auth service (GoTrue v2.198.0): the service matches the pattern against the raw redirect string, and `?` is not a separator, so the `*` in the host also matches `<dotless-host>?<anything without a dot or slash>`. `http://evil-host?x.localhost:5173/auth/confirm` and `http://0xC0000201?x.localhost:5173/auth/confirm` are both admitted; a browser reads the second as the public address 192.0.2.1. The entries that pin a literal host do not have this property, so the host wildcard this phase adds is what opens it."
    artifacts:
      - path: "apps/supabase/supabase/config.toml"
        issue: "Line 200 adds `http://*.localhost:5173/auth/confirm` and `http://*.localhost:5173/*/auth/confirm`; the comment at lines 194-199 says the host stays pinned to one label, which the measurement contradicts"
      - path: "infra/modules/supabase/settings.tf"
        issue: "Lines 26 and 31-33 emit `https://*.<tenant_zone>` with each callback path: the same form on a hosted project once `tenant_zone` is set"
      - path: "tests/tests/specs/auth/tenant-redirect-wildcard.spec.ts"
        issue: "Lines 88-105: the four refusal tests cover two labels, another path, another port and a suffix host; none asks about a host that ends at `?`"
      - path: "infra/README.md"
        issue: "Line 706 states the entries admit exactly one label under the zone; `infra/modules/supabase/variables.tf:33` and the hosted-settings and authentication docs pages say the same"
      - path: "apps/supabase/supabase/functions/_shared/signInLink.ts"
        issue: "Lines 109-125: `isRedirectAdmitted` compares the origin and path of the answer with those of the URL asked, so it reports an escaped URL as admitted. Harmless today (the URL asked is built from the configured `SITE_URL`), unsafe the day a tenant host from a request is asked this way"
    missing:
      - "Refusal tests in the `auth-service-contract` spec for `http://<dotless>?x.localhost:5173/auth/confirm` and the hex-address form (red today), so the boundary is measured, not assumed"
      - "A decision by the operator: keep the host wildcard and state in config.toml, infra/README.md, variables.tf and the two docs pages that the allow list is not a host boundary; or change the redirect form"
      - "A written rule for Phases 265 and 272: a tenant host taken from a request is checked against `project_domains` before any link or redirect is built for it, never against the allow list alone"
      - "Two rows in 264-HUMAN-UAT.md § Criterion 4 asking the hosted service the same two forms"
human_verification:
  - test: "Apply a tenant zone to a real deployment in the order of infra/README.md § Applying a tenant zone, and fill in 264-HUMAN-UAT.md steps 1 to 7 and observations A1 to A10"
    expected: "Each expected observation in the table holds; the single domain keeps serving; `origin.<domain>` without the origin secret still answers 403"
    why_human: "No cloud apply was made. Every AWS and hosted-Supabase behaviour is proven against mock providers and under Node only"
  - test: "Roadmap criterion 4: ask the hosted auth service the four `redirect_to` values of 264-HUMAN-UAT.md § Criterion 4 for a label nobody configured"
    expected: "The two confirm-page rows are admitted with no settings change; the two near misses are refused"
    why_human: "Operator touchpoint by the roadmap's own wording; pending"
  - test: "Ask the hosted auth service `https://evil-host?x.<zone>/auth/confirm` and `https://0xC0000201?x.<zone>/auth/confirm`"
    expected: "Refused (the site address). Admitted means the hosted service has the hole measured locally"
    why_human: "The hosted service's version is not the local one and cannot be asked from here"
  - test: "With `tenant_zone` unset, run `terraform plan` on the staging AWS and Supabase roots against their real state"
    expected: "No changes"
    why_human: "The no-diff proof here is a mock-provider capture and a reading of the diff; the real state was not planned against"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: gaps_found
---

# Phase 264: Wildcard Tenant Zone Infrastructure Verification Report

**Phase Goal:** The infrastructure can put any subdomain of a dedicated tenant zone in front of the one frontend service, with its host intact and its sign-in links admitted, while today's single-domain deployment plans unchanged.
**Verified:** 2026-12-13T16:25:42Z
**Status:** gaps_found
**Re-verification:** No, initial verification
**Tree verified:** `feat/multi-tenant-foundations` at `252d5d765` (the E2E tip `363314e97` plus one commit that touches `.planning/` only)

**How this was verified.** Terraform, Docker, the stack and E2E were not run, as instructed. Terraform truths rest on (a) reading the module diff against the base `a3e7cdd7f`, (b) the executor's raw captures and gate logs in `/tmp/claude-0/s/153270912476/scratchpad/tf264/`, which I compared byte for byte myself, and (c) the fact that no file under `infra/modules`, `infra/envs` or `infra/bootstrap` changed between the 264 branch tip `23d449729` and HEAD. Node tests and the parity gate I ran. The redirect boundary I measured by asking the already-running local auth service, read-only, with an invalid token.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | With a tenant zone set, the module plans one wildcard name on the one viewer certificate, one wildcard alias and wildcard A/AAAA records whose only target is the distribution (SC 1) | VERIFIED | `infra/modules/frontend-service/edge.tf:4-7` (`viewer_names`), `:15` (SAN), `:30` (validation record per name), `:81` (aliases), `:173-185` (`tenant_wildcard`, alias to the distribution only). Asserted in `tests/frontend_service.tftest.hcl` run `tenant_zone`; `gates-p04/test-modules.log`: `run "tenant_zone"... pass`, `Success! 55 passed, 0 failed.` |
| 2 | With it unset, the single-domain deployment plans with no change (SC 1) | VERIFIED (mock plan; real state is a human item) | Unset, `viewer_names` is `[var.domain]`, the SAN is `null`, the function has `count = 0`, the association and the wildcard records iterate over nothing (`edge.tf:15,69,125-126,174`). The roots gain a variable and one pass-through line, no output. `tf264/aws-before.plan.json` and `aws-after.plan.json` are byte-identical (53766 bytes); so are the `supabase`, `roles` and `bootstrap` pairs; the control `aws-mutated.plan.json` differs. No root sets `tenant_zone` (no match in any `terraform.tfvars` or `deployments.auto.tfvars.json`). |
| 3 | The CloudFront Function writes the viewer host into `x-forwarded-host`, overwriting any viewer value; a test shows a viewer value does not survive (SC 2) | VERIFIED | `infra/modules/frontend-service/viewer-host.js:2-11` assigns a fresh `{ value }` object (so a `multiValue` list goes too) and deletes the header when there is no `Host`. `infra/scripts/viewer-host-function.test.ts:83-106` asserts it on the module's own file; `:130-146` shows the planted set-only-if-absent variant fails. `edge.tf:74` deploys `file("${path.module}/viewer-host.js")`; `:125-132` associates it at `viewer-request` on the default behaviour only. I ran `yarn test:unit:infra`: 30 files, 990 passed. |
| 4 | The origin-secret rule that makes the header trustworthy is unchanged with a tenant zone | VERIFIED | Run `tenant_zone` asserts the 403 default action, the `x-origin-verify` rule and the CloudFront prefix list (`frontend_service.tftest.hcl`, last assert of the run). The `/_app/immutable/*` behaviour has no origin request policy (`edge.tf:105-113`), so no viewer header reaches the origin there. |
| 5 | The Supabase module emits the wildcard redirect entry for the tenant zone, `settings.tftest.hcl` asserts it, and `config.toml` carries an equivalent (SC 3) | VERIFIED (in the accepted form: one wildcard host, two pinned paths) | `infra/modules/supabase/settings.tf:26,29-33`; four-entry literal at `tests/settings.tftest.hcl:132`, two-entry pin at `:115`; `apps/supabase/supabase/config.toml:200`. Red on the old expression per `tf264/red-02-t1.log`; `test-modules.log`: supabase 22 passed. `yarn assert:hosted-settings-parity` exit 0 (run by me). |
| 6 | A new `*.localhost` subdomain's confirm page is admitted by the running local auth service; red before the stack restart, green after | VERIFIED | `tests/e2e-runs/264-red-auth-contract/results.json`: 6 expected, 2 unexpected, the two failures are the two "admits a new subdomain" tests. `264-green-auth-contract`: 8 expected, 0 unexpected. My own probe: `http://tprobe1.localhost:5173/auth/confirm` and `/fi/auth/confirm` are admitted. |
| 7 | The deploy role gains exactly the certificate name, the wildcard record name and the one function statement, and nothing when unset | VERIFIED | `infra/modules/pipeline-roles/deploy-policies.tf:443,497-514,560`; ARN `function/${local.frontend_name}-viewer-host` matches the module's `${local.name}-viewer-host` (asserted as `openvaa-staging-viewer-host`). `roles-before.plan.json` equals `roles-after.plan.json` (510080 bytes, rendered policy JSON, empty noise set). `test-modules.log`: 23 passed. |
| 8 | **The wildcard redirect entries cannot admit a host outside the zone or a path other than the confirm page** | **FAILED** | See § The redirect boundary. |
| 9 | With `tenant_zone` unset a viewer's own `x-forwarded-host` reaches the origin, and nothing reads it | VERIFIED | It does reach the origin (`Managed-AllViewerExceptHostHeader`, `edge.tf:56-58,123`, no function). `git grep -i "HOST_HEADER\|PROTOCOL_HEADER\|x-forwarded-host"` outside tests, docs and planning finds one reader: `apps/frontend/src/routes/api/diagnostics/+server.ts:11`, an allow-listed echo that answers 404 unless `DEPLOYMENT_DIAGNOSTICS` is `true` (`:41`) and makes no decision from the value. The task environment has no `HOST_HEADER` (`task-environment.json`), `ORIGIN` is required (`:22-25`), and `flowConformance.test.ts:215` forbids the header name in the `account-access` function. |
| 10 | A sign-in link to a subdomain that did not exist when the settings were applied is admitted on a real deployment (SC 4) | UNCERTAIN (operator, pending) | Nothing was applied. `264-HUMAN-UAT.md` is `status: pending` with every observation blank. |

**Score:** 8/10 truths verified (1 failed, 1 pending the operator)

### The redirect boundary (truth 8)

Asked of the running local auth service (`GET /auth/v1/verify?token=not-a-token&type=magiclink&redirect_to=…`, redirects not followed; `GET /auth/v1/health` reports GoTrue `v2.198.0`). A `Location` on the requested URL means admitted; `http://127.0.0.1:5173` means refused.

| `redirect_to` | Answer |
| --- | --- |
| `http://tprobe1.localhost:5173/auth/confirm` | admitted (intended) |
| `http://tprobe1.localhost:5173/fi/auth/confirm` | admitted (intended) |
| `http://a.b.localhost:5173/auth/confirm` | refused |
| `http://tprobe1.localhost:5173/evil`, `/fi/en/auth/confirm`, `/auth/confirm/../../evil` | refused |
| `http://tprobe1.localhost:9999/auth/confirm`, `https://tprobe1.localhost:5173/auth/confirm` | refused |
| `http://tprobe1.localhost.evil.test:5173/auth/confirm` | refused |
| `http://tprobe1.localhost:5173@evil.test/auth/confirm`, `http://evil.test/x.localhost:5173/auth/confirm`, `http://evil-host#x.localhost:5173/auth/confirm` | refused |
| `http://3221225985?x.localhost:5173/auth/confirm` (decimal address), `http://[2001:db8::1]?x.localhost:5173/auth/confirm` | refused |
| **`http://evil-host?x.localhost:5173/auth/confirm`** | **admitted**: `Location: http://evil-host?x.localhost:5173/auth/confirm#error=…` |
| **`http://evil-host:5173?x.localhost:5173/auth/confirm`** | **admitted** |
| **`http://localhost?x.localhost:5173/auth/confirm`** | **admitted** |
| **`http://0xC0000201?x.localhost:5173/auth/confirm`** | **admitted**; a browser parses the host `0xC0000201` as 192.0.2.1 |
| `http://tprobe1.localhost:5173//auth/confirm` | admitted (same host, path `//auth/confirm`) |
| `http://evil.test/auth/confirm` | refused |

**Mechanism.** The service matches the pattern against the redirect string as sent. `.` and `/` are separators, `?` is not. So the `*` of `http://*.localhost:5173/auth/confirm` also matches `evil-host?x`: the host is then `evil-host` and everything from `?` on is a query. The service refuses a purely decimal address and an address literal, but not a hexadecimal one, which gives any public IPv4 address as a dotless host. An entry with a literal host cannot be escaped this way, so this arrives with the host wildcard.

**Reach today.** Low, and none on a hosted project until `tenant_zone` is set:

- the auth service mails nothing of its own (no-op Send Email hook), and no social provider is enabled in `infra/modules/supabase/hosted-settings.json`, so no flow of the service carries a valid token to a caller-chosen `redirect_to`;
- `account-access` builds every mailed link from the configured `SITE_URL` and nothing a request carries (`apps/supabase/supabase/functions/_shared/signInLink.ts:6`, `account-access/index.ts:494`);
- on a hosted project the scheme is pinned to `https`, so the attacker's address needs a certificate a browser trusts;
- every local stack restarted on this branch has the hole now (`config.toml:200`), on loopback only.

**Why it is still a gap.** The phase's own text claims a closed boundary: `config.toml:194-199` ("the `*` in the host stands for one label … The scheme, the port and the path stay pinned"), `infra/README.md:706` ("the entries admit exactly one label"), `infra/modules/supabase/variables.tf:33` ("exactly one label in front of the zone is admitted"). The measurement contradicts each. The later phases of this milestone make a tenant host a per-request value; code that then asks the allow list whether a host is a tenant host gets "yes" for an attacker's address, and `isRedirectAdmitted` (`signInLink.ts:109-125`) would agree, because it compares the parsed origin and path of the answer with those of the URL it asked.

**This may be acceptable to the operator as documented residue.** To accept it, correct the claims first, then add to this file's frontmatter:

```yaml
overrides:
  - must_have: "The wildcard redirect entries cannot admit a host outside the zone or a path other than the confirm page"
    reason: "The allow list is not the host boundary: no flow carries a token to a caller-chosen redirect, and a tenant host from a request is checked against project_domains"
    accepted_by: "{name}"
    accepted_at: "{ISO timestamp}"
```

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `infra/modules/frontend-service/viewer-host.js` | the function's code | VERIFIED | 11 lines; the file the Node test runs and `edge.tf:74` deploys |
| `infra/scripts/viewer-host-function.test.ts` | Node test and planted-variant control | VERIFIED | 9 cases, green in my run |
| `infra/modules/frontend-service/edge.tf` | function, wildcard record, SAN, alias | VERIFIED | see truths 1 to 4 |
| `infra/modules/frontend-service/outputs.tf` | `viewer_aliases`, `viewer_host_function_name` | VERIFIED | `:87-95`, read by `infra/envs/example/aws/tests/plan.tftest.hcl` |
| `infra/modules/frontend-service/variables.tf` | `tenant_zone` with both validations | VERIFIED | `:16-31`: bare lower-case DNS name, strictly under `domain`; six refusal runs pass |
| `infra/modules/supabase/settings.tf`, `outputs.tf`, `variables.tf` | redirect list, `redirect_allow_list`, `tenant_zone` | VERIFIED, with the gap of truth 8 | The module's `tenant_zone` is held to a name form only; that it lies under the deployment's domain is held by `infra/scripts/tenantZone.ts` (`outside-domain`, `origin-not-domain`), not by the module |
| `infra/modules/pipeline-roles/deploy-policies.tf`, `variables.tf`, `outputs.tf` | three grants, absent when null | VERIFIED | truth 7 |
| `infra/bootstrap/variables.tf`, `main.tf` | `tenant_zone = optional(string)`, pass-through, under-domain validation | VERIFIED | `variables.tf:47,102-107`, `main.tf:104` |
| `infra/scripts/tenantZone.ts`, `tenantZone.test.ts` | three-places-agree check | VERIFIED | green in `yarn test:unit:infra` (990 passed) |
| `scripts/assert-hosted-settings-parity.mjs` | tenant-zone rule | VERIFIED | exit 0 on the tree |
| `infra/scripts/probe/checks.mjs`, `expected.mjs` | four-entry expectation when set | VERIFIED (stubbed settings only) | `checks.mjs:424-428`, `expected.mjs:63-65`; the hosted probe was never run |
| `apps/supabase/supabase/config.toml` | `*.localhost` pair after the three entries | VERIFIED, with the gap of truth 8 | `:200` |
| `tests/tests/specs/auth/tenant-redirect-wildcard.spec.ts` | six API-level tests | VERIFIED, incomplete | wired at `tests/playwright.config.ts:706`; lacks the `?` forms |
| `infra/README.md` § Tenant zone | apply order, unobserved behaviours named | VERIFIED, one false claim | `:640-810`; `:706` is contradicted by the measurement |
| `264-HUMAN-UAT.md` | operator checklist | VERIFIED as a checklist; all observations pending | |

### Key Link Verification

| From | To | Via | Status |
| --- | --- | --- | --- |
| `edge.tf:74` | `viewer-host.js` | `file("${path.module}/viewer-host.js")` | WIRED |
| `viewer-host-function.test.ts:15` | `viewer-host.js` | reads and evaluates the module's file | WIRED |
| `infra/envs/{staging,example}/aws/main.tf` | module variable | `tenant_zone = var.tenant_zone` | WIRED |
| `infra/envs/{staging,example,scratch}/supabase/main.tf` | module variable | `tenant_zone = var.tenant_zone` | WIRED |
| `infra/bootstrap/main.tf:104` | `pipeline-roles` | `tenant_zone = each.value.tenant_zone` | WIRED |
| `deploy-policies.tf:512` | `edge.tf:71` | the same `<name_prefix>-<environment>-viewer-host` | WIRED |
| `playwright.config.ts:706` | the spec | `testMatch` of `auth-service-contract` | WIRED |
| the spec | `config.toml:200` | `GET /auth/v1/verify` with `redirect_to` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Infra unit tests | `yarn test:unit:infra` | 30 files, 990 passed | PASS |
| Hosted-settings parity gate | `yarn assert:hosted-settings-parity` | exit 0 | PASS |
| Unset plan identity | `cmp` of the four before/after capture pairs | all identical; mutated control differs | PASS |
| Full E2E on the integrated tip | `tests/e2e-runs/264-full/results.json` | 1034 expected, 0 unexpected, 0 skipped; exit 0; head `363314e97`; not void | PASS |
| Red then green | `264-red-auth-contract`, `264-green-auth-contract` | 2 unexpected / 6 expected; then 8 expected | PASS |
| Redirect near misses | probes of the running auth service | four escapes admitted | FAIL |
| `terraform test` | not run (instructed) | read from `tf264/gates-p04/*.log`: 55 / 23 / 22, plan-examples 2 / 1 / 2, bootstrap 12 | SKIP |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| INFRA-01 | 264-01, 264-03 | Wildcard certificate, alias and DNS; the single domain plans unchanged | SATISFIED in code and mock plan; hosted apply pending | Truths 1, 2, 7 |
| INFRA-02 | 264-01, 264-03 | The viewer host reaches the app in `x-forwarded-host`, written by a CloudFront Function, a viewer value overwritten | SATISFIED in code and under Node; AWS behaviour unobserved (A1 to A3) | Truths 3, 4 |
| INFRA-03 | 264-02, 264-04, 264-05 | One wildcard redirect entry, `config.toml` equivalent, assertion updated, a new subdomain needs no settings change | PARTIAL | Emitted, asserted and observed locally (truths 5, 6); the entry admits hosts outside the zone (truth 8); the hosted observation is pending (truth 10) |

`REQUIREMENTS.md:341-343` records all three as "Built and tested; hosted apply pending", which matches. No orphaned requirement.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | --- | --- | --- | --- |
| `apps/supabase/supabase/config.toml` | 194-199 | A comment asserting a property the service does not have | Blocker (truth 8) | Tells the next reader the host is pinned |
| `infra/README.md` | 706 | The same claim | Blocker (truth 8) | |
| `infra/modules/supabase/variables.tf` | 33 | The same claim in a variable description | Warning | |

No `TBD`, `FIXME`, `XXX`, `TODO` or placeholder in the files this phase changed.

### Notes (not gaps)

1. **The distribution's own `*.cloudfront.net` name.** A request to it carries that name as `Host`, so the function writes it into `x-forwarded-host`. Phase 265 must answer 404 for it like any unknown host.
2. **`Host` is copied as received.** Whether CloudFront lower-cases it or strips a port before the function sees it is unobserved; Phase 265 should normalise before the lookup.
3. **`//auth/confirm` is admitted on a tenant host** (the `*` of the second entry matches an empty segment). Same host; whether the `localhost` pair that predates this phase does the same was not asked.
4. **Plan 264-05 deviation:** `invitation-contract` and `invitation-landing` were not run separately; the full run covers them.
5. **`yarn test:unit` is red on this branch for an unrelated reason:** `apps/frontend/src/lib/components/labelWrap.test.ts` fails, as `deferred-items.md` item 1 says. I reran it: 1 failed. No commit since the base touches the files it names.

### Human Verification Required

1. **First apply of a tenant zone.** Follow `infra/README.md` § Applying a tenant zone and record steps 1 to 7 and A1 to A10 in `264-HUMAN-UAT.md`. Expected: every row's expected observation. Why human: no cloud apply was made.
2. **Roadmap criterion 4.** The four `redirect_to` rows of `264-HUMAN-UAT.md` § Criterion 4, asked of the hosted service for a label nobody configured. Expected: two admitted, two refused, no settings change in between. Why human: operator touchpoint.
3. **The escape on the hosted service.** Ask it `https://evil-host?x.<zone>/auth/confirm` and `https://0xC0000201?x.<zone>/auth/confirm`. Expected: refused. Why human: the hosted version cannot be asked from here.
4. **Real no-diff plan.** `terraform plan` on the staging AWS and Supabase roots with `tenant_zone` unset. Expected: no changes. Why human: only a mock-provider plan was compared.

### Gaps Summary

One gap, one root cause. The infrastructure half of the goal is built and proven as far as mocks, Node and the local stack can prove it: the wildcard certificate, alias and records, the function that overwrites a viewer's `x-forwarded-host`, the deploy role's grants, the three-places-agree check, and an unchanged plan when the input is unset. With the input unset a viewer's `x-forwarded-host` does reach the origin, and nothing but an off-by-default diagnostic echo reads it.

The gap is the redirect form. A wildcard in the host of a redirect entry does not confine the host: the local auth service admits `http://<dotless-host>?x.localhost:5173/auth/confirm`, including a hexadecimal IPv4 address that a browser resolves to any public address. Nothing in the application carries a token to such a URL today, so this is not an exploitable hole in the tree as it stands. It is a false boundary that the phase documents as a real one, in a milestone whose next phases start taking the tenant host from the request. It needs a measured refusal test, corrected text, and a rule that the tenant host is checked against `project_domains`, or the operator's explicit acceptance through an override.

Roadmap criterion 4 and every AWS behaviour remain the operator's, pending.

---

_Verified: 2026-12-13T16:25:42Z_
_Verifier: Claude (gsd-verifier)_

## Operator ruling on the gap (2026-12-13)

Keep the wildcard and do not trust it alone. The gap is accepted as documented residue, with these changes made after this report:

- The false "exactly one label" claims are corrected in `config.toml`, `infra/README.md`, `infra/modules/supabase/variables.tf` and `settings.tf`, and the two docs pages.
- `isRedirectAdmitted` refuses a requested URL that is more than its own origin and path, with unit tests for the query-mark and hexadecimal forms, seen failing without the check.
- `264-HUMAN-UAT.md` § Criterion 4 gains the two forms as record-only rows, and its note for Phase 265 gains the rule; ROADMAP Phase 270 criterion 2 carries it for mailed links, and Phase 272 criterion 2 already checks `project_domains`.

No refusal test was added to the `auth-service-contract` project: the auth service cannot be made to refuse these forms.

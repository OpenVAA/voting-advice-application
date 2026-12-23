# Phase 264: Wildcard Tenant Zone Infrastructure - Research

**Researched:** 2026-12-13
**Domain:** Terraform (AWS CloudFront, ACM, Route 53, IAM; Supabase hosted settings), local Supabase `config.toml`
**Confidence:** HIGH for the repository's shape and its test harness (read and run here); MEDIUM for the Supabase glob semantics (documented and read in source, not observed on the hosted project); LOW for three AWS behaviours that could not be read because `docs.aws.amazon.com` is not an allowed host in this session (listed in § Assumptions Log)

No `264-CONTEXT.md` exists, so there are no locked user decisions beyond the roadmap, the requirements and the operator rulings. Where this document chooses between options it says so and logs the choice in § Open Questions.

## Summary

**Conclusions first.**

1. **One new input, `tenant_zone`, in three places.** A string, default `null`, on the `frontend-service` module, the `supabase` module and the `pipeline-roles` module (through the bootstrap deployment map). Unset, every expression collapses to today's value, so the plan is unchanged. Set, the frontend module adds a wildcard name to the one viewer certificate, a wildcard alias, wildcard `A`/`AAAA` records and a CloudFront Function; the Supabase module adds the wildcard redirect entries.
2. **All of this can be validated and tested here with no cloud account.** Terraform 1.17.2 (the version CI pins) downloads from `releases.hashicorp.com`. The registry (`registry.terraform.io`) is blocked, but the three providers the lock files pin download from allowed hosts into a filesystem mirror. With that, every credential-free CI check ran green in this session: `terraform fmt -check`, `validate` of 8 roots, the three module test suites (48, 18 and 16 runs), the three example-root plans and the bootstrap test (10 runs).
3. **The deploy role cannot apply a tenant zone today.** Its IAM policies allow certificates for exactly two names, records at exactly three name patterns, and no CloudFront Function action (`infra/modules/pipeline-roles/deploy-policies.tf:437-444`, `:527-543`, `:380-498`). INFRA-01 and INFRA-02 therefore need a `pipeline-roles` and bootstrap change too, or the first pipeline deploy with `tenant_zone` set fails with AccessDenied part-way through an apply. The roadmap's "264 is `infra/` and `config.toml` only" still holds; this is inside `infra/`.
4. **The redirect entry should keep the path pinned.** Emit `https://*.<tenant_zone>` joined with the two existing callback paths (two list entries, one wildcard host), not `https://*.<tenant_zone>/**`. The repository's own hosted-settings parity gate was run against both local forms on a scratch copy of `config.toml`: the path-pinned pair passes unchanged, the `/**` form fails. The AUDIT's other candidate, `/**/auth/confirm`, cannot match the unprefixed `/auth/confirm` at all. This reads INFRA-03's "one wildcard redirect entry" as "one wildcard host, a list that does not grow per project"; it is the one judgement in this research that the operator should confirm (§ Open Questions 1).
5. **`HOST_HEADER`/`PROTOCOL_HEADER` belong to Phase 265, not here.** Adding an entry to `task-environment.json` forces a value into every root's `terraform.tfvars` (a module precondition), into `.env.example`, and into the downstream deployment, which breaks "single-domain plans unchanged". The CloudFront Function is inert for the application until Phase 265 reads the header.
6. **Both negative controls can be shown offline.** The function's code is a file that a vitest test runs under Node with a viewer-supplied `x-forwarded-host`; the redirect assertion is a `terraform test` run written before the code change and seen failing on the old single-origin list. A third, the local wildcard entry, can be observed red then green on the running local auth service.

**Primary recommendation:** add `tenant_zone` (null by default) to the three modules and their roots, keep every tracked `terraform.tfvars` unset, prove "unset means no change" by diffing the mock-provider plan of `infra/envs/example/aws` before and after, and hand the operator a written apply order: bootstrap, then the AWS root, then the Supabase root.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INFRA-01 | Wildcard tenant zone: one wildcard viewer certificate, one wildcard alias, wildcard DNS only at the distribution; the single-domain deployment plans with no change | § Current shape (frontend-service), § Pattern 1 (the conditional resources), § Pattern 4 (deploy role), § Negative controls (plan-equivalence diff) |
| INFRA-02 | A CloudFront Function writes the viewer host into `x-forwarded-host`, overwriting a viewer-sent value; `Host` is not forwarded | § Pattern 2 (function, runtime, association), § The origin request policy question, § Negative controls (Node unit test) |
| INFRA-03 | The Supabase module emits the wildcard redirect entry; `settings.tftest.hcl` updated; local `config.toml` equivalent for `*.localhost` | § Current shape (supabase), § Pattern 3 (the entry, glob semantics, the test), § Gates that read the redirect list |

Context only, not implemented here: RES-01 (deployment hosts, the central host), RES-03 (`HOST_HEADER`/`PROTOCOL_HEADER`, Phase 265), TEN-01 (the subdomain label is one lowercase DNS label, with a reserved list that includes `origin`, Phase 262).
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Failing E2E tests are a cardinal failure; no flaky exemption; "did not run" counts as failed; a void run is not evidence.
- Inside a phase, plans make targeted `tests/scripts/e2e-run.sh ... --project <p>` runs only; the phase's end makes one full run (here the orchestrator, on the integrated tip).
- In this cloud session Docker is not started at boot: run `openvaa-stack-up` from the repo root before any `yarn db:*`, `yarn dev` or E2E run, and again after a `supabase stop`.
- Hosted Supabase settings have one writer, the Terraform module `infra/modules/supabase`. Never the dashboard, never `supabase config push`.
- Comment hygiene applies under `infra/`, `apps/`, `packages/`, `tests/`: no history, no planning references, nothing addressed to a reviewer. `yarn assert:comment-hygiene` gates part of it.
- Never commit secrets or `.env` files.
- Check the code review checklist (`.agents/code-review-checklist.md`).
- Standing rules of the roadmap: a guard or test counts only once it has been seen failing; single-project deployments keep working unchanged; no phase may require `OpenVAA/deploy-nuortenvaalikone` to change a setting.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Wildcard TLS name and alias | CDN (CloudFront + ACM us-east-1) | DNS (Route 53) | The viewer certificate and aliases live on the distribution; DNS only points at it |
| Carrying the viewer host to the app | CDN (CloudFront Function, viewer-request) | Load balancer (origin-secret rule keeps the header trustworthy) | The origin request policy drops `Host`; only the edge knows the viewer host |
| Reading the host as the request origin | Frontend server (adapter-node) | — | Phase 265, not this phase |
| Admitting a tenant's confirm page | Auth service (GoTrue allow list) | Terraform Supabase module / local `config.toml` | The allow list is the auth service's own check; `account-access` asks it rather than re-implementing it |
| Permission to create the above | IAM (bootstrap root, `pipeline-roles`) | — | The deploy role is scoped by name; new names need new grants |

## Current shape (question 1)

### `infra/modules/frontend-service`

| File:line | What is there now |
|-----------|-------------------|
| `variables.tf:11-14` | `var.domain`, "the name of a public hosted zone in this account" |
| `origin.tf:4-7` | `data.aws_route53_zone.this`, looked up by `name = var.domain`. Every record of the module goes into this one zone |
| `main.tf:62-64` | `local.name`, `local.origin_domain = "origin.${var.domain}"`, `local.origin_header_name = "x-origin-verify"` |
| `edge.tf:4-13` | `aws_acm_certificate.viewer` in `us-east-1`, `domain_name = var.domain`, no alternative names, `create_before_destroy` |
| `edge.tf:21-30` | `aws_route53_record.viewer_validation`, `for_each = toset([var.domain])`, keyed by certificate name |
| `edge.tf:48-50` | `data.aws_cloudfront_origin_request_policy.all_viewer_except_host` (`Managed-AllViewerExceptHostHeader`) |
| `edge.tf:59-128` | `aws_cloudfront_distribution.this`: `aliases = [var.domain]` (`:63`), one origin with the `x-origin-verify` custom header (`:69-84`), one ordered behaviour for `/_app/immutable/*` (`:87-95`), the default behaviour with the policy above and no function (`:98-106`), `viewer_certificate` (`:117-121`) |
| `edge.tf:131-143` | `aws_route53_record.apex`, `A` and `AAAA` aliases of `var.domain` to the distribution |
| `origin.tf:10-40` | The origin certificate for `origin.<domain>` in the root's region, with its validation record |
| `origin.tf:81-114` | Listener default action 403; one rule forwards only requests carrying the origin secret |
| `main.tf:23-58`, `service.tf:62-75` | The task environment built from `task-environment.json`; a precondition fails the plan when any active `source: "value"` entry has no value in `environment_values` (`main.tf:58`, `service.tf:67-70`) |
| `task-environment.json:21-38` | `ORIGIN` (required), `ADDRESS_HEADER`, `XFF_DEPTH`. No `HOST_HEADER`, `PROTOCOL_HEADER` or `PORT_HEADER` entry |
| `waf.tf:10` | The one existing "optional by null" precedent: `count = var.relay_rate_limit == null ? 0 : 1` |
| `outputs.tf:72-75` | `url = "https://${var.domain}"` |
| `tests/frontend_service.tftest.hcl` | 48 runs with mocked AWS providers. `run "cdn"` (`:813-890`) pins aliases, certificate name, one validation record and the apex records. The mock certificates carry a fixed one-name `domain_validation_options` (`:38-50`, `:86-98`) |

### `infra/modules/supabase`

| File:line | What is there now |
|-----------|-------------------|
| `variables.tf:22-30` | `var.public_origin`, validated as `^https://[^/?#\s]+$` |
| `hosted-settings.json:40` | `"redirect_callback_paths": ["/auth/confirm", "/*/auth/confirm"]` |
| `settings.tf:26-29` | `auth_origin = { site_url = var.public_origin, uri_allow_list = join(",", [for p in local.hosted.redirect_callback_paths : "${var.public_origin}${p}"]) }` |
| `settings.tf:39-46` | `local.auth = merge(local.hosted.auth, …, local.auth_origin, local.auth_smtp)` |
| `function-secrets.tf:25` | `SITE_URL = var.public_origin` for the Edge Functions (unchanged by this phase; EDGE-02 is Phase 270) |
| `tests/settings.tftest.hcl:13` | `mock_provider "supabase" {}` |
| `tests/settings.tftest.hcl:103-118` | `site_url == var.public_origin`; and the allow-list assertion, which recomputes the module's own expression (`:114-116`). It cannot fail on a single-origin list because it is the single-origin list |
| `.terraform.lock.hcl` | Tracked; `supabase/supabase` pinned `= 1.11.0`. CI inits this module `-lockfile=readonly` |

### Roots under `infra/envs/`

| Root | Relevant lines |
|------|----------------|
| `staging/aws` | `main.tf:59-90` passes every module input; `terraform.tfvars:9` `domain = "staging.openvaa.org"`, `:30` `ORIGIN = "https://staging.openvaa.org"`; `variables.tf:21-24` |
| `example/aws` | Same wiring, stand-in values; `tests/plan.tftest.hcl` plans the whole root against mocks (40 planned resources, observed here) |
| `staging/supabase`, `example/supabase`, `scratch/supabase` | `main.tf` passes `public_origin`; `terraform.tfvars:9` (staging) `public_origin = "https://staging.openvaa.org"` |
| `staging/dns-mail`, `example/dns-mail` | `module "dns_zone"` creates the one delegated zone named `var.domain` (`staging/dns-mail/main.tf:39-43`, `modules/dns-zone/main.tf:13-21`). Applied by hand |
| `bootstrap` | `deployments.auto.tfvars.json` holds `hosted_zone_id` and `domain` per deployment (`staging`, and the downstream's `nuorten-2027`); `main.tf:102-103` passes them to `pipeline-roles`; `variables.tf:39-52` is the object type |

`infra/scripts/rootCopies.test.ts` holds every copy of a root to staging's: `variables.tf` (and `outputs.tf` for `aws`) byte for byte, `main.tf` apart from its header and backend. **A variable added to a staging root must be added identically to the example root, and for `supabase` to the scratch root.**

### The variable to add, and what becomes conditional

`tenant_zone`, `type = string`, `default = null`, in each of the three modules. Validation: a lower-case DNS name with no scheme, no wildcard and no trailing dot. In the frontend and pipeline modules also: a strict subdomain of `var.domain` (`endswith(var.tenant_zone, ".${var.domain}")`), so its records live in the hosted zone the module already reads and the deploy role is already scoped to (see § Open Questions 2).

**`frontend-service`, with `tenant_zone` set:**

| Resource | Change |
|----------|--------|
| `aws_acm_certificate.viewer` | `subject_alternative_names = ["*.${var.tenant_zone}"]` (null when unset). The certificate is replaced, new before old |
| `aws_route53_record.viewer_validation` | `for_each` over the certificate's names: `var.domain` and `*.<tenant_zone>`. The existing key `var.domain` keeps its address |
| `aws_cloudfront_distribution.this` | `aliases` gains `*.<tenant_zone>`; the default behaviour gains one `function_association` (dynamic block) |
| `aws_cloudfront_function.viewer_host` | New, `count` 0 or 1 |
| `aws_route53_record.tenant_wildcard` | New, `for_each` over `A` and `AAAA` (empty set when unset), `name = "*.${var.tenant_zone}"`, alias to the distribution |

Nothing else changes: the origin certificate, the load balancer, the listener rule, the apex records, the WAF and the task are untouched. The central host (Admin App and bank-ID callback) is a reserved label inside the tenant zone, so the wildcard certificate, alias and record already cover it; it needs no resource of its own in this phase.

**`supabase`, with `tenant_zone` set:** only the string `uri_allow_list` inside `supabase_settings.this.auth` grows. `site_url` and `SITE_URL` stay `public_origin`.

**`pipeline-roles`, with `tenant_zone` set:** three policy documents gain values or a statement (§ Pattern 4). Unset, the policy JSON must be byte-identical to today's.

## Standard Stack

### Core

| Tool | Version | Purpose | Evidence |
|------|---------|---------|----------|
| Terraform | 1.17.2 | Every root and module (`required_version = "~> 1.17"`) | [VERIFIED: codebase] `.github/workflows/main.yaml:944-947` pins `terraform_version: 1.17.2`; installed here from `releases.hashicorp.com`, `terraform version` printed `v1.17.2` |
| `hashicorp/aws` | 6.68.0 (constraint `~> 6.60`) | AWS resources | [VERIFIED: codebase] `infra/envs/staging/aws/.terraform.lock.hcl` |
| `hashicorp/random` | 3.9.1 | The origin secret | [VERIFIED: codebase] same lock file |
| `supabase/supabase` | 1.11.0 (exact) | Hosted settings | [VERIFIED: codebase] `infra/modules/supabase/main.tf:5-8`, its lock file |
| `terraform test` with `mock_provider` | built in | Offline module and root tests | [VERIFIED: codebase] every `*.tftest.hcl`; run green here |
| vitest (`infra/vitest.config.ts`) | repo's | Unit tests of `infra/scripts/**/*.test.ts`, part of `yarn test:unit` | [VERIFIED: codebase] `package.json:55-57` |

No new provider, no new npm or PyPI package. `aws_cloudfront_function` and `function_association` are in the pinned AWS provider: read from `terraform providers schema -json` here (`aws_cloudfront_function`: `name`, `runtime`, `code` required; `publish`, `comment`, `tags` optional; `function_association` on `default_cache_behavior`: `event_type`, `function_arn`, max 2).

### Alternatives considered

| Instead of | Could use | Why not |
|------------|-----------|---------|
| A CloudFront Function | Lambda@Edge | Slower, costlier, deployed from `us-east-1` with its own role; a one-line header copy needs none of it [ASSUMED] |
| A SAN on the one viewer certificate | A second certificate | A distribution takes one certificate, so it must name both the domain and the wildcard anyway |
| A wildcard on the existing hosted zone | A second, separately delegated hosted zone | A second zone needs a `dns-mail` change, a new delegation by hand at the parent, and a second zone id in the deploy role. See § Open Questions 2 |

## Package Legitimacy Audit

Not applicable: this phase installs no package from npm, PyPI or crates. The Terraform binary and the three providers are the versions the repository already pins, checked against its lock files (`-lockfile=readonly` passed for every root). The Terraform zip's SHA-256 matched HashiCorp's `SHA256SUMS` entry (`e6f16b2f…6605b`).

## Architecture Patterns

### System architecture (tenant zone set)

```
viewer  https://<label>.<tenant_zone>/…
   │  DNS: *.<tenant_zone>  A/AAAA alias ──► CloudFront distribution (only target)
   ▼
CloudFront  (alias *.<tenant_zone>, certificate: <domain> + *.<tenant_zone>)
   │  viewer-request: CloudFront Function
   │     x-forwarded-host := Host        (a viewer-sent value is replaced)
   │  origin request policy AllViewerExceptHostHeader
   │     forwards headers, cookies, query; Host := origin.<domain>
   │  custom origin header x-origin-verify := secret
   ▼
ALB  origin.<domain>  (certificate names the origin host)
   │  rule: x-origin-verify == secret ? forward : 403
   ▼
frontend task (adapter-node)
      today: ORIGIN fixed, x-forwarded-host unread
      Phase 265: HOST_HEADER=x-forwarded-host in host mode

mailed link  ──►  auth service /verify?redirect_to=https://<label>.<tenant_zone>/<locale>/auth/confirm
                     allow list: https://*.<tenant_zone>/auth/confirm, https://*.<tenant_zone>/*/auth/confirm
                     match ? redirect to the tenant's confirm page : fall back to site_url
```

### Pattern 1: optional by null, lists built with `for`

**What:** every new value is derived from `var.tenant_zone` with a filtered `for` expression or `count`, never a conditional whose other branch is an empty object (the modules' own stated type trap, `settings.tf:5`, `main.tf:21`).

```hcl
# infra/modules/frontend-service (sketch)
locals {
  tenant_wildcards = [for z in [var.tenant_zone] : "*.${z}" if z != null]
  viewer_names     = concat([var.domain], local.tenant_wildcards)
}

resource "aws_acm_certificate" "viewer" {
  provider                  = aws.us_east_1
  domain_name               = var.domain
  subject_alternative_names = var.tenant_zone == null ? null : local.tenant_wildcards
  validation_method         = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_route53_record" "viewer_validation" {
  for_each = toset(local.viewer_names)
  # … unchanged body
}

resource "aws_cloudfront_distribution" "this" {
  aliases = local.viewer_names
  # …
}

resource "aws_route53_record" "tenant_wildcard" {
  for_each = var.tenant_zone == null ? toset([]) : toset(["A", "AAAA"])
  zone_id  = data.aws_route53_zone.this.zone_id
  name     = "*.${var.tenant_zone}"
  type     = each.key
  alias {
    name                   = aws_cloudfront_distribution.this.domain_name
    zone_id                = aws_cloudfront_distribution.this.hosted_zone_id
    evaluate_target_health = false
  }
}
```

`subject_alternative_names` is optional and computed in the provider schema (read here), and the current plan shows it as unknown (observed in the example root's mock plan). `null` is the same as leaving the argument out, so the unset plan is the same; `[]` is not proven the same and must not be used.

### Pattern 2: the CloudFront Function (question 2)

- **Runtime:** `cloudfront-js-2.0`. **Event:** `viewer-request`, on the default cache behaviour only. The `/_app/immutable/*` behaviour has no origin request policy and serves host-independent hashed assets; it needs no function.
- **Code:** a file in the module, read with `file()`, so that the same bytes are unit-tested and deployed.

```js
// infra/modules/frontend-service/viewer-host.js (sketch; no export, the runtime calls handler)
function handler(event) {
  var request = event.request;
  var host = request.headers.host;
  if (host && host.value) {
    request.headers['x-forwarded-host'] = { value: host.value };
  } else {
    delete request.headers['x-forwarded-host'];
  }
  return request;
}
```

Assigning a fresh `{ value }` object replaces a viewer-sent value and any `multiValue` list with it; the `else` branch means a viewer value can never survive, even on a request with no `Host`. The event shape (`event.request.headers[name] = { value, multiValue }`, lower-case names) is [ASSUMED] from the AWS documentation as remembered; the page could not be opened here.

```hcl
resource "aws_cloudfront_function" "viewer_host" {
  count   = var.tenant_zone == null ? 0 : 1
  name    = "${local.name}-viewer-host"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/viewer-host.js")
}

# inside default_cache_behavior
dynamic "function_association" {
  for_each = aws_cloudfront_function.viewer_host
  content {
    event_type   = "viewer-request"
    function_arn = function_association.value.arn
  }
}
```

**The origin request policy question.** `Managed-AllViewerExceptHostHeader` forwards every header of the viewer request except `Host`, and a viewer-request function edits the viewer request before the origin request is built, so a header it sets should reach the origin. That is an inference: **unobserved, and not confirmed from AWS's own page**, because `docs.aws.amazon.com` is outside this session's allowed hosts (a web search returned only the policy's description, not this interaction). The operator's apply observes it (§ Apply instructions, step 4). If it turned out not to hold, the fallback is a custom origin request policy with header behaviour "all except `Host`", which is what the managed policy is.

Two related points, both from search snippets of the AWS restrictions page and not from the page itself: `Host` is read-only in a viewer-request function (it can be read, which is all the function does), and `X-Forwarded-Proto` is on the list of headers a function may not set. `x-forwarded-host` was not seen on either list. [ASSUMED]

**Trust.** The load balancer answers 403 without the origin secret (`origin.tf:81-114`) and its security group admits only CloudFront's origin-facing prefix list (`main.tf:159-166`), so only this distribution can deliver the header, and the function overwrites whatever the viewer sent. With `tenant_zone` unset there is no function and a viewer's `x-forwarded-host` passes through as it does today; nothing reads it.

**`HOST_HEADER` / `PROTOCOL_HEADER`: Phase 265, not now.** Reasons, each read in the tree:

- `task-environment.json` entries with `source: "value"` must each have a value in every root, or the task definition's precondition fails the plan (`main.tf:58`, `service.tf:67-70`). A new entry would force a line into `staging`, `example` and the downstream deployment's `terraform.tfvars`.
- `apps/frontend/src/lib/server/startup/taskEnvironment.test.ts` ties the list to `.env.example` and to every AWS root's variable file; `apps/frontend/src/env.ts` declares the application's variables. Those are Phase 265's files.
- adapter-node 6.0.5 (installed) uses `ORIGIN` when it is set and reads `HOST_HEADER` only otherwise (`node_modules/@sveltejs/adapter-node/src/handler.js:22-35`, `get_origin` at `:159`). So the switch is "unset `ORIGIN` in `host` mode", which is RES-03.

For Phase 265's planner: derive both entries inside the module from `tenant_zone` (the way `PUBLIC_IDENTITY_PROVIDER_TYPE` is derived, `main.tf:30`) rather than asking each root for them, and take the protocol from the load balancer's `x-forwarded-proto`, since the function cannot set that header. [ASSUMED: the load balancer overwrites a viewer-sent `x-forwarded-proto`.]

### Pattern 3: the redirect allow list (question 3)

**Today:** `uri_allow_list` is `public_origin` joined with each of the two callback paths, comma-separated (`settings.tf:28`). For staging: `https://staging.openvaa.org/auth/confirm,https://staging.openvaa.org/*/auth/confirm`.

**Glob semantics (documented and read in source; not observed on the hosted project).**

- Supabase's documentation: `*` "matches any sequence of non-separator characters", `**` "matches any sequence of characters", and "The separator characters in a URL are defined as `.` and `/`". It shows host wildcards for preview deployments (`https://*-<team-or-account-slug>.vercel.app/**`) and recommends exact paths in production. [CITED: supabase.com/docs/guides/auth/redirect-urls]
- GoTrue's source compiles each entry with `glob.MustCompile(uri, '.', '/')` from `github.com/gobwas/glob`, and matches the whole redirect URL with its fragment cut off. [CITED: github.com/supabase/auth `internal/conf/configuration.go`, `internal/utilities/request.go`]
- So `https://*.vaa.example.org/…` admits exactly one label in front of the zone: `foo.vaa.example.org` yes, `a.b.vaa.example.org` no, `vaa.example.org.evil.test` no. That matches TEN-01's "one lowercase DNS label".
- `**` does not mean "zero or more path segments". In `/**/auth/confirm` the two literal slashes remain, so the unprefixed `/auth/confirm` cannot match. The AUDIT's first candidate (`https://*.openvaa.org/**/auth/confirm`) would refuse the default locale's link. [ASSUMED from the glob rules above; not run]
- The local file's own measured note (`config.toml:178-195`): a single `*` does not cross a path separator, `/*/auth/confirm` admits one locale prefix only, and the auth service admits any URL on `site_url`'s hostname outright. Current GoTrue source also compares scheme and port in that same-site rule; the local CLI's version was not checked here.

**The entry to emit.** The wildcard host joined with the same two paths, after the existing entries:

```hcl
# infra/modules/supabase/settings.tf (sketch)
redirect_origins = concat([var.public_origin], [for z in [var.tenant_zone] : "https://*.${z}" if z != null])

auth_origin = {
  site_url = var.public_origin
  uri_allow_list = join(",", flatten([
    for o in local.redirect_origins : [for p in local.hosted.redirect_callback_paths : "${o}${p}"]
  ]))
}
```

With `public_origin = "https://staging.example.org"` and `tenant_zone = "vaa.staging.example.org"` the string is

`https://staging.example.org/auth/confirm,https://staging.example.org/*/auth/confirm,https://*.vaa.staging.example.org/auth/confirm,https://*.vaa.staging.example.org/*/auth/confirm`

and with `tenant_zone` unset it is byte-identical to today's. Constraints the parity gate puts on this file (`scripts/assert-hosted-settings-parity.mjs:55-76`): `uri_allow_list` stays a key written in the module's code, `local.auth` stays exactly the existing six-argument `merge`, no other `merge` is called, and no variable has a `map` or `any` type. The sketch keeps all four.

**The test to change (`settings.tftest.hcl`).**

- Replace the self-referential assertion at `:113-118` with a literal: `uri_allow_list == "https://staging.example.org/auth/confirm,https://staging.example.org/*/auth/confirm"`. This is the "unset, nothing changes" pin.
- Add a run with `tenant_zone = "vaa.staging.example.org"` asserting the four-entry literal above, and that `site_url` is still `public_origin`.
- Add refusal runs (`expect_failures = [var.tenant_zone]`) for `*.vaa.example.org`, `https://vaa.example.org`, an upper-case name and a trailing dot.

**The local equivalent (`apps/supabase/supabase/config.toml:196`).** Append two entries:

```toml
additional_redirect_urls = ["https://127.0.0.1:3000", "http://localhost:5173/auth/confirm", "http://localhost:5173/*/auth/confirm", "http://*.localhost:5173/auth/confirm", "http://*.localhost:5173/*/auth/confirm"]
```

The comment above it (`:178-195`) says not to add a host wildcard; it must be rewritten to state the one exception and why it is bounded (one label, fixed port, pinned path). The first entry must stay first: the gate requires the first local entry to be the listed local-only one (`scripts/assert-hosted-settings-parity.mjs:1243-1244`).

### Gates that read the redirect list (all must stay green)

| Gate | What it does with the list | Needed change |
|------|---------------------------|---------------|
| `yarn assert:hosted-settings-parity` (`scripts/assert-hosted-settings-parity.mjs:1211-1246`), part of `yarn lint:check` | Every hosted path must be the suffix of a local entry; every local entry must be matched or listed local-only; no hosted path with `**` or a trailing `*`; no `*` in a hosted host built from `public_origin` | **Observed here on scratch copies of `config.toml`:** the path-pinned local pair passes with no change to the gate (exit 0); `http://*.localhost:5173/**` fails (1 finding). The gate does not yet read `tenant_zone`, so the hosted wildcard is invisible to it: teach it to read each Supabase root's `tenant_zone` and hold it to a rule (a bare lower-case DNS name, not a loopback host), update its header text (`:22-23`, `:408`), and add fixture cases in `scripts/fixtures/hosted-settings-parity/cases.mjs` and `scripts/tests/hostedSettingsParityGate.test.ts` |
| `infra/scripts/probe/checks.mjs:424-446` (`redirectCheck`), `probe/expected.mjs:59-61` | Compares the hosted `uri_allow_list` with the exact string built from `public_origin` and the paths | Read `tenant_zone` from the root's `terraform.tfvars` (null when absent) and build the same four-entry string; tests in `infra/scripts/probe-hosted.test.ts`. Without this, the hand-run probe goes red the moment the operator applies a tenant zone |
| `infra/scripts/hosted-settings-reference.test.ts` | Reads the key names of the `auth_origin` block | None, as long as the block still holds exactly `site_url` and `uri_allow_list` |
| `.github/workflows/deploy.yml:284-290` | Requires the Supabase root's `public_origin == https://<domain>` | None; `public_origin` is unchanged |
| `infra/scripts/rootCopies.test.ts` | Root copies equal staging's | Add the variable and its pass-through to every copy |

### Pattern 4: the deploy role (bootstrap, `pipeline-roles`)

The deploy role is the pipeline's only identity, scoped by name. With `tenant_zone` set it needs:

| Policy document | Today | Add when `tenant_zone` is set |
|-----------------|-------|-------------------------------|
| `deploy_edge`, `RequestTaggedCertificate` (`deploy-policies.tf:434-460`) | `acm:DomainNames` within `[domain, origin.<domain>]` | `*.<tenant_zone>` |
| `deploy_dns`, `ChangeFrontendRecords` (`:527-543`) | Record names like `domain`, `origin.<domain>`, `_*.<domain>` in the one zone | `\052.<tenant_zone>`: Route 53's normalized form of `*`. The validation record `_….<tenant_zone>` already matches `_*.<domain>` when the tenant zone is under the domain |
| `deploy_edge` (`:380-498`) | `cloudfront:Get*`, `List*`, distribution create/update/delete/tag | One new statement for the function, on `arn:aws:cloudfront::<account>:function/<name>-viewer-host`: create, update, publish, describe, delete, and tagging if the provider tags it |

Wire it as `tenant_zone = optional(string)` in the bootstrap `deployments` object (`bootstrap/variables.tf:39-52`), passed at `bootstrap/main.tf:102-103`, into a nullable `pipeline-roles` variable. Build the lists with `concat(…, [for z in [var.tenant_zone] : … if z != null])` and the statement with a `dynamic "statement"`, so an entry without the field yields the same JSON as today. Tests: `modules/pipeline-roles/tests/pipeline_roles.tftest.hcl` (`dns_scope` at `:156`, the certificate names at `:375`, `policy_sizes` at `:59`, which caps each policy at 6144 characters) and `bootstrap/tests/deployments.tftest.hcl`. The plan role is AWS's `ReadOnlyAccess` (`policies.tf:147`) and needs nothing. [ASSUMED: `ReadOnlyAccess` covers `cloudfront:DescribeFunction`.]

The exact CloudFront Function action set the provider calls, and whether the `\052` form is what the IAM condition sees, are **unobserved**: only a real apply through the deploy role proves them. The `\052` escape comes from search snippets of AWS's Route 53 condition-key page (localized copies), not from the English page. [ASSUMED]

### Anti-patterns to avoid

- **`https://*.<zone>/**`:** opens the path, fails the parity gate, and contradicts the measured rule in `config.toml`.
- **`/**/auth/confirm`:** refuses the unprefixed confirm page.
- **A conditional with an empty-object branch** in the Supabase settings: turns booleans and numbers into strings (`settings.tf:5`).
- **`subject_alternative_names = []` when unset:** not proven to plan the same as leaving it out; use `null`.
- **Setting `tenant_zone` in a tracked `terraform.tfvars` in this phase:** a push to `deploy/staging` would then apply it through a deploy role that may not yet hold the new grants.
- **A root-level output for the new resources:** not needed, and it adds lines to byte-compared `outputs.tf` copies. Module outputs are enough for the module's own tests.
- **Forwarding `Host`:** the origin certificate names `origin.<domain>`; the TLS handshake to the load balancer would fail.

## Don't Hand-Roll

| Problem | Don't build | Use instead | Why |
|---------|-------------|-------------|-----|
| Deciding whether a redirect is admitted | A matcher of your own in a test or script | The auth service's own answer: `GET /auth/v1/verify?token=<any>&type=magiclink&redirect_to=<url>` and read `Location`, as `account-access` does (`functions/account-access/index.ts:304-319`) | The glob library, the same-site rule and the hostname checks are the service's; a copy drifts |
| Offline provider behaviour | Hand-written fake plans | `mock_provider`, `mock_resource`, `override_resource` in `terraform test` | Already the repository's pattern; runs in CI's `infra-validate` job |
| Listing roots to check | A new loop | `infra/scripts/terraform-checks.sh validate \| test-modules \| plan-examples \| test-bootstrap` | It fails when a required root is not reached |
| Reading a `terraform.tfvars` value in Node | A new regex | `scripts/lib/tfvars.mjs` (`readTfvarsString`), `infra/scripts/probe/expected.mjs` (`tfvarsString`) | Both gates already use them |

## Common Pitfalls

### Pitfall 1: the mock certificate has one validation option
**What goes wrong:** with `tenant_zone` set in a test run, `viewer_validation` is keyed by two names, but the mocked `aws_acm_certificate` returns one fixed `domain_validation_options` entry (`frontend_service.tftest.hcl:86-98`), so the lookup of `*.<zone>` fails with an invalid-index error, not an assertion.
**How to avoid:** in the tenant-zone runs, `override_resource { target = aws_acm_certificate.viewer … }` with both entries. The same applies to any example-root test that sets the variable.

### Pitfall 2: every root copy and three places must agree
**What goes wrong:** the variable is added to staging's root only and `yarn test:unit:infra` fails in `rootCopies.test.ts`; or, later, an operator sets `tenant_zone` in the AWS root but not in the Supabase root or the deployment map, and gets a distribution that serves hosts whose sign-in links are refused, or an AccessDenied mid-apply.
**How to avoid:** add the variable to `staging`, `example` (and `scratch` for Supabase) in one commit. Add a small vitest in `infra/scripts/` that reads each deployment's AWS root, Supabase root and map entry and fails when their `tenant_zone` values differ.

### Pitfall 3: `config.toml` is read only when the stack starts
**What goes wrong:** the entry is added, a probe still sees the wildcard host refused, and the change is judged broken.
**How to avoid:** `yarn db:stop`, then `openvaa-stack-up` (in this session), then probe. `tests/tests/specs/auth/public-signup-closed.spec.ts` states the same rule for its own switches.

### Pitfall 4: `config.toml` is shared with parallel phases
**What goes wrong:** Phase 262 or 263 edits the same file in another worktree and the merge conflicts on a 200-character line.
**How to avoid:** touch only line 196 and the comment block above it; make it the last commit of its plan; say so in the summary.

### Pitfall 5: applying in the wrong order
**What goes wrong:** the AWS root is deployed by the pipeline before the bootstrap root is applied; the certificate request or the function create is denied after other resources changed.
**How to avoid:** the written order in § Apply instructions; keep tracked tfvars unset until the operator starts.

### Pitfall 6: the wildcard names more than tenants
**What goes wrong:** the tenant zone is set equal to the deployment's domain; `*.<domain>` then covers `origin.<domain>` and anything later delegated under it, and the wildcard and the apex would share one ACM validation record.
**How to avoid:** the validation that `tenant_zone` is a strict subdomain of `domain`. The reserved label `origin` in TEN-01 is a second line of defence, not the first.

### Pitfall 7: the certificate is replaced on the first tenant-zone apply
**What goes wrong:** the operator reads "1 to add, 1 to destroy" on the viewer certificate as an outage.
**How to avoid:** say it in the apply instructions: `create_before_destroy` issues the new certificate, the distribution switches to it, then the old one is deleted. Issuance waits on DNS validation and the distribution update on CloudFront's own deployment (`wait_for_deployment = true`); both take minutes. [ASSUMED: timing]

### Pitfall 8: comment hygiene in the files this phase rewrites
**What goes wrong:** the rewritten `config.toml` comment or the `edge.tf` comment says "previously…" or names this phase.
**How to avoid:** describe the rule as it is now; `yarn assert:comment-hygiene`; read each touched comment. The existing comment at `edge.tf:97` ("the application's public origin is fixed by ORIGIN instead") must be reworded to stay true when a tenant zone is set.

## Testing Terraform in this repository (question 4)

**How the repository tests it.** One CI job, `infra-validate` in `.github/workflows/main.yaml:930-970`, with no credential:

1. `terraform fmt -check -recursive -diff infra`
2. `infra/scripts/terraform-checks.sh validate`: `init -backend=false -lockfile=readonly` and `validate` of the bootstrap root and every `infra/envs/*/*` root (7 required, 8 reached)
3. `… test-modules`: `terraform test` of every module with a `tests/` directory (`frontend-service`, `pipeline-roles`, `supabase`), all with mocked providers
4. `… plan-examples`: `terraform test -verbose` of each example root, which plans the whole root against mocks
5. `… test-bootstrap`: the bootstrap root against a mock provider

There is no `tflint`, `checkov` or stored plan snapshot. `infra/scripts/*.test.ts` (vitest, in `yarn test:unit` through `yarn test:unit:infra`) test the scripts, the workflows' text and the root copies. A separate workflow, `.github/workflows/infra-plan.yml`, runs a real `terraform plan` of each owned deployment's AWS root with the read-only plan role on every pull request that touches `infra/**`; that is where a true "no diff against staging's state" appears, on GitHub, not here.

**Running it here (observed in this session).**

```bash
# 1. Terraform 1.17.2 from an allowed host; checksum matched SHA256SUMS
curl -sSO https://releases.hashicorp.com/terraform/1.17.2/terraform_1.17.2_linux_amd64.zip

# 2. registry.terraform.io is blocked (proxy 403), so build a filesystem mirror
#    <mirror>/registry.terraform.io/hashicorp/aws/terraform-provider-aws_6.68.0_linux_amd64.zip
#        from https://releases.hashicorp.com/terraform-provider-aws/6.68.0/…
#    <mirror>/registry.terraform.io/hashicorp/random/terraform-provider-random_3.9.1_linux_amd64.zip
#        from https://releases.hashicorp.com/terraform-provider-random/3.9.1/…
#    <mirror>/registry.terraform.io/supabase/supabase/terraform-provider-supabase_1.11.0_linux_amd64.zip
#        from https://github.com/supabase/terraform-provider-supabase/releases/download/v1.11.0/…

# 3. a CLI config that uses only the mirror
#    provider_installation { filesystem_mirror { path = "<mirror>" } }
#    disable_checkpoint = true
export TF_CLI_CONFIG_FILE=<file> PATH=<dir with terraform>:$PATH

# 4. the CI checks, unchanged
terraform fmt -check -recursive infra
infra/scripts/terraform-checks.sh validate
infra/scripts/terraform-checks.sh test-modules      # 48 + 18 + 16 passed, 29 s
infra/scripts/terraform-checks.sh plan-examples     # 3 roots
infra/scripts/terraform-checks.sh test-bootstrap    # 10 passed
```

All five were green on the branch tip `60af442ff`, and `git status` stayed clean afterwards (`.terraform/` and module lock files are git-ignored; the tracked root lock files are read with `-lockfile=readonly`, which the mirror's packages satisfied). Keep the binary, the mirror and the CLI config outside the repository. The setup is per session: a later executor repeats steps 1 to 3 (about 195 MB of downloads).

**What cannot be done here:** `terraform plan` or `apply` against real state, anything needing AWS or Supabase credentials, and the pull-request plan workflow. The plans stop at validated, tested configuration and written apply instructions.

## Negative controls (question 5)

| Control | How it is shown without a cloud account |
|---------|------------------------------------------|
| **Unset means no change** (criterion 1) | Before the first code commit, save the planned changes of `infra/envs/example/aws` from `terraform -chdir=infra/envs/example/aws test -json -verbose` (the `test_plan` event; 40 resource changes observed). After the change, with `tenant_zone` unset, produce it again and diff address by address (`jq` over `resource_changes[] \| {address, actions: .change.actions, after: .change.after, after_unknown: .change.after_unknown}`). The diff must be empty. Do the same for `example/supabase` and for the bootstrap test. Control of the control: set `tenant_zone` in a scratch copy and see the diff become non-empty |
| **Set plans the wildcard resources** (criterion 1) | New `frontend_service.tftest.hcl` runs: with `tenant_zone` set, aliases equal the two names, the certificate's alternative names equal the wildcard, two validation records, two wildcard alias records targeting the distribution, one function, one `viewer-request` association whose ARN is the function's; with it unset, zero functions, zero associations, zero wildcard records and `aliases == [domain]` (extend `run "cdn"`). Written first, the set-run fails for lack of the resources |
| **A viewer-supplied `x-forwarded-host` does not survive** (criterion 2) | A vitest file under `infra/scripts/` loads `infra/modules/frontend-service/viewer-host.js` (`new Function(code + '; return handler;')()`), calls it with `host: tenant.example` and a viewer `x-forwarded-host: evil.example` (single and `multiValue`), and expects exactly `{ value: 'tenant.example' }`; also the no-`Host` case leaves no header. The control: the same assertions against a planted variant that only sets the header when absent must fail (kept in the test as an expected failure, and the red run recorded). The tftest ties the tested bytes to the deployed ones: `aws_cloudfront_function.viewer_host[0].code == file("${path.module}/viewer-host.js")` |
| **The wildcard redirect assertion fails on the old single-origin entry** (criterion 3) | Commit 1 declares `var.tenant_zone` in the Supabase module (unused) and adds the tenant-zone run with the four-entry literal. `terraform test` fails on that assertion, printing the two-entry list. Commit 2 changes `settings.tf`; green. Record both outputs |
| **The local wildcard entry admits a new subdomain** (criteria 3 and 4, local half) | On the running local stack, ask the auth service: `GET http://127.0.0.1:54321/auth/v1/verify?token=x&type=magiclink&redirect_to=http://anynew.localhost:5173/fi/auth/confirm` with the publishable key, and read `Location`. Before the `config.toml` change it falls back to `site_url` (red); after the change and a stack restart it is the requested URL (green). Still refused afterwards: `http://a.b.localhost:5173/auth/confirm`, `http://x.localhost:5173/evil`, `http://x.localhost:9999/auth/confirm`, `http://x.localhost.evil.test:5173/auth/confirm`. Best kept as a spec beside `public-signup-closed.spec.ts` in the `auth-service-contract` E2E project, which talks to the auth service only and has no data dependency |
| **Hosted: a subdomain that did not exist at apply time is admitted** (criterion 4) | Operator touchpoint only. The same `/auth/v1/verify` question against the hosted project needs only the publishable key |

## E2E (question 6)

- **What a `config.toml` redirect change can affect:** only flows whose mailed link the auth service checks against the allow list. The projects that open or assert a mailed link: `invitation-contract`, `candidate-mail`, `invitation-landing`, `contestant-email-registration`, `contestant-code-registration`, `contestant-password-recovery`, `admin-account-flows`, and `contestant-identity-provider` where it asks for an address. `auth-service-contract` reads the running auth service directly.
- **The risk is small and of one kind:** the change is additive, so an existing link cannot stop being admitted; what can break is the file failing to parse (the stack does not start, and every project fails) or the first-entry rule of the parity gate.
- **Targeted runs for the plan that edits `config.toml`:** `auth-service-contract` (with the new spec, red first, then green) and `invitation-contract` (the server contract of a mailed link, including the redirect check) and `invitation-landing` (the link opened in a browser through the confirm page). One wrapper run per project: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`.
- **Test-count delta:** `auth-service-contract` gains the number of tests in the new spec; every other project is unchanged. The baseline is `tests/e2e-runs/242-full`, 1028/1028.
- **Before any run here:** `openvaa-stack-up` from the repo root; after editing `config.toml`, `yarn db:stop` and `openvaa-stack-up` again so the auth service reads the new list. `E2E_SLOW_HOST` support is in `tests/playwright.config.ts` on this branch. Docker was down when this research ran, so no E2E or local auth probe was run.
- **The Terraform plans change no product code** and need no E2E run. The orchestrator makes the phase-closing full run on the integrated tip.

## Recommended plan split (question 7)

Four plans. 01 to 03 are independent of each other (different modules) and can run in one wave; 04 last.

| Plan | Requirement | Files | Proof |
|------|-------------|-------|-------|
| **264-01 Frontend service: tenant zone and viewer-host function** | INFRA-01, INFRA-02 | `infra/modules/frontend-service/{variables.tf, edge.tf, outputs.tf, viewer-host.js (new), tests/frontend_service.tftest.hcl}`; `infra/envs/{staging,example}/aws/{variables.tf, main.tf}`; `infra/envs/example/aws/tests/plan.tftest.hcl` (only if a tenant-zone run is added); `infra/scripts/viewer-host-function.test.ts` (new) | Module tests red then green; Node test with its planted-variant control; plan-equivalence diff of `example/aws` empty; `validate`, `fmt`, `yarn test:unit:infra` |
| **264-02 Supabase module and the gates that read the list** | INFRA-03 (hosted half) | `infra/modules/supabase/{variables.tf, settings.tf, tests/settings.tftest.hcl}`; `infra/envs/{staging,example,scratch}/supabase/{variables.tf, main.tf}`; `scripts/assert-hosted-settings-parity.mjs`, `scripts/fixtures/hosted-settings-parity/cases.mjs`, `scripts/tests/hostedSettingsParityGate.test.ts`; `infra/scripts/probe/{expected.mjs, checks.mjs}`, `infra/scripts/probe-hosted.test.ts` | The tenant-zone run seen failing on the two-entry list, then green; literal pin of the unset list; parity gate green with new red fixture cases; probe tests |
| **264-03 Deploy role for a tenant zone** | INFRA-01, INFRA-02 (so the pipeline can apply them) | `infra/modules/pipeline-roles/{variables.tf, deploy-policies.tf, tests/pipeline_roles.tftest.hcl}`; `infra/bootstrap/{variables.tf, main.tf, example-deployments.json, tests/deployments.tftest.hcl}` | Policy JSON unchanged for an entry without the field (plan-equivalence of the bootstrap test); with the field, the three additions asserted; `policy_sizes` still under 6144 |
| **264-04 Local equivalent, cross-root agreement, docs and the apply instructions** | INFRA-03 (local half); criterion 4's hand-off | `apps/supabase/supabase/config.toml` (line 196 and its comment); `tests/tests/specs/auth/<new>.spec.ts` and `tests/playwright.config.ts` (the `auth-service-contract` `testMatch`); `infra/scripts/tenantZone.test.ts` (new, the three-places-agree check); `infra/README.md`, `infra/envs/staging/aws/README.md`, `infra/envs/staging/supabase/README.md`, `infra/bootstrap/README.md`; `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md` and `…/deployment/hosted-settings/+page.md`; a `264-HUMAN-UAT.md` (or equivalent) with the apply order | New spec red before the `config.toml` edit and green after a stack restart; targeted runs of `auth-service-contract`, `invitation-contract`, `invitation-landing`; `yarn lint:check`, `yarn format:check`, `yarn test:unit` |

**Files shared with the parallel phases.**

| File | Other phase | Note |
|------|-------------|------|
| `apps/supabase/supabase/config.toml` | 262 may touch it (unlikely by the roadmap's own note, which puts 262 in schema and `bootstrap.sql`); 263 should not | One line plus its comment; commit last in 264-04 |
| `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md` | 262 (TEN-06: the guide names the first-global-admin script; the bootstrap split) | Different sections; expect a textual merge, not a semantic one |
| `infra/README.md`, `infra/bootstrap/README.md` | 262 if it documents `infra/scripts/bootstrap.sql` or the grant script | Same |
| `infra/scripts/` (directory) | 262 owns `bootstrap.sql`, `check-seed.sql` and a new grant script there | No file in common: this phase adds only `*.test.ts` and edits `probe/` |
| `tests/playwright.config.ts` | 262 and 263 may each add or extend a project | Small, separate hunks; record the project delta |
| `scripts/assert-hosted-settings-parity.mjs` | none expected | — |
| `.planning/research/multi-tenant/CONFIG-AUDIT.md` | Phase 260's check | Not triggered: this phase adds no `task-environment.json` entry, no `env.ts` variable and no Edge Function variable |

None of the three touches a migration, `packages/`, or `apps/frontend/src`.

## Apply instructions the plans must hand the operator

To be written out in full by 264-04; the order matters.

1. **Choose the tenant zone**, a name under the deployment's domain (staging: for example `vaa.staging.openvaa.org`). No new hosted zone and no new delegation are needed.
2. **Bootstrap root, by hand:** add `"tenant_zone": "<zone>"` to the deployment's entry in `infra/bootstrap/deployments.auto.tfvars.json`, plan, check the plan with `infra/scripts/check-bootstrap-plan.sh` (updates in place only, nothing deleted or replaced), apply.
3. **AWS root:** set `tenant_zone` in `infra/envs/<key>/aws/terraform.tfvars`. Expect: the viewer certificate replaced (new before old), one more validation record, two wildcard records, one function, the distribution updated in place. Apply by the pipeline (a push to the deploy branch) or by hand from the root's runbook.
4. **Observe the header:** with `DEPLOYMENT_DIAGNOSTICS` true for one observation, `curl -H 'x-forwarded-host: evil.example' https://anything.<zone>/api/diagnostics` must report `x-forwarded-host: anything.<zone>` (the route echoes that header, `apps/frontend/src/routes/api/diagnostics/+server.ts`). This is the first real observation that the managed origin request policy forwards a function-set header. A request to the load balancer directly must still answer 403.
5. **Supabase root, by hand:** set the same `tenant_zone` in `infra/envs/<key>/supabase/terraform.tfvars`; the plan must show one change, `uri_allow_list` inside `auth`. Apply, then run `infra/scripts/probe-hosted.mjs`.
6. **Observe the redirect:** ask the hosted auth service the `/auth/v1/verify` question for `https://never-seen-before.<zone>/fi/auth/confirm` (admitted) and for `https://a.b.<zone>/auth/confirm` and `https://x.<zone>/other` (refused). This is criterion 4, and the first observation of the wildcard on the hosted project.

## State of the Art

| Old approach | Current approach | Impact |
|--------------|------------------|--------|
| Lambda@Edge for header edits | CloudFront Functions, runtime `cloudfront-js-2.0` | No separate role or region; unit-testable as plain JavaScript [ASSUMED: 2.0 is the current runtime; the provider schema accepts it] |
| Custom origin request policy to drop `Host` | The managed `AllViewerExceptHostHeader`, already used here | No change |
| One allow-list entry per site | Glob entries (`*`, `**`) with `.` and `/` as separators | One wildcard host covers every tenant label |

## Assumptions Log

| # | Claim | Section | Risk if wrong |
|---|-------|---------|---------------|
| A1 | `Managed-AllViewerExceptHostHeader` forwards a header a viewer-request function sets | Pattern 2 | The app never sees the host; fix is a custom policy ("all except Host"), a small module change. Found only at the operator's apply |
| A2 | A CloudFront Function may set `x-forwarded-host` (it is on neither the disallowed nor the read-only list) and may read `Host` | Pattern 2 | CloudFront answers 502 for every default-behaviour request once the function is live; the operator must unset `tenant_zone` to roll back |
| A3 | The event shape `event.request.headers[name] = { value, multiValue }` with lower-case names | Pattern 2 | The Node test would be testing the wrong shape; same 502 or a silent pass-through |
| A4 | Route 53's IAM condition sees `*.zone` as `\052.zone` | Pattern 4 | The pipeline's apply is denied at the wildcard records; a by-hand apply still works |
| A5 | The exact IAM actions the provider needs for `aws_cloudfront_function` (create, update, publish, describe, get, delete, tag) | Pattern 4 | AccessDenied at the function; the grant is widened and bootstrap re-applied |
| A6 | `ReadOnlyAccess` lets the plan role describe a CloudFront Function | Pattern 4 | The pull-request plan fails once a function exists in state |
| A7 | `/**/auth/confirm` does not match `/auth/confirm` | Pattern 3 | None for the recommended form, which does not use `**` |
| A8 | The Supabase CLI and the hosted API accept a `*` in the host of a redirect entry without validation of their own | Pattern 3 | The local stack fails to start, or the hosted apply is refused; seen at the first local restart and at the operator's apply |
| A9 | The load balancer overwrites a viewer-sent `x-forwarded-proto` | Pattern 2 (note for Phase 265) | Phase 265's `PROTOCOL_HEADER` would trust a viewer value |
| A10 | Certificate re-issue and distribution update take minutes and cause no outage | Pitfall 7 | Operator expectation only |
| A11 | INFRA-03's "one wildcard redirect entry" is satisfied by one wildcard host with the two pinned paths | Summary 4, Pattern 3 | If the operator wants a literal single entry, the form is `https://*.<zone>/**` and the parity gate's rule and `config.toml`'s comment must be rewritten rather than extended |
| A12 | A tenant zone is a name under the deployment's domain, in the same hosted zone | Current shape, Pitfall 6 | If a production deployment's domain is itself the intended tenant zone (the ruling's `*.vaa.openvaa.org`), the validation must be relaxed or a second zone supported |

## Open Questions

1. **One entry or one wildcard host?**
   - Known: `/**/auth/confirm` cannot work; `/**` works but opens the path and fails the parity gate (observed); the path-pinned pair passes the gate unchanged (observed) and keeps the list from growing per project.
   - Unclear: whether the operator meant a literal single list entry.
   - Recommendation: plan the pair; put the question to the operator before the hosted apply, since changing it later is one expression and two test literals.

2. **Where does the tenant zone live in DNS?**
   - Known: the module reads one hosted zone, by `var.domain`; the deploy role may change records in one zone id; the AUDIT asks for "a dedicated zone or subzone" so that no stray record under the wildcard can receive tokens.
   - Unclear: the production layout. If production's `domain` were `vaa.openvaa.org` and tenants were meant directly under it, "strict subdomain" would force `*.t.vaa.openvaa.org`.
   - Recommendation: strict subdomain of `domain` now (smallest change, no delegation, covered by today's zone scoping); note the relaxation as a one-line validation change if the operator rules otherwise.

3. **Is the bootstrap change in this phase's scope?**
   - Known: without it the pipeline cannot apply a tenant zone; with it, an entry without the field is unchanged.
   - Recommendation: include it (plan 264-03). The alternative is an operator who applies the AWS root by hand with administrator rights, which the roadmap's touchpoint allows but the pipeline design discourages.

4. **Does the local auth service's version treat `*.localhost` as documented?** Not run here (Docker was down, and no file but this one may be edited). Plan 264-04's red-then-green probe answers it in its first minutes.

## Environment Availability

| Dependency | Required by | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Terraform | every Terraform check | Not installed; installable | 1.17.2 from `releases.hashicorp.com` (observed) | — |
| `registry.terraform.io` | `terraform init` | No (proxy 403) | — | Filesystem mirror from `releases.hashicorp.com` and `github.com` (observed working) |
| `docs.aws.amazon.com` | citing AWS behaviour | No (not an allowed host) | — | None; claims marked [ASSUMED]. Allow the host to settle A1 to A4 by reading |
| Node | vitest, gates | Yes | v24.21.0 | — |
| `jq` | plan-equivalence diff | Yes | 1.7 | — |
| Docker / local Supabase | the `config.toml` probe and E2E | Installed, daemon down | — | `openvaa-stack-up` |
| AWS and Supabase credentials | plan/apply, hosted probe | No | — | Operator touchpoint |
| GitHub OIDC plan workflow | real no-diff plan of staging | Only on a pull request | — | The mock-provider plan-equivalence diff |

**Missing with no fallback:** real applies and hosted observations (by design, the operator's).

## Validation Architecture

### Test framework

| Property | Value |
|----------|-------|
| Frameworks | `terraform test` (Terraform 1.17.2, mock providers); vitest (`infra/vitest.config.ts`, `scripts/tests/`); Playwright through `tests/scripts/e2e-run.sh` |
| Quick run | `terraform -chdir=infra/modules/<module> test` (after `init -backend=false`); `yarn test:unit:infra <file>` |
| Full | `terraform fmt -check -recursive infra` and the four `infra/scripts/terraform-checks.sh` checks; `yarn test:unit`; `yarn lint:check`; `yarn format:check` |

### Phase requirements to test map

| Req | Behaviour | Type | Command | Exists? |
|-----|-----------|------|---------|---------|
| INFRA-01 | Set: wildcard name on the certificate, alias, two wildcard records to the distribution | terraform test | `terraform -chdir=infra/modules/frontend-service test` | Add runs |
| INFRA-01 | Unset: nothing differs | plan-equivalence diff + extended `run "cdn"` | `terraform -chdir=infra/envs/example/aws test -json -verbose` before and after, `jq` diff | New procedure |
| INFRA-01 | The deploy role may create exactly the new names | terraform test | `terraform -chdir=infra/modules/pipeline-roles test`; `infra/scripts/terraform-checks.sh test-bootstrap` | Add runs |
| INFRA-02 | The function overwrites a viewer-sent header | vitest under Node | `yarn test:unit:infra viewer-host-function` | New file |
| INFRA-02 | The deployed code is the tested file; one viewer-request association | terraform test | as INFRA-01 | Add runs |
| INFRA-03 | Four-entry list with a zone; two-entry list without | terraform test | `terraform -chdir=infra/modules/supabase test` | Change `:113-118`, add runs |
| INFRA-03 | Local and hosted rules still agree | node gate | `yarn assert:hosted-settings-parity`; `yarn vitest run scripts/tests/hostedSettingsParityGate.test.ts` (as the repo runs it) | Extend |
| INFRA-03 | The running local auth service admits a new `*.localhost` label and refuses the near misses | Playwright, API only | `tests/scripts/e2e-run.sh --run-dir … --no-db-reset --no-watch --project auth-service-contract` | New spec |

### Sampling rate

- **Per task commit:** the touched module's `terraform test`, or the touched vitest file.
- **Per plan:** `terraform fmt -check`, all four `terraform-checks.sh` checks, `yarn test:unit:infra`; for 264-02 and 264-04 also `yarn assert:hosted-settings-parity`; for 264-04 the three targeted E2E projects.
- **Phase gate:** the orchestrator's full E2E run on the integrated tip.

### Wave 0 gaps

- [ ] Terraform 1.17.2, the provider mirror and the CLI config, set up outside the repository in each executing session (§ Testing Terraform)
- [ ] The baseline plan capture of `example/aws`, `example/supabase` and the bootstrap test, taken before the first code commit
- [ ] `infra/scripts/viewer-host-function.test.ts`
- [ ] The new `auth-service-contract` spec

## Security Domain

### Applicable ASVS categories

| Category | Applies | Control |
|----------|---------|---------|
| V2 Authentication | Indirectly | The redirect allow list bounds where a sign-in token can be sent; the wildcard is one label, in a zone the deployment controls, with the path pinned |
| V3 Session management | No | Sessions stay host-only cookies; nothing here changes them |
| V4 Access control | Yes | The origin secret at the load balancer; the deploy role's name-scoped grants widened by exactly three additions |
| V5 Input validation | Yes | `tenant_zone` validated in each module; the function replaces, never appends, the forwarded host |
| V6 Cryptography | No new | ACM issues the certificate; nothing hand-rolled |

### Threat patterns

| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| A viewer sends `x-forwarded-host` to be served as another tenant | Spoofing | The function overwrites it; the Node test and its planted-variant control |
| A request reaches the load balancer around CloudFront with a forged host | Spoofing | 403 without the origin secret; the security group admits CloudFront's prefix list only |
| A sign-in link redirected to an attacker's host | Information disclosure | `*` stops at `.`; the zone is a strict subdomain under the deployment's control; wildcard DNS points only at the distribution; the app answers 404 for an unknown host (Phase 265) |
| A sign-in link redirected to an arbitrary path on a tenant host | Tampering | Paths pinned to the confirm page; no `**` |
| A widened deploy role reaching other resources | Elevation of privilege | Additions are literal names; the policy tests pin them; unset entries unchanged |
| A stray record under the wildcard | Spoofing | Strict-subdomain validation; `origin` and the deployment hosts are reserved labels (TEN-01, Phase 262) |

## Sources

### Primary (HIGH confidence)
- This repository at `60af442ff`: the files and lines cited throughout
- Runs in this session: Terraform 1.17.2 `fmt`, `validate`, module tests, example plans, bootstrap test (all green); `terraform providers schema -json` for the AWS provider 6.68.0; `terraform test -json -verbose` of `infra/envs/example/aws`; `node scripts/assert-hosted-settings-parity.mjs --config <scratch copy>` for both local redirect forms
- `node_modules/@sveltejs/adapter-node/src/handler.js` (6.0.5)

### Secondary (MEDIUM confidence)
- [Supabase: Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls): wildcard table, separators, the production recommendation
- [supabase/auth `internal/utilities/request.go`](https://raw.githubusercontent.com/supabase/auth/master/internal/utilities/request.go) and [`internal/conf/configuration.go`](https://raw.githubusercontent.com/supabase/auth/master/internal/conf/configuration.go): `IsRedirectURLValid`, `glob.MustCompile(uri, '.', '/')` (master, not the version the local CLI or the hosted project runs)

### Tertiary (LOW confidence; search snippets only, the pages themselves were not reachable)
- [AWS: Use managed origin request policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html)
- [AWS: Restrictions on all edge functions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-function-restrictions-all.html)
- [AWS: Using IAM policy conditions for fine-grained access control (Route 53)](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/specifying-conditions-route53.html)

## Metadata

**Confidence breakdown:**
- Repository shape, gates and the offline test path: HIGH (read and run)
- The Terraform design (conditional resources, no-diff when unset): HIGH for the mechanism, to be proven by the plan-equivalence diff
- Supabase glob semantics: MEDIUM (documentation and source agree; not observed locally or hosted)
- CloudFront Function forwarding, header restrictions, IAM action set, Route 53 normalized names: LOW (AWS documentation unreachable; settled only by the operator's apply)

**Research date:** 2026-12-13
**Valid until:** about 30 days for the repository findings (sooner if `infra/` or the parity gate changes on the base); the AWS assumptions stand until the first apply

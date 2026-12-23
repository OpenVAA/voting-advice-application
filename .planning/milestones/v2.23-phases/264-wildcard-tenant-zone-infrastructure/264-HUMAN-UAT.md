---
status: pending
phase: 264-wildcard-tenant-zone-infrastructure
source: [264-01-SUMMARY.md, 264-02-SUMMARY.md, 264-03-SUMMARY.md, 264-04-SUMMARY.md]
started: 2026-12-13
updated: 2026-12-13
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  gap_snapshot: "pending::scenarios=0"
---

# Phase 264: the operator's first apply of a tenant zone

Nothing in this phase was applied to AWS or to a hosted Supabase project. The modules are proven against mock providers, the function under Node, and the local redirect pair by a spec the orchestrator runs. Roadmap criterion 4 (a never-configured subdomain is admitted on a real deployment) is met only by the observations below.

The steps are those of `infra/README.md` § Tenant zone § Applying a tenant zone. `<key>` is the deployment, `<zone>` the chosen zone, `<domain>` the deployment's domain.

## Assumptions the operator may overrule

1. **"One wildcard redirect entry" is one wildcard host with two pinned paths** (`https://*.<zone>/auth/confirm` and `https://*.<zone>/*/auth/confirm`), not a single entry ending in `/**`. Changing the form costs one expression and two literals: the `uri_allow_list` expression in `infra/modules/supabase/settings.tf`, and the two literal lists that pin it (the module test's four-entry literal in `infra/modules/supabase/tests/settings.tftest.hcl` and the probe's expectation in `infra/scripts/probe/checks.mjs`). The parity gate's path rule and the comment in `config.toml` would have to be rewritten rather than extended.
2. **The tenant zone is a name strictly under the deployment's domain, in the same hosted zone.** If a production deployment's domain is itself meant to be the tenant zone (for example `*.vaa.openvaa.org` on a deployment whose domain is `vaa.openvaa.org`), the change is the one `endswith` validation of `tenant_zone` in each of `infra/modules/frontend-service/variables.tf`, `infra/modules/pipeline-roles/variables.tf` and `infra/bootstrap/variables.tf`, and the same rule in `infra/scripts/tenantZone.ts`. The wildcard would then cover `origin.<domain>`, which has its own record and so keeps resolving to the load balancer, but the reasoning needs a fresh look.
3. **The deploy role's grants are part of this phase** (plan 264-03). Without them the pipeline cannot apply a tenant zone and only a hand apply with broader credentials could.
4. **`HOST_HEADER` and `PROTOCOL_HEADER` are Phase 265's.** This phase makes the edge send `x-forwarded-host`; no task environment reads it yet.
5. **Every behaviour the research marked assumed stays marked unobserved** in the docs until this checklist records it.

## Apply order

- [ ] **1. Choose the zone.** Strictly under `<domain>`; no new hosted zone, no delegation.
      Chosen: ____
- [ ] **2. Bootstrap root, by hand.** `"tenant_zone": "<zone>"` in the entry of `infra/bootstrap/deployments.auto.tfvars.json`; plan; `infra/scripts/check-bootstrap-plan.sh` passes (in-place updates of the deploy role's edge and DNS policies only); apply.
      Observed: ____
- [ ] **3. AWS root.** `tenant_zone` in `infra/envs/<key>/aws/terraform.tfvars`; the plan shows the viewer certificate replaced, one more validation record, two wildcard records, one function, the distribution updated in place; apply by the pipeline or by hand.
      Observed (plan summary, duration, any `AccessDenied`): ____
- [ ] **4. Observe the header.** `DEPLOYMENT_DIAGNOSTICS=true`; `GET https://anything.<zone>/api/diagnostics` with `x-forwarded-host: evil.example` reports `x-forwarded-host: anything.<zone>`; the single domain still serves; `origin.<domain>` without the origin secret still answers 403; diagnostics switched off again.
      Observed: ____
- [ ] **5. Supabase root, by hand.** The same `tenant_zone` in `infra/envs/<key>/supabase/terraform.tfvars`; the plan shows one change, `uri_allow_list`; apply; `infra/scripts/probe-hosted.mjs` green.
      Observed: ____
- [ ] **5b. Set the default Reply-To.** In the same root, `mail_reply_to` takes the address that mail of a project with no contact of its own is answered at (operator ruling, 2026-12-22; the address is the operator's to give at this step). Apply, then send one mail from such a project.
      Address: ____ Observed Reply-To: ____
- [ ] **6. Observe the redirect.** See § Criterion 4.
      Observed: ____
- [ ] **7. Commit the three variable-file changes together.** `yarn test:unit:infra tenantZone` green.
      Commit: ____

Rollback: unset the input in the Supabase root, then the AWS root, then the bootstrap entry, applying each.

## First observations

| Id  | Assumption                                                                                        | Settled by                                   | Expected observation                                                                                 | Symptom and remedy if it fails                                                                                                                              | Observed |
| --- | ------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| A1  | `Managed-AllViewerExceptHostHeader` forwards a header a viewer-request function sets              | Step 4                                       | The diagnostics route reports `x-forwarded-host: anything.<zone>`                                    | The header is absent at the origin. A custom origin request policy with "all viewer headers except Host" in the module, then apply again                    |          |
| A2  | A CloudFront Function may write `x-forwarded-host` and read `Host`                                | Steps 3 and 4                                | The function publishes and the default behaviour answers 200                                         | The apply refuses the function, or every default-behaviour request answers 502. Unset `tenant_zone` and apply to roll back                                  |          |
| A3  | The event is `event.request.headers[name] = { value }` with lower-case names                      | Step 4                                       | The reported header is the viewer's host, not `evil.example` and not absent                          | 502, or the viewer's own value passes through. Correct `viewer-host.js` and its test to the real shape                                                      |          |
| A4  | Route 53 gives the IAM condition key the wildcard record's name as `\052.<zone>`                  | Step 3, through the pipeline                 | The deploy role creates both wildcard records                                                        | `AccessDenied` on `route53:ChangeResourceRecordSets`. Correct the name form in `deploy-policies.tf`, apply bootstrap, run again                             |          |
| A5  | Create, update, publish, describe, get and delete are all the calls the provider makes for the function | Step 3, through the pipeline            | The deploy role creates and publishes the function                                                   | `AccessDenied` naming a `cloudfront:` action. Add it to `ManageViewerHostFunction`, apply bootstrap, run again                                              |          |
| A6  | The read-only plan role can describe a CloudFront Function                                        | The pull-request plan workflow after step 3  | The plan job refreshes the function without error                                                    | `AccessDenied` in the plan job. Grant the plan role the two read actions on the function, apply bootstrap                                                   |          |
| A7  | `/**/auth/confirm` would not match `/auth/confirm`                                                | Nothing; the chosen form has no `**`         | Not applicable                                                                                       | None                                                                                                                                                        | n/a      |
| A8  | The Supabase CLI and the hosted API accept a `*` in a redirect entry's host                       | The first local stack restart, and step 5    | The local stack starts with the `*.localhost` pair; the hosted apply succeeds and the probe is green | The stack fails to start, or the apply is refused. The redirect form has to change (assumption 1)                                                           |          |
| A9  | The load balancer overwrites a viewer-sent `x-forwarded-proto`                                    | Step 4, as a side observation for Phase 265  | A request sending `x-forwarded-proto: http` over HTTPS is reported as `https`                        | Phase 265 must not trust the header as it arrives; the function would have to set it too                                                                    |          |
| A10 | The certificate's replacement and the distribution's update take minutes and serve viewers throughout | Step 3                                   | The domain answers 200 during the apply                                                              | An outage window. Record the duration; plan later zone changes for a quiet hour                                                                             |          |

Also unobserved and settled by step 6: that the hosted auth service's version matches `*` in a host as one label and `*` in a path as one segment. The local service's version is observed by the `auth-service-contract` project.

## Criterion 4

Asked of the hosted auth service as `GET <project url>/auth/v1/verify?token=x&type=magiclink&redirect_to=<url>` with the publishable key in `apikey`, redirects not followed. Record each `Location`.

| `redirect_to`                                      | Expected                           | `Location` observed |
| -------------------------------------------------- | ---------------------------------- | ------------------- |
| `https://never-seen-before.<zone>/auth/confirm`    | Admitted: the requested host, path |                     |
| `https://never-seen-before.<zone>/fi/auth/confirm` | Admitted: the requested host, path |                     |
| `https://a.b.<zone>/auth/confirm`                  | Refused: the site address          |                     |
| `https://x.<zone>/other`                           | Refused: the site address          |                     |
| `https://evil-host?x.<zone>/auth/confirm`          | Record only (local: admitted)      |                     |
| `https://0xC0000201?x.<zone>/auth/confirm`         | Record only (local: admitted)      |                     |

The criterion is met when the two admitted rows hold for a label nobody configured, with no settings change between choosing the label and asking.

The last two rows do not decide the criterion. The local auth service admits both (operator ruling, 2026-12-13: keep the wildcard and do not trust it alone), so the allow list is not the boundary of a tenant host. If the hosted service refuses them, record that and correct the caveat in `infra/README.md` § Tenant zone.

## Note for Phase 265

- The edge sends the viewer's host in `x-forwarded-host` only when `tenant_zone` is set. The server should read it only then: derive both header entries of the task environment (`HOST_HEADER=x-forwarded-host`, `PROTOCOL_HEADER=x-forwarded-proto`) inside the `frontend-service` module from `tenant_zone`, the way `PUBLIC_IDENTITY_PROVIDER_TYPE` is derived there, not as values an operator types.
- The protocol comes from the load balancer's `x-forwarded-proto`. Whether the load balancer overwrites a value a viewer sent is unobserved (A9); step 4 above can settle it.
- `ORIGIN` must be unset in host mode: adapter-node prefers `ORIGIN` over the two headers.
- With `tenant_zone` unset a viewer's own `x-forwarded-host` reaches the origin, so nothing may read the header in that mode.
- A tenant host taken from a request is trusted only after it resolves through `project_for_host`. The redirect allow list is never the check: it admits `<host>?<text>.<zone>/auth/confirm`.
- The local redirect pair pins port 5173, the port of `site_url` in `config.toml`.

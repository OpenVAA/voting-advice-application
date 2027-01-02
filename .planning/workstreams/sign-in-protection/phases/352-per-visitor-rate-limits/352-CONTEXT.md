# Phase 352: Per-Visitor Rate Limits — Context

Planned in detail after Phase 351 and the operator's choice between its two shapes.

Fixed already:

- The address comes from `getClientAddress()` alone; `Sb-Forwarded-For` and `X-Forwarded-For` sent by a visitor are dropped before any call. A unit test feeds a forged header.
- `security_sb_forwarded_for_enabled` goes into `hosted-settings.json` (the one writer of hosted settings); the module's `auth_rate_limits` defaults stay as they are and vaa-saas's two overrides are listed for removal in its workstream, not changed from here.
- The comment block in `account-access/index.ts` about the deployment-wide budget is rewritten to what is then true.
- Proof: a targeted browser test with two forwarded addresses (the wrapper's dev server trusts a test header only under an E2E flag).

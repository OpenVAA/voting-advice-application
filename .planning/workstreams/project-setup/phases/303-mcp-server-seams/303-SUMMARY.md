# Phase 303: Seams for an MCP Server — summary

**Status:** built and pushed, 2026-12-26; awaits the operator's review. No pull request, nothing deployed, no migration.

## What there is

- **Endpoints** (SEAM-01): `instance/api/<endpoint>/server.ts` is served at `/api/ext/<endpoint>`. The downstream contract page describes the surface and its guard covers it.
- **Preview** (SEAM-02): `previewProjectImport` answers what would become of each row and writes nothing. `readBearerCaller` finds whom a bearer token acts for and gives writers under that user's permissions.
- **Connected programs** (SEAM-03): `/admin/programs` asks an administrator whether a program may act for them, and lists and removes the programs allowed. 404, and no menu link, unless `CONNECTED_PROGRAMS` is `true`.

## Checks

- Unit tests of the changed parts, the infrastructure tests and `yarn lint:check` (type check and contract guard included) pass; the frontend builds with the downstream fixture as its overlay.
- Browser, with the local OAuth server switched on for the trial: a program registers itself, the signed-out administrator logs in and lands back on the question, Allow gives a token, the fixture's endpoint previews an import with it and the database is unchanged; another project answers 404, a forged token 401; Don't allow, an old request, a second request and the list work, and a removed program's token is refused at once. axe finds nothing in the light and dark themes.
- The milestone's full E2E run at a6c1309df: 1443 passed. Its wrapper then ended with status 9, since ports 8777 and 9443 were still held after the teardown; the cause was not looked into, and later runs restored the stack.
- Added afterwards and run on their own, green: `admin-setup-wizard` (4 tests, now the suite's last project) and two tests of `downstream-fixture` (15 passed with its setup).

## Known limits

- An allowed program can do everything the user can: the OAuth scopes do not limit it. A downstream narrows it by `client_id` in the database.
- A removed program's token still opens Supabase's own data API until it expires (one hour by default).
- Every deployment's Terraform variables need `CONNECTED_PROGRAMS = "false"` at its next upgrade; the plan names it when it is missing.
- The Terraform module does not send the OAuth server's settings, and a hosted project has not been tried.
- No MCP client has been tried: the trial spoke OAuth itself.
- The consent page has an E2E test only of being absent when switched off: the local OAuth server is off by default, so Allow and Don't allow were tried by hand.

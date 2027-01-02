# Build outline of the second round (operator, 2027-01-01: upstream first)

Everything below is built in this repository on `claude/project-thread-h0zeo4`, cut into pull requests against `akita-ship-wip`. The SaaS part follows after a sync. Rulings and build notes per item: `README.md`.

## Upstream, in order

| Step | What | Database |
| --- | --- | --- |
| 1. Base | Merge `akita-ship-wip` (the second-factor form of #1046), take 72eaaf4f5 | None |
| 2. Shared kit | `AdminPage` centred with back link and title icon; one form guard in the Admin layout; save bar; section tabs; tables (portrait column, empty row, compact sticky pages, waiting spinner); every field the shared `Input`; switches; radio groups | None |
| 3. Pages | Home and menu in five groups with the access badge; Candidates and Parties as two lists; one candidate's page; questions (choices grid, filters); constituencies as one nested table | A question may not be wider than its category; a command that moves several constituencies |
| 4. Project settings | One page, groups folded, search, one save | None |
| 5. Setup and Getting started | The setup's questions as steps of Getting started, import button, "Mark as completed"; picture tools (turn, crop, remove background) | The mark, per project |
| 6. Your settings, accounts | One settings component for Admin and Candidate App; the account with several projects and the service administrator's views | An administrator deletes their own account, never the last one of an account |
| 7. Closed apps | Maintenance lets administrators, editors and test accounts in; sign-in on a project's own host; the Preview button | `preview` fact in the root load |
| 8. Test candidates and parties | Try the apps page, many or one at a time, sign in as | `is_test`, the read rules, the refusals, the exclusions (below) |
| 9. Preview links | Make, copy, withdraw; `/preview/<secret>` | `preview_links`, `pre_request` (below) |

Steps 2 to 6 are screens with small rules. Steps 7 to 9 start in the database, each with its pgTAP tests before any screen.

## SaaS, after the sync

- The Getting started list leaves `instance/` (it is upstream's from step 5); the SaaS keeps its own steps (plan, payment) as additions.
- The customer, plan and people pages take the new frame and tables.
- Test candidates and preview links as plan features and limits, if the operator chooses so (below).
- Browser tests of the instance, then a deploy on the operator's yes.

## Test candidates in the database

- `is_test boolean NOT NULL DEFAULT false` on `candidates`, `organizations`, `nominations`; outside every column grant, written only by the command that makes them. A trigger holds a nomination's flag equal to its entity's.
- The public term of each read policy gets a comparison on the row's own column. No lookup, no function call: nothing measurable for a voter.
- They are shown to a previewer and never in an open app: `NOT is_test OR <the request is a preview>`, where the second half is read only for test rows.
- `get_nomination_parent_options`, the name matching, `contestants_held`, statistics, the official list, mailings, pending tasks and exports each get the same comparison.
- `validate_nomination` refuses a real nomination under a test one.

## Previews in the database

- `private.preview_links (id, project_id, name, entity, secret_hash, expires_at, opened, created_by)`, closed to every API role.
- `private.pre_request` already runs before every request. It gets one more early exit: no `x-openvaa-preview` header, return. With the header it looks the link up once, by its hash, and writes the project into a setting of the transaction (`openvaa.preview_project`).
- `project_open_for_voters` answers as today, and only when that is false compares the setting with the project. So an open project never reaches the new branch.
- Cost for common calls: one read of a header that is absent, per request, in a function that runs anyway. A previewer pays one indexed lookup per request. To be measured on the entity path's existing benchmark before the screens are built; not measured yet.
- Not chosen: a hidden account per link with a read grant. No rule would change, but a withdrawn link would keep working until its token ran out, and a grant shows unconfirmed candidates.

## Open source or proprietary

A downstream adds files only and may not change an upstream table, policy or function. Both features live in the read rules, so their database half has to be upstream in any case. What could be proprietary is the screens and the generator. The recommended split: all of it upstream, and the SaaS sells it through plans (`PLAN_FEATURES`, a limit on links), as it does connected programs. Nuorten vaalikone then gets it too.

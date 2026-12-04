# Phase 209: decisions for operator review

The executors made these choices while the operator was away. Each one is the conservative, reversible option.

## 209-02: `admin_nomination_actions` semantics
- **Parent requests:** `link`, `create`, `accept` and `reject` act only on members that have a pending parent request. Any other member answers `not-found`.
- **Mixed members:** an action's members must all be candidates or all be organizations. The members of an `accept` must share one normalised requested name. Otherwise the row answers `failed`.
- **Merging into itself:** merging a party into itself answers `failed`.
- **New party names:** a created party's name values are trimmed and capped at 200 characters. An accept names the new party from the first member's request, with white space collapsed.
- **No-op writes:** a `confirm`, `unconfirm` or `symbol` that changes nothing writes and audits nothing, and answers `done`.
- **Pending requests:** `confirm` on a nomination with a pending request answers `failed`, because a trigger refuses it. The UI should not offer it.
- **Long symbols:** a symbol over 50 characters refuses the whole call with 22023, instead of failing that one row.

## 209-03: the queue read and the notice claim
Each entry says what was decided, the alternatives, why, and how to reverse it.
- **Alliance group ids:** a `requested-alliance` group's id is `group:<election>:<md5 of key>:alliance`. A party group's id is `group:<election>:<md5 of key>`, as the contract states. *Alternative:* the contract's form for both kinds. *Why:* a candidate and an organization that ask for the same name in one election would otherwise share a row id. *Reverse:* drop the `:alliance` suffix in `admin_pending_tasks`.
- **`contestant_name`:** a candidate's name is one string, `"First Last"`. An organization's, faction's or alliance's is its localized name object. *Alternative:* one shape for every entity type. *Why:* a candidate's name is not localized. *Reverse:* change the CASE in the function's `noms` CTE.
- **How notices deduplicate:** notices merge when the whole notice is equal: kind, outcome, requested name, party name and reason. *Alternative:* `(kind, status, requested)`, the plan's wording. *Why:* the plan's key would merge two notices of one batch whose reasons or parties differ, and one of them would never be mailed. The plan's own case (one reject of two nominations with the same request) is still one notice. *Reverse:* change the `DISTINCT ON` in `admin_request_notice_claim`.
- **Name changes under the election filter:** a name request is listed only when its entity has a nomination in the filtered election. *Alternative:* hide name requests under any election filter, or ignore the filter for them. *Reverse:* change the `EXISTS` in the name-change branch.
- **A placeholder's `parent_required`:** true when any of its children stands where a parent is required, which is where D-55 offers delete only as merge. *Reverse:* change the placeholder branch.
- **What the search covers:** an unconfirmed nomination is also found by its parent's name and its election symbol. A group is found by its name key and every member's spelling. *Reverse:* change the haystacks.
- **Dismissed notices:** the claim does not skip a notice the contestant has already dismissed in the app. Such a notice is still mailed once. *Alternative:* skip dismissed rows. *Why:* dismissing before the mail is near-impossible in practice, and the claim stays a plain outbox. *Reverse:* add `AND r.dismissed_at IS NULL` to the claim's UPDATE.

## 209-07: the client schemas and writer methods
Each entry says what was decided, the alternatives, why, and how to reverse it.
- **`getNotices` on an error or a malformed answer:** it throws (via `parseRpcAnswer`, whose message names the paths and never a value). NULL, the refused read, is still `undefined`. *Alternative:* the plan's "malformed → `undefined` and reported". *Why:* the adapter's parse-posture ESLint guard refuses a parse-failure branch that returns an empty value, and every sibling read of the data writer (`getEntityUserData`, `getNominationParentOptions`) throws on a failed or malformed read, so a failed read is never shown as "no notices". *Reverse:* in `_getNotices`, return a `ParseOutcome` or catch in the caller (plan 12's load) and treat a throw as no notices.
- **NULL filters of `admin_pending_tasks`:** passed as `(value ?? null) as string`, three casts with `// reason:` comments, because the generator types every plpgsql argument non-null. *Alternative:* an `Args` override beside the `Returns` overrides in `packages/supabase-types/src/database.overrides.ts`. *Why:* that file and its guard (`assert:rpc-nullability`) cover return rows only; widening it for arguments is a package design change for three call sites. *Reverse:* add an args-override member and drop the casts.
- **`nominationActions` result integrity:** a reply whose `results` are not exactly one per action, in order (`index` 0..n-1), is a failure. *Alternative:* trust the reply's length. *Why:* the pages map results back to rows by index; a mismatch would attach an outcome to the wrong row. *Reverse:* delete the length/index check.
- **`listPendingTasks` on a NULL answer** (the caller lacks `project.edit_entities`): a failure, since the interface has no `forbidden` arm; the page gates on the permission first. *Reverse:* add a `forbidden` arm.
- **`listParentEntities`** reads one unpaginated select (`id, name`), so it is capped at PostgREST's row limit (1000 by default). *Reverse:* page it with `fetchAllRows` if a project ever holds more parties.
- **History labels:** the English sentences are the plan's. fi and sv are best drafts and join Phase 206's native-review list; da, et, fr and lb are machine quality, as those catalogues are for other keys. *Reverse:* edit `history.actions.*` in the seven `adminApp.contestants.json` catalogues.

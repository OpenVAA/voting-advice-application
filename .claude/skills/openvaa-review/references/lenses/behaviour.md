# Lens: Behaviour · ID prefix `BEH`

**Applies when** the PR adds or changes something a voter, contestant or admin can do or see: a button, link, form, dialog, drawer, filter, question flow step, results view, default, or automatic behaviour. It also applies to a server-side or settings change that alters what a user experiences, such as a changed default in `dynamicSettings` or a new automatic redirect. A PR that adds or changes a write, a Command, a context method or a method of a data API interface gets at least its `beh-action-chain` check, also when nothing visible changes.

## List

Every user affordance introduced or changed, as a table: _affordance_, _app_ (voter / contestant / admin), _route_, _what it does_, _new or changed_. Then trace each non-trivial affordance's action chain in one line, e.g. `Save answer button → getContestantContext().answers.set() → dataWriter.setAnswers → supabase adapter → upsert RPC → answers`, or in the admin app `Save button → getAdminContext().commands.saveQuestion() → Command endpoint and handler → AdminWriter.saveQuestion → SupabaseAdminWriter → questions, with its RLS policy and enforce_content_rule`. Mark a missing link with `✗`. For each write, name the rule in the database that refuses it when the caller may not make it or the content is wrong.

## Evaluate (criterion slugs)

- `beh-interaction`: how the new affordances interact with each other and with existing ones. Look for two ways to do the same thing that behave differently, an affordance that silently undoes another, and state changed in one app that another does not reflect (a contestant's edit not reaching the voter view, an admin setting honoured by one app only).
- `beh-mental-model`: does it follow a journey already in the app, or introduce a new one? The voter app runs intro → constituency / election selection → questions → results; the contestant app runs register or login → protected pages; the admin app has its own protected flow. A new model needs a reason, and the explanation should name it so the reviewer can decide.
- `beh-action-chain`: the canonical action chain has four links, and every write goes through all of them, whoever starts it (a page, a job, a connected program). Follow each new or changed write from both ends, and flag:
  - **The database decides.** Who may write and what may be written is checked in the database, by RLS, a trigger or the function itself, so it holds however the write arrives. An access check, a limit or a content rule that only a component, a Command handler or a server module makes is `critical` when it guards access and a finding otherwise. A check in the app may word the refusal or warn before it; ask what a direct request with the caller's own token would do.
  - **The interface is abstract.** Writes, and the reads that go with them, are methods of an interface in `apps/frontend/src/lib/api/base/` (`AdminWriter` in `apps/frontend/src/lib/api/base/adminWriter/`, `DataWriter`, `SessionWriter`, `DataProvider`, `FeedbackWriter`, `SupportWriter`), and the Supabase class implements all of it. Flag a Supabase or Postgres type, table, RPC name, SQLSTATE or client in the interface or its outcomes; a public adapter method that the interface lacks but callers use; a caller that names a `Supabase*` class or is given a database client.
  - **Commands are thin.** A Command mostly is one writer method under the same name with the same payload schema on both sides. One that composes several methods or offers less than the method says why in its TSDoc. Flag a handler that takes `locals`, a request or a client, and a rule or a query written in the handler.
  - **The app calls through the context.** Components reach a write through their app's context (`getAdminContext().commands`, `getContestantContext()`, `getVoterContext()`, `getAppContext()`). Flag a component calling Supabase, a writer factory or an endpoint directly, and a page re-deriving state its context already exposes.

  `apps/frontend/src/lib/_guards/admin-commands-guard.test.ts`, `contestant-commands-guard.test.ts` beside it and the adapter-boundary lint rule hold the mechanical part; a new exception in either is a finding unless its reason is stated. The contestant app's Commands are called by the methods of its context, which add the entity the route names. Sign-in, password and mailed-link calls concern the browser's session and stay on the data writer. The voter app has no Commands, so for it the chain is component → context → writer → database.
- `beh-settings-respected`: the affordance honours the settings that govern its surface. A feature hidden by an `appSettings` flag must be hidden on every surface that reaches it, not only the view the PR edited. Grep the flag at `$HEAD_SHA` and list each reader.

## Where to look

`apps/frontend/src/lib/contexts/voter/`, `apps/frontend/src/lib/contexts/contestant/`, `apps/frontend/src/lib/contexts/admin/`, `apps/frontend/src/lib/contexts/app/`, `apps/frontend/src/lib/commands/`, `apps/frontend/src/lib/server/commands/`, `apps/frontend/src/lib/api/base/`, `apps/frontend/src/lib/api/adapters/supabase/`, `packages/app-shared/src/settings/dynamicSettings.ts`. `apps/frontend/src/lib/contexts/README.md` describes the contexts.

## Promote to

`.agents/code-review-checklist.md`; `.claude/skills/components/SKILL.md` (context API usage).

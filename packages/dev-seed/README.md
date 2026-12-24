# @openvaa/dev-seed

Template-driven dev data generator for OpenVAA local development.

Populates a freshly-reset local Supabase with realistic OpenVAA data
(candidates, organizations, elections, questions, nominations, portraits) in one
command. Designed for contributor ergonomics: a `{}` template produces a valid
trivial dataset; the `default` template produces a browseable Finnish-flavored
VAA demo across four locales.

## Quick Start

```bash
# From repo root
yarn db:reset-with-data            # db reset + default template (DB only)
yarn db:seed --template e2e/base   # E2E test data for manual Playwright runs
yarn db:seed:teardown              # remove all seed_-prefixed rows + portraits
```

`yarn db:reset-with-data` is the fast path for a fresh local DB state — it
composes `yarn db:reset` (runs migrations + `seed.sql` bootstrap) with
`yarn db:seed --template default` in one step. It touches the
database only; for a full-stack reset that also wipes the vite cache and
relaunches, use `yarn dev:reset-with-data`.

## Commands

| Command                                                 | What it does                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `yarn db:reset-with-data`                               | `yarn db:reset && yarn db:seed --template default` (composed; DB only)                |
| `yarn db:seed --template <name-or-path>`                | Seed a local Supabase with the named built-in or the filesystem template              |
| `yarn db:seed:teardown`                                 | Delete every generator-produced row (prefix `seed_`) + clean portrait Storage objects |
| `yarn workspace @openvaa/dev-seed seed --help`          | Full flag reference                                                                   |
| `yarn workspace @openvaa/dev-seed seed:teardown --help` | Teardown flag reference                                                               |
| `yarn workspace @openvaa/dev-seed load-accounts --help` | The load test's accounts and clean-up (see [Load-test accounts](#load-test-accounts)) |

The `db:seed*` scripts bubble up from root `package.json` so contributors
never have to type `yarn workspace @openvaa/dev-seed ...` for common operations.

## Flag Reference

### `seed` (primary command)

| Flag                              | Type   | Default                | Purpose                                                                                            |
| --------------------------------- | ------ | ---------------------- | -------------------------------------------------------------------------------------------------- |
| `-t`, `--template <name-or-path>` | string | `default`              | Built-in name (`default`, `e2e/base`, `perm-*`) OR filesystem path (`./my.ts`, `/abs.json`)        |
| `--seed <integer>`                | number | from template          | Faker RNG seed override (determinism)                                                              |
| `--external-id-prefix <str>`      | string | `seed_`                | Override for the `external_id` prefix on every row (teardown filter contract)                      |
| `--project-id <uuid>`             | string | template's `projectId` | Seed into this project instead of the template's; required for a non-local Supabase host           |
| `--allow-remote`                  | flag   | off                    | Permit a non-local Supabase host for this invocation (see Security Notes); requires `--project-id` |
| `--confirm-ref <ref>`             | string | —                      | Required for a non-local `load`/`load-served` seed; equals the URL's and the staging tfvars' ref   |
| `-h`, `--help`                    | flag   | —                      | Show help and exit                                                                                 |

Template argument resolution (name-first, path-fallback):

1. Starts with `./`, `/`, or `../` → treat as filesystem path.
2. Ends in `.ts`, `.js`, `.json` or `.csv` → treat as filesystem path. A `.json` file whose `format` is `openvaa-questions`, and any `.csv` file, is a question interchange file (see [Loading a question interchange file](#loading-a-question-interchange-file)).
3. Otherwise → look up as a built-in template name.
4. Built-in lookup miss → error lists built-ins and suggests path form.

### `seed:teardown`

| Flag                  | Type   | Default         | Purpose                                                                             |
| --------------------- | ------ | --------------- | ----------------------------------------------------------------------------------- |
| `--prefix <str>`      | string | `seed_`         | `external_id` prefix to match. Must be ≥ 2 chars.                                   |
| `--project-id <uuid>` | string | default project | Clear this project's rows and never reopen a project; required for a non-local host |
| `--allow-remote`      | flag   | off             | Permit a non-local Supabase host (Security Notes)                                   |
| `-h`, `--help`        | flag   | —               | Show help and exit                                                                  |

Teardown is permissive by design: it trusts the `external_id` prefix
as the contract and does NOT shape-check individual rows. A user who mixes
hand-curated data with the same prefix gets it deleted. Use a distinct prefix
for hand-curated data to keep it safe. The 2-char minimum (T-58-07-02) prevents
accidental mass-delete from a single-character prefix.

After the rows and portraits are gone, the CLI **reopens the project it targets**
(`open_for_voters = true`, the default project), which undoes the
closure of a `perm-closed-project` seed, not its branding. With `--project-id`
it clears that project's rows and reopens nothing, so tearing down a load
project never opens a project. Only the CLI does this: `runTeardown` reopens only
when its caller passes `{ reopenProject: true }`, so the E2E teardowns, which
call it without the option, never reopen the E2E project mid-run.

## Built-in Templates

### `default`

A realistic Finnish-flavored parliamentary election:

- 1 election, 1 constituency group, 5 constituencies (invented Finnish-flavored
  names — NOT real electoral districts)
- 8 organizations (invented — Blue Coalition, Green Wing, Social Democrats Union,
  Rural Alliance, People's Movement, Red Front, Coastal Party, Values Coalition)
- 327 candidates non-uniformly distributed across organizations (weights
  `[61, 56, 49, 43, 38, 33, 26, 21]` — sorted descending, realistic feel)
- 29 questions: 28 opinion questions (18 ordinal Likert + 5 single-choice
  categorical + 1 boolean + 1 number + 1 multiple-choice categorical + 2
  rankings, one partial and one complete) across 4 opinion categories, and 1
  info question (a complete ranking) in 1 info category
- All 4 locales populated (`generateTranslationsForAllLocales: true` —
  en / fi / sv / da)
- Seed `42` (deterministic — same run produces byte-identical rows, except
  `candidates.image.path`, whose object name is random; see below)
- 327 portraits cycled from the committed `src/assets/portraits/` pool
  (30 images, public-domain AI-generated — see
  [`src/assets/portraits/LICENSE.md`](./src/assets/portraits/LICENSE.md))

Portraits are uploaded as `<project id>/candidates/<candidate id>/<random uuid>.jpg`,
the naming convention the application's own uploads use. Which portrait a
candidate gets is deterministic; the object name is not. A random name is not
guessable, and the storage cleanup trigger deletes only object names that match
the UUID convention. Teardown lists each candidate's folder, so it never depends
on the names. Re-seeding over an existing seed uploads a fresh portrait per
candidate and updates `candidates.image`; the storage cleanup trigger then deletes
the portrait that update left unreferenced, asynchronously, via `pg_net`, a few
seconds after the commit.

Candidate answers are clustered via the latent-factor emitter (see phase 57)
(`ctx.answerEmitter ??= latentAnswerEmitter(template)`) — organizations get
per-centroid positions in latent space and candidates sample around their
organization's centroid. Matching / political-compass plots show visible clustering
out of the box.

### `e2e/base`

Matches what Playwright specs in `tests/tests/specs/` depend on — same testIds,
same relational wiring contracts. Single-locale
(`generateTranslationsForAllLocales: false`) because Playwright specs generally
test a single locale and 4× JSONB expansion is pure overhead.

The invocation name is `e2e/base`, not a bare `e2e` — the bare name was retired
when the canonical base dataset moved under `src/templates/e2e/`, and
`--template e2e` now errors with the built-in list.

### `perm-*` and `show-feedback-survey`

Minimal-data settings- and topology-permutation fixtures consumed by the
Playwright suite — every built-in other than `default`, `e2e/base`, `smoke`, `load` and `load-served`. Each carries its own distinct
`externalIdPrefix` so per-perm setup and teardown never share a prefix and
cannot race each other in a parallel run. They are E2E fixtures rather than a
demo dataset: seed one only when you are reproducing the spec that owns it. The
authoritative list is the `BUILT_IN_TEMPLATES` map in
[`src/templates/index.ts`](./src/templates/index.ts), which is also what
`--help` points at, so this README never carries a second copy to drift.

**`perm-closed-project`** (prefix `e2e-perm-closed-project-`) is the one
built-in that leaves its project **closed to voters**: it declares
`openForVoters: false`, so the writer's last pass sets
`projects.open_for_voters = false` and the project's public data becomes
unreadable to anon. It keeps the app out of maintenance, so a maintenance page
seen against it is caused by the closure.

> ⚠ `yarn db:seed --template perm-closed-project` closes the **default**
> project (`00000000-0000-0000-0000-000000000001`), the one a local `yarn dev`
> serves. `yarn db:seed:teardown --prefix e2e-perm-closed-project-` deletes its
> rows and reopens the project (`open_for_voters = true`).
>
> The seed also brands the default project with the `perm-branding`
> customization, and the teardown does not remove the brand. `yarn db:reset`, or
> seeding a template that declares `customization: {}` such as `e2e/base`, does.

**`perm-branding`** (prefix `e2e-perm-branding-`) is the branded dataset: a
minimal open project whose `app_settings` row declares a `customization` with a
non-default light and dark theme, the committed Inter faces under the family
`E2E Brand Sans`, a logo, favicon and voter poster with dark variants, the
Contestant App and Admin App posters, and the publisher name. The writer
uploads the assets and replaces the project's `customization` column, so seeding
it by hand brands the **default** project until a template declaring
`customization: {}` (such as `e2e/base`) is seeded over it.

**`perm-contestant-nominations`** (prefix `e2e-perm-contestant-nominations-`) is the
dataset on which an entity's editor defines, changes and removes the entity's
nominations: three elections of three nomination shapes (`organization_list`,
`organization_list_and_independents` and `candidate_only`), a candidate and a
party with no nomination row, a candidate and a party with nominations, and the
parties and alliances a nomination can stand under.

**`perm-candidate-editing`** (prefix `e2e-perm-candidate-editing-`) is the
dataset on which a candidate's editor fills in the profile and the opinion
questions: one candidate with one nomination under no parent and no answers, two
info categories holding a required short text, a long biography (`longText`), an
ordered multiple choice of languages and a short text, and two opinion
categories holding an open-answer question, two five-step scales and a multiple
choice of one or two values. It serves candidates only.

**`perm-identity-provider`** (prefix `e2e-bankauth-idp-`) is the identity-provider
specs' minimal dataset, and their setup adds the identity provider's
registration mode for candidates.

### `smoke`

A dataset large enough that an anonymous read of more than 1000 rows can be
observed whole, meant to be seeded once on a hosted project from an operator's
shell with `--allow-remote --project-id <the deployment's public_project_id>`:

- 1 election, 1 constituency group, 1 constituency and 4 organizations, all
  synthetic
- 1 opinion category with 6 Likert-5 opinion questions, no info questions
- 1001 candidates, answered by the latent-factor emitter, and 1001 candidate
  nominations wired to the election and constituency
- The minimal application settings the `perm-*` datasets state, so the voter
  app has a settings tree to read on a project whose bootstrapped settings row
  is empty
- A fixed seed, English only (`generateTranslationsForAllLocales: false`)

It creates **no auth user**, no account and no `storage_config` row, so a project
seeded with it still passes a check that no seed user exists. It targets the
default project (`00000000-0000-0000-0000-000000000001`) and does not change
whether that project is open for voters: openness is set when the project is
bootstrapped, and an anonymous read of these rows needs it open.

Every row carries the prefix `smoke_`, so
`yarn db:seed:teardown --prefix smoke_ --allow-remote --project-id <the deployment's public_project_id>`
removes exactly its content rows. It keeps the settings row it merged into, and
with `--project-id` it leaves the project's openness as it is.

### `load` and `load-served`

The synthetic election of the load test, seeded into the project named by
`--project-id`:

- 1 election, 1 constituency group, 1 constituency and 8 organizations, all
  synthetic
- 1 opinion category with 20 Likert-5 opinion questions, which the candidate
  journey answers
- 1 info category with a long-text biography (`longText`) and a short-text
  motto, which the candidate journey's profile autosave writes
- 5,000 candidates, answered by the latent-factor emitter, each with one
  nomination in the election and constituency
- `portraits: false`, so seeding uploads no portrait to Storage
- A fixed seed, English only

`load` writes the minimal application settings the `perm-*` datasets state,
which open the Contestant App and leave candidates free to edit
(`access.contestantApp: true`, `access.underMaintenance: false`,
`access.contestantEditing: 'open'`, candidates served). `load-served` is the
same data with **no settings row**, for seeding into the project a deployment
serves without changing that project's settings.

Neither template creates an auth user or an account, sets a project or changes
whether the project is open for voters. Every row carries the prefix `load_`,
so `yarn db:seed:teardown --prefix load_ --project-id <id>` removes exactly its
content rows. For a smaller local run, pass `--template` the path of a file that
spreads `loadTemplate` and lowers `candidates.count` and `nominations.count`:

```ts
// a file outside the repository imports the template by its absolute path
import { loadTemplate } from '/path/to/repo/packages/dev-seed/src/templates/load.ts';
export default { ...loadTemplate, candidates: { count: 50 }, nominations: { count: 50 } };
```

### Writes at election scale

PostgREST runs each `bulk_import` and `bulk_delete` call as one statement under
the role's `statement_timeout`, which a hosted project holds to a few seconds.
The seed and the teardown therefore size their calls by `BULK_CALL_MAX_ROWS`
(1,000 rows, in `src/bulkCalls.ts`):

- **At most 1,000 rows** in all, which is every E2E template and `default`: one
  `bulk_import` call, one transaction. A failure rolls the whole write back.
  The teardown makes its one `bulk_delete` call naming every table by the
  prefix.
- **More than 1,000 rows**, such as `load`, `load-served` and `smoke`: several
  calls of at most 1,000 rows each, **each its own transaction**. The seed sends
  the elections, constituency groups and constituencies in the first call and
  the rest in `bulk_import`'s collection order, so every reference names a row
  of the same or an earlier call. The teardown reads the prefix's row ids and
  deletes them by id, nominations first and children before parents, then the
  candidates and other entities, and the questions only after the entities
  that answered them.

Above the limit a failed call leaves the calls before it committed, and the
seed's error names the call (`call 3 of 11; calls 1 to 2 are committed`).
Running the same seed again completes it, since `bulk_import` upserts by
external id; running the teardown again removes what is left.

### Load-test accounts

`yarn workspace @openvaa/dev-seed load-accounts <subcommand>` gives the seeded
`load_` candidates their accounts and removes everything a load run made. Each
account is a confirmed Auth user `<prefix><NNNN>@<domain>` (prefix `load-207-`
and domain `example.org` by default; never `openvaa.test`) with the password in
`LOAD_CANDIDATE_PASSWORD`, the editor grant on its candidate and an accepted
terms of use. Every subcommand requires `--project-id`. `teardown` and
`verify-clean` require `--email-domain` and match only addresses of that shape:
a user under the prefix at another domain, or with anything but digits after
the prefix, is never touched. `teardown` removes only the named project's load
accounts, the matching users who edit one of its `load_` candidates, so run it
before the candidates are torn down; a concurrent run in another project keeps
its accounts. `verify-clean` counts the matching users of every project, since
by then no grant ties them to one. Results print as `key=value` lines; `--help`
lists every flag.

| Subcommand       | Does                                                                                                  | Prints                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `ensure-project` | Creates the project row, opens it to voters and gives it an empty settings row                        | `project_ensured=`                                    |
| `create`         | Makes `--count` accounts from `--offset`; writes the accounts file `--out` (0600)                     | `accounts_created=`, `out=`                           |
| `teardown`       | Deletes the users `<prefix><NNNN>@<domain>` that edit a `load_` candidate of the project, with grants | `accounts_removed=`                                   |
| `drop-project`   | Deletes the project row; the settings row and the content rows cascade                                | `project_dropped=`                                    |
| `verify-clean`   | Reads back users `<prefix><NNNN>@<domain>`, `load_` candidates and the project row; exit 1 unless 0   | `clean_users=`, `clean_candidates=`, `clean_project=` |

The accounts file lies outside the repository and must not exist yet. It holds
`{ projectId, electionId, constituencyId, questions: { opinion, infoLongText,
info }, accounts: [{ email, entityId }] }`, and with `--link-tokens` a
`tokenHash` and `linkType` per account, minted through the Auth Admin API
without sending mail. It never holds the password.

**Where it may run.** A local stack needs no flag. Any other host needs both
`--allow-remote` and `--confirm-ref <ref>`, and is admitted only when the URL is
`https://<ref>.supabase.co` and `<ref>` equals both `--confirm-ref` and the
staging `project_ref` in `infra/envs/staging/supabase/terraform.tfvars`, read at
run time. `DEV_SEED_ALLOW_REMOTE` does not stand in for the flags here.
`ensure-project` and `drop-project` refuse the
default and the E2E project always; `create` and `teardown` accept them only
with `--served-project`. The seed of `load` or `load-served` into a non-local
host is held to the same staging project: `yarn db:seed` refuses it without
`--confirm-ref <ref>` naming that project.

A run in a project of its own, locally (set `SUPABASE_URL` and
`SUPABASE_SECRET_KEY` from `supabase status -o env`, or let the repo-root
`.env` supply them) or on staging (add
`--allow-remote --confirm-ref <staging ref>` to every `load-accounts` call and
to the seed call, and `--allow-remote` to the teardown call):

```bash
L=$(node -e "console.log(crypto.randomUUID())")
export LOAD_CANDIDATE_PASSWORD=$(openssl rand -base64 24)   # this shell only
yarn workspace @openvaa/dev-seed load-accounts ensure-project --project-id $L
yarn db:seed --template load --project-id $L
yarn workspace @openvaa/dev-seed load-accounts create --project-id $L --count 5000 --out /path/outside/repo/accounts.json
# … the load run …
yarn workspace @openvaa/dev-seed load-accounts teardown --project-id $L --email-domain example.org
yarn db:seed:teardown --prefix load_ --project-id $L
yarn workspace @openvaa/dev-seed load-accounts drop-project --project-id $L
yarn workspace @openvaa/dev-seed load-accounts verify-clean --project-id $L --email-domain example.org   # exit 0: all three counts 0
unset LOAD_CANDIDATE_PASSWORD
```

The served variant seeds into the project a deployment serves and keeps it:
`--template load-served`, `--served-project` on `create`, `teardown` and
`verify-clean`, and no `ensure-project` or `drop-project`. Its `verify-clean`
prints `clean_project=skipped`.

## Loading a question interchange file

`--template` also takes a file in the question interchange format of
`@openvaa/app-shared` (`format: "openvaa-questions"`): the JSON document, or
its table form as a `.csv` file. dev-seed parses it with
`parseQuestionInterchange` (or `readCsv` + `unflattenQuestionTable`), converts
it with `templateFromQuestionInterchange`, and writes exactly the file's
categories and questions through `bulk_import`: every synthetic count is 0, no
app settings row, no portraits and no translation expansion.

```bash
yarn db:seed --template "$PWD/questions.json" --external-id-prefix ixq_
yarn db:seed --template "$PWD/questions.csv" --external-id-prefix ixq_
yarn db:seed:teardown --prefix ixq_          # removes them again
```

`yarn db:seed` runs the CLI in `packages/dev-seed`, so a relative path resolves
from there; an absolute path, as above, avoids that.

- **Prefix rules.** The effective `--external-id-prefix` (default `seed_`) is
  passed in before the conversion. Every row's `external_id` gets it, and so
  does a question's `category` reference when that category is in the same
  file; a reference to a category outside the file is used as it is.
  `elections` and `constituencies` references never get it: they name rows by
  their stored external id.
- **Referenced rows must exist.** The elections and constituencies the file
  names must already be in the project; `bulk_import` refuses the write with
  `External reference not found` otherwise. A stated scope is kept as stated:
  `elections: []` stores "all elections, later ones included", and the
  full-fanout default never overrides it.
- **What is written as stated.** `draft`, `custom_data`, `choices` and the
  other keys are written as the file states them; an absent `draft` writes the
  row as a draft, as the Admin App import does.
- **An invalid file is refused before any write,** with one message listing
  each issue's code at its path (and the table form's row and column).
- **Teardown** is by prefix, like any seeded rows:
  `yarn db:seed:teardown --prefix <prefix>`.

## Authoring Custom Templates

Custom templates are plain TypeScript, JavaScript, or JSON files. The
`--template` flag loads any file with a `.ts`, `.js`, `.json` or `.csv`
extension OR any path starting with `./`, `/`, or `../`; a `.json` whose
`format` is `openvaa-questions`, and any `.csv`, is a question interchange file
rather than a template (see
[Loading a question interchange file](#loading-a-question-interchange-file)).

### Worked example: mixing `fixed[]` + `count` (TMPL-03)

Create a file `my-template.ts`:

```ts
import type { Template } from '@openvaa/dev-seed';

const template: Template = {
  seed: 100, // deterministic — same seed = same rows
  externalIdPrefix: 'demo_', // teardown filters on this
  generateTranslationsForAllLocales: false, // single-locale; expand to true for full 4-locale

  elections: {
    count: 0, // suppress synthetic; fixed[] fully describes
    fixed: [
      {
        external_id: 'election_2026',
        name: { en: 'My Demo Election' },
        election_date: '2026-11-01',
        nomination_shape: 'organization_list_and_independents'
      }
    ]
  },

  constituency_groups: {
    count: 0,
    fixed: [{ external_id: 'cg_1', name: { en: 'Districts' } }]
  },

  constituencies: {
    count: 5 // 5 synthetic constituencies — names generated
  },

  organizations: {
    count: 4, // 4 total
    fixed: [
      // — 2 hand-authored, 2 synthetic
      { external_id: 'org_a', name: { en: 'Alpha Party' }, color: '#2546a8' },
      { external_id: 'org_b', name: { en: 'Beta Party' }, color: '#a82525' }
    ]
  },

  candidates: {
    count: 20 // 20 synthetic candidates
  },

  question_categories: {
    count: 2
  },

  questions: {
    count: 8
  },

  nominations: {
    count: 20
  }
};

export default template;
```

Run it:

```bash
yarn db:seed --template ./my-template.ts
```

Check the terminal summary for the rows-per-table breakdown and elapsed time.

### TMPL-03 mixing rule

When both `count` and `fixed` are provided on a collection:

- `fixed[]` rows are emitted verbatim (your hand-authored content).
- The generator fills the remaining `count - fixed.length` rows synthetically.
- Example: `{ count: 8, fixed: [...2 entries...] }` produces 2 hand-authored +
  6 synthetic = 8 total.
- Set `count: 0` with a populated `fixed[]` when you want ONLY hand-authored
  rows and no synthetic filler (this is what the `default` template does for
  elections / constituencies / organizations / question_categories).

### Overrides (advanced)

For per-table logic beyond `fixed[]` (e.g. non-uniform distribution, custom
type rotation), ship an `Overrides` map alongside the template and invoke the
pipeline programmatically:

```ts
import { runPipeline, type Overrides, type Template } from '@openvaa/dev-seed';

const template: Template = {/* ... */};

const overrides: Overrides = {
  candidates: (_fragment, ctx) => {
    // Full control — return rows directly from the function.
    // Reads ctx.faker, ctx.refs.organizations, ctx.externalIdPrefix.
    // See packages/dev-seed/src/templates/defaults/candidates-override.ts
    // for the built-in `default` template's non-uniform distribution.
    return [/* your rows */];
  }
};

await runPipeline(template, overrides);
```

The built-in `default` template ships its own overrides
(`candidates-override.ts` for the `[61, 56, 49, 43, 38, 33, 26, 21]` organization
weighting; `questions-override.ts` for the question-type mix) and
wires them via `BUILT_IN_OVERRIDES` (see
[`src/templates/index.ts`](./src/templates/index.ts)).

### Template shape reference

Every `Template` field is documented via JSDoc on the
[`Template` TypeScript type](./src/template/types.ts). Hover over `Template`
in your IDE to see field-level docs. Key top-level fields:

- `seed: number` — deterministic RNG seed (NF-04).
- `refDate: string` — ISO datetime anchoring every generated date; defaults to
  the exported `SEED_REF_DATE`. Dates are drawn relative to this anchor rather
  than to the system clock, so the same seed emits the same dates on any
  calendar day.
- `externalIdPrefix: string` — teardown filter + row prefix (GEN-04).
- `projectId: string` — bootstrap project UUID (defaults to seed.sql bootstrap).
- `generateTranslationsForAllLocales: boolean` — 4-locale expansion
  (en / fi / sv / da per `staticSettings.supportedLocales`).
- `openForVoters: boolean` — when present, the writer sets the target project's
  `open_for_voters` to this value as its last pass; when absent, openness is
  untouched. dev-seed never creates a project row. Only `perm-closed-project`
  sets it (`false`).
- `app_settings.fixed[0].customization` — the project's customization: its
  branding, and also its translation overrides, publisher name and the other
  members of `StoredCustomization`. Images and font faces are named by their
  files in `src/assets/branding/`
  (`{ asset: 'logo.svg', assetDark: 'logo-dark.svg' }`,
  `{ asset: 'brand-400.woff2', weight: 400 }`); the font's metrics are read
  from its regular face. The writer validates the whole customization with
  `validateStoredCustomization` before anything is written, then uploads the
  assets under `<project>/project/branding/`, replaces the column whole and
  only then removes the project's old branding objects. A member the template
  leaves out is dropped from the stored column. A failure before the column is
  written leaves the old brand intact and at most some unused uploads, which the
  next branded seed removes. A row without the key leaves the column and the
  branding objects as they are.
- `custom_data.video` of a `questions` or `question_categories` row — needs
  caption files in `captions`, or `noSpeech: true` with a `description`.
  The writer refuses any other video before anything is written.
- `portraits: boolean` — when `false`, the writer uploads no candidate
  portrait; absent means `true`. The `load` and `load-served` templates turn
  it off.
- `latent: { dimensions, eigenvalues, centroids, spread, loadings, noise }` —
  latent-factor emitter config (see phase 57).
- Per-entity `{ count?, fixed? }` fragments for each of the 12 non-system
  public tables: `elections`, `constituency_groups`, `constituencies`,
  `organizations`, `alliances`, `factions`, `candidates`, `question_categories`,
  `questions`, `nominations`, `app_settings`, `feedback`.

#### The nomination shape and the nominations it admits

An `elections` row may state `nomination_shape`, one of `organization_list`,
`organization_list_and_independents`, `candidate_only` and `organization_only`.
The column's default in the database is
`organization_list_and_independents`, which is also what the generator writes
for a synthetic election (`count`) and what the minimal-template helper states.

The shape decides which nominations the election admits, and the database
refuses any other row, the seed writer's included: the import fails with
`Nomination shape refused: …`.

| `nomination_shape`                   | Admits                                                        |
| ------------------------------------ | ------------------------------------------------------------- |
| `organization_list_and_independents` | every entity type; a candidate with or without a parent       |
| `organization_list`                  | every entity type; a candidate only under a parent nomination |
| `candidate_only`                     | candidates alone                                              |
| `organization_only`                  | organizations and alliances                                   |

So a template states a nomination shape its own rows are admitted by: a template
that seeds an organization's nomination does not state `candidate_only` for that
election, and one that states `organization_list` gives each candidate's
nomination a parent, or `requestedParentOrganization` in its `custom_data`.
[`tests/nominationShapeCensus.builtins.test.ts`](./tests/nominationShapeCensus.builtins.test.ts)
runs every built-in template through the pipeline and fails, naming the template
and the row, on a nomination its election's nomination shape refuses. A custom template is
not covered by it and meets the refusal at its import.

#### Scoping a question by entity type

A `questions` or `question_categories` row may state `entity_type`: the list of
entity types whose entities answer it.

```ts
questions: {
  count: 0,
  fixed: [
    {
      external_id: 'q-party-line',
      type: 'text',
      name: { en: 'What is the party line on this?' },
      category: { external_id: 'seed_cat-opinion' },
      entity_type: ['organization']
    }
  ]
}
```

- The value is always a list, also for one type. Its members are the database's
  entity types: `candidate`, `organization`, `faction`, `alliance`.
- An absent key, `null` and an empty list all address every entity type.
- The row types refuse a bare string (`entity_type: 'organization'`) at compile
  time, and the database refuses any member that is not an entity type, naming
  the table, the row and the member.
- On a `nominations` row the key is **denied**: the column is generated there
  from the entity the nomination names, so the seed stops before any write and
  names the key, the collection and the row.

## Environment

Requires:

- `SUPABASE_URL` (e.g. `http://127.0.0.1:54321`) — set automatically by
  `supabase start`. In a checkout with a stack slot, `seed` and `seed:teardown`
  run through `scripts/stack-slot.sh exec`, which sets it to the slot's API port
  and takes precedence over the root `.env` (see `apps/supabase/README.md`
  § Local ports).
- `SUPABASE_SECRET_KEY` — the local stack's secret key: the `SECRET_KEY` line of
  `yarn workspace @openvaa/supabase supabase status -o env`, set in the
  repo-root `.env`. It replaces `SUPABASE_SERVICE_ROLE_KEY`, which is no longer
  read: `yarn db:seed` and `yarn db:seed:teardown` refuse a root `.env` that
  still assigns that name (or `PUBLIC_SUPABASE_ANON_KEY` or `SUPABASE_ANON_KEY`),
  or whose `SUPABASE_SECRET_KEY` holds the legacy service-role JWT, through
  `scripts/assert-env-names-current.mjs`.

Optional:

- `DEV_SEED_ALLOW_REMOTE` — `1` or `true` lets the service-role client accept a
  non-local `SUPABASE_URL`, like `--allow-remote`. Any other value, including an
  empty one, leaves the locality guard on. Set it per invocation, never in the
  repo-root `.env`.

Both CLIs require `SUPABASE_SECRET_KEY`: an unset or blank key makes `seed` and
`seed:teardown` exit 1 with a message that names the variable and the command
that prints it, before any client is built. `seed` also requires `SUPABASE_URL`,
which the `Writer` constructor enforces (NF-02). **`seed:teardown` does not go
through the `Writer`** — it constructs `SupabaseAdminClient` directly, which
falls back to `http://localhost:54321` when `SUPABASE_URL` is unset.

Both CLIs also fall back to `PUBLIC_SUPABASE_URL` when `SUPABASE_URL` is unset,
and auto-load the repo-root `.env`. See the warning under Security Notes: that
fallback is the frontend's variable, so what is in your `.env` decides what these
commands act on.

## Security Notes

**Custom templates execute developer-authored code.** Passing `--template <path>`
with a `.ts` or `.js` file loads the module via dynamic `import()`, which
executes any top-level code in the file. This is the SAME trust model as
`tsx` / `ts-node`: do NOT pass `--template` with paths to untrusted files.
JSON templates (`.json` extension) parse as pure data and cannot execute code
(T-58-05-02).

**The service-role client only talks to a local Supabase.** The secret key bypasses
RLS, `db:seed` writes in bulk, and `db:seed:teardown` deletes every row whose
`external_id` matches the prefix across 10 content tables. So every service-role
client dev-seed builds — both CLIs, the `Writer`, and the E2E harness through its
`SupabaseAdminClient` subclass — refuses a host outside this allowlist before it
connects:

- `localhost`, any `127.0.0.0/8` address and `[::1]`
- `host.docker.internal` (the Docker host)
- `supabase.localhost` (the Docker host as `docker-compose.dev.yml` maps it)
- `kong` and `supabase_kong_<project>` (the local gateway inside the Docker network)

The host is matched exactly after URL normalisation, so look-alikes such as
`localhost.example.com`, `127.0.0.1.nip.io` or a hosted `*.supabase.co` project
are refused. The guard checks whichever URL the client is actually constructed
with. Both CLIs auto-load the repo-root `.env` and, when `SUPABASE_URL` is unset,
fall back to `PUBLIC_SUPABASE_URL` (the _deployed frontend's_ variable), so a
`.env` pointing at a hosted instance stops with a refusal instead of acting on
it.

To target a non-local instance on purpose, opt out for that one invocation:
pass `--allow-remote` to `seed` or `seed:teardown`, or set
`DEV_SEED_ALLOW_REMOTE=1` in the environment of the command (the only option for
library and E2E-harness callers). A `seed` of a non-local host must also pass
`--project-id`, whichever opt-out it uses. Do not put `DEV_SEED_ALLOW_REMOTE` in the
repo-root `.env`: both CLIs auto-load it, which would turn the guard off for
every run.

The guards, so you know what you are relying on:

- The locality guard above: no service-role client reaches a non-local host
  without an explicit opt-out.
- The `external_id` prefix scopes teardown; nothing outside it is touched.
- `assertTeardownPrefix` refuses a prefix shorter than 2 characters, which is
  what stops a `LIKE '%'`-adjacent mass delete (T-58-07-02).
- `accounts`, `projects`, `feedback` and `app_settings` are not in the teardown
  set at all, so bootstrap rows survive.

`yarn db:status` prints the local `SUPABASE_URL`. This is a local-development
and CI tool; it is not intended to run against production, and opting out of the
locality guard is the operator's explicit decision.

**Custom templates run with that same service-role client.** The two facts
compose: a template is developer-authored code, and it executes against whatever
instance the environment names.

## Troubleshooting

**`Error: SUPABASE_URL env var is required but not set.`**
Run `yarn db:start` first.

**`Error: Cannot reach Supabase at http://127.0.0.1:54321. Is 'supabase start' running?`**
Check `yarn db:status`. If services are down, run `yarn db:start`.

**`Error: Refusing to use the secret key against non-local Supabase host '<host>'. ...`**
`SUPABASE_URL` (or `PUBLIC_SUPABASE_URL`, when `SUPABASE_URL` is unset) names a
host outside the local allowlist — often a repo-root `.env` or an exported shell
variable pointing at a hosted instance. Point it back at the local stack
(`yarn db:status` prints the URL). If the non-local target is intended, re-run
with `--allow-remote`, or with `DEV_SEED_ALLOW_REMOTE=1` set for that command.

**`Unknown template: 'foo'. Built-in templates: default, e2e/base, perm-1e1cg1co, ...`**
Either use a known built-in name — the message lists them all — or pass a
filesystem path starting with `./`, `/`, or `../` (or a path ending in
`.ts` / `.js` / `.json`). Note `e2e/base`: a bare `e2e` is the retired name and
lands here.

**`Template validation failed: template.candidates.count: Expected number, received string`**
The field path tells you the offending key. Fix the type and re-run.
Zod errors (TMPL-09) include field paths for every violation.

**Teardown leaves rows behind.**
Check the `external_id` prefix — teardown filters on `external_id LIKE ${prefix}%`.
If your rows use a different prefix, pass `--prefix <your-prefix>`. The
2-char minimum guard (T-58-07-02) prevents accidental mass-delete from a
single-character prefix.

**`bulkImport failed: canceling statement due to statement timeout`** (or `bulkDelete failed: …`)
One call outlasted the role's `statement_timeout`. A dataset of more than
`BULK_CALL_MAX_ROWS` rows is already split into calls of that size (see
_Writes at election scale_); a call that still times out needs a smaller
`BULK_CALL_MAX_ROWS` in `src/bulkCalls.ts`. Re-run the same command afterwards:
the rows earlier calls committed are upserted or deleted again without harm.

**Portrait upload fails mid-run.**
Storage upload failure is a seed-blocking error (not a warning) — the run
aborts (exit 1). Re-run after fixing the Storage bucket state
(`yarn db:reset` is the safest way to return to a clean slate).

## Related Docs

- `@openvaa/dev-seed` pipeline foundations — see phase 56
- Latent-factor answer model — see phase 57
- Templates, CLI and default dataset — see phase 58
- Portrait licensing: [`./src/assets/portraits/LICENSE.md`](./src/assets/portraits/LICENSE.md)
- CLAUDE.md, "Seeding local data" — short snippet in root `CLAUDE.md` Common
  Workflows section (DX-04 entry point for AI pair-programmers).

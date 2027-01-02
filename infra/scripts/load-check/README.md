# The load checks

The methods behind the two capacity figures of the deployed stack, and the tools that apply them: voter journeys a
minute and candidate sessions a minute. The voter figure is the highest arrival rate of voter journeys, in **journeys
per minute**, at which the stack stays within the thresholds below. The candidate figure, in **sessions per minute**,
is described in [The candidate load test](#the-candidate-load-test) at the end.

| File                           | What it is                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `../load-check.sh`             | The wrapper: checks the target, the journey and the steps, runs k6 in its pinned image, prints the per-step lines. |
| `voter-journey.js`             | The k6 2.4.0 script: replays the journey at stepped arrival rates and writes the summary.                          |
| `journey.js`                   | The journey and step rules the wrappers, the k6 scripts and the extractor share; runs in Node and in k6 alike.     |
| `scenarios.js`                 | The k6 scenarios of a voter run, one per journey and step, each step's rate shared among the journeys by weight.   |
| `thresholds.js`                | The per-step thresholds the k6 scripts set and `figure.mjs` reads; runs in Node and in k6 alike.                   |
| `figure.mjs`                   | Reads the summary and prints one line per step and the figure.                                                     |
| `journey-from-trace.mjs`       | Turns a Playwright trace of a voter run into a journey file.                                                       |
| `local-journey.json`           | A one-page journey and one asset request against a local dev server, for a dry run of the method.                  |
| `local-multi-journey-a.json`   | The first journey of the local multi-project run, on `http://t-a.localhost:5173`.                                  |
| `local-multi-journey-b.json`   | The second journey of the local multi-project run, on `http://t-b.localhost:5173`.                                 |
| `staging-journey.json`         | The recorded voter journey on staging, extracted with `journey-from-trace.mjs`, which a staging run replays.       |
| `common.sh`                    | What the wrappers share: the k6 image, the staging URL and ref, the Supabase origin rule, the key check.           |
| `candidate-load-check.sh`      | The candidate wrapper: checks the target, the accounts file and the secrets, runs k6, prints the figure.           |
| `candidate-journey.js`         | The k6 candidate session: sign-in, profile, question moves, at stepped arrival rates.                              |
| `candidate-journey-shape.json` | The requests of one candidate session, measured in a browser; the script reads it.                                 |
| `measure-candidate-shape.mjs`  | Walks one candidate session in Chromium and prints its requests, from which the shape file is written.             |

## The tool

k6 2.4.0, run from the official `grafana/k6` image, pinned by digest in `K6_IMAGE` of `common.sh`.
Nothing is added to the repository's packages. The wrapper mounts this directory read-only at `/scripts`, the journey
file read-only, and the new output directory writable at `/out`, and turns k6's anonymous usage report off. The publishable key
reaches k6 through the environment, as `SUPABASE_PUBLISHABLE_KEY`, named on the `docker run` command line without its value.

The script lives under `infra/`, not `tests/`: `tests/` is linted and typechecked, and `k6/http` resolves nowhere in
Node.

## One journey

A journey file is one JSON object:

```json
{
  "base": "https://staging.openvaa.org",
  "routeId": "/(voters)",
  "locale": "en",
  "requests": [{ "method": "GET", "url": "https://staging.openvaa.org/", "kind": "page" }]
}
```

`requests` holds the requests a browser made during one recorded voter run, in their order: the server-rendered pages,
the document navigations to the base host (`kind: page`), the other requests to it, such as fonts and stylesheets
(`kind: asset`), and the reads to the project's Supabase host (`kind: data`), with the body for a POST to
`/rest/v1/rpc/`. It holds no immutable asset (`/_app/immutable/`), no Supabase Auth call
(`/auth/v1/`), no Edge Function call (`/functions/v1/`, `account-access` among them), no relay post, and no header or
cookie. The Supabase Auth limits would be load-tested instead of the stack, and the voter journey is anonymous.

One iteration replays every request of the file in its order, and after each page request, and no asset request,
posts one relay batch to `/api/usage`: `Content-Type: application/json`, `Sec-Fetch-Site: same-origin`, one valid `question_next` event, `{ questionIndex: 0 }`,
whose visit id is stamped with the current time, under the journey's route id and locale and the usage `public`. The requests to the Supabase host carry
`apikey` and `Authorization: Bearer` with the publishable key, or a legacy anon JWT; no other request carries a credential. Response bodies are
discarded.

With `--no-relay` the iteration posts no relay batch, and the relay threshold is not set. Such a run reads egress, not
capacity: its relay p95 prints as `none`, so no step is met, and its figure and figure step print as `none`. It needs no `log` provider, and no
synthetic `question_next` event reaches PostHog.

The Supabase host of a journey is fixed by its base. For the staging base it is the staging project,
`https://<STAGING_SUPABASE_REF>.supabase.co`, the ref pinned in `common.sh` and kept equal to the `project_ref` of
`infra/envs/staging/supabase/terraform.tfvars` by a test; for a local base it is the local Supabase API,
`http://host.docker.internal:54321`, and no other port; for any other https origin it is any one `<ref>.supabase.co`
host. The wrapper passes that origin to the script with the journey, in `JOURNEYS`, and both refuse any other with the
rules of `journey.js`.

`common.sh` holds the pieces the load-check wrappers share: the pinned k6 image, the staging URL and Supabase ref, the
local base and Supabase origin, the Supabase origin admitted for a base, the key check over
`scripts/lib/privileged-key.mjs`, and the self-test helpers. Both wrappers confirm their target with
`scripts/lib/https-origin.sh` and check their steps with `parseSteps` of `journey.js`; the candidate wrapper admits
only the staging URL and a local base.

The committed `staging-journey.json` asks its 50 portraits at Storage's render endpoint,
`/storage/v1/render/image/public/public-assets/<path>?width=100&height=100&resize=cover`, the thumbnail rendition the
voter app requests. The browser sends `Accept: image/webp` and receives WebP; k6 sends no such header and receives
JPEG, so its Storage bytes are an upper bound.

## Steps, thresholds and the abort

The run is a list of steps, each an arrival rate in journeys per minute held for 5 minutes (`--step-seconds 300`, the
default). The rates rise strictly; the wrapper refuses any other list. Each step is one `constant-arrival-rate` scenario per journey, `step_<i>_journey_<n>`, that starts when the
step before it ends, tagged `step: <index from 1>`; arrival rate is an open model, so a slower answer does not slow the arrivals. The stack is
measured as configured, at its own task floor and ceiling.

Per step, each a k6 threshold on that step's sub-metric:

| Threshold          | Sub-metric                                          |
| ------------------ | --------------------------------------------------- |
| page p95 < 1000 ms | `http_req_duration{kind:page,step:<i>}`             |
| relay p95 < 300 ms | `http_req_duration{kind:relay,step:<i>}`            |
| errors < 1 %       | `http_req_failed{step:<i>}`                         |
| no dropped journey | `dropped_iterations{scenario:step_<i>_journey_<n>}` |

A dropped journey is one the arrival rate called for that k6 did not start, because every virtual user was busy. It
fails no request, so a step short of users would otherwise pass at a lower real rate than its label; a step with one
dropped journey is not met. k6 tags `dropped_iterations` with the scenario's name, not with `step`.

Over the whole run, `http_req_failed` above 5 % aborts the run once it has held for a minute (`abortOnFail`,
`delayAbortEval: '1m'`). k6 then exits 99, as it does when any threshold was crossed, which is expected at a step above
the capacity. The steps after an abort have no values and are not met.

## The figure

`figure.mjs` reads `summary.json`, whose `load_check.kind` names the script that wrote it, `voter` here and
`candidate` for the candidate load test below; it refuses a summary of any other kind, or of none. For a voter summary
it prints, per step,

```
step=<i> rate_per_min=<r> page_p95_ms=<x> relay_p95_ms=<y> error_rate=<e> dropped=<n> met=yes|no
```

then `figure_journeys_per_minute=<r>` and `figure_step=<i>`: the rate of the highest step that met every threshold
with every step below it, so the first step that did not meet them ends the figure, or `0` and `none` when the first
step did not, or `none` and `none` for a `--no-relay` run. The values are read from `metrics["<sub-metric>"].values["p(95)"]` and
`metrics["http_req_failed{step:<i>}"].values.rate`, and the step rates from the `load_check` member the script adds to
k6's summary. The figure is recorded with the date, the commit the stack served (`build` of `/api/health`), the task
count and the task CPU during that step, and the resource that bound the next step: the task's CPU or memory, the
Supabase project, or the generator.

Last come the bytes of one journey:

```
bytes_received_per_journey=<n>
storage_bytes_per_journey=<n>
```

`bytes_received_per_journey` is k6's `data_received` over `iterations`, rounded: every byte the generator received,
headers included, per journey. `storage_bytes_per_journey` is the script's `storage_bytes` counter, the
`Content-Length` of every response under `/storage/v1/`, over `iterations`: the portrait share. Each is `none` when its
counter is absent or the run made no journey.

The analytics provider is `log` for the whole run, so the relay is measured up to its queue and nothing reaches
PostHog; it is set by hand before the run and restored afterwards.

## The generator

The load is generated from one workstation, by k6 in Docker Desktop's VM. Every minute of a run, read the generator's
own load beside it:

```bash
while sleep 60; do date -u +%FT%TZ; docker stats --no-stream; netstat -ib; done > <out>-generator.txt
```

A step bound by the generator's CPU or network is named as such and is not a figure of the stack.

A single client measures the **origin**, the frontend task and the Supabase project, not CloudFront: one client reaches
only a small part of one edge location. The script lets k6 pick among the addresses a lookup returns at random
(`dns.select: 'random'`, a one-minute TTL), which spreads the requests over them but does not make the figure an edge
capacity.

## Policies

As read on 2026-11-15:

- **AWS** permits testing one's own CloudFront, ECS and Fargate resources without approval; a stress test has its own
  policy, and approval is needed only above 1 Gbps, and for CloudFront above 500,000 requests a second or 300 Gbps. A
  workstation-sized load is far below each.
- **Supabase** recommends load-testing a staging project, names k6, and asks Team and Enterprise plans for two weeks'
  notice of heavy load testing. The hosted project's plan sets the step caps: `--max-rate` is chosen from it, and the
  first step is small.

## Recording a journey

Record one voter run on staging with a Playwright trace, unzip the trace, then extract its requests:

```bash
unzip -q <trace.zip> -d <trace dir>
cat <trace dir>/*.network \
  | node infra/scripts/load-check/journey-from-trace.mjs \
      --base https://staging.openvaa.org \
      --supabase https://<project ref>.supabase.co \
      --resources <trace dir>/resources \
      --route-id '/(voters)' --locale en \
      > <journey.json>
```

It keeps a GET or HEAD to either origin and a POST to the Supabase origin's `/rest/v1/rpc/`, drops the paths listed
above, every other origin and every other method (no write is replayed), and orders the requests by their start time.
A request to the base origin is a `page` when the trace's `_resourceType` is `document`, and an `asset` otherwise; for
a trace without that field, a path whose last segment has no file extension and that is not under `/api/` is a `page`.
The base-origin requests of the committed `staging-journey.json` are tagged by the second rule: its five navigations
are pages, and its font and stylesheet requests assets.
Of each it copies the method, the URL with its query and, for an RPC, the body, which a trace stores as a resource read
from `--resources`; never a header, a cookie or a response. It prints `journey_requests=<n>` on standard error, and
exits 1 when the trace yields no request or an RPC body could not be read (`journey_bodies_missing=<n>`). `--route-id`
and `--locale` are those of the relay batches the load script posts. Read the file before committing it.

## Running it

A local dry run, against a dev server of this checkout. The wrapper starts k6 with
`--add-host host.docker.internal:host-gateway`: on a Linux Docker the name then resolves to the bridge gateway, not
to loopback, so the dev server listens on `--host 0.0.0.0`. On Docker Desktop `--host 127.0.0.1` also works. Start the
dev server in a second terminal and leave it running:

```bash
FRONTEND_PORT=5275 ANALYTICS_PROVIDER=log \
  __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal \
  yarn workspace @openvaa/frontend dev --host 0.0.0.0
```

Then run the check:

```bash
infra/scripts/load-check.sh \
  --base-url http://host.docker.internal:5275 \
  --journey infra/scripts/load-check/local-journey.json \
  --steps 1 --step-seconds 60 --max-rate 5 --no-relay --out <new dir>
```

`--no-relay` is optional; without it, the dev server's `log` provider takes the relay batches.

A run against a deployment, with the provider set to `log` and the publishable key in the environment. The base URL is
that deployment's https origin, typed again in `--confirm-target`; staging is the example:

```bash
SUPABASE_PUBLISHABLE_KEY=<publishable key> infra/scripts/load-check.sh \
  --base-url https://staging.openvaa.org \
  --confirm-target https://staging.openvaa.org \
  --journey <journey.json> \
  --steps 5,10,20,40 --max-rate 40 --out <new dir>
```

A deployment other than staging needs its own journey, recorded on it with `journey-from-trace.mjs --base <its origin>`
as above, since a journey's base must equal the base URL.

The wrapper refuses, with exit 2 and before anything runs, a base URL that is neither an https origin
(`https://<host>[:<port>]`, a lowercase host, no user info, path, query or fragment; one trailing `/` dropped) nor
`http://host.docker.internal:<port>` nor `http://<label>.localhost:<port>` (see "A multi-project run"), an https base URL without a `--confirm-target` that repeats it character for
character, steps that do not rise strictly, a step above `--max-rate`, a journey to any other host or path, a Supabase host other than the one its base admits, a data request without a key, a key that bypasses row-level security (a secret key or a
service-role JWT), a shell that sets only the retired `SUPABASE_ANON_KEY`, and an existing `--out`. `infra/scripts/load-check.sh --self-test` runs those refusals with no Docker. It prints `k6_exit=<n>`
and then the lines of `figure.mjs`; it exits 0 when k6 exited 0 or 99 and the figure was printed.

## A multi-project run

The multi-project scenario runs several journeys together, each on its own host, so that one run loads several
projects of one host-mode deployment at once. `--journey` is repeated, each `<file>` or `<file>@<weight>` (a positive
whole number, 1 when none is given), and so are `--base-url` and `--confirm-target`: each journey's `base` must be one
of the base URLs, and the n-th `--confirm-target` must repeat the n-th https base URL character for character. Every
refusal above applies to each journey and each base URL, and the journeys must ask one Supabase host between them,
since a deployment has one Supabase project. A journey embeds its project's id in its data requests, so each project
needs a journey of its own, recorded on its host or rebased from another (its `base`, its page URLs and every
`project_id=eq.<id>`).

Each step's rate is shared among the journeys by weight: a journey runs rate x weight / (the sum of the weights)
journeys per minute, in one `constant-arrival-rate` scenario per journey and step, `step_<i>_journey_<n>`, tagged with
the step and the journey's host (`scenarios.js`). The step lines, the figure and the egress lines are read
over every journey's requests, a step's `dropped` being the sum over its scenarios. After them `figure.mjs` prints one
line per host and step, in the order of the base URLs:

```
host=<host> step=<i> rate_per_min=<r> page_p95_ms=<x> error_rate=<e>
```

`<host>` is the base URL's host with its port, if it has one. The host lines enter neither a step's `met` nor the figure; they show
whether one project slowed or failed while the others did not. One journey is a list of one: it runs at each
step's full rate, whatever weight it was given, and no host line is printed.

A local dry run uses two tenants of a host-mode dev server, `http://t-a.localhost:5173` and
`http://t-b.localhost:5173`, and the two journeys `local-multi-journey-a.json` and `local-multi-journey-b.json`, rebased
from `local-journey.json` onto the default project (`00000000-0000-0000-0000-000000000001`, made by `seed.sql`) and the
E2E suite's project (`00000000-0000-0000-0000-0000000000e2`, made by the first E2E run). A base
`http://<label>.localhost:<port>` of one lower-case label is admitted as a local base, with the local Supabase API as
its Supabase host, and the wrapper starts k6 with `--add-host <label>.localhost:host-gateway` for it, since inside the
container a name under localhost is otherwise the container's own loopback. The tenants are mapped as the host-mode E2E
run maps its suite project (`tests/scripts/e2e-run.sh`, `PLAYWRIGHT_FRONTEND_HOST_MODE`): a run-local
`tenant_zone = 'localhost'` and a subdomain host per project, written by the test-only helper of
`apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql`. No E2E run may be in progress, and port 5173 must be
free.

The recipe uses the shared local stack, on its default ports, which must be running (`yarn db:start`). A checkout with a
stack slot first stops its own stack and leaves the slot, with `yarn db:stop` and `yarn stack:slot clear`. Map the
tenants:

```bash
db() { psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 "$@"; }
db -Atc "SELECT COALESCE(tenant_zone, 'NULL') FROM private.deployment_settings"   # record it
db -f apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql
db -c "UPDATE private.deployment_settings SET tenant_zone = 'localhost'"
db -c "SELECT public.test_project_subdomain_set('00000000-0000-0000-0000-000000000001', 't-a'),
              public.test_project_subdomain_set('00000000-0000-0000-0000-0000000000e2', 't-b')"
```

Start the dev server in a second terminal and leave it running:

```bash
PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost ANALYTICS_PROVIDER=log \
  yarn workspace @openvaa/frontend dev --host 0.0.0.0
```

Then run the check in the first terminal:

```bash
SUPABASE_PUBLISHABLE_KEY=<local publishable key> infra/scripts/load-check.sh \
  --base-url http://t-a.localhost:5173 --base-url http://t-b.localhost:5173 \
  --journey infra/scripts/load-check/local-multi-journey-a.json@1 \
  --journey infra/scripts/load-check/local-multi-journey-b.json@1 \
  --steps 2 --step-seconds 30 --max-rate 5 --no-relay --out <new dir>
```

The dev server listens on `--host 0.0.0.0`: a server bound to loopback is out of the container's reach whatever
`--add-host` says. A tenant name needs no `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` entry, since Vite admits every name
under localhost. `--steps 2` is one step of 2 journeys a minute, one per tenant at equal weights; both hosts' lines
should show requests answered with an error rate of 0. The E2E suite's project holds no election between runs: its
pages still answer 200, and the dev server logs `A DataProvider returned an invalid result` for it. Afterwards stop the dev server and put the stack back: delete the subdomain hosts under localhost,
restore the recorded `tenant_zone` (`NULL` here) and drop the helper. An E2E run that finds `tenant_zone = 'localhost'`
or such a host at its start does the same and logs it. Run the clean-up in the shell that defined `db`:

```bash
db -c "DELETE FROM public.project_domains WHERE kind = 'subdomain' AND host LIKE '%.localhost'"
db -c "UPDATE private.deployment_settings SET tenant_zone = NULL"   # the recorded value
db -c "DROP FUNCTION IF EXISTS public.test_project_subdomain_set(uuid, text)"
```

A hosted multi-project run is an operator step: one journey recorded on each tenant host, each https base URL typed
again in its own `--confirm-target`, the provider set to `log` on the deployment, as for any hosted run.

## The candidate load test

The candidate side of the load test: how many candidates a minute can sign in, fill their profile and answer their
questions while the stack stays within its thresholds. The figure is in **sessions per minute**, a session being one
sign-in.

### One session

One k6 iteration is one synthetic candidate, with one account of `load-accounts create`
(`packages/dev-seed/README.md`, "Load-test accounts"), in the order of `candidate-journey-shape.json`, the requests of a
real session measured in Chromium with `measure-candidate-shape.mjs` (see "Re-measuring the shape" below):

1. the sign-in page and its five anonymous Supabase reads, then the sign-in itself: a form post of the email address
   and the password to `/contestant/login/email` with `Origin` set to the base URL, `Accept: text/html` (a browser without script, which SvelteKit answers with the action's redirect rather than the JSON an enhanced form gets) and no redirect followed, 303
   expected. With `--first-sign-in` it is the invitation-link path instead: a post of the account's `token_hash` and
   `type` to `/auth/confirm` (accounts made with `--link-tokens`; each token works once);
2. the access token, decoded in memory from the `sb-<ref>-auth-token` cookie the frontend set (its `.0`, `.1` chunks
   joined, the `base64-` prefix removed); a sign-in counts as successful when it answered 303 and set that cookie;
3. the protected home: its two `__data.json` requests and the five Supabase reads, now as the user;
4. the entity's version, read once with `get_entity_user_data` (the browser receives it inside a `__data.json`, which
   the script does not parse; one request a session more than a browser makes);
5. the profile: its two `__data.json` requests and `get_entity_notices`, then `--autosaves` writes of a growing long
   text 1 to 3 s apart (the autosave stores after 1 s without typing), then the profile's Save, measured as two writes;
6. the questions overview's `__data.json`, then `--questions` question moves. A move is what the browser sends: one
   `__data.json` with `x-sveltekit-invalidated` (the entity refresh after every in-app navigation; the question page
   itself loads no server data), `--think-seconds` of thought, and one `upsert_answers` of a Likert answer.

Every write carries `p_expected_version`, the `updated_at` the previous reply returned, so a correct run is refused as
`changed` (OV007) never; such a refusal is counted in `save_changed` and fails its step. A signed-in session that
cannot go on although no request failed is counted once in `journey_failed`, which fails its step too: the version
read answers 200 without a version (as when the row is hidden from the user), a save answers 200 without a readable
version, or a protected `__data.json` answers 200 with a redirect node (as once the session is lost). Without it such
a session would end silently, and a step could meet its thresholds on the few sessions that finished. The script sends nothing to
`/auth/v1/`, `/functions/v1/`, `/storage/v1/` or `/api/usage`: the sign-in goes through the frontend, whose server
spends the Auth budget a launch day spends, and the relay is the voter check's. It posts to no frontend path but the
two sign-in forms and to no RPC but `upsert_answers`, `get_entity_user_data` and `get_entity_notices`.

Each session takes its own account: the accounts are dealt out in the order the sessions start, and the wrapper refuses
a file with fewer accounts than the steps start sessions (each step its rate times its minutes, plus one).

### Re-measuring the shape

When a contestant route, its server loads or its `__data.json` invalidation changes, measure the session again and
rewrite `candidate-journey-shape.json` from it. On a local stack, make a small load project as in "Running it locally"
below (a template spreading `loadTemplate` with ten candidates is enough) and at least two accounts, empty those
accounts' candidates' answers (the `load` template answers every question, and a candidate with answers is not walked
through the profile and the questions as on a launch day), serve the project, and run the walk from the repository
root:

```bash
FRONTEND_PORT=5276 PUBLIC_PROJECT_ID=$L ANALYTICS_PROVIDER=log \
  yarn workspace @openvaa/frontend dev --host 127.0.0.1 > "$S/dev.log" 2>&1 &
BASE_URL=http://127.0.0.1:5276 SUPABASE_URL=http://127.0.0.1:54321 ACCOUNTS="$S/accounts.json" ACCOUNT_INDEX=0 \
  node infra/scripts/load-check/measure-candidate-shape.mjs > "$S/walk.json"
```

`walk.json` holds a `cold` and a `warm` walk, each a list of requests tagged with the phase of the walk they belong to.
Write the shape from the warm one: its `signIn`, `home`, `profile` and `questionsList` lists from those phases, one
question move's requests as `perMove.requests` with their counts, and `measuredAt`, `commit` and `method` naming the
date, the tree and this script. The relay's `/api/usage` posts stay out (`notSent`). The unit test of the shape file
checks its per-move counts against its own request list.

### Assumptions

The steps are sign-ins per minute. The launch-day assumptions size the peak: 5,000 candidates, 20 % of them signing in during the first
hour, the peak minute three times that hour's mean, **50 sessions a minute**. The session is 20 question moves 15 s
apart and three autosave writes. All of these are arguments (`--steps`, `--questions`, `--think-seconds`,
`--autosaves`); the script writes them, with the assumptions, into `load_check` of `summary.json`, and the figure
prints them beside the result. To change an assumption, change the arguments; no file is edited.

### Thresholds and the figure

Per step, each a k6 threshold on that step's sub-metric:

| Threshold             | Sub-metric                                 |
| --------------------- | ------------------------------------------ |
| sign-in p95 < 2000 ms | `http_req_duration{kind:sign_in,step:<i>}` |
| save p95 < 1000 ms    | `http_req_duration{kind:save,step:<i>}`    |
| page p95 < 1000 ms    | `http_req_duration{kind:page,step:<i>}`    |
| sign-ins ≥ 99 %       | `sign_in_success{step:<i>}`                |
| errors < 1 %          | `http_req_failed{step:<i>}`                |
| no changed save       | `save_changed{step:<i>}`                   |
| no failed journey     | `journey_failed{step:<i>}`                 |
| no dropped session    | `dropped_iterations{scenario:step_<i>}`    |

`page` is every `__data.json` after the sign-in; the sign-in page itself is `entry` and the Supabase reads `read`,
both kept in the summary and thresholded on nothing. A session whose sign-in failed sends nothing after it, so the
save and page p95 of a step are those of its signed-in sessions, and `signed_in_sessions` says how many there were. A
session lasts minutes, so the sessions a step starts run on into the next step, under their own step's tag. Page and
save errors above 5 % for a minute abort the run; a refused sign-in does not, so a step above a sign-in throttle still
measures the sessions that got in.

`figure.mjs` reads a summary whose `load_check.kind` is `candidate` and prints, per step,

```
step=<i> rate_per_min=<r> signed_in_sessions=<n> sign_in_p95_ms=<x> save_p95_ms=<y> page_p95_ms=<z> sign_in_success=<s> sign_in_attempts=<n> sign_in_failed=<n> error_rate=<e> save_changed=<n> journey_failed=<n> dropped=<n> met=yes|no
```

then `figure_sessions_per_minute=<r>` and `figure_step=<i>` (the highest step that met every threshold with every
step below it), `figure_meets_assumed_peak=yes|no`, and the `assumed_…` and `session_…` lines.

`sign_in_attempts` and `sign_in_failed` are k6's own counts of the step's sign-ins and of those not answered with a
session, the passes plus the fails, and the fails, of `sign_in_success{step:<i>}`. `sign_in_failed` counts every sign-in
that yielded no session, whatever the cause: a refusal, which answers 400 from the form action, or 429 when Auth refused the sign-in at its rate limit, a
5xx, a timeout or a reply without the session cookie. It is the count of record of failed sign-ins per step. The
frontend's `Contestant sign-in failed:` lines name the reason of a refusal and are a lower bound: the task's log driver
runs non-blocking and can drop lines when its buffer is full, and Logs Insights indexes lines after a delay. The local
stack enforces no Auth rate limit, so a local run proves the script and says nothing about the hosted Auth budget.

### The wrapper's refusals

`candidate-load-check.sh` refuses, with exit 2 and before anything runs, every target the voter wrapper refuses (a base
URL off the allow-list, staging without a matching `--confirm-target`, steps that do not rise or exceed `--max-rate`,
an existing `--out`, an empty or retired or row-level-security-bypassing key), and also a `--supabase-url` other than
the one the base admits (`https://<STAGING_SUPABASE_REF>.supabase.co` for staging, `http://host.docker.internal:54321`
locally), an accounts file that is missing, inside this repository, not an accounts file, short of accounts or of
opinion questions, or without link tokens under `--first-sign-in`, and an empty `LOAD_CANDIDATE_PASSWORD`. The password
and the key reach k6 by name only; the accounts file is mounted read-only. `--self-test` runs the refusals with no
Docker. Exit 0 when k6 exited 0 or 99 and the figure was printed, 1 when k6 exited otherwise or wrote no summary, 2 on
a refusal.

### Running it locally

A fresh load project, its accounts in a scratch directory outside the repository, a dev server serving that project,
the run, and the clean-up. Run it under the E2E lock, after `openvaa-stack-up`; `SUPABASE_URL` and
`SUPABASE_SECRET_KEY` come from the repo-root `.env`.

```bash
L=$(node -e "console.log(crypto.randomUUID())")
S=$(mktemp -d)                                              # mode 700, outside the repository
export LOAD_CANDIDATE_PASSWORD=$(openssl rand -base64 24)   # this shell only
yarn workspace @openvaa/dev-seed load-accounts ensure-project --project-id $L
yarn db:seed --template load --project-id $L                 # or a smaller template spreading loadTemplate
yarn workspace @openvaa/dev-seed load-accounts create --project-id $L --count 60 --out "$S/accounts.json"
FRONTEND_PORT=5275 PUBLIC_PROJECT_ID=$L ANALYTICS_PROVIDER=log \
  __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal \
  yarn workspace @openvaa/frontend dev --host 0.0.0.0 > "$S/dev.log" 2>&1 &
SUPABASE_PUBLISHABLE_KEY=<local publishable key> \
  infra/scripts/load-check/candidate-load-check.sh --base-url http://host.docker.internal:5275 \
  --supabase-url http://host.docker.internal:54321 --accounts "$S/accounts.json" \
  --steps 2,4 --step-seconds 60 --max-rate 5 --questions 5 --think-seconds 5 --out "$S/run"
grep -c 'Contestant sign-in failed:' "$S/dev.log"           # 0 expected
kill %1
yarn workspace @openvaa/dev-seed load-accounts teardown --project-id $L --email-domain example.org
yarn db:seed:teardown --prefix load_ --project-id $L
yarn workspace @openvaa/dev-seed load-accounts drop-project --project-id $L
yarn workspace @openvaa/dev-seed load-accounts verify-clean --project-id $L --email-domain example.org   # exit 0: all three counts 0
rm -rf "$S"; unset LOAD_CANDIDATE_PASSWORD
```

### Running it on staging

The same sequence against the staging project, the command a launch runbook calls. Every `load-accounts` call takes
`--allow-remote --confirm-ref <staging ref>`, the seed `--allow-remote --confirm-ref <staging ref> --project-id`, its
teardown `--allow-remote --project-id`; `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are the staging project's. The staging
frontend serves the load project only while its `PUBLIC_PROJECT_ID` is overridden to `$L` for the run's duration and
restored afterwards; the alternate keeps the served project and seeds into it with the `load_` prefix (`--template
load-served`, `--served-project` on `create`, `teardown` and `verify-clean`, no `ensure-project` or `drop-project`). The
provider is `log` for the run. The wrapper names the k6 container `openvaa-k6-candidate-<pid>`, so a monitor of the
generator finds it in `docker stats`.

```bash
L=$(node -e "console.log(crypto.randomUUID())")
S=$(mktemp -d)
export LOAD_CANDIDATE_PASSWORD=$(openssl rand -base64 24)
yarn workspace @openvaa/dev-seed load-accounts ensure-project --allow-remote --confirm-ref cofbsatfrdysyphajsky --project-id $L
yarn db:seed --template load --allow-remote --confirm-ref cofbsatfrdysyphajsky --project-id $L
yarn workspace @openvaa/dev-seed load-accounts create --allow-remote --confirm-ref cofbsatfrdysyphajsky --project-id $L --count 5000 --out "$S/accounts.json"
# the staging frontend serves $L (PUBLIC_PROJECT_ID override) with the log provider
SUPABASE_PUBLISHABLE_KEY=<staging publishable key> \
  infra/scripts/load-check/candidate-load-check.sh --base-url https://staging.openvaa.org --confirm-target https://staging.openvaa.org \
  --supabase-url https://cofbsatfrdysyphajsky.supabase.co --accounts "$S/accounts.json" \
  --steps 5,10,25,50,75 --max-rate 75 --out "$S/run"
# restore PUBLIC_PROJECT_ID and the provider; read 'Contestant sign-in failed:' in the frontend's log
yarn workspace @openvaa/dev-seed load-accounts teardown --allow-remote --confirm-ref cofbsatfrdysyphajsky --project-id $L --email-domain example.org
yarn db:seed:teardown --prefix load_ --allow-remote --project-id $L
yarn workspace @openvaa/dev-seed load-accounts drop-project --allow-remote --confirm-ref cofbsatfrdysyphajsky --project-id $L
yarn workspace @openvaa/dev-seed load-accounts verify-clean --allow-remote --confirm-ref cofbsatfrdysyphajsky --project-id $L --email-domain example.org
rm -rf "$S"; unset LOAD_CANDIDATE_PASSWORD
```

The password sign-in spends Auth's token limit, `rate_limit_token_refresh` (150 per 5 minutes with bursts of 30 by
default, so 30 a minute), and every sign-in arrives from the frontend task's address. The first step, 5 a minute, sits
under it: it measures the save and page latencies of signed-in sessions even when the steps above it meet the limit. A
deployment sizes the limit from its own peak, as the deployment guide's hosted-settings page
(`apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md`) describes; the staging root
sets 600. The assumed peak, 50 a minute, lies inside the range. The 825 sessions of these steps need 830 accounts at least (each step one more than
its rate times five), which the 5,000 cover.

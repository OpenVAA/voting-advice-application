# Phase 207: Portrait Caching and Election-Scale Load - Pattern Map

**Mapped:** 2026-12-05
**Files analyzed:** 27 (new or modified, from 207-CONTEXT.md and 207-RESEARCH.md § Recommended Project Structure)
**Analogs found:** 25 / 27

Line numbers are those of the tree at mapping time. Comment hygiene (CLAUDE.md) applies to every file under `apps/`, `packages/`, `tests/` and `infra/`: no `D-NN`, no plan numbers, no `.planning/` paths, only "see phase N". The session script and its self-test live under `.planning/` and are exempt.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts` (mod) | utility (URL builder) | transform | itself (`toUrl`, lines 15-17) | exact |
| `apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.test.ts` (mod) | test | transform | itself | exact |
| `parseJsonbColumn.test.ts`, `supabaseDataProvider.test.ts`, `supabaseDataWriter.test.ts` (mod: `formats` added to whole-`Image` `toEqual`s) | test | transform | `storageUrl.test.ts` | exact |
| `apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts` (mod) | utility (upload) | file-I/O | itself, line 51 | exact |
| `apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.test.ts` (mod) | test | file-I/O | itself, line 30 | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:659` (mod) | test | file-I/O | itself | exact |
| `packages/app-shared/src/data/schemas/storedImage.schema.ts` (mod: shared cache-control constant) | config constant | — | the same file's exported `StoredImageSchema` + TSDoc | exact |
| `apps/frontend/src/lib/components/avatar/Avatar.svelte` (mod, optional fallback) | component | event-driven (img error) | itself, `handleImgError` lines 104-106 | exact |
| `apps/frontend/src/lib/components/avatar/Avatar.svelte.test.ts` (new, if fallback adopted) | test (component) | event-driven | `apps/frontend/src/lib/components/image/Image.svelte.test.ts` | exact |
| `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts` (mod, D-86) | utility (rune store) | event-driven / write queue | itself | exact |
| `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts` (mod) | test | event-driven | itself, `setup()` lines 46-83 | exact |
| `apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts` (mod: `answerSaver`) | store | CRUD (write queue) | itself, `saveAnswers` 464-499 and `save` 501-508 | exact |
| `apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts` (mod) | type | — | itself, `saveAnswers` member 106-113 | exact |
| `apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts` (mod) | test | CRUD | itself, lines 1621-1648 and 1652-1708 | exact |
| `packages/dev-seed/src/supabaseAdminClient.ts` (mod: `uploadPortrait` cacheControl) | service (admin client) | file-I/O | itself, lines 883-890 | exact |
| `packages/dev-seed/tests/supabaseAdminClient.test.ts` (mod) | test | file-I/O | itself, lines 206-227 | exact |
| `packages/dev-seed/src/template/types.ts`, `template/schema.ts`, `writer.ts`, `cli/seed.ts` (mod: "no portraits" switch) | config / service | batch | the `openForVoters` slot (types 123-126, schema ~101-107, writer `write` options, seed.ts:124-127) | exact |
| `packages/dev-seed/src/templates/load.ts` (new) + `templates/index.ts` (register) | config (template) | batch | `packages/dev-seed/src/templates/smoke.ts` | exact |
| load-accounts script (new; suggested `packages/dev-seed/src/cli/load-accounts.ts` + help) | CLI / service | batch (CRUD on auth users) | `packages/dev-seed/src/cli/teardown.ts` (CLI shape) + `tests/tests/utils/supabaseAdminClient.ts` `registerWithGrants` 1122-1150, `insertEntityEditorGrant` 853-879, `insertTermsOfUseAcceptance` 1086-1093, `removeUsersByEmailPrefix` 255-266 | role-match (composite) |
| load-accounts tests (new) | test | batch | `packages/dev-seed/tests/supabaseAdminClient.test.ts` (mocked `createClient`), `tests/cli/teardown.test.ts` | role-match |
| `infra/scripts/load-check.sh` (mod: `--add-host`, local Supabase host, `--no-relay`, candidate mode or delegation) | script (wrapper) | request-response (guarded launcher) | itself | exact |
| `infra/scripts/load-check/candidate-journey.js` (new) | k6 script | request-response, streaming load | `infra/scripts/load-check/voter-journey.js` | exact |
| `infra/scripts/load-check/candidate-load-check.sh` (new, or a mode of `load-check.sh`) | script (wrapper) | request-response | `infra/scripts/load-check.sh` | exact |
| `infra/scripts/load-check/figure.mjs` (mod: bytes per journey, candidate figure) | utility (summary reader) | transform | itself | exact |
| `infra/scripts/load-check/staging-journey.json` (derived renditions variant) + `README.md` (SC5 commands) | data / docs | — | itself; README § Running it 147-175 | exact |
| `infra/scripts/load-check.test.ts` (mod) | test (static + self-test) | — | itself | exact |
| `tests/tests/specs/voter/<portrait-cache>.spec.ts` (new) + project block in `tests/playwright.config.ts` | E2E test | request-response (network observation) | `tests/tests/specs/perf/performance-budget.spec.ts` (request counting + warm-up reload); project block of `voter-dark-mode` / `voter-results-redraw` (config 597-648) | role-match (no CDP precedent) |
| `.planning/.../207-.../evidence/207-session-1.sh` (+ `-selftest.sh`) | operator script | batch (record lines) | `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-14-storage-cache-measure.sh`; sitting/self-test pair `190.1-05-rotate-keys-sitting.sh` + `-selftest.sh` with lib `189.1.2-sitting-selftest-lib.sh` | exact |

## Pattern Assignments

### `storageUrl.ts` (utility, transform)

**Analog:** itself. Current body (lines 12-32):
```typescript
export function parseStoredImage(stored: StoredImage | null | undefined, supabaseUrl: string): Image | undefined {
  if (!stored?.path) return undefined;

  function toUrl(p: string): string {
    return `${supabaseUrl}/storage/v1/object/public/public-assets/${p}`;
  }

  const image: Image = {
    url: toUrl(stored.path)
  };

  if (stored.pathDark) {
    image.urlDark = toUrl(stored.pathDark);
  }
  ...
  return image;
}
```
- Add a sibling `toRenderUrl(p)` next to `toUrl`, the fixed query as a module constant (`'width=100&height=100&resize=cover'`), and `image.formats = { thumbnail: { url, ...(pathDark && { urlDark }) } }`. `Image['formats']` is `Record<string, ImageBase> | null` (`packages/data/src/core/image.type.ts:8`).
- The consumer needs no change: `getImageUrl` (`apps/frontend/src/lib/utils/image.ts:19-26`) already does `format && image.formats?.[format] ? image.formats[format] : image`, then `formatLevel.urlDark || image.urlDark` for dark. That fallback is why the thumbnail `urlDark` must be set whenever `pathDark` exists (RESEARCH Pitfall 1).
- Keep the TSDoc block (lines 4-11) and extend it with one sentence on the thumbnail. No history narrative.

**Test pattern** (`storageUrl.test.ts` lines 1-14): one `it` per shape, a whole-object `toEqual` against literal URLs, `supabaseUrl = 'http://localhost:54321'`. Extend every existing `toEqual` with `formats`, add a `pathDark` case asserting the dark thumbnail. The same `formats` churn hits the other test files that `toEqual` a whole `Image` (RESEARCH Pattern 1, about 26 literal expectations).

---

### `entityImageUpload.ts` (utility, file-I/O)

**Analog:** itself, the single upload site:
```typescript
  const { error } = await client.storage
    .from('public-assets')
    .upload(storagePath, file, { cacheControl: '3600', upsert: true });
  if (error) throw new Error(`Image upload failed: ${error.message}`);
```
- Replace `'3600'` with the shared named constant. Imports follow the file's own header (`import { log } from '@openvaa/app-shared';`), so the constant comes from `@openvaa/app-shared` too.
- Tests pinning the literal: `entityImageUpload.test.ts` line 30 (`expect(upload).toHaveBeenCalledWith(path, file, { cacheControl: '3600', upsert: true })`) and `supabaseDataWriter.test.ts:659`. Assert against the constant's literal value (`'31536000, immutable'`), not the import, so the test pins the value.
- Test stub pattern to reuse (`entityImageUpload.test.ts` 13-19):
```typescript
function clientWith(error: unknown = null) {
  const upload = vi.fn().mockResolvedValue({ data: error ? null : { path: 'uploaded' }, error });
  const from = vi.fn().mockReturnValue({ upload });
  // reason: only the Storage member the helper reaches is stubbed.
  const client = { storage: { from } } as unknown as SupabaseClient<Database>;
  return { client, from, upload };
}
```

### Shared constant in `packages/app-shared/src/data/schemas/storedImage.schema.ts`

Follows the file's own convention: an exported `const` with a TSDoc block explaining the stored-vs-application split (lines 3-16). dev-seed already depends on `@openvaa/app-shared` (`packages/dev-seed/package.json:22`), so the one constant serves both the frontend and dev-seed. Check the package barrel re-exports the schemas module before importing by name.

---

### `Avatar.svelte` (component, optional fallback)

**Analog:** itself. State and handler (lines 39, 104-110):
```svelte
  let imageStatus: 'error' | 'loading' | 'loaded' = $state('loading');
  ...
  function handleImgError(): void {
    imageStatus = 'error';
  }
```
Both `<Image ... format="thumbnail" onerror={handleImgError} />` call sites (lines 122-128, 131-137) would read a `$state` format (`'thumbnail'` then `undefined`) and the handler steps down once before setting `'error'`. The `linkFullImage` `href={avatarData.image.url}` (line 117) stays the original. Svelte 5 context rule: `t` is a stable reference (destructured at line 33 already), nothing reactive is destructured.

**Component test analog:** `apps/frontend/src/lib/components/image/Image.svelte.test.ts` (lines 5-40): `vi.mock('#lib/contexts/component/index.ts', ...)` returning `{ t, get darkMode() }`, dynamic `await import('./Image.svelte')`, `mount(...)` into a `div`, `flushSync()`, `unmount` in `afterEach`. Fire `img.dispatchEvent(new Event('error'))` and assert the `src` steps from the render URL to the original, then to initials on a second error.

---

### `answerAutosave.svelte.ts` (D-86)

**Analog:** itself. The call that binds late (lines 72-82):
```typescript
  async function attempt(questionId: Id): Promise<'saved' | 'failed' | 'changed'> {
    try {
      const result = await userData.saveAnswers([questionId]);
      ...
  }
```
and the store type it reads (line 57):
```typescript
  userData: Pick<EntityUserDataState, 'setAnswer' | 'saveAnswers' | 'current' | 'unsavedQuestionIds'>;
```
- Add `'answerSaver'` to the `Pick`, a `targets = new Map<Id, (ids: ReadonlyArray<Id>) => Promise<SaveAnswersResult>>()` beside `running` / `again` (lines 61-62), set it in `stage()` right after `userData.setAnswer` (line 100) and in `saveAgain()` after `handles()` (line 106), and call `targets.get(questionId)!([questionId])` in `attempt`.
- Logging stays as is: `log.error(\`Autosave of question ${questionId} failed: ...\`)` names the id and the error name, never the text.

**Test analog** (`answerAutosave.svelte.test.ts` 46-83): the fake `userData` with `$state` draft, `saveAnswers = vi.fn(() => deferred().promise)`, `createAnswerAutosave` inside `$effect.root`, `settle()` helper (lines 29-32). Extend the fake with a `loaded` entity id and an `answerSaver: vi.fn(() => { const bound = loaded; return vi.fn(() => { record(bound); ... }) })`. The red case: stage on A, hold write 1, stage again, set `loaded` to B (and `undefined`), resolve write 1, expect the follow-up's entity to be A.

### `entityUserDataState.svelte.ts` (store, write queue)

**Analog:** itself. Today's `saveAnswers` (lines 464-499) already takes `saved` and `draft` untracked at call time and enqueues:
```typescript
  saveAnswers = (questionIds: ReadonlyArray<Id>): Promise<SaveAnswersResult> => {
    // As in `save`, the entity and its draft are taken when the write is asked for, and the drafted answers are read when its turn comes.
    const saved = untrack(() => this.#savedData);
    if (!saved) return Promise.reject(new Error('saveAnswers called before user data loaded'));
    const draft = untrack(() => this.#draft);
    return this.#enqueue(async () => {
      ...
      if (this.#isLoaded(key)) {
        this.#mergeEntityAnswers(updatedAnswers);
        this.#recordWritten(updatedAnswers, sent);
      }
      this.#removeSentUnchanged(draft, sent);
      return { type: 'success' };
    });
  };
```
The exact precedent for the split is `save` / `#save` (lines 501-517): a public arrow that captures `{ saved, draft, staged }` untracked and `this.#enqueue(() => this.#save({ saved, draft, staged }))`. Move the enqueued body into `#saveAnswersOf(saved, draft, questionIds)`, add `answerSaver` returning the bound closure, and make `saveAnswers = (ids) => this.answerSaver()(ids)`. Helpers it relies on: `#enqueue` (262-266), `#removeSentUnchanged` (271-282), `#isLoaded` (294-296).

**Type file:** add `answerSaver` beside `saveAnswers` in `entityUserDataState.type.ts` (lines 106-113), TSDoc in the same voice ("Queued behind any write in flight ...", `@returns`, `@throws`).

**Test analog:** `entityUserDataState.svelte.test.ts` "a property write that resolves after another entity was loaded merges nothing into that entity" (lines 1621-1648): hold a `deferred` writer call, `store.init(makeUserData(), USER_A)` to switch entity, resolve, assert `updateEntityProperties.mock.calls[0][0].target`. Put the new cases in the `describe('entityUserDataState — the write queue, saveAnswers and resetUnsaved({ keep })')` block (line 1652), whose `setup()` (1666-1679) builds the store with `makeFakeWriter()` under `$effect.root`. Assert `updateAnswers.mock.calls[n][0].target` is A and A's drafted answer is removed after `leaveEntity()` (store 372-378) or an `init` of B.

---

### `packages/dev-seed/src/supabaseAdminClient.ts` `uploadPortrait`

**Analog:** itself (lines 883-890):
```typescript
  async uploadPortrait(candidateId: string, externalId: string, filename: string, bytes: Uint8Array): Promise<string> {
    const path = `${this.projectId}/candidates/${candidateId}/${filename}`;
    const { error } = await this.client.storage
      .from('public-assets')
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error(`Portrait upload failed for ${externalId}: ${error.message}`);
    return path;
  }
```
Add `cacheControl: <shared constant>` to the options object. The test at `tests/supabaseAdminClient.test.ts` 206-227 reads `uploadedOpts` from `mockState.uploadCalls[0]`; add `expect(uploadedOpts.cacheControl).toBe('31536000, immutable')`.

### dev-seed "no portraits" switch

**Analog:** the `openForVoters` slot, plumbed end to end:
- `src/template/types.ts` `Template` (line 126): `openForVoters?: boolean;`
- `src/template/schema.ts` (lines ~101-107): `openForVoters: z.boolean().optional(),` with a TSDoc saying what present and absent mean. The schema is `.strict()`, so a type-only field is refused at seed time.
- `src/writer.ts` `write(data, externalIdPrefix, options: { openForVoters?: boolean; templateName?: string })` (lines 112-116); Pass 4 is lines 156-158 (`const portraits = await this.uploadPortraits(externalIdPrefix);`). Guard it with the new option and return `{ portraits: 0 }` when off.
- `src/cli/seed.ts` lines 124-127 pass `{ openForVoters: template.openForVoters, templateName: templateArg }`; the E2E `setupFromTemplate` is the second caller (writer TSDoc, line 108).
- Writer pass tests: `tests/writer.test.ts` `describe('uploadPortraits pass (GEN-09)')` (line 351), incl. `returns { portraits: 0 } when no candidates exist` (546-550) as the shape for "returns 0 when the template turns portraits off".

### `packages/dev-seed/src/templates/load.ts` (new template)

**Analog:** `packages/dev-seed/src/templates/smoke.ts` (whole file, 79 lines). Copy its shape:
```typescript
import { LIKERT_5_EN, MINIMAL_BASE_APP_SETTINGS } from './e2e/perm/shared';
import type { QuestionsFixedRow } from '../template/permittedKeys';
import type { Template } from '../template/types';

const PREFIX = 'smoke_';
...
export const smokeTemplate: Template = {
  seed: 1001,
  externalIdPrefix: PREFIX,
  generateTranslationsForAllLocales: false,
  elections: { count: 1 },
  constituency_groups: { count: 1 },
  constituencies: { count: 1 },
  organizations: { count: 4 },
  question_categories: { count: 0, fixed: [ { external_id: CATEGORY_ID, name: { en: 'Opinions' }, category_type: 'opinion', sort_order: 0 } ] },
  questions: { count: 0, fixed: questions },
  candidates: { count: 1001 },
  nominations: { count: 1001 },
  app_settings: { count: 0, fixed: [{ external_id: 'appsettings', settings: MINIMAL_BASE_APP_SETTINGS }] }
};
export default smokeTemplate;
```
- `load_` prefix, 5,000 candidates and nominations, the Q opinion questions the journey walks, an info category with a long-text question for the profile autosave, contestant-app settings, and the new portraits-off switch.
- The header docblock states the shape, that no project is set (it comes from `--project-id`), and the teardown command, as `smoke.ts` lines 1-16 do.
- Register in `templates/index.ts`: an import, a `BUILT_IN_TEMPLATES` entry with a one-line comment like `smoke` (lines 112-113), and a re-export (line 161). Update `cli/help.ts` if it lists the built-ins.
- `ensureProject` is not called by the seed CLI (RESEARCH § The staging copy). The accounts script or a documented step calls `SupabaseAdminClient.ensureProject(projectId)` (lines 702-742), which attaches a non-E2E project to the default account and creates its `app_settings` row.

### Load-accounts script (new)

**CLI shape analog:** `packages/dev-seed/src/cli/teardown.ts`:
- `parseArgs` from `node:util` (not commander), a `--help` short-circuit printing a usage constant from a sibling `*-help.ts`;
- the repo-root `.env` load (lines 30-38) with the `PUBLIC_SUPABASE_URL` fallback;
- a client factory that reads the env when called (`createTeardownClient`, lines 48-50), passing `LocalityGuardOptions` so a non-local host needs `--allow-remote`;
- an exported pure `run…(…, client)` over a narrow `interface …Client` (lines 76-84) so tests substitute a fake, plus a thin CLI wrapper doing `process.exit`;
- a mass-action guard in the style of `assertTeardownPrefix` (lines 113-119). For e-mail prefixes, reuse the 8-character rule of `removeUsersByEmailPrefix`.

**Account mechanics analog:** `tests/tests/utils/supabaseAdminClient.ts`:
- `registerWithGrants` (1122-1150): `auth.admin.createUser({ email, password, email_confirm: true })`, then the rows inside a compensating `auth.admin.deleteUser` rollback;
- `insertEntityEditorGrant` (853-879): `.from('grants').insert({ user_id, scope: 'entity', target_type, target_id, role: 'editor' })`;
- `insertTermsOfUseAcceptance` (1086-1093): `.from('terms_of_use_acceptances').upsert({ user_id, project_id }, { onConflict: 'user_id,project_id', ignoreDuplicates: true })`;
- `removeUsersByEmailPrefix` (255-266): list all users, filter by lowercase prefix, remove each.

These live in the test utils, not in dev-seed. Mirror them into dev-seed (RESEARCH "Don't Hand-Roll"); do not import from `tests/`.

**Rules for this script:**
- The password comes only from `LOAD_CANDIDATE_PASSWORD` in the environment.
- The accounts file (emails and entity ids) is written to a path given by `--out`. Refuse a path inside the repository working tree.
- Use a bounded concurrency of 4.
- Refuse a `--project-id` equal to the served project unless a flag names it (RESEARCH Known Threat Patterns).

---

### `infra/scripts/load-check.sh` (wrapper, modified)

**Analog:** itself.
- **Header contract** (lines 1-48): what it does, what it refuses (each exit 2 before anything runs), what it never records, usage, flags, exit codes. Extend each list with the new flags and refusals.
- **Local base regex** (line 128): `local_re='^http://host\.docker\.internal:[1-9][0-9]{0,4}$'`.
- **Data-host rule to extend** (`JOURNEY_CHECK_JS`, lines 81, 97-101):
```javascript
const supabaseHost = /^[a-z0-9]+\.supabase\.co$/;
...
  const onSupabase = url.protocol === "https:" && url.port === "" && supabaseHost.test(url.hostname);
```
Admit exactly `http://host.docker.internal:54321` only when the base is local (pass a fourth argv, e.g. `baseIsLocal`).
- **Docker run** (lines 180-191): the key is named without a value (`-e SUPABASE_PUBLISHABLE_KEY`). Add `--add-host host.docker.internal:host-gateway`, and for the candidate run `-e LOAD_CANDIDATE_PASSWORD` the same way, plus a read-only mount of the accounts file, like the journey mount at line 183.
- **Self-test** (lines 206-371):
  - `st_run` / `st_refused <name> <reason> <args…>`, the stub docker that records `docker-args` and writes a summary to `/out`, and the `st_journey` builder;
  - each new refusal gets one `st_refused` line, and its name is added to the list in `load-check.test.ts` 86-107;
  - positive checks grep `docker-args` with `grep -qxF` from the file (line 356 explains why not through a pipe).
- **CLI loop** (lines 388-407): add each new flag to the `case` list and the `USAGE_LINE` (line 58).

### `infra/scripts/load-check/candidate-journey.js` (new k6 script)

**Analog:** `infra/scripts/load-check/voter-journey.js`. Copy:
- the header docblock: what one iteration is; the inputs, "from the environment only"; the summary path (lines 1-16);
- the named threshold constants with TSDoc (20-32), `REFUSED_PATHS` (36) and `SUPABASE_HOST` (37);
- `fail()`, `parseSteps()` and `parseOrigin()` (39-63), unchanged;
- the per-step scenarios and thresholds (104-126):
```javascript
STEPS.forEach((rate, index) => {
  const step = index + 1;
  scenarios[`step_${step}`] = {
    executor: 'constant-arrival-rate', rate, timeUnit: '1m',
    duration: `${STEP_SECONDS}s`, startTime: `${index * STEP_SECONDS}s`, gracefulStop: '10s',
    tags: { step: String(step) }, ...vusFor(rate)
  };
  thresholds[`http_req_duration{kind:page,step:${step}}`] = [`p(95)<${PAGE_P95_MS}`];
  thresholds[`http_req_failed{step:${step}}`] = [`rate<${STEP_ERROR_RATE}`];
  thresholds[`dropped_iterations{scenario:step_${step}}`] = ['count<1'];
});
```
  Use kinds `signin`, `save` and `page`, with a sign-in success `Rate`. Size `vusFor` from the session length (rate × session seconds / 60), not from the request count (RESEARCH Pattern 4);
- `options = { discardResponseBodies: true, dns: {...}, scenarios, thresholds }` (128-134). Read the `upsert_answers` reply with a per-request `responseType: 'text'` only;
- `handleSummary` writing `/out/summary.json` with an added `load_check` member (182-185). Add the assumptions (think time, Q, autosaves per long text) to `load_check` so `figure.mjs` prints them beside the figure.

Never `console.log` a response, a cookie or the token.

**Request shape:** sign-in posts the form to `${BASE_URL}/contestant/login/email` with `Origin`. The action is `passwordLoginAction` (`apps/frontend/src/lib/server/auth/passwordLoginAction.ts:27`); it redirects 303 on success and answers 400 for every Auth error. The cookie name is from `apps/frontend/src/lib/supabase/universal.ts:19`: `` `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token` `` (chunks `.0`/`.1`). The RPC body mirrors `supabaseDataWriter.ts` lines 711-717:
```typescript
      return this.supabase.rpc('upsert_answers', {
        p_entity_type: type,
        p_entity_id: id,
        p_answers: processedAnswers as Json,
        p_expected_version: expectedVersion,
        p_overwrite: overwrite
      });
```
The reply's `updated_at` is the next version.

### `infra/scripts/load-check/candidate-load-check.sh` (new, or a mode of `load-check.sh`)

**Analog:** `infra/scripts/load-check.sh`, whole structure:
- `set -euo pipefail; set -f; export LC_ALL=C`;
- `SCRIPT_DIR`, then source `scripts/lib/cli.sh` and `scripts/lib/self-test.sh` (lines 59-62), which give `usage_error`, `usage_line`, `print_header` and `st_result`;
- the same `K6_IMAGE` digest constant (line 64), the same `KEY_CHECK_JS` (109-125), and `check_arguments` → `run_check` → `main`;
- `--self-test` with the stub docker.

Prefer a separate script that sources shared pieces, or a `--journey-kind candidate` mode. The planner picks one, but the k6 image digest and the key check must have one source.

### `infra/scripts/load-check/figure.mjs` (modified)

**Analog:** itself.
- `valueOf(metrics, name, field)` (lines 238-241) and `computeFigure` (249-277), which ends the figure at the first unmet step;
- `figureLines` (289-299), printing `key=value` lines;
- exported threshold constants (224-228) that the tests import by value.

Add `bytes_received_per_journey = metrics.data_received.values.count / metrics.iterations.values.count` (and `storage_bytes_per_journey` when a counter is present) as extra lines. Add a candidate variant that reads the `signin` / `save` sub-metrics and prints `figure_sessions_per_minute=`. Keep the "absent value prints `none` and the step is unmet" rule.

### `infra/scripts/load-check.test.ts` (modified)

**Analog:** itself:
- `run()` with `STRIPPED_ENV` (lines 19-36), so no key leaks in from the shell;
- the `summary()` / `trend()` / `rate()` / `counter()` builders (41-74), which build synthetic k6 2.4.0 summaries;
- `describe('voter-journey.js')` reading the script as text (266-323). Copy it for `candidate-journey.js`: thresholds as literal constants, `handleSummary`, "holds no literal key" (304-309):
```typescript
    expect(text).toContain('__ENV.SUPABASE_PUBLISHABLE_KEY');
    expect(text).not.toContain('SUPABASE_ANON_KEY');
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(text).not.toMatch(/sb_(publishable|secret)_[A-Za-z0-9_-]+/);
```
  Plus `__ENV.LOAD_CANDIDATE_PASSWORD`, no password literal, `'/auth/v1/'` refused, and the POST allow-list;
- `describe('the committed journeys')` (527-550). Add the derived renditions-journey case: 50 `/storage/v1/render/image/public/` URLs, 0 `/object/public/`;
- an SC5 README test: read `README.md` and assert the documented candidate command block.

### `infra/scripts/load-check/README.md` (modified)

**Analog:** itself, § Running it (lines 147-175): one fenced command block for local and one for staging, then a paragraph on the refusals and the exit statuses. Add the candidate section the same way, plus the seed and accounts commands, and the "Steps, thresholds" text for the candidate kinds. The local example uses `--host 0.0.0.0` (RESEARCH Pitfall 3) where the voter example uses `127.0.0.1`. Fix the voter example if `--add-host` changes what reaches the bridge.

---

### `tests/tests/specs/voter/<portrait-cache>.spec.ts` (new E2E)

**Analog:** `tests/tests/specs/perf/performance-budget.spec.ts`:
- **Imports and fixture** (lines 69-72):
```typescript
import { expect } from '@playwright/test';
import { voterJourneyTest as voterTest } from '../../fixtures/voter/voter-journey.fixture';
import { TIMEOUTS } from '../../helpers';
import { testIds } from '../../utils/testIds';
```
- **Core pattern** (lines 91-122): a listener collecting requests, `page.reload({ waitUntil: 'commit' })`, waits on `testIds.voter.results.list` and `matchScore`, the warm-up load's records cleared (`resultsFetches.length = 0`), then the measured reload.
- **Difference.** Collect through CDP (`await page.context().newCDPSession(page)`, `Network.enable`, `Network.responseReceived` / `Network.requestServedFromCache`), not `page.route`, which disables the HTTP cache (RESEARCH anti-patterns). No CDP precedent exists in `tests/tests/specs`. Assert both halves of Pitfall 9: load 1 requests are `/render/image/` with `image/*` and under 20 kB; load 2 serves them from cache.
- **Docblock and rigidity contract:** the `voter-dark-mode.spec.ts` lines 1-13 shape (mechanism verified against the source; HARD assertions only; no `expect.soft`).
- **Project block:** copy `voter-dark-mode` / `voter-results-redraw` (`tests/playwright.config.ts` 597-648). Use a `// <name> — LEAF. …` comment, `testDir: './tests/specs/voter'`, a `testMatch` regex of the file alone, `use: { ...devices['Desktop Chrome'] }` and `dependencies: ['data-setup-base']`. Sibling `testMatch`es must not match it (ORPHAN-PROBE GUARD).
- The `e2e/base` dataset must carry portraits, or the spec seeds one. Check before choosing the project.

---

### `.planning/.../207-.../evidence/207-session-1.sh` (+ self-test)

**Analog A (record lines):** `190.1.1-14-storage-cache-measure.sh`:
- a header listing the steps (lines 1-20); `set -u`;
- a `mktemp -d` scratch directory with `trap 'rm -rf …' EXIT INT TERM`;
- `emit() { echo "$1"; echo "$1" >> "$OUT"; }` and `gate() { emit "GATE_FAIL step=$1 reason=$2"; exit 3; }`;
- `health_build` read twice, 30 s apart (lines 86-96);
- `header()`, an awk reader of the curl `-D` dump (54-61);
- the two-pass curl loop recording `status|bytes|time|content_type|cache_control|…|cf_cache_status` (106-131);
- the `CDN_STATUS_P2=` aggregate lines (142-146).

Steps 3 and 4 reuse this almost verbatim, with render URLs.

**Analog B (sitting with stubs):** `190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-05-rotate-keys-sitting.sh` and `190.1-05-rotate-keys-selftest.sh`:
- the header lists numbered steps, says read-only or WRITES for each, and says writes run "only after y";
- `--from STEP`;
- the self-test sources the shared lib `189.1.2-move-…/evidence/189.1.2-sitting-selftest-lib.sh` (`st_init`), builds fixture secrets at run time, and stubs `terraform`, `aws`, `curl`, `gh` and `psql` so no call leaves the script.

Follow both: an exit status is read on the next line (`echo "x_exit=$?"`), never through a pipe, and no secret is written.

## Shared Patterns

### No secret reaches k6, a file or the output
**Source:** `infra/scripts/load-check.sh` lines 109-125 (`KEY_CHECK_JS`), 179-189 (named `-e` without a value), self-test lines 352-362 (`valid-run-keeps-key-off-command-line-and-output`).
**Apply to:** `load-check.sh`, `candidate-load-check.sh`, `candidate-journey.js`, the accounts script, the session script.

### Target allow-list with `--confirm-target`
**Source:** `infra/scripts/load-check.sh` `check_arguments` lines 127-140.
**Apply to:** every load wrapper. Never widen beyond staging or `host.docker.internal:<port>`. The local Supabase origin is admitted only for a local base.

### Write-queue capture at call time (Svelte 5 store)
**Source:** `entityUserDataState.svelte.ts` `save` (501-508) / `saveAnswers` (464-469): read `#savedData` / `#draft` with `untrack` when asked, enqueue later, `#isLoaded(key)` before merging.
**Apply to:** `answerSaver`, and through it the autosave's per-question targets.

### Locality guard and explicit project for hosted writes
**Source:** `packages/dev-seed/src/cli/seed.ts` lines 72-75 and 100-112: a non-local URL needs `--project-id`, and `new Writer({ allowRemote, projectId })`. `cli/teardown.ts` `createTeardownClient(options)` follows the same rule.
**Apply to:** the `load` template run, the accounts script, the teardown.

### Hosted settings only through Terraform
**Source:** `infra/modules/supabase/variables.tf:46-49` (`auth_rate_limits`, `rate_limit_otp = optional(number, 30)`); `infra/envs/staging/aws/variables.tf:51` + `main.tf:77` (`environment_overrides`).
**Apply to:** the session script (override step 6, restore step 8) and any session-2 gap plan (`auth_rate_limits` in `infra/envs/staging/supabase/terraform.tfvars`).

### TSDoc and comment hygiene
**Source:** `storageUrl.ts` lines 4-11, `entityImageUpload.ts` lines 21-31, `answerAutosave.svelte.ts` lines 6-45: present-tense TSDoc on every export, with no history narrative.
**Apply to:** every changed file under `apps/`, `packages/`, `tests/` and `infra/`.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| CDP browser-cache assertion inside the new voter spec | E2E helper | request-response | No spec uses `newCDPSession`. Take the request-collection skeleton from `performance-budget.spec.ts` and the CDP calls from RESEARCH § Anti-Patterns and Pitfall 9 |
| k6 cookie decode of the `@supabase/ssr` session (base64-prefixed, chunked) | k6 helper | transform | Nothing in the repository decodes it outside `@supabase/ssr`. The cookie name comes from `universal.ts:19`; the encoding is RESEARCH assumption A2, to be proven in the local dry run |

## Metadata

**Analog search scope:**
- `apps/frontend/src/lib/{api/adapters/supabase,components/avatar,components/image,contestant/utils,contexts/contestant,utils,server/auth,supabase}`
- `packages/dev-seed/{src,tests}`
- `packages/app-shared/src/data/schemas`
- `infra/scripts` and `infra/scripts/load-check`
- `infra/modules/supabase` and `infra/envs/staging`
- `tests/tests/{specs/voter,specs/perf,utils}` and `tests/playwright.config.ts`
- the evidence scripts of the deployment workstream

**Files scanned:** about 40
**Pattern extraction date:** 2026-12-05

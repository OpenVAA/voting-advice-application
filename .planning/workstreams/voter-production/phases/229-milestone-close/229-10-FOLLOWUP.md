# After plan 10: the red webkit job, and the checks of the walk's fixes

Final code commit: **a1b2a352be**. Merged from the walk: 7d8f19d680, ac279560c8, bb7dfb4a50, eb20d94d17, 4834f7e825. The suite has **1342** tests, one more than before (`admin-questions` 101 to 102); `229-VALIDATION.md`, `229-expected-overrides.json` and `229-11-PLAN.md` say so.

## 1. `webkit-video`, CI run 51308626896

`contestant-entity-selection.spec.ts:1800` hung in its first step until the 180 s timeout: 1 failed, 216 did not run, 541 passed. It ran in **Chromium** (`devices['Desktop Chrome']`); the WebKit project comes after it. The `e2e-tests` job of the same run passed, this test included.

**Cause of the hang, proven.** `clickHomeProfileEntryAndSettle` waited for `Response.finished()`, which has no timeout and can stay pending for ever. Playwright 1.63 settles it on the finished event alone, never on a failure. Held at the same line, with the same symptom:

| Staged on the profile's refresh | What Playwright reports | `finished()` |
| --- | --- | --- |
| Body held after the headers | response, first half of the body | pending |
| Connection cut after the headers | `requestfailed`, ERR_CONTENT_LENGTH_MISMATCH | pending |
| Page loads a new document meanwhile | neither finished nor failed | pending |
| Page gets the whole answer, only the finished event is dropped | response | pending; the test ends at its 180 s timeout, at line 329 |

**Which of the four CI met is not established.** The trace and the snapshot are in an artifact this machine cannot download.

- The server does not stream here. Every load behind the refresh awaits what it returns, so SvelteKit sends plain JSON with a `content-length` (22 to 26 kB), and it buffers the whole body before it writes the headers. A body left open by the server is therefore very unlikely.
- The page was probably not frozen: the failure was printed about 0.1 s after the timeout, and Playwright takes a page snapshot in between, for which it waits up to 5 s.
- It did not happen again by itself: 90 of 90 under load with a trace, 72 of 72 under load without one as on CI, and 969 refreshes in a loop without a trace. The longest gap between headers and end was 153 ms.
- Ruled out: garbage collection of the response while its body is on its way.

**Fix, 867b22e127.** The helper waits for the response and no longer for its end. The step needs only that the server has decided the refresh before the session ends, and it has when the headers arrive. No timeout, retry or assertion changed.

| Proof | Result |
| --- | --- |
| Refresh held back 1.5 s, no wait | 2 of the 3 tests fail, as in 85166defc1 |
| Same, with the new wait | 15 of 15 |
| Finished event dropped, old wait | hangs as on CI |
| Same, with the new wait | 3 of 3 |
| No staging, 20 repeats of the three tests | 60 of 60 |

If the refresh's body is really held or cut, the first test still fails, now within seconds at the assertion that names what is missing. That is right: the app then asks the server again, and the session is over.

**Users.** A refresh that never ends does no harm: the profile stays usable and Back shows the home. The hang itself is the test's alone.

**A product defect found on the way, not fixed.** When this background refresh *fails* on the network, the profile is replaced by "Internal server error, sorry!". If the network stays away, SvelteKit loads the page in full and the browser's own error page appears. `[entityId=uuid]/+layout.svelte` promises to keep the last good data and log the failure, but SvelteKit applies its error page instead of rejecting `invalidate()`. Seen by cutting the connection (`cut`, `cut` then offline). It is older than this work. What happens to an unsaved edit was not measured.

## 2. a11y-smoke together with contestant-journey: 16 failures

**Cause here: six workers on four CPUs, not the combination.** The number of failures differs from the walk's 16, and whether that session ran with six workers is not known.

| Run | Workers | Result |
| --- | --- | --- |
| `229-fin-combo-1`, both projects | 3 | 33 of 33 |
| `229-fin-combo-2-six-workers`, both | 6, `E2E_SLOW_HOST` unset | 6 of a11y-smoke fail |
| `229-fin-combo-3-a11y-alone-six`, a11y-smoke **alone** | 6, unset | 3 fail |
| `229-fin-combo-4-overlap`, both without dependencies, so that they run at the same moment | 3 | 29 of 29 |
| Both, against a server of my own, cold | 3 | all of a11y-smoke pass; see below |

- In the failing combination every a11y failure came before the journey's setup had started. Playwright starts a11y-smoke first, because the journey waits for a setup of its own.
- Each failure is an exhausted wait: a new document asks the dev server for some 900 modules, and one took more than 10 s. The snapshot taken straight after shows the right page.
- They share the base dataset. a11y-smoke only reads it; the journey writes its own candidate, user and invitation. Neither writes the settings.
- Nothing to fix in the tests: `E2E_SLOW_HOST=1` (3 workers, 180 s) is the declared setting for such a host. A shell without it gives these failures.
- Against a server started without `e2e-run.sh`, `contestant-journey` also fails at its first mail, because `account-access` has no `PUBLIC_PROJECT_ID`.

## 3. Screenshots

The two results images were taken again in the pinned container, 56e45260d8. The only difference is "Search by name" to "Search": 342 pixels in a box of 58 by 15, same page heights (4611 and 4647). The comparison was green even before, because the light grey text stays under its limits. The contestant previews are identical, pixel for pixel.

Runs: `229-fin-visual-before`, `-update`, and `229-fin-visual` on the final commit. `229-fin-visual-host` ran outside the container, where all four images differ, the unchanged previews too; it is no evidence.

## 4. The ranking row at 320 and 375 px

Long Finnish and German labels put into the rendered row. Label, handle and buttons share one middle line in every row, the buttons are 44 by 44 px, and neither the row nor the page overflows. The label has 74 px at 320 and 129 px at 375, so a long compound takes six or seven lines at 320.

The words break **without a hyphen** here: "Straßenba/hn". How a phone breaks them is not verified. The Chromium here has no Finnish hyphenation, though it hyphenates English, Swedish, Danish, Estonian and French (section 5).

## 5. "Visible to voters" in the questions table

**Cause: hyphenation, not `wrap-anywhere`.** `app.css` sets `hyphens: auto` on the whole page. A table column that may be hyphenated can shrink to a part of a word. Measured at 1280 px in Firefox, English: "Visible to vot-ers" in 4 rows and "Preference or-der" in 2.

With the cell's `wrap-anywhere` kept and the hyphenation of the other cells off, no label breaks any more.

**Fix, a1b2a352be.** The table is not hyphenated, except the cell with the question's name and external id, which keeps `wrap-anywhere` and `hyphens-auto`.

| Labels broken inside a word, all but the question cell | Before | After |
| --- | --- | --- |
| Chromium, Firefox and WebKit; 7 languages; 1280, 1024, 768 and 390 px | in Chromium and Firefox | none |

- WebKit on Linux does not hyphenate, so it was clean before too. Safari itself was not tried.
- The application served three languages. For the other four, the headers, types and statuses were put into the rendered table from their message files, with the page's language set. The readiness line stayed English there.
- The page never scrolls sideways. On narrow screens the table scrolls in its own region, as before; it is now up to 105 px wider there, in Finnish, Estonian, Swedish and French.
- The test `list: the statuses and other short labels wrap only between words ...` fails without the fix ("category" split at 768 px, English) and passes with it. It also fails without `wrap-anywhere`: a name of 90 letters then pushes its row out of the 1280 px page.

Two things seen and not changed:

- A **category** name without a space, 90 letters long, makes the page 50 px wider than the screen at 1024 px. It is the heading of the section, and the fix has no part in it.
- The other tables of the Admin App inherit the same hyphenation. They were not measured.

## 6. Gates and runs

Everything is on a1b2a352be except `229-fin-a11y-smoke`, `229-fin-voter-results-redraw` and `229-fin-voter-journey-mobile`, which ran on 56e45260d8. The commit between them changes the Admin App's questions table and its tests only.

Gates, all exit 0: `build`, `format:check`, `lint:check`, `typecheck`, `typecheck:tests`, `test:unit`, frontend `check`, `docs:generate` and then `git diff --exit-code`.

| Run | Covers | Result |
| --- | --- | --- |
| `229-fin-admin-access` | `admin-access` and the whole chain before it: `admin-questions` 102, `admin-a11y-scan` 22, `admin-account-flows` 25, `admin-contestants` 48, `contestant-entity-selection` 50, `contestant-journey` 3, `perm-branding-editor` 16, `perm-question-weights` 12, `perm-small-ports` 9 | 1177 of 1177 |
| `229-fin-a11y-smoke` | with setup and teardown | 28 of 28 |
| `229-fin-voter-results-redraw` | with setup and teardown | 7 of 7 |
| `229-fin-voter-journey-mobile` | with setup and teardown | 3 of 3 |
| `229-fin-visual` | pinned container | 8 of 8 |

`e2e_check.py green` accepts the first four. It has no expected count for `visual-regression`, which is outside the default suite, so it cannot judge the last; all eight tests passed. No visual test shows the questions table. Its axe scans are in `admin-questions` and `admin-a11y-scan`.

Stopped before they ended, no evidence: `229-fin-admin-access-stopped`, `229-fin-contestant-entity-selection-stopped`. This is not the full suite: that is plan 11.

## Not verified

- Which of the four events CI met.
- The VoiceOver tests of ranking and questions: they need a Mac.
- Hyphenation in the ranking row on a real phone.
- The questions table in Safari itself.

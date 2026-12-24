# The text contrast of buttons and selects in every accessibility scan

Final code commit: **c6b67618fd** (80bf244831 the scan, c6b67618fd the CI comment). The suite has **1346** tests, four more than before (`a11y-smoke` 26 to 30).

**Result: the scans now judge these labels, and no text of the product fails.** No style, component or theme was changed, so there are no before and after images, no baseline changed and the visual project was not run.

## 1. Cause, measured

axe stops at any `background-image` other than `none`, whatever it draws, and reports the text as `incomplete`.

| Element | Computed background image | axe's reason |
| --- | --- | --- |
| Filled button (`.btn`, daisyUI 5.8.2) | `none, url(<noise>)`, second layer sized `calc(var(--noise, 0) * 100%)` = 0% wide, so it draws nothing | `bgImage` |
| Select, and the text field of a searchable one | two gradients of 4 by 4 px in the end padding, the arrow | `bgGradient` |
| Text in an open dialog | its transparent close button lies over it | `bgOverlap` |
| Text whose parts lie over different elements behind an opaque box | the page behind a dialog without a close button, or behind the admin's reorder bar | `elmPartiallyObscuring` |

Ghost buttons have `background-image: none` and were judged before too. The todo said every button was left out; it was the filled ones.

## 2. Change

`tests/tests/utils/axeContrast.ts` (new), called from the one scan body in `axeScan.ts`, so every entry point, scheme and dialog gets it.

- A second pass of `color-contrast` takes away a background image only when every layer is `none`, sized to nothing, or a select's arrow, read from the computed style. A real picture or gradient stays, on a button too.
- A text left undecided because its parts lie over different elements is scanned once more alone, with what its nearest opaque box hides taken away.
- Every change is an inline style with `transition-property: none`. It is undone in a `finally`, and made again if hydration resets the element meanwhile. If an element leaves the page between the steps, the pass starts again, with no limit but the test's own timeout; a failure found is never tried again.
- Fails on: too little contrast (element, colours, ratio, required ratio); a button or select label undecided **for any reason**; an open dialog in which nothing was judged. No exception is named, because none was needed.
- What stays undecided is attached as `axe-undecided-<label>.json`.
- `scripts/assert-a11y-scan-wiring.mjs` fails when the pass is taken out of the scan body.

## 3. Red proofs

None was committed. Run with one project at a time on a dev server of the suite's project, without the wrapper. The weight and the constituency selector were run again on the final code, with the same ratios; the other rows are from an earlier state of the scan.

| Staged | Old scan | New scan |
| --- | --- | --- |
| Chosen weight option: primary's label on `base-300` | 3 of 3 pass | 2 fail: 1.24:1 in light (`#ffffff` on `#d1ebed`) and in dark (`#000000` on `#1a1e1f`) |
| The original defect, `btn-ghost` with `btn-primary` | not run | fails at 1.24:1. The plain scan fails on it too, as a ghost button has no image |
| Select text `#aaaaaa` | 2 of 2 pass | fails in light: 1.86:1 on the constituency selector, 2.32:1 on two selects of the contestant's profile |

The two selects above are searchable ones, a text field. A **native** `<select>` is proved in the four new tests of `a11y-smoke`, which stage samples on the front page: a faint button and a faint native select fail (1.32:1), clear ones pass; text over a picture is not judged and a control over one is named; a label on an opaque bar is judged; the images come back when the scan throws. The third was seen red without its rule.

## 4. Found by the guard while building

- `entry-register`: the scan began before the page had hydrated, and hydration dropped the pass's changes. Hence the renewal above.
- `admin-questions-reorder-mode`: "Discard new order" stayed undecided over the rows its bar covers. Hence the second look.

Both were limits of the scan, not of the product.

## 5. What stays undecided

390 scans in the final runs, 595 entries, all of the rule `color-contrast`. No other rule left anything undecided.

| Reason | Entries | What it is |
| --- | --- | --- |
| `elmPartiallyObscured` | 235 | Cells and headers of the contestant list and page that reach beyond the table's scrolling box (measured on the 80 of one run of `admin-a11y-scan`: all 80 do) |
| `nonBmp` | 138 | The tick sign, hidden from assistive technology |
| `pseudoContent` | 132 | 120 of them the figure inside a match score's ring |
| `bgOverlap` | 63 | Mostly the plain options of `EntitySelector`, under the label that covers the row; also video captions and the legend a tooltip covers |
| `shortTextContent` | 16 | One-character cells of the same admin tables. axe gives this reason also when it found no background, and in a run that printed it (6 entries) it had found none, so it hides no measured failure there |
| `elmPartiallyObscuring` | 11 | Not a button or select; the weight option's tooltip among them |

**For Kalle to decide:** whether any reason should fail. Nothing here is a measured failure.

## 6. Runs and gates

Wrapper runs on c6b67618fd, each exit 0, no void marker, none failed, flaky or skipped, `e2e_check.py green` exit 0:

| Run | Tests |
| --- | --- |
| `229-ctr-a11y-smoke-final2` | 32 |
| `229-ctr-voter-results-redraw-final2` | 7 |
| `229-ctr-contestant-identity-provider-matrix-final2` | 1206, 86 minutes |

The last one replaces the `admin-access` chain. It holds all of it but `admin-access` itself with its setup and teardown, which do not scan, and adds the two identity-provider projects, which do.

Earlier runs of this work, on code since changed: `229-ctr-contestant-identity-provider-matrix` red on `entry-register`; `...-2` red on `admin-questions-reorder-mode` in both schemes; `229-ctr-a11y-smoke-final` red on the opaque-bar test, whose samples hydration removed. The three causes are fixed above; the first two runs and `...-matrix-final` were stopped by hand (exit 130).

The four new tests also ran 40 times each at the configured three workers, 160 of 160. At six workers on four processors one of 48 failed: the front page had not hydrated within 10 s.

`perm-closed-project` depends on the whole suite, so it was run with its setup alone, on the final code but outside the wrapper: 25 of 25, 8 scans, nothing undecided.

Gates on c6b67618fd, all exit 0: build, format:check, lint:check, typecheck, typecheck:tests, test:unit, frontend check, docs:generate and no diff after it.

## 7. Not verified

- `perm-closed-project` through the wrapper. The full run will cover it.
- The full suite, and CI.
- Hovered, pressed and focused buttons, except where a scan already sets that state; disabled ones, which axe leaves out.
- Placeholders, which axe does not measure.
- Custom brands beyond those `perm-branding` and `perm-branding-editor` scan.

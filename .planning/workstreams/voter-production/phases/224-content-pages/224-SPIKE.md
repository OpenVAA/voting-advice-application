# Phase 224 — Content-Model Spike (plan 01, PAGES-01)

**Run:** 2026-12-19, head bad2e1ff1, Node 24.21.0, npm registry read the same day (15:50 UTC).
**Probe scripts:** reproduced in full in § Appendix (they were run from the session scratchpad, which is not durable). `scan-html.mjs` (catalogue scan), `plain-check.mjs` (plain values through Markdown), `prototype.mjs` (render path and payload table).
**Prototype dependencies:** `marked@18.4.1` fetched with `npm pack marked@18.4.1` into an empty scratchpad directory and imported by file path (tarball integrity `sha512-t0LCLuEv9HH38OZDnLhwUQZ/bwCeg0tK8eY3ssZHKEtiYW0nS5CKWqwETSt/pP6OC46Zwa26S1m5bwbjKTJgPA==`, equal to `npm view marked@18.4.1 dist.integrity`; no lifecycle scripts, no dependencies). `dompurify` 3.5.1 and `jsdom` 30.1.1 were the copies already in the repository's `node_modules` (resolved read-only through `createRequire`). Nothing was installed, in the repository or elsewhere.
**Tree:** `git status --short apps packages tests yarn.lock` is empty.

## Question

Which content model lets a project tell its own story on About, Info, Privacy, results and intro in every locale, without unsanitised HTML reaching the page, within D-02..D-08: (a) translation overrides plus typed slots, or (b) a structured block model? And which Markdown library, at which exact version, renders the texts (D-03)?

## Measurements

### M1 Keys each page renders (head bad2e1ff1)

Command: `grep -oE "t\(\s*'[a-zA-Z.]+'" <page> | sort -u` over the five files, plus `grep -n "sanitizeHtml\|@html"`.

| Page file                                          | Project-content keys                                                                                                                                               | Through `{@html sanitizeHtml(...)}`                                                                      | Other keys (app text, not project content)                                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(voters)/about/+page.svelte`                      | `about.content`, `about.organizationMatching.content`, hero `dynamic.about.heroEmoji`                                                                              | `about.content` (l.51), `about.organizationMatching.content` (l.57)                                      | `about.title`, `about.organizationMatching.title`, `about.source.{title,content,sitename}`, `dynamic.appName`, `common.returnHome`                                           |
| `(voters)/info/+page.svelte`                       | `dynamic.info.content`, `dynamic.info.dateInfo`, hero `dynamic.info.heroEmoji`                                                                                     | `dynamic.info.content` (l.37)                                                                            | `info.title`, `common.returnHome`                                                                                                                                            |
| `(voters)/privacy/+page.svelte`                    | `dynamic.privacy.content`, hero `dynamic.privacy.heroEmoji`                                                                                                        | `dynamic.privacy.content` (l.75); also `privacy.cookies.content` (l.96, generated section, out of scope) | `privacy.title`, `privacy.analytics.*`, `privacy.cookies.title`, `common.privacy.dataCollection.title`, `dynamic.appName`                                                    |
| `(voters)/intro/+page.svelte`                      | `dynamic.intro.ingress` (plain `{...}` text, not `@html`), hero `dynamic.intro.heroEmoji`, `IntroSteps`                                                            | none                                                                                                     | `dynamic.intro.title`, `dynamic.intro.continue`                                                                                                                              |
| `(located)/results/[[electionTab]]/+layout.svelte` | `dynamic.results.ingress.results` (plain text), `dynamic.results.ingress.browse` with the injected `questionsLink` `<a>` (l.136), hero `dynamic.results.heroEmoji` | `dynamic.results.ingress.browse`                                                                         | `results.title.*`, `results.ingress.questionsLinkText`, `dynamic.results.multipleElections`, `results.selectElectionFirst`, `error.noNominations`, `dynamic.error.heroEmoji` |

The interfaces block of the plan is confirmed; Privacy additionally has `dynamic.privacy.heroEmoji`.

### M2 Catalogue values holding HTML (7 locales)

Command: `node scan-html.mjs apps/frontend/messages` (§ Appendix). It flattens every `about.json` / `dynamic.json` (and every other namespace) per locale directory and keeps the keys under the rendered prefixes of M1 (body keys and hero emojis).

Result: **126 values** under the rendered keys (including the `declarations`/`selectors` entries of the Paraglide variant arrays); **28 hold `<`**, and they are exactly 4 keys x 7 locales:

| Key                                                        | Tags (en, fi, sv, da, et) | Tags (fr, lb)         |
| ---------------------------------------------------------- | ------------------------- | --------------------- |
| `about.content`                                            | `p ul li li li`           | `p p p ul li li li p` |
| `about.organizationMatching.content` variant `answersOnly` | `p`                       | `p`                   |
| variant `impute`                                           | `p p`                     | `p p`                 |
| variant `*`                                                | `p`                       | `p`                   |

No other rendered key holds a tag in any locale: `dynamic.info.content`, `dynamic.info.dateInfo`, `dynamic.privacy.content`, `dynamic.intro.ingress`, `dynamic.results.ingress.*` are plain text everywhere.

Plain values as Markdown: `node plain-check.mjs <marked.esm.js> <repo>` renders the **42 plain body values** (7 locales, the body keys of M1, variant metadata excluded) through `marked` (gfm) and compares the visible text with the source: **0 differ**. None of them uses a Markdown-significant construct by accident, so they are already valid Markdown with the same visible text.

The `{questionsLink}` parameter of `dynamic.results.ingress.browse` appears in no shipped catalogue value (the browse ingress strings do not use it); an override may.

### M3 Overrides of the rendered keys in dev-seed and E2E

Commands:

- `grep -rnE "about\.content|about\.organizationMatching\.content|dynamic\.info\.content|dynamic\.privacy\.content|dynamic\.results\.ingress|dynamic\.intro\.ingress" packages/dev-seed/src tests/ --include=*.ts --include=*.json`
- `grep -rlnE "translationOverrides" packages/dev-seed/src tests/ --include=*.ts`

Result: **no dev-seed template and no E2E fixture overrides any of these keys.** The only `translationOverrides` writers are `perm-front-page` (`dynamic.frontPage.ingress`, `dynamic.share.title`, ...) and `perm-branding-mail` (`dynamic.appName`), plus preflight/mail specs that read them. The only test that reads one of the keys is `tests/tests/fixtures/voter/aboutPage.fixture.ts`, which reads the English `about.organizationMatching.content` variants from the catalogue and strips tags before `toContainText`; a Markdown variant with no tags passes through that stripping unchanged (P2 below shows the visible text is identical). `voter-journey.spec.ts:751` checks only the About content test id.

### M4 Library facts and the 7-day age gate on 2026-12-19

Command: `npm view <pkg>@<version> version type license engines dependencies exports dist.unpackedSize --json` and `npm view <pkg> time --json` for each; `.yarnrc.yml` `npmMinimalAgeGate: 7d`.

| Package@version          | Released (UTC)   | Age on 2026-12-19 | Passes 7d gate                                                   | Module                                       | Runtime deps                                                                                     | Raw HTML by default                                             | Unpacked                               |
| ------------------------ | ---------------- | ----------------- | ---------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | -------------------------------------- |
| `marked@18.4.1`          | 2026-12-08 04:21 | 11 d              | **yes**                                                          | `type: module`, single ESM `exports` + types | **0**                                                                                            | passed through; escaped by an instance renderer `html` override | 674 kB (mostly the UMD build and maps) |
| `marked@18.4.2` (latest) | 2026-12-15 03:30 | 4 d               | no, from 2026-12-22 03:30                                        | same                                         | 0                                                                                                | same                                                            | 716 kB                                 |
| `markdown-it@15.1.1`     | 2026-12-19 00:55 | 0 d               | no, from 2026-12-26; newest passing today is 15.0.3 (2026-10-16) | no `type`; dual ESM + CJS `exports`          | 6 (`entities`, `linkify-it`, `mdurl`, `uc.micro`, `argparse`, `punycode.js`)                     | escaped (`html: false`)                                         | 2.09 MB                                |
| `micromark@4.0.3`        | 2026-09-26 15:43 | 84 d              | yes                                                              | `type: module`, ESM only                     | 18 direct (`micromark-*`, `debug`, `devlop`, `decode-named-character-reference`, `@types/debug`) | escaped (`allowDangerousHtml: false`)                           | 210 kB plus its tree                   |

All four are MIT. RESEARCH listed `markdown-it@15.1.1` as a candidate without its date: it was published today and cannot be installed under the gate before 2026-12-26.

## Comparison

| Criterion                                     | (a) translation overrides + typed slots                                                                                                                                                                                                                                 | (b) structured block model                                                                                                                                                                                                                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sanitisation risk                             | One render path, `renderMarkdown` then the tight DOMPurify instance, for every body key (P1: 23 payloads, 0 structural leaks). The stored `customization.pages` JSON holds no text, only hero choices, so its strict schema has a small surface                         | The same render path for block texts, plus a larger strict JSON surface (block arrays, block types, per-locale text inside blocks) to validate and to keep strict at every level                                                                                                                    |
| Migration cost from today's catalogue content | No project data moves: keys and existing overrides keep working. Shipped defaults: 4 keys x 7 locales (28 values, M2) are rewritten as Markdown with identical visible text (P2); the 42 plain values need nothing (M2). No dev-seed or fixture override to change (M3) | Every page's text leaves the catalogue keys for block JSON: the 70 body values (28 HTML + 42 plain) become default block content, and any project override of the six body keys stops applying unless copied into blocks. `aboutPage.fixture.ts` would read block defaults instead of the catalogue |
| Editor effort                                 | Hero image slots only (D-04); texts keep their current path (overrides by import or dev-seed)                                                                                                                                                                           | Needs a block editor or import tooling for texts; D-04 excludes a text editor in this phase, so blocks would be writable by import alone                                                                                                                                                            |
| Fit with the image and video shapes           | The hero is a discriminated union holding the localized poster (D-07) or a `StoredVideoFieldSchema` (D-05) directly                                                                                                                                                     | The same shapes, one level deeper inside blocks                                                                                                                                                                                                                                                     |
| Fit with D-02..D-08                           | Fits all: fixed slots (D-02), texts on keys with overrides (D-03), one strict `pages` member (D-08)                                                                                                                                                                     | Conflicts with D-03 ("texts stay on translation keys with per-locale `translationOverrides`") and edges toward the ordered block list D-02 and the phase boundary rule out                                                                                                                          |

Measured outcome: no measurement favours (b). The migration cost of (a) is 28 catalogue strings with a proven text-equivalent rewrite; (b) moves 70 default values and every project's override.

## Prototype

Render path (scratchpad, `prototype.mjs`): `new Marked({ gfm: true, breaks: false, async: false, renderer: { html: escaped token text, image: escaped alt } })`, then a dedicated DOMPurify instance on its own jsdom window: `ALLOWED_TAGS ['h2','h3','h4','p','ul','ol','li','a','strong','em','b','i','br','blockquote']`, `ALLOWED_ATTR ['href','rel','target']`, `ALLOW_DATA_ATTR false`, `ALLOWED_URI_REGEXP /^(?:(?:https?|mailto|tel):|\/(?!\/)|#)/i`, and an `afterSanitizeAttributes` hook that sets `rel="noopener noreferrer"` on every `a` and `target="_blank"` only on absolute http(s) links.

Each output was checked two ways: **structural** (parse the output and list any element outside `ALLOWED_TAGS`, any attribute outside `ALLOWED_ATTR`, any `href` outside the URI regexp, any `a` without `rel="noopener noreferrer"`) and **literal** (the substrings `<script`, `onerror`, `onclick`, `javascript:`, `data:`, `style=`, `<img`, `<iframe` anywhere in the output string).

### P1 Payload table (15 from the plan, 8 extra probes)

| #          | Input                                                         | Output (sanitised HTML)                                                                                                     | Structural problems | Literal substrings present |
| ---------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------- |
| 1          | `<script>alert(1)</script>`                                   | `&lt;script&gt;alert(1)&lt;/script&gt;`                                                                                     | none                | none                       |
| 2          | `<img src=x onerror=alert(1)>`                                | `&lt;img src=x onerror=alert(1)&gt;`                                                                                        | none                | onerror                    |
| 3          | `[x](javascript:alert(1))`                                    | `<p><a rel="noopener noreferrer">x</a></p>`                                                                                 | none                | none                       |
| 4          | `[x](JaVaScRiPt:alert(1))`                                    | `<p><a rel="noopener noreferrer">x</a></p>`                                                                                 | none                | none                       |
| 5          | `[x](data:text/html,<script>alert(1)</script>)`               | `<p><a rel="noopener noreferrer">x</a></p>`                                                                                 | none                | none                       |
| 6          | `<a href="https://e.org" onclick="x()">a</a>`                 | `<p>&lt;a href="https://e.org" onclick="x()"&gt;a&lt;/a&gt;</p>`                                                            | none                | onclick                    |
| 7          | `<p style="color:red">s</p>`                                  | `&lt;p style=&quot;color:red&quot;&gt;s&lt;/p&gt;`                                                                          | none                | style=                     |
| 8          | `<iframe src="https://e.org"></iframe>`                       | `&lt;iframe src=&quot;https://e.org&quot;&gt;&lt;/iframe&gt;`                                                               | none                | none                       |
| 9          | `![alt](https://e.org/i.png)`                                 | `<p>alt</p>`                                                                                                                | none                | none                       |
| 10         | `# H1`                                                        | `H1`                                                                                                                        | none                | none                       |
| 11         | `[ok](https://example.org)`                                   | `<p><a href="https://example.org" rel="noopener noreferrer" target="_blank">ok</a></p>`                                     | none                | none                       |
| 12         | `[mail](mailto:a@b.c)`                                        | `<p><a href="mailto:a@b.c" rel="noopener noreferrer">mail</a></p>`                                                          | none                | none                       |
| 13         | `**b** _i_`                                                   | `<p><strong>b</strong> <em>i</em></p>`                                                                                      | none                | none                       |
| 14         | `- one\n- two`                                                | `<ul>\n<li>one</li>\n<li>two</li>\n</ul>`                                                                                   | none                | none                       |
| 15         | converted `about.content` (P2)                                | `<p>…</p>\n<ul>\n<li>…</li> x3\n</ul>`, the same element structure as the shipped HTML                                      | none                | none                       |
| 16 (extra) | `[x](  javascript:alert(1))`                                  | `<p><a rel="noopener noreferrer">x</a></p>`                                                                                 | none                | none                       |
| 17 (extra) | `[x](java&#x73;cript:alert(1))`                               | `<p><a rel="noopener noreferrer">x</a></p>`                                                                                 | none                | none                       |
| 18 (extra) | `<javascript:alert(1)>`                                       | `<p><a rel="noopener noreferrer">javascript:alert(1)</a></p>`                                                               | none                | javascript:                |
| 19 (extra) | `[x](//evil.example/p)`                                       | `<p><a rel="noopener noreferrer">x</a></p>`                                                                                 | none                | none                       |
| 20 (extra) | `[rel](/about) and [frag](#top) and [tel](tel:+358401234567)` | three links with `href` kept, `rel="noopener noreferrer"`, no `target`                                                      | none                | none                       |
| 21 (extra) | `[x](https://e.org "t\" onmouseover=\"alert(1))`              | `<p>[x](<a href="https://e.org" rel="noopener noreferrer" target="_blank">https://e.org</a> "t" onmouseover="alert(1))</p>` | none                | none                       |
| 22 (extra) | `## H2\n\n### H3\n\n> quote`                                  | `<h2>H2</h2>\n<h3>H3</h3>\n<blockquote>\n<p>quote</p>\n</blockquote>`                                                       | none                | none                       |
| 23 (extra) | a GFM table                                                   | `1\n2` (table tags stripped, cell text kept, header text lost to whitespace)                                                | none                | none                       |

**Result: 23 of 23 outputs are structurally clean.** No element outside the allow-list, no event-handler or `style` attribute, no `src`, no `href` with a `javascript:`, `data:` or protocol-relative value, and every link carries `rel="noopener noreferrer"`; `target="_blank"` only on absolute http(s) links. A second DOMPurify instance created without the hook still returns `<a href="https://e.org">x</a>`, so the hook on a dedicated instance does not reach the other 26 `sanitizeHtml` call sites.

**On the literal criterion:** rows 2, 6, 7 and 18 contain `onerror`, `onclick`, `style=` or `javascript:` **only as escaped visible text** (`&lt;img … onerror=…&gt;` is a text node, not an element). That is the A3 design, raw HTML shown as text, and the structural check proves no attribute or element carries them. The plan's literal acceptance line ("none of the outputs contains …") cannot hold together with A3's escaping; it holds for every output as markup. If Kalle prefers raw HTML dropped rather than shown, the `html` renderer returns `''` and the literal line holds as written (question 3 below).

Findings for plan 03 (not blockers):

- **`# H1` loses its block** (row 10): `h1` is outside the allow-list (each page owns its `h1`), so DOMPurify keeps its text unwrapped. Plan 03 should shift headings in the renderer (`h1` -> `h2`, deeper levels clamped to `h4`) so an author's top heading stays a heading.
- **GFM tables collapse** (row 23). Plan 03 either renders tables as text through a `table` renderer override or sets `gfm` tables off; adding `table` tags to the allow-list is outside D-03's list.

### P2 Converted catalogue defaults (English)

Converted Markdown of `about.content`:

```markdown
The Election Compass works by comparing the opinions you enter to those given by candidates and parties. The results are given a match score, which is the percentage of how closely you agree with them.

- A score of 100 means that you agree completely on all the questions you have answered.
- A score of 0 means that you disagree on all of the questions.
- A score between these two extremes means you agree on some questions and disagree on others.
```

The three `about.organizationMatching.content` variants become their sentences without `<p>`; `impute`'s two paragraphs are separated by a blank line.

| Value                              | Visible text of shipped HTML == visible text of rendered Markdown (whitespace collapsed) |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `about.content`                    | equal                                                                                    |
| `organizationMatching=answersOnly` | equal                                                                                    |
| `organizationMatching=impute`      | equal                                                                                    |
| `organizationMatching=*`           | equal                                                                                    |

The rendered `about.content` is `<p>…</p><ul><li>…</li><li>…</li><li>…</li></ul>`, the same structure as the shipped HTML. The fr and lb `about.content` (four paragraphs around the list) convert the same way.

## Library

| Candidate           | Verdict                                                                           | Why                                                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`marked@18.4.1`** | **recommended**, exact pin `"marked": "18.4.1"` in `apps/frontend` `dependencies` | ESM-only package (`type: module`), zero runtime dependencies, MIT, Node >= 20, releases every one to two weeks; passes the 7-day gate today; the prototype proves the render path with it; `new Marked(...)` gives an instance, so no global options are mutated            |
| `marked@18.4.2`     | alternative after 2026-12-22 03:30 UTC                                            | the current `latest`, 4 days old today; the repository's `npmMinimalAgeGate: 7d` refuses it until then. If plan 03 runs after that moment, Kalle may prefer it; the render path is the same                                                                                 |
| `markdown-it`       | not recommended                                                                   | 6 runtime dependencies; dual CJS/ESM package; `15.1.1` was published today (passes the gate on 2026-12-26), so today's installable version would be `15.0.3`. Its safe raw-HTML default is the one advantage, and marked's one-line renderer override gives the same result |
| `micromark`         | not recommended                                                                   | 18 direct dependencies (a tree of small `micromark-*` packages); lower-level API (GFM needs `micromark-extension-gfm` and more packages); safe raw-HTML default                                                                                                             |

Raw-HTML behaviour matters less than it seems for the choice: the tight sanitiser runs after the renderer whatever it emits, and the renderer override (marked) or default (the others) only decides whether allow-listed raw tags such as `<strong>` survive or show as text.

## Recommendation

1. **Model (a): translation overrides plus typed slots.** Texts stay on their catalogue keys with per-locale `translationOverrides`; every body key of the five pages renders through one `renderMarkdown` (marked, then `sanitizeContentHtml` on its own DOMPurify instance). The 28 shipped HTML values (M2) are rewritten as Markdown in all 7 catalogues with identical visible text (P2); no HTML-or-Markdown detection.
2. **Library: `marked@18.4.1`**, exact pin, in `apps/frontend` `dependencies` (18.4.2 from 2026-12-22 as the alternative).
3. **A3 Raw HTML is escaped** (shown as text) and images drop to their alt text; the tight sanitiser runs after regardless. An existing override holding HTML then shows its tags as text, which the docs say. M3 found no seed or fixture override of these keys, so no shipped data shows tags. Plan 03 adds the heading shift and the table handling from P1.
4. **A4 Hero storage, the D-08 refinement:** one strict `customization.pages` member, `pages.{about,info,privacy,intro}.hero` a strict discriminated union on `type`: `{ type: 'emoji' }`, `{ type: 'image', image: StoredLocalizedPoster }`, `{ type: 'video', video: StoredVideoField }`, `{ type: 'none' }`; `pages.results.hero` the same without `video`. The video lives inside its hero variant, so "the hero is one of emoji, image, video or none" (D-02) holds by construction and a page cannot carry an image hero and a video at once. No video on the results page: the layout player is paused and hidden on every navigation (`layoutContext.svelte.ts:98-108`), and every results tab or drawer change is a navigation. An absent hero, or `emoji`, shows the page's emoji key. **What the literal `{ hero, video }` would change:** a sibling `video` member per page and a refine requiring it exactly when `hero.type === 'video'` (or a page showing both an image hero and a video above it, which D-02's "one of" rules out); plans 02, 04 and 05 change mechanically as in RESEARCH Finding 2.
5. **A5 Shared image shape (unchanged by the spike):** `StoredLocalizedImageSchema` is the strict per-locale entry `{ path, pathDark?, width?, height?, focalPoint? }`; `StoredPartnerLogoImageSchema` becomes it; the hero image is the poster shape plus `byLocale`; `pickLocaleImage` is the rule `parseStoredPartnerLogos` uses.
6. **A7 Intro steps with a video:** the only steps settings in `StoredSettingsSchema` are `frontPage.showSteps` (the front page shows the steps) and `frontPage.skipIntro` (Start goes past `/intro`); `grep -rn "showSteps\|skipIntro\|hideSteps\|showIntroSteps" packages/app-shared/src` finds nothing else. The intro therefore keeps its steps list with or without a video (Kalle's "do not hide by default" holds), and no setting is added. Kalle's note in the discussion said "there's a setting for that"; if he means a setting other than these two, he names it at the checkpoint and plan 06 gates the list on it.

## What changes if Kalle overrules

- **Model (b):** plans 02, 04, 05 and 06 swap the translation keys for localized Markdown text blocks in `pages.<page>.blocks` (strict, per-locale text, rendered by the same `renderMarkdown`), and plan 03's catalogue rewrite becomes the default block content. Existing project overrides of the six body keys stop applying; the docs say so. `aboutPage.fixture.ts` reads the default blocks instead of the catalogue.
- **Another library:** only plan 03's install line (package and exact version) and `markdown.ts` change; the payload table becomes the unit tests unchanged. `markdown-it` would need `15.0.3` before 2026-12-26 and keeps `html: false`; `micromark` needs `micromark-extension-gfm` and its HTML extension as further pins.
- **Raw HTML passed to the sanitiser:** plan 03's `html` renderer override is dropped and the tight allow-list alone governs; allow-listed tags in an override (`<p>`, `<strong>`, `<a href>`) survive, everything else is stripped. Existing HTML overrides keep rendering. (Variant: raw HTML dropped entirely, `html` returns `''`.)
- **Literal `{ hero, video }`:** plans 02, 04 and 05 as in RESEARCH Finding 2 (sibling `video` member, refine, the page renders the video when present and the hero otherwise).
- **A named intro-steps setting:** plan 06 gates `IntroSteps` on it (default: shown).

## Verdict

Kalle answered on 2026-12-19 at 19:59 (Helsinki), relayed by the coordinator. Questions 1, 3, 4 and 5: "1a 3 sanitize 4 enable for results as well 5 add setting". Question 2, on a separate decision card: "Yes, marked@18.4.1".

| #   | Question                 | Answer                                                                                                          | Status                |
| --- | ------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1   | Model                    | **(a)** translation overrides plus typed slots                                                                  | confirmed (A1)        |
| 2   | Package and version      | **`marked@18.4.1`**, exact pin in `apps/frontend` `dependencies`                                                | confirmed (A2)        |
| 3   | Raw HTML in a text       | **sanitise**: raw HTML is passed to the tight sanitiser; allow-listed tags survive, everything else is stripped | overruled (A3)        |
| 4   | Hero storage             | video **inside** the hero variant (confirmed), and the **results page gets the video hero as well**             | partly overruled (A4) |
| 5   | Intro steps with a video | **add a setting** that hides the intro page's own steps; default shown                                          | overruled (A7)        |

### What the verdict changes

- **Q3, raw HTML sanitised.** `renderMarkdown` keeps marked's default `html` handling (no escaping override) and keeps the `image` override (an image becomes its alt text). The tight DOMPurify instance alone decides what survives. Re-run of the prototype with the `html` override removed (`prototype-sanitize.mjs`, the § Appendix prototype minus the `html` renderer line): **23 of 23 outputs structurally clean**. Rows 1, 2 and 8 (`<script>`, `<img onerror>`, `<iframe>`) render as nothing; row 6 (`<a onclick>`) renders `<p><a href="https://e.org" rel="noopener noreferrer" target="_blank">a</a></p>`; row 7 (`<p style>`) renders `<p>s</p>`. The plan's literal acceptance line now holds for every row except 18, where `javascript:alert(1)` is only the visible text of an `href`-less link. The 28 shipped HTML catalogue values (`html-passthrough.mjs`) render with **identical visible text and tags** through this path, and so does every existing override that holds allow-listed HTML. Plan 05 still rewrites the four About keys as Markdown, so the shipped defaults are in the documented format. Markdown inside an HTML block is not parsed (CommonMark), which the docs say.
- **Q4, video on results.** All five pages share one hero union, `emoji | image | video | none`. The layout player is paused and cleared on every navigation today (`layoutContext.svelte.ts` `beforeNavigate`/`afterNavigate`), and every results tab switch and drawer open or close is a navigation. Design (plan 04 Task 3, plan 06 Task 2):
  - `video.load(content, { retainWithin })` takes an optional route-id prefix. While it is set, the layout's navigation hooks ask the pure `videoNavigationAction(retainWithin, from, to)`:
    - `'clear'` when the target route id is outside the prefix (today's behaviour; the retention ends);
    - `'pause'` when the navigation opens the entity drawer (the target has `entity` and `id`, the origin does not: `isOverlayNavigation`'s key). The player keeps its content and stays shown, so a voter is not left with audio under an inert modal page;
    - `'keep'` for every other navigation inside the prefix (election and entity tab switches, closing the drawer): no pause, no clear.
  - The results layout `(located)/results/[[electionTab]]/+layout.svelte` passes `retainWithin: '/(voters)/(located)/results'`. That layout survives every in-results navigation, and `loadPageHeroVideo` does not call `load` again for an equal stored value while the player holds content, so a re-resolved customization object never restarts the clip.
  - Invariants: the decision reads `navigation.to.route.id` and params in client navigation hooks, never in a `load`, so the `(located)` load still reads no URL tracked and `layout.tracking.test.ts` is untouched. The video container has no `view-transition-name`: during a tab switch's document View Transition it is part of the `root` snapshot. Overlay navigations already get no document View Transition, and nothing new carries a name.
  - Plan 04 also reads `Video.svelte`'s own `beforeNavigate(() => tracking.end())`. If ending the tracking session on a kept navigation splits one viewing into several analytics sessions, it skips `end()` for a `'keep'` navigation through the controller.
- **Q5, intro steps setting.** A new strict settings object `intro: { showSteps?: boolean }`, with `DynamicSettings.intro.showSteps` defaulting to `true`. The intro renders `IntroSteps` when `intro.showSteps` is true, with or without a video. `frontPage.showSteps` (the front page shows the steps) and `frontPage.skipIntro` keep their meaning.

The affected plans were edited in the same pass: 02 (one hero union for all pages, `intro.showSteps`), 03 (no `html` override, payload table and heading shift), 04 (one resolved hero type, the retention task), 05 (mount-test wording), 06 (intro gate, results video), 09 (docs) and 10 (throwaway cases). UI-SPEC and VALIDATION rows were updated to match.

## Appendix: probe scripts

Run from any directory; every input path is an argument.

### `scan-html.mjs`

```js
// Usage: node scan-html.mjs <messagesDir>
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
const prefixes = [
  'about.content',
  'about.organizationMatching.content',
  'dynamic.info.content',
  'dynamic.info.dateInfo',
  'dynamic.info.heroEmoji',
  'dynamic.about.heroEmoji',
  'dynamic.privacy.content',
  'dynamic.intro.ingress',
  'dynamic.intro.heroEmoji',
  'dynamic.results.ingress',
  'dynamic.results.heroEmoji'
];
function flat(o, p = '') {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? flat(v, p ? `${p}.${k}` : k) : [[p ? `${p}.${k}` : k, v]]
  );
}
const rows = [];
let total = 0;
for (const loc of readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort()) {
  for (const f of readdirSync(join(dir, loc)).filter((f) => f.endsWith('.json'))) {
    const ns = f.replace(/\.json$/, '');
    const obj = JSON.parse(readFileSync(join(dir, loc, f), 'utf8'));
    for (const [k, v] of flat(obj)) {
      const key = k;
      if (!prefixes.some((p) => key === p || key.startsWith(p + '.'))) continue;
      // Paraglide variants may be arrays/objects; flatten handles objects
      total++;
      if (typeof v === 'string' && v.includes('<')) rows.push([loc, key, (v.match(/<[a-z0-9]+/gi) || []).join(' ')]);
    }
  }
}
console.log(`values under rendered keys: ${total}; holding '<': ${rows.length}`);
for (const r of rows) console.log(r.join('\t'));
```

### `plain-check.mjs`

```js
// Usage: node plain-check.mjs <marked.esm.js> <repo-root>
// Renders every catalogue value under the rendered body keys that holds no '<' through marked and compares visible text.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const [markedPath, repo] = process.argv.slice(2);
const req = createRequire(repo + '/package.json');
const { Marked } = await import(pathToFileURL(markedPath).href);
const { JSDOM } = req('jsdom');
const md = new Marked({ gfm: true, async: false });
const dir = repo + '/apps/frontend/messages';
const body = [
  'about.content',
  'about.organizationMatching.content',
  'dynamic.info.content',
  'dynamic.info.dateInfo',
  'dynamic.privacy.content',
  'dynamic.intro.ingress',
  'dynamic.results.ingress'
];
const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? flat(v, p ? `${p}.${k}` : k) : [[p ? `${p}.${k}` : k, v]]
  );
const text = (h) => new JSDOM(`<body>${h}</body>`).window.document.body.textContent.replace(/\s+/g, ' ').trim();
let n = 0;
const diffs = [];
for (const loc of readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)) {
  for (const f of ['about.json', 'dynamic.json']) {
    for (const [k, v] of flat(JSON.parse(readFileSync(`${dir}/${loc}/${f}`, 'utf8')))) {
      if (typeof v !== 'string' || v.includes('<') || !body.some((p) => k === p || k.startsWith(p + '.'))) continue;
      if (/\.(declarations|selectors)\./.test(k)) continue;
      n++;
      const a = v.replace(/\s+/g, ' ').trim(),
        b = text(md.parse(v));
      if (a !== b) diffs.push([loc, k, a, b]);
    }
  }
}
console.log(`plain body values: ${n}; visible text changed by Markdown: ${diffs.length}`);
for (const d of diffs) console.log(d.join(' | '));
```

### `prototype.mjs`

```js
// Usage: node prototype.mjs <path-to-marked.esm.js> <repo-root> <out-json>
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [markedPath, repo, outPath] = process.argv.slice(2);
const req = createRequire(repo + '/package.json');
const { Marked } = await import(pathToFileURL(markedPath).href);
const { JSDOM } = req('jsdom');
const createDOMPurify = req('dompurify');

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const md = new Marked({
  gfm: true,
  breaks: false,
  async: false,
  renderer: {
    html(token) {
      return escapeHtml(token.text);
    },
    image(token) {
      return escapeHtml(token.text ?? '');
    }
  }
});

const window = new JSDOM('').window;
const purify = createDOMPurify(window);
const ALLOWED_TAGS = ['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'b', 'i', 'br', 'blockquote'];
const ALLOWED_ATTR = ['href', 'rel', 'target'];
const ALLOWED_URI_REGEXP = /^(?:(?:https?|mailto|tel):|\/(?!\/)|#)/i;
purify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('rel', 'noopener noreferrer');
    const href = node.getAttribute('href') ?? '';
    if (/^https?:/i.test(href)) node.setAttribute('target', '_blank');
    else node.removeAttribute('target');
  }
});
const sanitize = (html) =>
  purify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false, ALLOWED_URI_REGEXP });
const render = (src) => sanitize(md.parse(src));

// Global DOMPurify untouched check: a second instance keeps default behaviour
const plain = createDOMPurify(new JSDOM('').window);

const aboutMd = `The Election Compass works by comparing the opinions you enter to those given by candidates and parties. The results are given a match score, which is the percentage of how closely you agree with them.

- A score of 100 means that you agree completely on all the questions you have answered.
- A score of 0 means that you disagree on all of the questions.
- A score between these two extremes means you agree on some questions and disagree on others.`;

const payloads = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '[x](javascript:alert(1))',
  '[x](JaVaScRiPt:alert(1))',
  '[x](data:text/html,<script>alert(1)</script>)',
  '<a href="https://e.org" onclick="x()">a</a>',
  '<p style="color:red">s</p>',
  '<iframe src="https://e.org"></iframe>',
  '![alt](https://e.org/i.png)',
  '# H1',
  '[ok](https://example.org)',
  '[mail](mailto:a@b.c)',
  '**b** _i_',
  '- one\n- two',
  aboutMd
];
// Extra probes beyond the plan's table
const extra = [
  '[x](  javascript:alert(1))',
  '[x](java&#x73;cript:alert(1))',
  '<javascript:alert(1)>',
  '[x](//evil.example/p)',
  '[rel](/about) and [frag](#top) and [tel](tel:+358401234567)',
  '[x](https://e.org "t\\" onmouseover=\\"alert(1))',
  '## H2\n\n### H3\n\n> quote',
  '| a | b |\n|---|---|\n| 1 | 2 |'
];

const BAD_MARKUP = /<(?!\/?(?:h2|h3|h4|p|ul|ol|li|a|strong|em|b|i|br|blockquote)\b)[a-z]/i;
function structural(out) {
  const doc = new JSDOM(`<body>${out}</body>`).window.document;
  const problems = [];
  for (const el of doc.body.querySelectorAll('*')) {
    const tag = el.tagName.toLowerCase();
    if (!ALLOWED_TAGS.includes(tag)) problems.push(`tag ${tag}`);
    for (const a of el.attributes) {
      if (!ALLOWED_ATTR.includes(a.name)) problems.push(`attr ${a.name}`);
      if (a.name === 'href' && !ALLOWED_URI_REGEXP.test(a.value)) problems.push(`href ${a.value}`);
    }
    if (tag === 'a' && el.getAttribute('rel') !== 'noopener noreferrer') problems.push('rel missing');
  }
  return problems;
}
const LITERAL = ['<script', 'onerror', 'onclick', 'javascript:', 'data:', 'style=', '<img', '<iframe'];
const rows = [...payloads, ...extra].map((input, i) => {
  const output = render(input);
  return {
    n: i + 1,
    extra: i >= payloads.length,
    input,
    output,
    structuralProblems: structural(output),
    literalHits: LITERAL.filter((s) => output.toLowerCase().includes(s)),
    markupLeak: BAD_MARKUP.test(output)
  };
});

// Text equivalence of the converted catalogue values
const textOf = (html) => new JSDOM(`<body>${html}</body>`).window.document.body.textContent.replace(/\s+/g, ' ').trim();
const en = JSON.parse(readFileSync(repo + '/apps/frontend/messages/en/about.json', 'utf8')).about;
const variants = en.organizationMatching.content[0].match;
const toMd = {
  'about.content': [en.content, aboutMd],
  'organizationMatching=answersOnly': [
    variants['organizationMatching=answersOnly'],
    'The party results have been calculated based on the answers provided by the parties.'
  ],
  'organizationMatching=impute': [
    variants['organizationMatching=impute'],
    "The party results have been calculated based on their provided answers or, if a party has not answered the questions, from the mode or median of its candidates' responses in the constituency.\n\nNote that a party's candidates may disagree with their party on certain issues, so this calculated stance may not fully represent the party's official position."
  ],
  'organizationMatching=*': [
    variants['organizationMatching=*'],
    'The party results have been calculated based on their provided answers or, if a party has not answered the questions, based on the responses of its candidates in the constituency.'
  ]
};
const equivalence = Object.entries(toMd).map(([key, [html, mdSrc]]) => {
  const a = textOf(html),
    b = textOf(render(mdSrc));
  return { key, equal: a === b, htmlText: a, mdText: b, renderedMarkdown: render(mdSrc) };
});
const globalUntouched = plain.sanitize('<a href="https://e.org">x</a>');
writeFileSync(outPath, JSON.stringify({ rows, equivalence, globalUntouched }, null, 2));
console.log(
  'rows',
  rows.length,
  'structural problems',
  rows.filter((r) => r.structuralProblems.length).length,
  'markup leaks',
  rows.filter((r) => r.markupLeak).length
);
for (const r of rows)
  console.log(
    r.n,
    JSON.stringify(r.input).slice(0, 60),
    '=>',
    JSON.stringify(r.output).slice(0, 160),
    r.literalHits.join(',')
  );
for (const e of equivalence) console.log(e.key, e.equal);
console.log('second instance without hook:', globalUntouched);
```

Invocations: `node scan-html.mjs apps/frontend/messages`; `node plain-check.mjs <dir>/package/lib/marked.esm.js <repo>`; `node prototype.mjs <dir>/package/lib/marked.esm.js <repo> result.json`, where `<dir>` holds the extracted `npm pack marked@18.4.1` tarball.

### `html-passthrough.mjs` (verdict re-run)

```js
// Usage: node html-passthrough.mjs <marked.esm.js> <repo>: the 28 shipped HTML values through marked (no html override) + tight DOMPurify; compares visible text and tags
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const [m, repo] = process.argv.slice(2);
const req = createRequire(repo + '/package.json');
const { Marked } = await import(pathToFileURL(m).href);
const { JSDOM } = req('jsdom');
const purify = req('dompurify')(new JSDOM('').window);
const md = new Marked({ gfm: true, async: false });
const san = (h) =>
  purify.sanitize(h, {
    ALLOWED_TAGS: ['h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'b', 'i', 'br', 'blockquote'],
    ALLOWED_ATTR: ['href', 'rel', 'target']
  });
const text = (h) => new JSDOM(`<body>${h}</body>`).window.document.body.textContent.replace(/\s+/g, ' ').trim();
const tags = (h) => (h.match(/<[a-z0-9]+/gi) || []).join(' ');
let n = 0,
  bad = 0;
const dir = repo + '/apps/frontend/messages';
for (const loc of readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)) {
  const a = JSON.parse(readFileSync(`${dir}/${loc}/about.json`, 'utf8')).about;
  for (const v of [a.content, ...Object.values(a.organizationMatching.content[0].match)]) {
    n++;
    const out = san(md.parse(v));
    if (text(out) !== text(v) || tags(out) !== tags(v)) {
      bad++;
      console.log(loc, tags(v), '=>', tags(out));
    }
  }
}
console.log(`shipped HTML values: ${n}; changed text or tags: ${bad}`);
```

`prototype-sanitize.mjs` is `prototype.mjs` with the `html(token)` renderer line deleted (`sed 's/    html(token) { return escapeHtml(token.text); },//'`).

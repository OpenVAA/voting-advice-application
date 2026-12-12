---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
plan: 04
subsystem: e2e, a11y, i18n
tags: [a11y, axe, ranking, i18n, voiceover, full-run]
requires:
  - "216-01: the info ranking in the base dataset; 216-02: the walk to base-9 and the drawer's opinions tab"
provides:
  - "a11y-smoke: voter-question-ranking and voter-detail-drawer-opinions, each light and dark (+4)"
  - "contestant-a11y-scan: cand-question-ranking and cand-preview-opinions, each light and dark (+4)"
  - "The seven-locale inventory of every string the ranking input and the two displays render"
  - "216-VOICEOVER-WALK.md: the operator's seeded macOS and iOS VoiceOver walk and touch checks, not walked"
  - "REQUIREMENTS: DEV-01..03 complete; INPUT-05 open (axe and locales met, VoiceOver awaiting the operator)"
  - "216-full: the phase's closing full run"
affects:
  - "INPUT-05 stays open until the operator's walk"
key-files:
  modified:
    - tests/tests/specs/a11y/a11y-smoke.spec.ts
    - tests/tests/specs/a11y/contestant-a11y.spec.ts
    - .planning/workstreams/preference-order/REQUIREMENTS.md
    - .planning/workstreams/preference-order/ROADMAP.md
  created:
    - .planning/workstreams/preference-order/phases/216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do/216-VOICEOVER-WALK.md
decisions:
  - "216-04: the drawer scan opens the FIRST candidate's card, not POLAR_MAX's. The answered fixture's results open on whichever election its walk lands on (a municipal one in 216-04-a11y-green), where POLAR_MAX is not listed. Every answering candidate of the base dataset ranks base-9 A, B, as the walk does, so the first card always shows the comparison table with both ranks shared"
  - "216-04: the voter question-page scan walks client-side to base-9 with a spec-local walker (skipToBaseRanking): Next skips each unanswered question before it; the walker waits for each heading before pressing"
  - "216-04: one local mutation per surface for the red runs: an empty Remove name in RankingInput (button-name), an invalid aria attribute on RankingCompare's table and on the preview's RankingDisplay (aria-valid-attr); none committed"
metrics:
  completed: 2026-12-11
  tasks: 4
requirements-completed: []  # INPUT-05 partial: axe and locales met; the VoiceOver and touch walk is deferred by operator ruling 2026-12-11
---

# Phase 216 Plan 04: Ranking sign-off (axe, locales, VoiceOver script) and the closing full run — Summary

The ranking input and both ranking displays are now in the route-level WCAG 2.1 AA scan family, in both themes, on both apps:

- the voter's question page at base-9 with one choice ranked;
- the voter's entity drawer with its comparison table;
- the candidate's question page at base-9 with the stored ranking;
- the candidate's preview on the opinions tab.

Every string they render exists in all seven locales. The operator has a seeded, step-by-step VoiceOver and touch walk to run. INPUT-05 stays open until that walk is done. The phase closes on a green full run at 1027.

## Commits

| Commit | What |
|--------|------|
| 0cc880255 | test: voter scans `voter-question-ranking`, `voter-detail-drawer-opinions` (+4) |
| 1999b2833 | test: contestant scans `cand-question-ranking`, `cand-preview-opinions` (+4) |
| 3db228de8 | docs: 216-VOICEOVER-WALK.md; REQUIREMENTS (DEV-01..03 complete, INPUT-05 partial); ROADMAP |

## Red first (each mutation local, never committed; `git diff HEAD -- apps/` empty after each)

| Run | Local change | Exit | Result | Failed |
|-----|--------------|------|--------|--------|
| 216-04-a11y-red | RankingInput Remove `text=""`; RankingCompare `<table aria-mutation>` | 1 | 22/26 | exactly the four new scans: voter-question-ranking ×2 (button-name), voter-detail-drawer-opinions ×2 (aria-valid-attr) |
| 216-04-a11y-green-red-polar-anchor | none | 1 | 24/26 | voter-detail-drawer-opinions ×2 timed out waiting for POLAR_MAX's card: the results opened on a municipal election. Root cause: the settle assumed one election; fixed by opening the first card (decision above). The renamed dir is kept as evidence. |
| 216-04-a11y-green-r2 | none | 0 | 26/26 | — |
| 216-04-red-contestant-a11y-scan | Remove `text=""`; preview's contestant RankingDisplay `aria-mutation` (EntityOpinions); RankingCompare as above | 1 | 49/55 | cand-question-ranking ×2 (button-name), cand-preview-opinions ×2 (aria-valid-attr), and cand-questions ×2. The existing questions-list scan also renders base-9's input in its expanded card, so it caught the Remove mutation too: an existing scan that already covers the input, not a stray failure. |
| 216-04-red-a11y-smoke | the same three changes | 1 | 22/26 | the four new voter scans again, with the drawer entry's final first-card settle |
| 216-04-cand-green | none | 0 | 55/55 | — |

## Targeted runs (plan base `tests/e2e-runs/216-04-base/`)

| Project | Dir | Exit | Passed/Total | Plan base | Delta |
|---------|-----|------|--------------|-----------|-------|
| a11y-smoke | 216-04-a11y-green-r2 | 0 | 26/26 | 22 | +4 |
| contestant-a11y-scan | 216-04-cand-green | 0 | 55/55 | 51 | +4 |

The eight new titles are `axe accessibility scan — {voter-question-ranking, voter-detail-drawer-opinions, cand-question-ranking, cand-preview-opinions}` and their `(dark)` twins. Every other title is unchanged. `node scripts/assert-a11y-scan-wiring.mjs`: 0 violations. No raw translation key on any of the eight scans (the scan's own raw-key gate).

## Locale inventory (D-11, D-12)

Generated from `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/*.json`. It covers every key the ranking components' sources call `t()` with (`RankingInput`, `RankingDisplay`, `RankingCompare`), with plural variants flattened. There are 29 keys × 7 locales and none is missing. `npx vitest run src/lib/i18n/tests/translations.test.ts`: 645/645 passed.

| Key | da | en | et | fi | fr | lb | sv |
|---|---|---|---|---|---|---|---|
| `components.ranking.poolLabel` | Endnu ikke rangeret | Not yet ranked | Veel järjestamata | Ei vielä järjestetty | Pas encore classées | Nach net klasséiert | Ännu inte rangordnade |
| `components.ranking.emptyHint` | Vælg mulighederne nedenfor i den rækkefølge, du foretrækker dem. | Choose the options below in your order of preference. | Vali allolevad valikud eelistuse järjekorras. | Valitse alla olevat vaihtoehdot mieluisuusjärjestyksessä. | Choisissez les options ci-dessous par ordre de préférence. | Wielt d'Optiounen hei drënner an der Reiefolleg vun Ärer Preferenz. | Välj alternativen nedan i den ordning du föredrar dem. |
| `components.ranking.rankOption` | Placér {option} som nummer {rank} | Rank {option} as number {rank} | Pane {option} kohale {rank} | Aseta {option} sijalle {rank} | Classer {option} en position {rank} | {option} op d'Plaz {rank} setzen | Placera {option} som nummer {rank} |
| `components.ranking.rankPosition` | plads {position} af {count} | rank {position} of {count} | koht {position}/{count} | sija {position}/{count} | position {position} sur {count} | Plaz {position} vun {count} | plats {position} av {count} |
| `components.ranking.removeOption` | Fjern {option} fra rangordenen | Remove {option} from the ranking | Eemalda {option} järjestusest | Poista {option} järjestyksestä | Retirer {option} du classement | {option} aus der Reiefolleg ewechhuelen | Ta bort {option} från rangordningen |
| `components.ranking.startOver` | Start forfra | Start over | Alusta otsast | Aloita alusta | Recommencer | Nei ufänken | Börja om |
| `components.ranking.added` | {option} placeret på plads {rank} af {count}. | Added {option} at rank {rank} of {count}. | {option} lisatud kohale {rank}/{count}. | {option} lisätty sijalle {rank}/{count}. | Ajout de {option} en position {rank} sur {count}. | {option} op d'Plaz {rank} vun {count} gesat. | {option} placerad på plats {rank} av {count}. |
| `components.ranking.moved` | {option} flyttet til plads {rank} af {count}. | Moved {option} to rank {rank} of {count}. | {option} viidud kohale {rank}/{count}. | {option} siirretty sijalle {rank}/{count}. | Déplacement de {option} en position {rank} sur {count}. | {option} op d'Plaz {rank} vun {count} geréckelt. | {option} flyttad till plats {rank} av {count}. |
| `components.ranking.removed` | {option} fjernet fra rangordenen. | Removed {option} from the ranking. | {option} eemaldatud järjestusest. | {option} poistettu järjestyksestä. | Retrait de {option} du classement. | {option} aus der Reiefolleg ewechgeholl. | {option} borttagen från rangordningen. |
| `components.ranking.cleared` | Rangordenen er ryddet. | Ranking cleared. | Järjestus tühjendatud. | Järjestys tyhjennetty. | Classement effacé. | Reiefolleg eidel gemaach. | Rangordningen har tömts. |
| `components.ranking.left.count=1` | 1 plads tilbage. | 1 left to rank. | Jäänud on 1 koht. | Vielä 1 sija jäljellä. | Il reste 1 position à remplir. | Nach 1 Plaz fräi. | 1 plats kvar att fylla. |
| `components.ranking.left.count=*` | {count} pladser tilbage. | {count} left to rank. | Jäänud on {count} kohta. | Vielä {count} sijaa jäljellä. | Il reste {count} positions à remplir. | Nach {count} Plazen fräi. | {count} platser kvar att fylla. |
| `components.ranking.complete` | Rangordenen er færdig. | Ranking complete. | Järjestus on valmis. | Järjestys on valmis. | Classement terminé. | D'Reiefolleg ass komplett. | Rangordningen är klar. |
| `components.ranking.capReached.count=1` | Du har rangeret det højeste antal, 1 mulighed. Fjern den for at vælge en anden. | You have ranked the most allowed, 1 option. Remove it to rank another. | Oled järjestanud suurima lubatud arvu ehk 1 valiku. Eemalda see, et valida mõni teine. | Olet järjestänyt enimmäismäärän, 1 vaihtoehdon. Poista se valitaksesi toisen. | Vous avez classé le maximum autorisé, 1 option. Retirez-la pour en choisir une autre. | Dir hutt de Maximum vun 1 Optioun klasséiert. Huelt se ewech, fir eng aner ze wielen. | Du har rangordnat det högsta antalet, 1 alternativ. Ta bort det för att välja ett annat. |
| `components.ranking.capReached.count=*` | Du har rangeret det højeste antal, {count} muligheder. Fjern en for at vælge en anden. | You have ranked the most allowed, {count} options. Remove one to rank another. | Oled järjestanud suurima lubatud arvu ehk {count} valikut. Eemalda üks, et valida mõni teine. | Olet järjestänyt enimmäismäärän, {count} vaihtoehtoa. Poista jokin valitaksesi toisen. | Vous avez classé le maximum autorisé, {count} options. Retirez-en une pour en choisir une autre. | Dir hutt de Maximum vun {count} Optiounen klasséiert. Huelt eng ewech, fir eng aner ze wielen. | Du har rangordnat det högsta antalet, {count} alternativ. Ta bort ett för att välja ett annat. |
| `components.ranking.rankAll.count=1` | Rangér 1 mulighed. | Rank 1 option. | Järjesta 1 valik. | Järjestä 1 vaihtoehto. | Classez 1 option. | Klasséiert 1 Optioun. | Rangordna 1 alternativ. |
| `components.ranking.rankAll.count=*` | Rangér alle {count} muligheder. | Rank all {count} options. | Järjesta kõik {count} valikut. | Järjestä kaikki {count} vaihtoehtoa. | Classez les {count} options. | Klasséiert all {count} Optiounen. | Rangordna alla {count} alternativ. |
| `components.ranking.rankTop.count=1` | Vælg din vigtigste mulighed. | Choose your top option. | Vali oma kõige olulisem valik. | Valitse tärkein vaihtoehtosi. | Choisissez votre option préférée. | Wielt Är wichtegst Optioun. | Välj ditt främsta alternativ. |
| `components.ranking.rankTop.count=*` | Rangér dine {count} vigtigste muligheder. | Rank your top {count} options. | Järjesta oma {count} kõige olulisemat valikut. | Järjestä {count} tärkeintä vaihtoehtoasi. | Classez vos {count} options préférées. | Klasséiert Är {count} wichtegst Optiounen. | Rangordna dina {count} främsta alternativ. |
| `components.ranking.rankAtLeast.count=1` | Rangér mindst 1 mulighed. | Rank at least 1 option. | Järjesta vähemalt 1 valik. | Järjestä vähintään 1 vaihtoehto. | Classez au moins 1 option. | Klasséiert mindestens 1 Optioun. | Rangordna minst 1 alternativ. |
| `components.ranking.rankAtLeast.count=*` | Rangér mindst {count} muligheder. | Rank at least {count} options. | Järjesta vähemalt {count} valikut. | Järjestä vähintään {count} vaihtoehtoa. | Classez au moins {count} options. | Klasséiert mindestens {count} Optiounen. | Rangordna minst {count} alternativ. |
| `components.ranking.rankRange` | Rangér {min}–{max} muligheder. | Rank {min} to {max} options. | Järjesta {min}–{max} valikut. | Järjestä {min}–{max} vaihtoehtoa. | Classez de {min} à {max} options. | Klasséiert {min} bis {max} Optiounen. | Rangordna {min}–{max} alternativ. |
| `components.ranking.notRanked` | Ikke rangeret | Not ranked | Järjestamata | Ei järjestetty | Non classées | Net klasséiert | Inte rangordnade |
| `components.ranking.notRankedList` | Ikke rangeret: {options} | Not ranked: {options} | Järjestamata: {options} | Ei järjestetty: {options} | Non classées : {options} | Net klasséiert: {options} | Inte rangordnade: {options} |
| `components.ranking.rankHeader` | Plads | Rank | Koht | Sija | Position | Plaz | Plats |
| `components.input.moveOptionUp` | Flyt {option} op | Move {option} up | Liiguta {option} üles | Siirrä {option} ylös | Monter {option} | {option} eropréckelen | Flytta upp {option} |
| `components.input.moveOptionDown` | Flyt {option} ned | Move {option} down | Liiguta {option} alla | Siirrä {option} alas | Descendre {option} | {option} erofréckelen | Flytta ned {option} |
| `common.multipleAnswerSeparator` |  •  |  •  |  • |  •  |  •  |  •  | • |
| `questions.answers.yourAnswer` | Du | You | Sina | Sinä | Vous | Dir | Du |

## The VoiceOver walk (D-13)

`216-VOICEOVER-WALK.md` covers:

- the status line "Not walked. Awaiting the operator.";
- two seeded instances: A, the demo (`yarn dev:reset-with-data`, whose three rankings are seed_q_026–028); and B, the base dataset in the suite's project with a dev server on it, for base-9's Remove, the info ranking's Start over and the Contestant App as CA-AA-1's user;
- 15 macOS Safari + VoiceOver steps, with the expected speech for every announcement and where focus lands after each action;
- 8 iOS steps and 6 touch checks;
- an empty results table;
- the follow-up rule.

INPUT-05 is not recorded as met anywhere.

## Gates

At the plan's last code commit (3db228de8): `yarn build`, `yarn test:unit`, `yarn lint:check`, `yarn format:check`, `yarn workspace @openvaa/docs validate:links`, `node scripts/assert-a11y-scan-wiring.mjs`, `yarn assert:i18n-catalog-namespaces`, `yarn assert:e2e-coverage-tags`, `yarn assert:comment-hygiene`, `yarn assert:test-keys-scope` and `yarn typecheck:tests` all exited 0.

After the review fixes (eaf39b63a): `yarn build`, `yarn test:unit`, `yarn lint:check`, `yarn format:check`, the wiring guard, `assert:e2e-coverage-tags`, `assert:comment-hygiene`, `assert:test-keys-scope` and `typecheck:tests` all exited 0.

## Closing full run (D-17)

`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/216-full --no-db-reset --no-watch` at `9f2e4b948`. That commit differs from the last code commit, `eaf39b63a` (the last review fix), only by `.planning/` files.

- Wrapper exit 0, not void, 58.5 min. `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/216-full`: total 1027, passed 1027, failed 0, flaky 0, skipped 0, did not run 0.
- Expected: 215-full's 1018 + 0 (216-01) + 1 (216-02) + 0 (216-03) + 8 (216-04) = **1027**. The gate-suite listing at the run's head (`--grep-invert @probe --list`, kept as `tests/e2e-runs/216-04-base/full-at-run-head.list`) is 1027. Skipped is 0, as in 215-full. The plan's verify script exits 0.

| Project | 215-full | 216-full | Delta | Plan |
|---------|----------|----------|-------|------|
| a11y-smoke | 20 | 24 | +4 | 216-04 |
| contestant-a11y-scan | 41 | 45 | +4 | 216-04 |
| voter-journey | 2 | 3 | +1 | 216-02 |
| every other project | — | — | 0 | — |

`216-full` (1027/1027 at `9f2e4b948`) is the new last full run on record.

## Deviations

- The drawer scan's settle opens the first candidate's card, not POLAR_MAX's (reason above). It was found red in the plan's own green run and fixed at its root cause.
- The red runs' directory names are `216-04-red-*` (one chain over both projects), alongside `216-04-a11y-red`.

## Self-Check: PASSED

# Messages

The Paraglide message catalogues. One directory per locale, one JSON file per namespace, and the same
key set in every locale.

> Reading order for a translator: this file, then the locale directory you are working in. The file
> names below are the namespaces; the key path inside a file continues from the file name, so
> `questions.json` holding `{ "questions": { "intro": { "start": "…" } } }` is the key
> `questions.intro.start`.

## Which locales exist, and which are offered

Three different lists, and confusing them is the usual mistake:

- **`../project.inlang/settings.json` → `locales`** decides which catalogues are compiled. That is the
  authority for what must exist in this directory. Currently seven: `en` (the base locale), `fi`, `sv`,
  `da`, `et`, `fr`, `lb`.
- **`packages/app-shared/src/settings/staticSettings.ts` → `supportedLocales`** is the pool every
  project's locales are drawn from. It is a subset of the compiled locales, and it is meant to be
  edited per instance.
- **`projects.locales`** in the database decides which locales of the pool a _project_ offers its
  users; `NULL` offers the whole pool.

A locale directory must be complete even if no project offers it.

## The rules a translator has to keep

1. **Every key exists in every locale.** A key present in some locales and missing in others is not a
   graceful degradation: `t()` returns the key string itself when it cannot resolve a message
   (`../src/lib/i18n/wrapper.ts`), so the user sees a raw identifier like `questions.intro.start`
   rendered in the page.
2. **Every file listed in `../project.inlang/settings.json` → `plugin.inlang.messageFormat.pathPattern`
   exists in every locale directory, and nothing else does.** A file here that the pattern does not
   list is never compiled. The message-format plugin silently ignores a pattern entry whose file is
   missing, so the compiler does not catch one: `../src/lib/i18n/tests/translations.test.ts` checks
   that the listed files and the files present agree.
3. **A `{name}` placeholder refers to a DECLARED INPUT, and the declared names are part of the
   message's signature.** They are the same in every locale because the calling code passes those
   names — they are not words to be translated. Translate the surrounding sentence and leave
   `{numQuestions}` alone; renaming it to `{antalFragor}` gives that locale a different signature from
   every other, and the value the caller passes never arrives.
4. **Keep the placeholder _set_ identical across locales**, even when word order differs. If the
   English message interpolates two values, so must yours.
5. **Some values are HTML** and are rendered through a sanitiser. Keep the tag structure valid and keep
   heading levels consistent with the page that renders them — the `<h3>`s in
   `dynamic.contestantAppPrivacy.registryStatement.content`, for example, sit under an `<h2>` that
   `TermsOfUse.svelte` supplies, so they are correct at that level and would be wrong at any other.
   **The content texts rendered by `<Markdown>`**, such as `about.content`, are Markdown. Keep each
   `\n\n` paragraph break, each `\n- ` list item and any link syntax. The full list of these keys is
   in § _Page texts_ of the
   [App customization page](</apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md>)
   of the docs.
6. **Plural and selector forms use the inlang message format**, with a `declarations` / `selectors` /
   `match` object rather than a plain string. Add or remove a variant only together with its
   `selectors` entry. A variant key with more than one selector separates them with a comma and a
   space (`infoQuestionsLeft=1, opinionQuestionsLeft=*`); a space alone compiles to a variant that
   never matches. An exact count is the input itself matched as `=0` or `=1`, not the plural
   category `zero` or `one`: no configured locale ever yields `zero`, and French `one` covers 0 too.
   Every variant message with a number ends in a `*` catch-all, listed last, which takes every value
   and category no other variant names.

## Terms

Each concept has one word in each locale. Use the word below, inflected and compounded as the sentence needs, and change the table when a word changes. The labels of the two question types are in `adminApp.questions.categoryTypes`.

| Concept              | `en`                 | `fi`               | `sv`           | `da`               | `et`            | `fr`                   | `lb`           |
| -------------------- | -------------------- | ------------------ | -------------- | ------------------ | --------------- | ---------------------- | -------------- |
| the application      | Election Compass     | vaalikone          | valkompass     | valgtest           | valimiskompass  | Boussole électorale    | Wal-Kompass    |
| opinion question     | opinion question     | väittämä           | åsiktsfråga    | holdningsspørgsmål | arvamusküsimus  | question d’opinion     | Meenungsfro    |
| information question | information question | taustatietokysymys | bakgrundsfråga | baggrundsspørgsmål | taustaküsimus   | question d’information | Hannergrondfro |
| question category    | category             | teema              | kategori       | kategori           | teema           | catégorie              | Kategorie      |
| nomination           | nomination           | ehdokkuus          | nominering     | opstilling         | kandideerimine  | candidature            | Nominatioun    |
| election             | election             | vaalit, vaali      | val            | valg               | valimised       | élection               | Wal            |
| constituency         | constituency         | vaalipiiri         | valkrets       | valgkreds          | valimisringkond | circonscription        | Walbezierk     |
| election symbol      | election symbol      | vaalisymboli       | valsymbol      | valgsymbol         | valimissümbol   | symbole électoral      | Walsymbol      |
| alliance             | alliance             | vaaliliitto        | valallians     | valgalliance       | valimisliit     | alliance               | Allianz        |
| matching             | matching             | vertailu           | matchning      | matchning          | sobitamine      | correspondance         | Matching       |
| bookmark             | bookmark             | kirjanmerkki       | bokmärke       | bogmærke           | järjehoidja     | favori                 | Lieszeechen    |
| pinning a question   | pin                  | kiinnittää         | fästa          | fastgøre           | kinnitama       | épingler               | fixéieren      |

- **Finnish has two words for a question.** An opinion question is a `väittämä`, a statement the user agrees or disagrees with. `Kysymys` is kept for information questions and for both kinds together.
- **The Danish `valgalliance` may be shortened to `alliance`, and the Swedish `valallians` to `allians`,** where the election is clear from the context.
- **Matching is the method, not its result.** How well a candidate or party matches the voter has its own word in some locales: `sopivuus` in Finnish, `sobivus` in Estonian and `Iwwereneestëmmung` in Luxembourgish.
- **The election symbol of a candidate is a number,** labelled in `common.electionSymbol.candidate`.

The table also binds the mails, whose sentences are not in these catalogues: `apps/supabase/supabase/functions/_shared/mailTemplates.ts`, `apps/supabase/supabase/functions/support-notify/ticketNotice.ts` , `apps/supabase/supabase/functions/limit-notify/limitNotice.ts` and `apps/supabase/supabase/functions/account-notice/accountNotice.ts`.

## Instance overrides

A deployment overrides messages without editing these catalogues, in `instance/messages/<locale>.json`
at the repository root: one file per locale, holding only the keys it changes, nested as here
(`{ "common": { "closeDialog": "…" } }` is the key `common.closeDialog`). The build validates every
file before compiling and fails naming the file and the key when the locale is not one of
`project.inlang` `locales`, a key that does not begin `ext.` is not in the frontend catalogue, or a
message's `{placeholder}` set or HTML tag set differs from the frontend message's. Runtime
`translationOverrides` from the backend still win over both. See
[`instance/README.md`](../../../instance/README.md).

A key beginning `ext.` overrides nothing: it opens a downstream namespace, whose messages are the
deployment's own. Its rules are on the
[downstream contract page](<../../../apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md>).

The same generated project carries an instance's default locale as its `baseLocale` when that
default is not `en`. The base locale is the messages' fallback and the locale outside a request;
each project's own default locale is served at `/`, decided at run time by the `custom-project`
strategy. The overrides are still validated against `en`.

## Messages that name the identity provider

These keys name the identity provider ("Bank ID" in `en`), most of them inside whole sentences; a deployment with another provider overrides them in every locale: `adminApp.contestants.account.methods.identityProvider`, `adminApp.contestants.states.identityProvider`, `contestantApp.identityProvider.alreadyRegistered.pending`, `contestantApp.identityProvider.emailIntro`, `contestantApp.login.emailTaken`, `contestantApp.login.signInWithIdentityProvider`, `contestantApp.nothingToEdit.nextStepsNoAddress`, `contestantApp.register.identityProvider.intro.candidate`, `contestantApp.register.identityProvider.intro.candidateAndOrganization`, `contestantApp.register.identityProvider.intro.organization`, `contestantApp.register.identityProvider.redirectInfo`, `contestantApp.register.modes.identityProvider` and `contestantApp.settings.emailPendingInfo`.

## Native review sheets

The export writes, for each review locale (`fi` and `sv`), a CSV for the reviewers and its JSON twin, holding every string in the review's scope as set in `scripts/translation-review/reviewScope.ts`, with its English source, where it is shown and its notes:

```bash
yarn workspace @openvaa/frontend translation-review:export --locale fi --out <dir> [--since <rev>] [--shortened <file.md>] [--widths <file.json>]
yarn workspace @openvaa/frontend translation-review:apply --sheet <fi.csv> [--twin <fi.json>] [--same-as-en <id,…>]
```

The Admin App's catalogues (`adminApp.*.json`) are in the sheet only through `--since <rev>`: the Admin App strings added or changed since that git revision form the sheet's section 3, read with `git show`, and an unknown revision exits with 2. To review the Admin strings a body of work adds, pass the revision it started from; without `--since` the sheet has no Admin section.

Apply writes each returned correction over the catalogue string it was exported from and refuses the whole sheet when a row's id is unknown, its `current` text no longer matches the tree or the twin, its placeholders or HTML tags differ from the English source's, or it equals English unconfirmed; it does not write corrected mail sentences but lists them to edit by hand in `apps/supabase/supabase/functions/_shared/mailTemplates.ts`. See [`exportReviewSheets.ts`](../scripts/translation-review/exportReviewSheets.ts) and [`applyReviewSheets.ts`](../scripts/translation-review/applyReviewSheets.ts) for the details.

## Checking your work

All three are worth running before opening a pull request; none needs a server.

```bash
# 1. Key-set parity across every locale. Prints nothing when the catalogues agree.
python3 - <<'EOF'
import json, os
root = 'apps/frontend/messages'
def flat(d, pre=''):
    out = set()
    for k, v in d.items():
        key = f'{pre}{k}'
        out |= flat(v, key + '.') if isinstance(v, dict) else {key}
    return out
keys = {}
for loc in sorted(os.listdir(root)):
    p = os.path.join(root, loc)
    if not os.path.isdir(p):
        continue
    keys[loc] = {f'{fn}::{k}' for fn in sorted(os.listdir(p))
                 for k in flat(json.load(open(os.path.join(p, fn), encoding='utf-8')))}
union, inter = set().union(*keys.values()), set.intersection(*keys.values())
for k in sorted(union - inter):
    print(k, 'missing from', sorted(l for l in keys if k not in keys[l]))
EOF

# 2. The type gate. `t()` only accepts keys in a generated union, so a key that does not
#    exist is a compile error at the call site rather than a defect a user finds.
yarn build

# 3. The compiled-message check. It calls every compiled message in every locale with 0, 1 and
#    other counts, so it needs the compile step first.
yarn workspace @openvaa/frontend paraglide:compile
yarn workspace @openvaa/frontend test:unit src/lib/i18n/tests/compiledMessages.test.ts
```

Check 3 fails when any variant message matches nothing for 0, 1 or another count, which is what a
space-separated variant key or a missing `*` catch-all produces.

The second one has a limit worth knowing: the union is generated by
`../tools/translationKey/generateTranslationKeyType.ts`, which reads its key list from **one** locale.
It therefore proves that a key a caller uses exists somewhere — never that it exists in the locale a
particular user is reading. Check 1 is what covers that, and it is the reason it is listed first.

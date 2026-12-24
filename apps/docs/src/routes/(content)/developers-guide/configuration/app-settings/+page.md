# App settings

> This page is the developers' reference: where app settings come from, every key with its default, and how to add a setting. The [Publishers' Guide](/publishers-guide/app-settings) explains what the settings do in plain language.

App settings live in the [`@openvaa/app-shared`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/app-shared/src/settings) package, in two layers:

- **Static settings** are fixed when the app is built. They are typed by `StaticSettings` and set in [`staticSettings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/staticSettings.ts). See [Static settings](/developers-guide/configuration/static-settings).
- **Dynamic settings** can be changed per project while the app runs. They are typed by `DynamicSettings` in [`dynamicSettings.type.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.type.ts), and their shipped defaults are in [`dynamicSettings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.ts). The type file documents every key; this page lists them.

## Where the values come from

### Stored settings

Each project can override the dynamic settings in the `settings` column of its row in the `app_settings` table ([`106-app-settings.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/106-app-settings.sql)). The table holds one row per project, and the column defaults to an empty object.

The Supabase data provider's `getAppSettings` reads the row:

- **Validation.** The stored value is checked against `StoredSettingsSchema` ([`storedSettings.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedSettings.schema.ts)). Every member is optional, and the schema is strict at every level. When the value does not match, the top-level members that fail (for example a whole `results` object with one unknown key in it) are dropped and logged as an error, and the other members are kept. Seven inner members fail alone: an invalid `header.background`, `video.startMode`, `matching.questionWeights`, `matching.distanceMetric`, `questions.resultsPreview`, `elections.fewNominationsWarning` or `contestantApp.questions` is read as absent and the rest of its parent is kept; the server logs the name of the dropped member. A test condition with an invalid value is dropped alone and logged too, and the other conditions are kept.
- **Notifications.** The `title` and `content` of the two notifications are stored as locale objects and returned as stored. The component that shows a notification picks the text of the current locale.
- **No row.** Nothing creates a settings row for a project, and an anonymous visitor cannot read the row of a project that is closed for voters. When the provider reads no row, it asks `project_open_for_voters`. For an open project it returns no overrides. For a closed project it returns `projectClosed: true`, which shows the Voter App's maintenance page and hides the sign-in pages' link to it, and the shipped `access` defaults, together with four stored values it reads through the database function `get_public_app_settings`: `access.contestantApp`, `access.contestantEditing`, the served entity types with their registration modes (`contestantApp.servedEntityTypes`) and the tracking switch (`analytics.trackEvents`, `false` when none is stored). The four values are validated like a readable row. Nothing else that is stored is honoured for that caller: `access.underMaintenance` and every other stored setting stay at their shipped defaults. The same function also answers the branding members of the project's customization (`theme`, `font`, `favicon`, `publisherLogo`, `publisherName`, `poster`, `contestantPoster`, `adminPoster` and `shareImage`, but not the translation overrides, the FAQ or the partner logos), and the entry screens of a closed project are branded from that subset.
- **Retired keys.** `access.voterApp` and `access.adminApp` are not settings. A stored row that names either fails the strict `access` object, so the whole stored `access` member is dropped and logged, and its shipped defaults apply, until the key is removed. A stored `headerStyle` is accepted and ignored. The Voter App's maintenance page follows `projects.open_for_voters` through the derived `projectClosed`, and the Admin App is closed to a user by the grants alone.
- **Who can read it.** Anonymous visitors can read the row only while the project is open for voters. Signed-in users with a grant on the project can always read it, which lets them preview a closed project.

`analytics.trackEvents` is a dynamic setting like the others; it decides whether usage events other than the page-view count are collected. The analytics provider is not a setting: it is chosen by the server environment variable `ANALYTICS_PROVIDER`, so a stored row cannot name one. A stored `analytics` member that carries any other key fails validation and is dropped.

### Merging

The root layout loads the stored settings, and the app context merges the three sources in this order, each over the previous one:

1. the static settings,
2. the dynamic defaults from `dynamicSettings.ts`,
3. the stored settings.

The merge (`mergeAppSettings` in [`settings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/utils/settings.ts)) merges the sources **member by member at every depth**:

- where both sides hold an object, the two are merged, so a stored `results: { showFeedbackPopup: 60 }` changes that one member and leaves the other members of `results` at their defaults;
- a list or a scalar is **replaced whole** and never combined, so a stored `results.sections` is the complete list of sections;
- an object at a path listed in `SETTINGS_REPLACED_WHOLE` ([`mergeSettings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/utils/mergeSettings.ts)), today only `contestantApp.servedEntityTypes`, is **replaced whole** as well: a type key the stored map leaves out is not served;
- a top-level key whose value is `null` or `undefined` is ignored. Below the top level `undefined` is ignored and `null` replaces the default, which is how a notification is stored as absent.

Leaving a member out therefore never removes it, except inside a member replaced whole: to switch a feature off, store the value that disables it (for example `0` for the two popup delays under `results`).

### Editing the stored settings

The Admin App has no settings editor. Write the `settings` column directly, for example in Supabase Studio, or include an `app_settings` row in a [data import](/developers-guide/backend/data-import-and-deletion). Inserting and updating the row needs the `project.edit_app_settings` permission on the project, which project admins and project editors both hold. That permission is therefore also what sets the nominations lock described below.

## Keys

The table lists every key path of `DynamicSettings` with its default in `dynamicSettings.ts`. "None" means the default leaves the key unset. For what each key does, see the doc comments in the type file or the [Publishers' Guide](/publishers-guide/app-settings).

| Key path                                                   | Default                                    | Type and values                                                                                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `survey.linkTemplate`                                      | none (`survey` is unset)                   | non-empty string, required in `survey`; `{sessionId}` becomes the visit id and `{trackingId}` the tab's research tracking id                                    |
| `survey.showIn`                                            | none                                       | array of `frontpage`, `entityDetails`, `navigation`, `resultsPopup`                                                                                             |
| `entityDetails.contents.candidate`                         | `['info', 'opinions']`                     | array of `info`, `opinions`                                                                                                                                     |
| `entityDetails.contents.organization`                      | `['info', 'children', 'opinions']`         | array of `info`, `opinions`, `children`                                                                                                                         |
| `entityDetails.contents.alliance`                          | `['info', 'children']`                     | array of `info`, `opinions`, `children`; optional                                                                                                               |
| `entityDetails.showMissingElectionSymbol`                  | `{ candidate: true, organization: false }` | boolean per entity type                                                                                                                                         |
| `entityDetails.showMissingAnswers`                         | `{ candidate: true, organization: true }`  | boolean per entity type                                                                                                                                         |
| `header.showFeedback`                                      | `true`                                     | boolean                                                                                                                                                         |
| `header.showHelp`                                          | `true`                                     | boolean                                                                                                                                                         |
| `header.showShare`                                         | `true`                                     | boolean; Voter App only                                                                                                                                         |
| `header.background`                                        | `'base-300'`                               | `base-100`, `base-200` or `base-300`                                                                                                                            |
| `frontPage.showSteps`                                      | `false`                                    | boolean                                                                                                                                                         |
| `frontPage.skipIntro`                                      | `false`                                    | boolean                                                                                                                                                         |
| `about.showOrganizationMatching`                           | `true`                                     | boolean; no effect while `matching.organizationMatching` is `none`                                                                                              |
| `about.showSource`                                         | `true`                                     | boolean                                                                                                                                                         |
| `info.showElectionDate`                                    | `true`                                     | boolean                                                                                                                                                         |
| `intro.showSteps`                                          | `true`                                     | boolean                                                                                                                                                         |
| `video.waitingLoop`                                        | `true`                                     | `true` or `false`                                                                                                                                               |
| `video.startMode`                                          | `'autoplay'`                               | `autoplay` or `click`                                                                                                                                           |
| `entities.hideIfMissingAnswers.candidate`                  | `true`                                     | boolean                                                                                                                                                         |
| `entities.hideIfMissingAnswers.organization`               | `false`                                    | boolean                                                                                                                                                         |
| `entities.showAllNominations`                              | `true`                                     | boolean                                                                                                                                                         |
| `matching.distanceMetric`                                  | `'manhattan'`                              | `manhattan` or `euclidean`                                                                                                                                      |
| `matching.minimumAnswers`                                  | `5`                                        | number                                                                                                                                                          |
| `matching.organizationMatching`                            | `'impute'`                                 | `none`, `answersOnly` or `impute`                                                                                                                               |
| `matching.questionWeights`                                 | `'none'`                                   | `none`, `half-normal-double`, `normal-double` or a list of `{ weight, label? }`                                                                                 |
| `questions.autoAdvance`                                    | none                                       | boolean; unset follows `matching.questionWeights`                                                                                                               |
| `questions.categoryIntros.allowSkip`                       | `true`                                     | boolean                                                                                                                                                         |
| `questions.categoryIntros.show`                            | `true`                                     | boolean                                                                                                                                                         |
| `questions.interactiveInfo.enabled`                        | `false`                                    | boolean                                                                                                                                                         |
| `questions.questionsIntro.allowCategorySelection`          | `true`                                     | boolean                                                                                                                                                         |
| `questions.questionsIntro.show`                            | `true`                                     | boolean                                                                                                                                                         |
| `questions.resultsPreview.contents`                        | `['score']`                                | array of `score`, other entries are ignored; `[]` hides the percentages                                                                                         |
| `questions.resultsPreview.electionId`                      | none                                       | election id; see [The election of the results preview](#the-election-of-the-results-preview)                                                                    |
| `questions.resultsPreview.enabled`                         | `false`                                    | boolean                                                                                                                                                         |
| `questions.resultsPreview.entityType`                      | `'candidate'`                              | `candidate` or `organization`; must be one of `results.sections`                                                                                                |
| `questions.resultsPreview.initiallyOpen`                   | `true`                                     | boolean; `true` opens by itself once `minimumAnswers` is reached                                                                                                |
| `questions.resultsPreview.minimumAnswers`                  | none                                       | integer ≥ 0; unset or lower uses `matching.minimumAnswers`                                                                                                      |
| `questions.resultsPreview.numResults`                      | `3`                                        | integer ≥ 1; above 10 counts as 10                                                                                                                              |
| `questions.showArgumentsInBasicInfo`                       | `false`                                    | boolean; Voter App only                                                                                                                                         |
| `questions.showCategoryTags`                               | `true`                                     | boolean                                                                                                                                                         |
| `questions.showQuestionNumber`                             | `false`                                    | boolean; both apps                                                                                                                                              |
| `questions.showResultsLink`                                | `true`                                     | boolean                                                                                                                                                         |
| `results.cardContents.candidate`                           | `['submatches']`                           | array of `submatches` or a question object                                                                                                                      |
| `results.cardContents.organization`                        | `['children']`                             | array of `submatches`, `children` or a question object                                                                                                          |
| `results.cardContents.alliance`                            | `['children']`                             | array of `submatches`, `children` or a question object; optional                                                                                                |
| `results.sections`                                         | `['candidate', 'organization']`            | array of `candidate`, `organization`, `alliance`; at least one                                                                                                  |
| `results.showFeedbackPopup`                                | `180`                                      | seconds                                                                                                                                                         |
| `results.showSurveyPopup`                                  | `500`                                      | seconds                                                                                                                                                         |
| `elections.disallowSelection`                              | `false`                                    | boolean                                                                                                                                                         |
| `elections.fewNominationsWarning.showIn`                   | `['results', 'picker']`                    | array of `results`, `picker`; `[]` shows the warning nowhere                                                                                                    |
| `elections.fewNominationsWarning.thresholds.candidate`     | none                                       | integer ≥ 1; warns below it; unset never warns                                                                                                                  |
| `elections.fewNominationsWarning.thresholds.organization`  | none                                       | integer ≥ 1; warns below it; unset never warns                                                                                                                  |
| `elections.showElectionTags`                               | `true`                                     | boolean                                                                                                                                                         |
| `elections.startFromConstituencyGroup`                     | none (`undefined`)                         | constituency group id                                                                                                                                           |
| `access.contestantApp`                                     | `true`                                     | boolean                                                                                                                                                         |
| `access.underMaintenance`                                  | `false`                                    | boolean                                                                                                                                                         |
| `access.contestantEditing`                                 | `'open'`                                   | `'open'`, `'nominationsLocked'` or `'locked'`                                                                                                                   |
| `notifications.contestantApp`                              | `null`                                     | a notification, or `null`                                                                                                                                       |
| `notifications.contestantApp.show`                         | none                                       | boolean                                                                                                                                                         |
| `notifications.contestantApp.title`                        | none                                       | localized string                                                                                                                                                |
| `notifications.contestantApp.content`                      | none                                       | localized string                                                                                                                                                |
| `notifications.contestantApp.icon`                         | none                                       | icon name; `important` when unset or unknown                                                                                                                    |
| `notifications.voterApp`                                   | `null`                                     | a notification, or `null`                                                                                                                                       |
| `notifications.voterApp.show`                              | none                                       | boolean                                                                                                                                                         |
| `notifications.voterApp.title`                             | none                                       | localized string                                                                                                                                                |
| `notifications.voterApp.content`                           | none                                       | localized string                                                                                                                                                |
| `notifications.voterApp.icon`                              | none                                       | icon name                                                                                                                                                       |
| `contestantApp.questions.hideVideo`                        | `false`                                    | boolean                                                                                                                                                         |
| `contestantApp.questions.hideHero`                         | `false`                                    | boolean                                                                                                                                                         |
| `contestantApp.servedEntityTypes`                          | `{ candidate: { registrationModes: [] } }` | map keyed by `candidate`, `organization`; a key present means served; at least one key                                                                          |
| `contestantApp.servedEntityTypes.<type>.registrationModes` | none                                       | array of `identity_provider`, `email`, `code`                                                                                                                   |
| `analytics.trackEvents`                                    | `false`                                    | boolean; collect events other than the page-view count                                                                                                          |
| `testConditions`                                           | none                                       | map of condition name (1 to 64 characters of `[A-Za-z0-9_-]`) to a partial of these settings, without `testConditions`; see [Test conditions](#test-conditions) |

A question object in `results.cardContents` has `question` (the question's id), an optional `hideLabel` and an optional `format`: `default` or `tag`.

### The election of the results preview

`questions.resultsPreview.electionId` names the election whose matches the results preview shows when the voter has several. When it is unset, names no election of the project or one the voter has not selected, or that election has no matches of the preview's `entityType`, the preview takes the election whose results are shown, else the first selected election that has such matches. An id that names no election of the project is logged as a warning. A [test condition](#test-conditions) may set it.

### Hiding entities with missing answers

`entities.hideIfMissingAnswers` has one key for each entity type the Contestant App serves, and each key hides entities of that type from voters while they lack an answer:

- `candidate` hides a candidate who has not answered every opinion question addressed to candidates.
- `organization` hides an organization that has not answered every opinion question addressed to organizations. An organization that is asked no opinion question lacks none and is shown.

The Voter App applies both keys when it builds its lists, in [`nominationAndQuestionState.svelte.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contexts/voter/nominationAndQuestionState.svelte.ts). The Contestant App reads the key of the edited entity's type through `isHiddenIfMissingAnswers` in [`hideIfMissingAnswers.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/utils/hideIfMissingAnswers.ts), to warn a user whose entity is hidden.

### Contestant editing

`access.contestantEditing` says what an entity's own users may still edit, and it is the one app setting the database itself enforces. It takes one of three values:

- `'open'`, the default: an entity's own users edit its answers, profile, files and nominations.
- `'nominationsLocked'`: they still edit answers, profile and files, and can no longer add, change or remove the entity's nominations.
- `'locked'`: they write nothing of the entity. No way to register is offered either.

The setting binds an entity's own users only: a project editor and a project admin keep writing whatever it says.

- **In the database.** `private.project_contestant_editing(project_id)` reads the stored value from the project's settings row. A project with no settings row, a row without the key and a value that is not one of the three words read as `'open'`, and an id that names no project reads as `'locked'`. The four nomination policies for an entity's own users in [`302-rls.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/302-rls.sql), `entity_insert_nominations`, `entity_insert_parent_nominations`, `entity_update_nominations` and `entity_delete_nominations`, admit a write only while it is `'open'`; the admin policies, which ask `project.edit_nominations`, do not read it. Under `'locked'` the entity's self-update policies and the entity-scope storage write also refuse, and `upsert_answers` refuses with SQLSTATE `OV002` and `upsert_answers: answers are locked in this project`. `set_entity_nominations` refuses an entity's editor who does not hold `project.edit_nominations`: with `OV006` and `set_entity_nominations: nominations are locked in this project` under `'nominationsLocked'`, and with `OV002` and `set_entity_nominations: editing is locked in this project` under `'locked'`. No other refusal raises either code. The registration-mode rule, `private.registration_mode_allowed`, allows no mode under `'locked'`, so no open candidate or organization invitation of the project is valid, earns a sign-in link or is claimed.
- **In the frontend.** The contestant context reads it as two reactive accessors: `answersLocked`, true under `'locked'`, and `nominationsLocked`, true under anything but `'open'`. While nominations are locked, the [nominations view](/developers-guide/contestant-app/home-and-tasks#the-nominations-view) shows a note saying that nominations can no longer be changed, the [nomination editor](/developers-guide/contestant-app/defining-nominations) is closed and every address of it leads to the view, and the home's first task of an entity with no nomination leads to the view as well. While answers are locked, the home, the profile and the questions show a note of their own as well.
- **Who sets it.** Anyone who may write the settings row: a holder of `project.edit_app_settings`, which includes project editors.

### The contestant app's entity types and registration modes

`contestantApp.servedEntityTypes` is a map from entity type to the registration modes allowed for that type. A type is served when the map has a key for it, and the map has at least one key. By default the app serves candidates only and allows them no mode, `{ candidate: { registrationModes: [] } }`, so the app offers sign-in only.

A stored value that serves both types, lets candidates register by email or with a code, and lets organizations only sign in:

```json
{
  "contestantApp": {
    "servedEntityTypes": {
      "candidate": { "registrationModes": ["email", "code"] },
      "organization": { "registrationModes": [] }
    }
  }
}
```

- **Replaced whole.** A stored `servedEntityTypes` replaces the shipped default instead of being merged into it, so a type the stored map has no key for is not served: a map with only an `organization` key serves organizations alone.
- **Canonical lists.** `StoredSettingsSchema` collapses a repeated mode and orders each list `identity_provider`, `email`, `code`. A list that names a mode twice or out of order therefore reads the same as the canonical one.
- **One bad value.** An empty map, an unknown type, an unknown mode or an unknown key fails validation. The stored `contestantApp` group is then dropped as a whole, `contestantApp.questions` included, its shipped defaults apply and the failure is logged with the path of the offending member. An invalid `contestantApp.questions` is read as absent on its own and leaves the served entity types as stored.
- **Accessors, never raw keys.** Code reads the setting through the accessors in [`contestantAppSettings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/contestantAppSettings.ts), exported by `@openvaa/app-shared`: `getServedEntityTypes`, `getEffectiveRegistrationModes`, `isRegistrationModeAllowed`, `isRegistrationModeAllowedForAnyType` and `getContestantAppNameKey`. They apply the default, and they accept merged settings, a provider's raw answer and an empty object alike.

### Test conditions

`testConditions` maps a condition name to a variant, a deep partial of the other dynamic settings. A tab opened with `?testCondition=<name>` keeps the name in `sessionStorage` and merges the variant over the stored settings with the same merge as above, so a list in the variant replaces the stored list whole. A variant's `contestantApp.servedEntityTypes` replaces the stored map whole as well: a type the variant leaves out is not served, so name every type the app serves. The pipeline is described under [Research hooks](/developers-guide/configuration/analytics#research-hooks) on the analytics page, and the publishers' view under [`testConditions`](/publishers-guide/app-settings#testconditions).

- **Validation.** `StoredSettingsSchema` validates each variant with the same strict schema as the stored settings, without `testConditions`, so a variant cannot name it. The seven members that fail alone in the stored settings fail the variant here. A variant that fails is dropped alone; a name that breaks the rule, or a value that is not a map, drops the whole map, and the other stored members are kept. The stored layer with the variant merged in is validated again when the condition is applied (`mergeInitialAppSettings` in [`settings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/utils/settings.ts)); if it fails, the base settings stand. A variant is validated like a stored row, so one that sets `survey` must include `survey.linkTemplate`.
- **Notifications.** A variant's notification `title` and `content` merge with the root's language by language, so a variant that gives only the English text leaves the root's Finnish text in place.
- **Reach.** The variant reaches the settings of the app context, and so every page of every app in the tab. The route loads that merge the settings on their own, the election and constituency selection (`selectionData.ts`) and the all-nominations route's `entities.showAllNominations` check, keep the base settings.
- **Closed projects.** A project closed for voters answers anonymous visitors only the members `get_public_app_settings` returns, so it has no conditions for them.
- **Helpers.** The parameter name, the name rule and the lookups are in [`testConditions.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/testConditions.ts), exported by `@openvaa/app-shared`.

## Adding a new setting

For a static setting:

1. Add the key and its documentation to `StaticSettingsSchema` in [`staticSettings.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/staticSettings.schema.ts); the `StaticSettings` type is inferred from it.
2. Add the value to [`staticSettings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/staticSettings.ts).

For a dynamic setting:

1. Add the type and its documentation to `DynamicSettings` in [`dynamicSettings.type.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.type.ts).
2. Add the default to [`dynamicSettings.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.ts).
3. Add the key to `StoredSettingsSchema` in [`storedSettings.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedSettings.schema.ts), as an optional member. The schema is strict, so a stored value that carries a key the schema does not know loses the whole top-level setting that contains it.

The frontend imports the settings from the built `@openvaa/app-shared` package, so the package must be rebuilt after a change. `yarn dev` runs a watcher that does this; see [Running the development environment](/developers-guide/development/running-the-development-environment).

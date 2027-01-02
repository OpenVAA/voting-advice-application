# Application settings and features

> This section deals with configuring App Settings. For where they are stored and how to add new ones, see [App settings](/developers-guide/configuration/app-settings) in the Developers' Guide.

The application's functionality is affected by different types of settings:

- App Settings, which are stored per election project in the database and can be changed at any time; they are also called dynamic settings
- Environment variables, which can only be changed in the hosting platform or the deployment's configuration
- Static settings, which can only be changed in the source code

In addition to these, the application's text contents and appearance can be changed with [App customization](/developers-guide/configuration/app-customization). The project's admins and editors change any text of the apps, in each language of the project, on the Admin App's **Texts** page, where the texts can also be exported to a spreadsheet for a translator and imported back.

The app's look can also be branded per project, without a new build; see [Branding](#branding) below.

Below, the dynamic App Settings are explained in detail. For more information about the environment variables and static settings, see [Configuration](/developers-guide/configuration/intro) in the Developers' Guide.

## Branding

Open **Branding** in the Admin App's navigation. Project admins and editors can change it. The page has five parts, each saved on its own:

- **Colours**: the colours of the light and the dark mode. Each time you change a colour, the page shows whether every text stays readable on its background, and a colour theme that would make text hard to read cannot be saved.
- **Font**: upload the font's files (woff2) or name a font stylesheet. Uploading is the better choice: a font loaded from an outside font service lets that service see every visitor's IP address.
- **Images**: the logo, the favicon, the Voter App's front page image, the Contestant App's and the Admin App's sign-in page images and the link preview image, each with an optional version for dark mode. Any of them but the favicon can also have a different image for any language, for example a logo with the publisher's name in that language. Give an image an alt text, a description read out by screen readers, in each language when it shows something a reader needs, such as text; leave it empty when the image is only decorative. The logo and the favicon have no alt text field. The link preview image is what messaging apps and social media show when a link to the Voter App is shared; upload it as PNG or JPEG, 1200 × 630 pixels, because link previews do not show WebP. Without it, a preview shows the Voter App's front page image, unless that is a WebP file, or else the app's default image.
- **Partner logos**: up to 12 logos of the project's partners, shown in the order you set at the bottom of the Voter App's front page and of the Contestant App's and the Admin App's sign-in pages. The sign-in pages show them also before the project is open for voters. Each has a logo, an optional version for dark mode, an optional different logo for any language, an alt text in each language and an optional link, which opens in a new tab.
- **Content pages**: a hero image for each of the About, election information, Privacy, intro and results pages, with an optional version for dark mode, a different image for any language and an alt text in each language. A page's texts are changed with translation overrides, and a video hero is set by your developers; see [Content pages](/developers-guide/configuration/app-customization#content-pages).

A saved change shows in the apps the next time a page is loaded. **Reset to default** returns a part to the app's built-in look and deletes its files.

The sign-in and password-reset e-mails sent to candidates and administrators show your logo and a button in your primary colour. The logo is always the one for light mode: an e-mail shows the logo you uploaded for its own language, or the default logo if that language has none. E-mail programs do not reliably show SVG images, so upload the logos as PNG, JPEG or WebP if you want them in the e-mails. An e-mail shows the default logo in place of a language's SVG logo, and the app's name when the default logo is an SVG as well.

Your developers can find the technical details in [Branding](/developers-guide/configuration/app-customization#branding).

## App Settings

Every project starts with the default values set in the [dynamicSettings.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.ts) file. A project's own values are stored in the `settings` column of its row in the `app_settings` database table and replace the defaults. The project's admins and editors change them on the Admin App's **Settings** page, which groups them by subject, shows each setting's default beside a changed one, and warns when settings contradict each other or the project's data. A deployment's operator changes the `access` values and the candidate registration modes with the command described on the [Contestant App launch](/developers-guide/deployment/contestant-app-launch#the-settings-command) page.

The Settings page stores only what you change. When you write the values yourself, the same holds: a stored setting replaces only the default it names. For example, to change `results.showFeedbackPopup`, store that one value: the other values of the `results` group keep their defaults. Two things follow from this. A setting that is a list, such as `results.sections`, is replaced as a whole, so store the complete list; so is `contestantApp.servedEntityTypes`, so name every type the app serves. And leaving a setting out never switches a feature off, because the default then applies: store the value that disables it. The one exception is a type left out of `contestantApp.servedEntityTypes`, which is then not served.

The settings and their types are documented in [dynamicSettings.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.type.ts). They control the following features.

### `survey`

Settings related to a user survey. If not defined, no survey will be shown. Not defined by default.

- `linkTemplate`: The link to the survey, required when `survey` is set: a `survey` without it is ignored. This is passed to the translation function, which will replace `{sessionId}` with the URL-encoded session id if available, and `{trackingId}` with the research tracking id the voter's link carried (see [`testConditions`](#testconditions)), each with an empty string otherwise.
- `showIn`: Where the survey prompt should be shown: any of `frontpage`, `entityDetails`, `navigation` and `resultsPopup`. The `resultsPopup` option means that the survey will be shown in a popup after a timeout starting when the user reaches the results page. Use `results.showSurveyPopup` to set the delay.

### `entityDetails`

Settings related to the entity details view, i.e. the pages for individual candidates, parties and alliances.

- `contents`: Which content tabs to show.
  - `candidate`: The content tabs to show for candidates. Possible values:
    - `info`: Basic information.
    - `opinions`: Answers to opinion questions.
    - Default: `info` and `opinions`.
  - `organization`: The content tabs to show for parties. Possible values:
    - `info`
    - `opinions`
    - `children`: The party's candidates.
    - Default: `info`, `children` and `opinions`.
  - `alliance`: The content tabs to show for alliances. The same values as for parties; the `children` of an alliance are its member parties. Alliances have no answers of their own, so `opinions` is usually left out. Default: `info` and `children`.
  - The comparison of bookmarks shows the basic information and the opinions of a type only when they are listed here for it. When neither is, it shows both.
- `showMissingElectionSymbol`: Whether to show a marker for a missing election symbol in entity details, e.g. 'Election Symbol: --', or hide missing items completely. Set separately for each entity type. The marker, if shown, is defined in the translations. Default: shown for candidates, hidden for parties.
- `showMissingAnswers`: Whether to show a marker for missing answers in entity details as, e.g. 'Age: --', or hide missing items completely. Set separately for each entity type. The marker, if shown, is defined in the translations. This only applies to non-opinion questions. Default: shown for candidates and parties.

### `header`

Settings related to the actions in the app header.

- `showFeedback`: Whether to show the feedback icon by default in the header. Default: `true`.
- `showHelp`: Whether to show the help icon by default in the header. Default: `true`.
- `showShare`: Whether to show the share icon in the Voter App's header. Pressing it opens the device's share menu with the address of the front page, or, where the browser has none, copies the address and says so. Default: `true`.
- `background`: The base shade of the theme painted behind the header: `base-100`, `base-200` or `base-300`. It follows the light and dark colour schemes by itself. Default: `base-300`.

### `footer`

Settings related to the footer shown on some pages.

- `showCredit`: Whether to say that the app is made with OpenVAA. Where the project has a plan, hiding it needs the feature `hide_credit`; see [If your project has a plan](/publishers-guide/data-collection/setting-up-in-the-admin-app#if-your-project-has-a-plan). Default: `true`.

### `frontPage`

Settings related to the Voter App's front page.

- `showSteps`: Whether to list the steps the voter will take, the same list as on the intro page, below the front page's text. Default: `false`.
- `skipIntro`: Whether the front page's start button skips the intro page and leads straight to where the intro page's button leads. The intro page can still be opened by its address. Default: `false`.

### `intro`

Settings related to the Voter App's intro page.

- `showSteps`: Whether the intro page lists the steps the voter will take. Default: `true`.

The intro page shows its steps whether or not it has a video hero, unless `intro.showSteps` is `false`. To skip the intro page altogether, use `frontPage.skipIntro`. The page's hero is set in the app customization; see [Content pages](/developers-guide/configuration/app-customization#content-pages).

### `about`

Settings related to the Voter App's About page.

- `showOrganizationMatching`: Whether to show the section that explains how parties are matched, below the page's text. It is never shown when `matching.organizationMatching` is `none`. Default: `true`.
- `showSource`: Whether to show the section that links to the application's source code. Default: `true`.

### `info`

Settings related to the Voter App's election information page.

- `showElectionDate`: Whether to show each election's date in its section. Default: `true`.

### `video`

Settings for the videos shown with questions and categories.

- `waitingLoop`: Whether a video's waiting loop plays before the voter presses play. When off, every video behaves as if it had no waiting loop. Default: `true`.
- `startMode`: How a video without a waiting loop starts: `autoplay` (muted autoplay) or `click` (the poster with a play button). Default: `autoplay`.

Regardless of these settings, a voter who prefers reduced motion, has data saving on, or whose browser blocks autoplay sees the poster and a play button instead of the loop.

### `entities`

Settings controlling which entities are shown in the app.

- `hideIfMissingAnswers`: Settings controlling whether entities with missing answers should be shown, set separately for candidates and for parties.
  - `candidate`: Whether to hide candidates who have not answered every opinion question posed to candidates. Default: `true`.
  - `organization`: Whether to hide parties that have not answered every opinion question posed to parties. Default: `false`.
- `showAllNominations`: Whether to show the `/nominations` route on which all nominations in the app are shown. Default: `true`.

### `answerEditing`

Settings for where the voter can change their answers, and how much each question matters to them, after the question pages. The matches are recalculated at once.

- `inResults`: Whether the voter can change them on the results page, with a button at the top that opens all their answers over the list, or beside it on a wide screen. On a phone the voter can drag them down to one question, so that the list shows behind it. Default: `true`.
- `showResultsPreview`: Whether the five best matches stand above the answers opened from the results page and follow each change. They show only where the answers cover the list, not beside it on a wide screen. Used when `inResults` is on. Default: `true`.
- `inEntityDetails`: Whether the voter can change them on the page of a candidate, party or alliance, by tapping a question among the opinions. Default: `true`.
- `inComparison`: Whether the voter can change them in the comparison of bookmarks, by tapping a question. Used when `bookmarks.comparison` is on. Default: `true`.

### `bookmarks`

Settings for the candidates, parties and alliances the voter bookmarks. The bookmarks are kept where the voter's answers are, and never leave the voter's device unless the voter takes the list along.

- `enabled`: Whether the voter can bookmark them in the results and on their pages, and see the bookmarks on a page of their own, from which the list can be copied or emailed as text. Default: `true`.
- `comparison`: Whether the voter can compare the bookmarked candidates, parties or alliances of the same election side by side: their match scores, their basic information and their answers to each question, with the voter's own. Used when `enabled` is on. Default: `true`.

### `answerSaving`

Settings related to where the voter's answers are kept. Saved on the device, they are there when the voter comes back later, for anyone who uses the same browser. Otherwise they are kept only until the voter closes the tab. The menu always lets the voter switch between the two.

- `prompt`: How the voter is asked whether to save their answers. A voter who has chosen is not asked again in the same browser, also after clearing their answers or, when they chose not to save, in a new tab. On a shared computer the next person can change the choice in the menu. The options are:
  - `beforeQuestions`: on a page of its own before the questions. This is the default.
  - `popup`: in a popup over the question pages, which points at the menu and leaves the page usable.
  - `never`: not at all.
- `saveByDefault`: Whether the answers of a voter who has not chosen are saved on the device. Default: `false`.
- `expireFrom`: What the days in `expireAfterDays` are counted from. The options are:
  - `lastElection`: the last date of the project's elections. This is the default. If no election has a date, or the day of removal has passed, saved answers are removed 30 days after the voter's last change.
  - `lastChange`: the voter's last change.
- `expireAfterDays`: The number of days after which saved answers are removed. They are removed when the voter next opens the app on that device. `0` keeps them until the voter clears them. Default: `7`.

### `matching`

Settings related to the matching algorithm.

- `distanceMetric`: How the per-question distances between the voter and a candidate or party are added up into the match score. The options are:
  - `manhattan`: the distances are summed. This is the default.
  - `euclidean`: the square root of the sum of the squared distances. One large disagreement weighs more than several small ones of the same total.

  The directional metric the matching algorithm also supports is not offered. A value other than these two is ignored and the default applies. See [Matching](/publishers-guide/preparing/matching) for which metric suits which kind of VAA.

- `minimumAnswers`: The minimum number of voter answers needed before matching results are available. Default: `5`.
- `organizationMatching`: The method with which parties are matched, and with them factions and electoral alliances. The options are:
  - `none`: parties, factions and alliances are listed without a match score
  - `answersOnly`: they are matched on their own explicit answers only
  - `impute`: a party's or faction's missing answers are substituted with an answer imputed from its candidates' answers, and an alliance's from its member parties' answers. This is the default.
- `questionWeights`: Whether voters can say how important each opinion question is to them, and with which options. While weights are on, each question page shows an Importance control above the answer options, the intro steps mention it and a candidate's or party's page shows the voter's importance on a question they did not leave at normal. The opinions on that page and in the comparison of bookmarks can then also be ordered by importance. A weight multiplies the question's effect on both the overall and the category match scores. Weights never count as answers, so they do not help reach `minimumAnswers`. Deleting an answer clears its weight, and starting over clears all weights. The options are:
  - `none`: no weights. This is the default.
  - `half-normal-double`: the weights 0.5×, 1× and 2×.
  - `normal-double`: the weights 1× and 2×.
  - a list of your own options, each `{ "weight": <number>, "label": <optional text in each language> }`, such as `[{ "weight": 1 }, { "weight": 3, "label": { "en": "Very important" } }]`. The list needs at least two options, every weight must be a positive number and different from the others, and exactly one option must have the weight 1, which is the one selected by default.

  An option without a label is labelled with its weight written in the language's number format followed by ×, e.g. `0,5×` in Finnish. Each option also has a tooltip, read out by screen readers, naming its weight. A value that breaks any of these rules is ignored and weights stay off. On the Settings page you choose between no weights and the ready-made sets; a list of your own is written to the stored settings by a developer.

### `questions`

Settings related to the question view.

- `allowPinning`: Whether the voter can pin questions. The pinned questions come first in the opinions on the page of a candidate, party or alliance, in the answers opened from the results and in the comparison of bookmarks. They are the same everywhere, and they are kept as long as the voter's answers. Default: `true`.
- `autoAdvance`: Whether answering a single-choice or yes/no question moves on to the next question by itself. When it is not set, it is on while `matching.questionWeights` is `none` and off while weights are on, so that the voter can set the importance after answering; the voter then moves on with the Next button. Choosing an answer with the arrow keys never moves on: pressing Enter or Space, or clicking or tapping an answer, does. Default: not set.
- `categoryIntros`: Settings related to the optional category intro pages.
  - `allowSkip`: Whether to allow the user to skip the whole category. Default: `true`.
  - `show`: Whether to show category intro pages before the first question of each category. Default: `true`.
- `interactiveInfo`: Settings related to the interactive info view for each question, which shows the question's info text, info sections, pros and cons and term definitions in a dialog.
  - `enabled`: Whether the interactive info view is enabled. A question that has none of that content shows no button for it. Applies in both the Voter App and the Contestant App. Default: `false`.
- `questionsIntro`: Settings related to the optional questions intro page, shown before going to questions.
  - `allowCategorySelection`: Whether to allow the user to select which categories to answer if there are more than one. NB. If the app has multiple elections with different questions applicable to each, category selection may result in cases where the user does not select enough questions to get any results for one or more elections, regardless of the minimum number of answers required. In such cases, consider setting this to `false`. Default: `true`.
  - `show`: Whether to show the questions intro page. Default: `true`.
- `resultsPreview`: Settings for the results preview, a short list of the voter's best matches so far shown above each question while the voter answers.
  - `enabled`: Whether the preview is shown. Default: `false`.
  - `entityType`: Whether the preview lists candidates or parties, `candidate` or `organization`. Default: `candidate`.
  - `numResults`: How many top matches are listed, a whole number from 1 to 10. Default: `3`.
  - `minimumAnswers`: How many questions the voter must answer before the matches are shown. It is never lower than `matching.minimumAnswers`. Default: `matching.minimumAnswers`.
  - `electionId`: The id of the election whose matches are shown when the voter has several elections. When it is not set, names an unknown election or one the voter has not selected, or that election has no matches of the `entityType`, the preview takes the election whose results are shown, or else the first of the voter's elections that has such matches. A [test condition](#testconditions) may set it. Default: not set.
  - `contents`: What is shown for each match besides its rank, picture and name. `['score']` adds the match percentage, and `[]` shows the rank, picture and name without percentages. Default: `['score']`.
  - `initiallyOpen`: Whether the preview opens by itself. With `true`, it opens on the question after the voter reaches `minimumAnswers`. With `false`, it never opens by itself, and the voter opens it when they want to. Default: `true`.

  The `entityType` must be one of `results.sections`, or the preview is not shown. A `numResults` above 10 is treated as 10, and a `minimumAnswers` below `matching.minimumAnswers` is raised to it. A value of the wrong kind, such as an unknown `entityType` or a `numResults` below 1, turns the preview off. If the voter opens the preview before reaching `minimumAnswers`, it says how many more answers are needed. The voter's own choice to open or close it lasts until they start over.

  Showing match percentages after only a few answers can anchor the voter to an early favourite or steer their answers toward that candidate or party. This is why the preview is off by default. Setting `contents` to `[]` hides the percentages, and a higher `minimumAnswers` reduces the noise of the early matches.

- `showArgumentsInBasicInfo`: Whether a question's pros and cons are also shown inside the basic "Read more" info on the voter's question page, after the info text. A question with pros and cons but no info text then gets the "Read more" button too. The extended info dialog shows the pros and cons either way. Only applies to the Voter App. Default: `false`.
- `showCategoryTags`: Whether to show the category tag along the question text. Default: `true`.
- `showQuestionNumber`: Whether the question heading shows the question's overall number, such as "Question 3/20", after the category tag, in place of the question's number within its category. While `showCategoryTags` is off, the heading shows the overall number whatever this setting is. Applies in both the Voter App and the Contestant App. Default: `false`.
- `showResultsLink`: Whether to show the link to results in the header when answering questions if enough answers are provided. Default: `true`.

### `results`

Settings related to the results view.

- `cardContents`: Settings related to the contents of the entity cards in the results list and entity details. NB. The order of the items currently has no effect.
  - `candidate`: The additional contents of candidate cards. Default: `submatches`. Possible values:
    - `submatches`: Show the matching scores for each question category.
    - Question answer: Show the entity's answer to a specific question. Only applies to the results list. Defined by three properties:
      - `question`: The question's id.
      - `hideLabel`: Whether to hide the question label in the card.
      - `format`: How to format the answer. Possible values:
        - `default`: use the same format as in entity details.
        - `tag`: format the answers as a pill or tag.
  - `organization`: The additional contents of party cards. Default: `children`. Possible values:
    - `children`: List the party's candidates within its card. Only applies to the results list.
    - `submatches`
    - Question answer
  - `alliance`: The additional contents of alliance cards, with the same values as for parties; `children` lists the alliance's member parties. Default: `children`.
- `sections`: Which entity types to show in the results view: any of `candidate`, `organization` and `alliance`. There must be at least one. Default: candidates and parties.
- `showFeedbackPopup`: The delay in seconds after which a feedback popup will be shown on the next page load, when the user has reached the results section. The popup will not be shown if the user has already given some feedback. Set it to `0` to disable the popup; if it is left out, the default applies. Default: `180`.
- `showSurveyPopup`: The delay in seconds after which a survey popup will be shown on the next page load, when the user has reached the results section. The popup will only be shown if `survey.showIn` includes `resultsPopup` and if the user has not already opened the survey. Set it to `0` to disable the popup; if it is left out, the default applies. Default: `500`.

### `elections`

Settings related to election and constituency selection. Apart from `fewNominationsWarning`, these have no effect if there is just one election.

- `disallowSelection`: If `true`, all elections are selected by default. Default: `false`.
- `fewNominationsWarning`: A warning shown where an election has few candidates or parties, so that the voter knows the results cover only a few of them. It is off until a threshold is set.
  - `thresholds`: The threshold per entity type, `candidate` and `organization`, each a whole number of at least 1. A threshold means "fewer than": with `{ "candidate": 6 }`, the warning shows when 1 to 5 candidates are nominated. A type without a threshold never warns, and an election with no nominations of a type gets no few-candidates warning for it. Default: `{}`, no thresholds.
  - `showIn`: Where the warning is shown, any of:
    - `results`: a warning line above the election's results.
    - `picker`: beside the election on the election picker and beside the constituency on the constituency picker. On the election picker it shows only where the voter's constituency is already known, that is, when the constituency is chosen first or the election has a single constituency.

    Default: `["results", "picker"]`. An empty list shows the warning nowhere.

  On the pickers, the count is the published nominations in the constituency. In the results, it is the candidates or parties the list actually shows, after `entities.hideIfMissingAnswers` has hidden those with missing answers, so the two counts can differ for the same election. A value that breaks any of these rules is ignored and no warning is shown.

- `showElectionTags`: Whether to show the election tags along the question text. Default: `true`.
- `startFromConstituencyGroup`: If set to the id of a `ConstituencyGroup` and there are multiple elections, the constituency selection page with this group as the only option will be shown first and the possible election selection only afterwards. Only those elections that are applicable to the selected constituency or its ancestors are shown. Election selection will be bypassed the same way as normally. Not set by default.

### `access`

Settings related to access to the applications.

- `contestantApp`: If `true`, the Contestant App (the app candidates and parties use, named after `servedEntityTypes`; see below) can be accessed. While it is `false`, a signed-in administrator or editor of the project still sees it, with a **Preview mode** button over it. Default: `true`.
- `underMaintenance`: If `true`, an under maintenance page is shown in place of every page of the Voter App and the Contestant App. The Admin App stays open, so that maintenance can be ended there, and so does the page that the links in the apps' emails open, through which administrators sign in. A signed-in administrator or editor of the project still sees both apps, with a **Preview mode** button over them that says nobody else does. Default: `false`.
- `contestantEditing`: What candidates and parties may still edit in the Contestant App. Administrators and project editors can always edit everything. Default: `open`.
  - `open`: Candidates and parties edit their answers, profile and nominations.
  - `nominationsLocked`: They can no longer add, change or remove their own nominations, and still edit their answers and profile.
  - `locked`: They can no longer edit anything, and no way to register is offered.
- `contestantSecondFactor`: Whether candidates and parties are asked for a code from an authenticator app when they sign in to the Contestant App. Until they give the code, they can neither read nor edit their answers and profile there. Whoever runs the service can require more than the project does, and then the stricter rule holds. Default: `off`.
  - `off`: The code is not asked for.
  - `optional`: The code is asked of those whose account already has an authenticator app, for example because another project requires one. The Contestant App does not offer others a way to set one up.
  - `required`: The code is asked of everyone. Those without an authenticator app set one up the next time they sign in.

A project that whoever runs the service has suspended is closed to voters, and locked for candidates and parties, whatever its settings say. The Admin App's home and **Settings** then show a notice with an address to contact.

There is no setting that closes the Voter App or the Admin App. The Voter App is closed to the public while the project is not open for voters, which is set on the project itself rather than in the settings, and who may use the Admin App is decided by the users' rights. The former settings `access.voterApp` and `access.adminApp` are not read: the app rejects a stored `access` that still names either as a whole, and reads its other values, `contestantApp` included, at their defaults until the old key is removed.

### `notifications`

Settings related to important notifications shown to users. Neither notification is set by default.

- `contestantApp`: The notification shown to users of the Contestant App. Defined by the properties:
  - `show`: If `true`, the notification will be shown the next time the user loads the app.
  - `title`: The title of the notification, in each language.
  - `content`: The content of the notification, in each language.
  - `icon`: The name of the icon to display in the notification. Default: `important`.
- `voterApp`: The notification shown to users of the Voter App, with the same properties.

### `contestantApp`

Settings related to the Contestant App.

- `questions`: Settings related to the question view in the Contestant App.
  - `hideVideo`: Whether to hide possible video content for questions in the Contestant App. Default: `false`.
  - `hideHero`: Whether to hide possible hero content for questions in the Contestant App. Default: `false`.
- `nominations`: Settings related to the nominations a contestant defines in the Contestant App.
  - `hideElectionSymbol`: Whether to hide the election symbol field when a contestant defines a nomination in the Contestant App. An administrator can still set the symbol, for example when confirming the nomination. A symbol already stored is kept and still shown to the contestant. The setting only hides the field: the database does not refuse a symbol a contestant writes to their own nomination another way, and such a change removes the nomination's confirmation like any other change. Default: `false`.
- `servedEntityTypes`: Whom the app serves, and the ways of registering allowed for each. It has a key for each type the app serves, `candidate`, `organization` (parties) or both, and there must be at least one. Under each key, `registrationModes` is a list of any of the modes below. Default: `{ "candidate": { "registrationModes": [] } }`, candidates only with no way of registering allowed.
  - `identity_provider`: The person identifies with a bank identity and an account is created for them. With it allowed for candidates, a candidate is created; with it allowed for parties, a party is created, whose name the person then enters. Where both are allowed, the registration page asks which to register. The person then gives the email address they will sign in with and confirms it by a link sent to it.
  - `email`: Registration with the email address an invitation was sent for: the person asks for a sign-in link to it.
  - `code`: Registration with a registration code the person has been given.

The app names itself after the types `servedEntityTypes` has keys for: "Candidate app" when it serves candidates, "Party app" when it serves parties and "Candidate and party app" when it serves both. To give it a name of your own, override the three texts `dynamic.contestantAppName.candidate`, `dynamic.contestantAppName.organization` and `dynamic.contestantAppName.candidateAndOrganization` with [App customization](/developers-guide/configuration/app-customization); the app shows the one that matches the setting. A text stored under the former single name `dynamic.contestantAppName` is ignored.

What the login page offers follows the `registrationModes` of the served types:

- With nothing declared, the app is the "Candidate app" with sign-in only: the login page offers to sign in and no way to register.
- An invitation for a candidate or a party created by an administrator works only under a mode allowed here for its entity type: an invitation sent to an email address needs `email`, and one with a registration code needs `code`. With nothing declared, such invitations cannot be used until a mode is allowed. Invitations of project editors and administrators do not depend on this setting.
- While editing is locked (`access.contestantEditing` is `locked`), no way to register is offered, whatever is set here.
- `identity_provider` also needs the identity provider's environment variables to be set on the server, both for the app and for the `identity-callback` function; see [Bank authentication (OIDC)](/developers-guide/contestant-app/bank-authentication) for their names. The setting alone decides what the login page shows: without that configuration the page still offers registration with the identity provider, and it fails when the visitor starts identification.
- "Register" leads to a registration page that lists the allowed modes, and only those, to choose from.
- The sign-in page also offers to email a sign-in link when `email` or `identity_provider` is allowed for a served type, for a person who has no password yet.
- `servedEntityTypes` is stored as a whole, as each list is: name every type the app serves, and every mode you want to allow for it. For example, to serve candidates and parties, let candidates register by email or with a code and let parties only sign in, store:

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

### `analytics`

Settings related to collecting data about how voters use the app. See [What data should be collected from voters’ use of the VAA?](/publishers-guide/preparing/what-data-should-be-collected).

- `trackEvents`: Whether usage events other than the anonymous page-view count are collected. Whether voters are asked for their consent first depends on `consentMode`. The analytics provider is chosen by the server configuration, not by this setting, and without a provider nothing is collected. Default: `false`.
- `enabled`: Whether anything about the project's use is collected. `false` sends nothing of the project, the page-view count included. Default: `true`.
- `consentMode`: Whether voters are asked before their usage events are collected. Default: the deployment's choice.
  - `gated`: voters are asked for their consent first, and their events are collected only if they grant it.
  - `free`: events are collected without asking.
- `visitIdMode`: Whether the usage events of one visit are tied together. Default: the deployment's choice.
  - `memory`: events sent before the page is reloaded or closed share one random id, which is held in the browser's memory only.
  - `none`: no event carries such an id.

The developers' details are in [Per-project settings](/developers-guide/configuration/analytics#per-project-settings).

### `mail`

Settings related to the mail sent for the project.

- `senderName`: The name recipients see as the sender of the project's mail. It is 1 to 64 characters, not blank, with no control character and none of `<`, `>`, `"` and `\`. The sending address stays the deployment's. Not defined by default, so the deployment's sender is used as it is.

### `admin`

The project's contact address, shown to voters, candidates and parties as the address to write to with feedback and for support.

- `email`: The project's explicit contact address. It is shown in the feedback form, and in the support form when a request cannot be sent, and any visitor can read it, so store only an address you are ready to publish. Without it, the deployment's address in the static settings (`admin.email`) is shown. Not defined by default.

Support requests that voters, candidates and administrators send with the apps' support form are stored for the project and listed on the Admin App's Support page. Who is mailed about a new one:

- **The `email` above**, when it is set, receives a notice of every new support request.
- **Project administrators who opt in.** Someone who was made an administrator of this project itself can switch on "Email me about new requests" on the Support page, and from then on receives the notices of new support requests, until they switch it off or stop being its administrator. Editors do not see the switch, and neither does someone who administers only the whole account or deployment: to receive notices they must also be made an administrator of this project. Opting in never publishes the administrator's address: it is never shown to visitors or sent to a browser, and the contact shown is still the `email` above or the deployment's address.
- **Nobody else.** A project with neither an `email` nor an opted-in administrator receives no notice, and its support requests wait on the Support page, marked as having no recipient. Notices are sent for at most ten support requests per project per hour, however many recipients there are; the requests beyond them wait on the Support page, and the next notice says how many are waiting.

Each recipient gets a notice of their own, in the project's default language, with a link to the request. A reply to the notice goes to the sender only when the sender was signed in and gave their own account address; otherwise the notice shows the address the sender typed, marked as not verified, and a reply must be written to it by hand. See [User support](/publishers-guide/after-publishing-the-vaa/user-support) for what a support request stores.

### `privacy`

The publisher's own facts for the privacy pages of the Voter App and the Contestant App. The pages generate three sections from them and from the other settings: who is responsible for the data, who processes it for the publisher, and the reader's rights. Every member is optional and public, like the rest of the settings.

- `controllerName`: The organisation responsible for the personal data. Without it the sentence naming the controller is left out, so set it before the project opens.
- `contactEmail`: The address for questions about personal data. Without it `admin.email` is shown.
- `dataProtectionOfficer`: The data protection officer, as a name, an address or both.
- `supervisoryAuthority` and `supervisoryAuthorityUrl`: The data protection authority a person can complain to and its web address. Without a name the page says only that a complaint can be made to the reader's authority.
- `processors`: The companies that process the data for you, in your own words and in each language, shown below the generated list.
- `aiProcessing`: Turn this on before the Admin App's AI tools are used. The Contestant App's privacy page then tells candidates and parties that a language model processes the comments they write.
- `deleteContestantDataOn`: A day, written `YYYY-MM-DD`. From that day on, the daily clean-up deletes the sign-in accounts of the project's candidates and parties, their invitations, the messages sent to them and the feedback, and both privacy pages state the day. The candidates and parties themselves stay, with their published answers; delete the project to remove those as well. Not set by default, and nothing is deleted then.

The generated processor list names hosting always, the email service in the Contestant App, the analytics service when one is active, and the identification service when a registration mode is `identity_provider`. It names kinds of service, not companies: which companies they are, and where they process the data, depends on the deployment, so write them in `processors` and keep that text in step with the deployment. The legal bases and retention times stay in your own privacy text (`dynamic.privacy.content`).

### `testConditions`

Test conditions for a research study in which groups of visitors see the app with different settings. Not defined by default, and no condition applies then.

`testConditions` maps each condition's name to its variant: the settings that differ for that group, written like the settings on this page. A visitor who opens the app with a link such as `https://vaa.example.org/?testCondition=B&trackingId=<respondent id>` sees the app with condition `B`'s variant merged over the project's settings, in every part of the app, for as long as the browser tab is open, reloads included. A later link with another valid condition name replaces it. A name the project does not define is ignored: a tab without a condition stays without one, and a tab that already has one keeps it. Nobody is assigned to a group at random; the link decides. The optional `trackingId` is a respondent id of your research panel: it goes with the visitor's usage events and fills the `{trackingId}` placeholder of `survey.linkTemplate`. See [Research hooks](/developers-guide/configuration/analytics#research-hooks) in the Developers' Guide for what is sent and when.

For example, to show group `B` the results preview and group `C` only candidates in the results:

```json
{
  "testConditions": {
    "B": { "questions": { "resultsPreview": { "enabled": true } } },
    "C": { "results": { "sections": ["candidate"] } }
  }
}
```

- **Names.** A name has 1 to 64 letters, digits, underscores or hyphens, such as `B` or `short_intro`. A name that breaks this rule, or a `testConditions` that is not a map, makes the app ignore all the conditions; the project's other settings are still read.
- **Variants.** A variant may change any setting on this page except `testConditions` itself and the few named under _Analytics and access_ below. It is merged like the stored settings: it changes only the values it names, and a list, such as `results.sections`, replaces the list whole. So does `contestantApp.servedEntityTypes`: name every type the app serves, because a type the variant leaves out is not served. A variant with an invalid value is ignored on its own, and the other conditions still apply. A variant is checked like the stored settings, so one that sets `survey` must include `linkTemplate`, or the condition is ignored.
- **Where it applies.** The variant changes what the pages show. The election and constituency selection and the check whether the all-nominations page is open follow the project's own settings, so a variant that changes `elections` or `entities.showAllNominations` does not change them. The bookmarks page and the comparison also open by the project's own `bookmarks.enabled` and `bookmarks.comparison`: a variant can hide their buttons but cannot open the pages. To test these tools, turn them on in the project and off in the variant.
- **On a reload.** When a voter reloads a page whose address no longer carries `testCondition`, the page shows the project's own settings for a moment before the condition's settings apply. A link that carries the parameter shows the condition's settings from the start.
- **Analytics and access.** `analytics.enabled`, `analytics.consentMode` and `analytics.visitIdMode` are always the project's own, so every group is asked for consent in the same way, and a variant cannot reopen editing that the project has locked. A variant can change the other settings, including those that are not about what the group sees: `analytics.trackEvents: false` in a variant means no usage events are collected from that group at all, and `access.underMaintenance: true` closes the app for that group. Check each variant before you send its links.
- **Closed projects.** While the project is closed for voters, the app reads no conditions for them.
- **Privacy.** The privacy pages of the Voter App and the Contestant App say when the tab is in a test condition and when it holds a tracking id, and the consent prompt mentions the research identifier when the tab holds one. The tracking id stays in the address bar, so a respondent who forwards their link forwards their id with it; send each respondent their own link.

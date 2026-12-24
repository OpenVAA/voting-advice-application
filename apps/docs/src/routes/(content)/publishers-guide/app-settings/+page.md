# Application settings and features

> This section deals with configuring App Settings. For where they are stored and how to add new ones, see [App settings](/developers-guide/configuration/app-settings) in the Developers' Guide.

The application's functionality is affected by different types of settings:

- App Settings, which are stored per election project in the database and can be changed at any time; they are also called dynamic settings
- Environment variables, which can only be changed in the hosting platform or the deployment's configuration
- Static settings, which can only be changed in the source code

In addition to these, the application's text contents and appearance can be changed with [App customization](/developers-guide/configuration/app-customization). The project's admins and editors change any text of the apps, in each language of the project, on the Admin App's **Texts** page, where the texts can also be exported to a spreadsheet for a translator and imported back.

Below, the dynamic App Settings are explained in detail. For more information about the environment variables and static settings, see [Configuration](/developers-guide/configuration/intro) in the Developers' Guide.

## App Settings

Every project starts with the default values set in the [dynamicSettings.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.ts) file. A project's own values are stored in the `settings` column of its row in the `app_settings` database table and replace the defaults. The project's admins and editors change them on the Admin App's **Settings** page, which groups them by subject, shows each setting's default beside a changed one, and warns when settings contradict each other or the project's data. A deployment's operator changes the `access` values and the candidate registration modes with the command described on the [Contestant App launch](/developers-guide/deployment/contestant-app-launch#the-settings-command) page.

The Settings page stores only what you change. When you write the values yourself, the same holds: a stored setting replaces only the default it names. For example, to change `results.showFeedbackPopup`, store that one value: the other values of the `results` group keep their defaults. Two things follow from this. A setting that is a list, such as `results.sections`, is replaced as a whole, so store the complete list; so is `contestantApp.servedEntityTypes`, so name every type the app serves. And leaving a setting out never switches a feature off, because the default then applies: store the value that disables it. The one exception is a type left out of `contestantApp.servedEntityTypes`, which is then not served.

The settings and their types are documented in [dynamicSettings.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/dynamicSettings.type.ts). They control the following features.

### `survey`

Settings related to a user survey. If not defined, no survey will be shown. Not defined by default.

- `linkTemplate`: The link to the survey, required when `survey` is set: a `survey` without it is ignored. This is passed to the translation function, which will replace `{sessionId}` with the URL-encoded session id if available or an empty string otherwise.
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
- `showMissingElectionSymbol`: Whether to show a marker for a missing election symbol in entity details, e.g. 'Election Symbol: --', or hide missing items completely. Set separately for each entity type. The marker, if shown, is defined in the translations. Default: shown for candidates, hidden for parties.
- `showMissingAnswers`: Whether to show a marker for missing answers in entity details as, e.g. 'Age: --', or hide missing items completely. Set separately for each entity type. The marker, if shown, is defined in the translations. This only applies to non-opinion questions. Default: shown for candidates and parties.

### `header`

Settings related to the actions in the app header.

- `showFeedback`: Whether to show the feedback icon by default in the header. Default: `true`.
- `showHelp`: Whether to show the help icon by default in the header. Default: `true`.

### `headerStyle`

> These will be moved to App customization in the future.

Settings related to app header styling.

- `dark`: Background colors for the header in dark mode.
  - `bgColor`: Default background color of the header. Default: the theme's `base-300` colour.
  - `overImgBgColor`: Background color of the header's top bar on a page that sets a header image. The image is drawn below the top bar, in the header. Default: `transparent`.
- `light`: Background colors for the header in light mode, with the same two settings and defaults.
- `imgSize`: The size of the background image in the header. E.g. `cover`, `contain`, or specific sizes like `100% 50%`. Default: `cover`.
- `imgPosition`: The positioning of the background image in the header. E.g. `center`, `top`, `bottom`, `left`, `right`, or specific positions like `50% 25%`. Default: `center`.

### `entities`

Settings controlling which entities are shown in the app.

- `hideIfMissingAnswers`: Settings controlling whether entities with missing answers should be shown, set separately for candidates and for parties.
  - `candidate`: Whether to hide candidates who have not answered every statement posed to candidates. Default: `true`.
  - `organization`: Whether to hide parties that have not answered every statement posed to parties. Default: `false`.
- `showAllNominations`: Whether to show the `/nominations` route on which all nominations in the app are shown. Default: `true`.

### `matching`

Settings related to the matching algorithm.

- `minimumAnswers`: The minimum number of voter answers needed before matching results are available. Default: `5`.
- `organizationMatching`: The method with which parties are matched, and with them factions and electoral alliances. The options are:
  - `none`: parties, factions and alliances are listed without a match score
  - `answersOnly`: they are matched on their own explicit answers only
  - `impute`: a party's or faction's missing answers are substituted with an answer imputed from its candidates' answers, and an alliance's from its member parties' answers. This is the default.

### `questions`

Settings related to the question view.

- `categoryIntros`: Settings related to the optional category intro pages.
  - `allowSkip`: Whether to allow the user to skip the whole category. Default: `true`.
  - `show`: Whether to show category intro pages before the first question of each category. Default: `true`.
- `interactiveInfo`: Settings related to the interactive info view for each question.
  - `enabled`: Whether the interactive info view is enabled. Default: `false`.
- `questionsIntro`: Settings related to the optional questions intro page, shown before going to questions.
  - `allowCategorySelection`: Whether to allow the user to select which categories to answer if there are more than one. NB. If the app has multiple elections with different questions applicable to each, category selection may result in cases where the user does not select enough questions to get any results for one or more elections, regardless of the minimum number of answers required. In such cases, consider setting this to `false`. Default: `true`.
  - `show`: Whether to show the questions intro page. Default: `true`.
- `showCategoryTags`: Whether to show the category tag along the question text. Default: `true`.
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

Settings related to election and constituency selection in VAAs with multiple elections. These have no effect if there is just one election.

- `disallowSelection`: If `true`, all elections are selected by default. Default: `false`.
- `showElectionTags`: Whether to show the election tags along the question text. Default: `true`.
- `startFromConstituencyGroup`: If set to the id of a `ConstituencyGroup` and there are multiple elections, the constituency selection page with this group as the only option will be shown first and the possible election selection only afterwards. Only those elections that are applicable to the selected constituency or its ancestors are shown. Election selection will be bypassed the same way as normally. Not set by default.

### `access`

Settings related to access to the applications.

- `contestantApp`: If `true`, the Contestant App (the app candidates and parties use, named after `servedEntityTypes`; see below) can be accessed. Default: `true`.
- `underMaintenance`: If `true`, an under maintenance page is shown in place of every page of the Voter App and the Contestant App. The Admin App stays open, so that maintenance can be ended there. Default: `false`.
- `contestantEditing`: What candidates and parties may still edit in the Contestant App. Administrators and project editors can always edit everything. Default: `open`.
  - `open`: Candidates and parties edit their answers, profile and nominations.
  - `nominationsLocked`: They can no longer add, change or remove their own nominations, and still edit their answers and profile.
  - `locked`: They can no longer edit anything, and no way to register is offered.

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

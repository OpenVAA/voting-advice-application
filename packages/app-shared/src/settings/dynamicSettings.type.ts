import { ENTITY_TYPE } from '@openvaa/data';
import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { LocalizedString } from '../data/localized.type';
import type { ConsentMode, VisitIdMode } from './analyticsSettings';
import type { AnswerExpiryStart, AnswerSavingPromptMode } from './answerSavingSettings';
import type {
  ContestantEditing,
  ContestantSecondFactor,
  RegistrationMode,
  ServedEntityType
} from './contestantAppSettings';
import type { FewNominationsWarningSettings } from './fewNominationsWarning';
import type { HeaderBackground } from './headerSettings';
import type { QuestionWeightsSetting } from './questionWeights';
import type { ResultsPreviewSettings } from './resultsPreview';
import type { TestConditions } from './testConditions';
import type { VideoStartMode } from './videoSettings';

/**
 * These settings can be set either by editing the `dynamicSettings.ts` file or overwritten with settings loaded by the `DataProvider`.
 */
export type DynamicSettings = {
  /**
   * Settings related to a user survey. If not defined, no survey will be shown.
   */
  survey?: {
    /**
     * The link to the survey. This is passed to the translation function, which replaces two placeholders: `{sessionId}` with the in-memory visit id when this visitor's usage events carry it, and with nothing otherwise, and `{trackingId}` with the research tracking id the tab holds from a `?trackingId=` link, and with nothing when it holds none. `{sessionId}` keeps its published name: it is the one place the visit id is spelled `sessionId`.
     */
    linkTemplate: string;
    /**
     * Where the survey prompt should be shown. The `resultsPopup` option means that the survey will be shown in a popup after a timeout starting when the user reaches the results page. Use `results.showSurveyPopup` to set the delay.
     */
    showIn: Array<SurveyPlacement>;
  };
  /**
   * Settings related to the entity details view, i.e. the pages for individual candidates and parties.
   */
  entityDetails: {
    /**
     * Which content tabs to show.
     */
    contents: {
      /**
       * The content tabs to show for candidates.
       */
      [ENTITY_TYPE.Candidate]: Array<EntityDetailsContent>;
      /**
       * The content tabs to show for parties.
       */
      [ENTITY_TYPE.Organization]: Array<EntityDetailsContent | ParentEntityDetailsContent>;
      /**
       * The content tabs to show for alliances. Alliances have no own answers, so 'opinions' is typically omitted by default; the broader union allows future opt-in without a type-rename.
       */
      [ENTITY_TYPE.Alliance]?: Array<EntityDetailsContent | ParentEntityDetailsContent>;
    };
    /**
     * Whether to show a marker for missing election symbol in entity details, e.g. 'Election Symbol: --', or hide missing items completely. The marker, if shown, is defined in the translations.
     */
    showMissingElectionSymbol: Partial<Record<EntityType, boolean>>;
    /**
     * Whether to show a marker for missing answers in entity details as, e.g. 'Age: --', or hide missing items completely. The marker, if shown, is defined in the translations. This only applies to non-opinion questions.
     */
    showMissingAnswers: Partial<Record<EntityType, boolean>>;
  };
  /**
   * Settings related to the actions in the app header.
   */
  header: {
    /**
     * Whether to show the feedback icon by default in the header.
     */
    showFeedback: boolean;
    /**
     * Whether to show the help icon by default in the header.
     */
    showHelp: boolean;
    /**
     * Whether to show the share icon in the Voter App's header.
     */
    showShare: boolean;
    /**
     * The base shade of the theme painted behind the header, the same in both colour schemes through the theme's variables. Only base shades are offered, because the theme guarantees the header's text and icons against them.
     */
    background: HeaderBackground;
  };
  /**
   * Settings of the footer of the front page and the sign-in pages.
   */
  footer: {
    /**
     * Whether the footer says that the app is made with OpenVAA. A project whose plan leaves out `hide_credit` always shows it.
     */
    showCredit: boolean;
  };
  /**
   * Settings of the Voter App front page.
   */
  frontPage: {
    /**
     * Whether the front page shows the steps list of `/intro`.
     */
    showSteps: boolean;
    /**
     * Whether Start goes where Intro's Continue would, past `/intro`. `/intro` stays reachable by its URL.
     */
    skipIntro: boolean;
  };
  /**
   * Settings of the Voter App About page.
   */
  about: {
    /**
     * Whether the About page shows the party-matching section when party matching is on.
     */
    showOrganizationMatching: boolean;
    /**
     * Whether the About page links to the source code when `appVersion.source` is set.
     */
    showSource: boolean;
  };
  /**
   * Settings of the Voter App election information page.
   */
  info: {
    /**
     * Whether the election information page shows each election's date.
     */
    showElectionDate: boolean;
  };
  /**
   * Settings of the Voter App intro page.
   */
  intro: {
    /**
     * Whether the intro page shows its list of steps; the front page's own steps are `frontPage.showSteps`.
     */
    showSteps: boolean;
  };
  /**
   * Settings for the videos shown with questions and categories.
   */
  video: {
    /**
     * Whether a video's waiting loop plays before the voter presses play. When false, every video behaves as if it had no waiting loop.
     */
    waitingLoop: boolean;
    /**
     * How a video without a waiting loop starts: muted autoplay or the poster with a play button.
     */
    startMode: VideoStartMode;
  };
  /**
   * Settings controlling which entities are shown in the app.
   */
  entities: {
    /**
     * Settings controlling whether entites with missing answers should be shown. Each served entity type has a key of its own, and each key decides for its own type alone.
     */
    hideIfMissingAnswers: {
      /**
       * Whether to hide candidates with missing answers in the app.
       */
      [ENTITY_TYPE.Candidate]: boolean;
      /**
       * Whether to hide organizations that lack an answer to an opinion question addressed to organizations.
       */
      [ENTITY_TYPE.Organization]: boolean;
    };
    /**
     * Whether to show the `/nominations` route on which all nominations in the app are shown.
     */
    showAllNominations?: boolean;
  };
  /**
   * Settings related to the matching algorithm.
   */
  matching: {
    /**
     * The minimum number of voter answers needed before matching results are available.
     */
    minimumAnswers: number;
    /**
     * The method with which organizations are matched, and through them factions and alliances, whose answers are derived the same way.
     */
    organizationMatching: OrganizationMatchingMethod;
    /**
     * The options the voter has to say how much each opinion question matters to them, shown above the answer options on each question page. Their overall and category match scores weight each question accordingly. `'none'` shows no control; a preset name offers that preset's options (see `QUESTION_WEIGHT_PRESETS`); a list offers its own options, of which exactly one has weight 1, the default. Read the options with `getQuestionWeightOptions`.
     */
    questionWeights: QuestionWeightsSetting;
    /**
     * The distance metric the Voter App matches with, see {@link DISTANCE_METRIC_NAMES}. Euclidean weighs one large disagreement more than several small ones of the same total. The directional metric is not offered.
     */
    distanceMetric: DistanceMetricName;
  };
  /**
   * Settings for where the voter's answers are kept and how the voter chooses it. An answer is kept either on the device, where it outlives the visit, or for the visit only, until the tab is closed.
   */
  answerSaving: {
    /**
     * How the voter is asked whether to save their answers on the device. A voter whose choice is stored is not asked, and the menu lets every voter change the choice.
     * @defaultValue 'beforeQuestions'
     */
    prompt: AnswerSavingPromptMode;
    /**
     * Whether the answers of a voter who has not chosen are saved on the device.
     * @defaultValue false
     */
    saveByDefault: boolean;
    /**
     * What `expireAfterDays` is counted from: the last of the project's election dates, or the voter's last change. With `lastElection`, answers are removed 30 days after the last change when no election has a date or when the day of removal has passed.
     * @defaultValue 'lastElection'
     */
    expireFrom: AnswerExpiryStart;
    /**
     * The number of days, counted from `expireFrom`, after which answers saved on the device are removed. `0` keeps them until the voter clears them.
     * @defaultValue 7
     */
    expireAfterDays: number;
  };
  /**
   * Where the voter can change their answers, and the weights they give to questions, after the question pages. Read them with `resolveVoterTools`, because some depend on others.
   */
  answerEditing: {
    /**
     * Whether the voter can change their answers on the results page.
     * @defaultValue true
     */
    inResults: boolean;
    /**
     * Whether the voter's best matches show above the questions while the voter changes answers on the results page. They are left out where the questions stand beside the results, on a wide screen. It has no effect while `inResults` is off.
     * @defaultValue true
     */
    showResultsPreview: boolean;
    /**
     * Whether the voter can change their answers among the opinions of a candidate, party or alliance.
     * @defaultValue true
     */
    inEntityDetails: boolean;
    /**
     * Whether the voter can change their answers in the comparison. It has no effect while `bookmarks.comparison` is off.
     * @defaultValue true
     */
    inComparison: boolean;
  };
  /**
   * Settings for the candidates, parties and alliances the voter bookmarks. Read them with `resolveVoterTools`.
   */
  bookmarks: {
    /**
     * Whether the voter can bookmark entities and see them as a list.
     * @defaultValue true
     */
    enabled: boolean;
    /**
     * Whether the voter can compare the bookmarked entities. It has no effect while `enabled` is off.
     * @defaultValue true
     */
    comparison: boolean;
  };
  /**
   * Settings related to the question view.
   */
  questions: {
    /**
     * Whether the voter can pin a question to the top of the lists of questions shown after the question pages.
     * @defaultValue true
     */
    allowPinning: boolean;
    /**
     * Settings related to the optional category intro pages.
     */
    categoryIntros?: {
      /**
       * Whether to allow the user to skip the whole category.
       */
      allowSkip?: boolean;
      /**
       * Whether to show category intro pages before the first question of each category.
       */
      show: boolean;
    };
    /**
     * Settings related to the interactive info view.
     */
    interactiveInfo?: {
      /**
       * Default `false`.
       */
      enabled?: boolean;
    };
    /**
     * Settings related to the optional questions intro page, shown before going to questions.
     */
    questionsIntro: {
      /**
       * Whether to allow the user to select which categories to answer if there are more than one.
       * NB. If the app has multiple elections with different question applicable to each, category selection may result in cases where the user does not select enough questions to get any results for one or more elections, regardless of the minimum number of answers required. In such cases, consider setting this to `false`.
       */
      allowCategorySelection?: boolean;
      /**
       * Whether to show the questions intro page.
       */
      show: boolean;
    };
    /**
     * Whether to show the category tag along the question text.
     */
    showCategoryTags: boolean;
    /**
     * Whether to the link to results in the header when answering questions if enough answers are provided.
     */
    showResultsLink?: boolean;
    /**
     * Whether answering a single-choice or boolean question moves to the next question. When unset, it is on when `matching.questionWeights` offers no options and off when it does. Read it with `resolveAutoAdvance`.
     */
    autoAdvance?: boolean;
    /**
     * A short list of the voter's best-matching entities shown on the question pages while they answer, off by default. It lists entities once the voter has given as many answers as the larger of `minimumAnswers` and `matching.minimumAnswers`. Read it with `resolveResultsPreview`. Match percentages shown after only a few answers can anchor or steer the voter, which is why the preview is off by default and `contents: []` lists the entities without their scores.
     */
    resultsPreview: ResultsPreviewSettings;
    /**
     * Whether the question heading shows the overall "Question n/N". With category tags on, the overall number follows the tag in place of the tag's in-category number; with tags off, the overall number shows anyway. Applies in both apps, which share the question heading.
     */
    showQuestionNumber: boolean;
    /**
     * Whether the pros and cons of a question also show inside the basic "Read more" info on the voter's question page. The extended-info dialog shows them either way.
     */
    showArgumentsInBasicInfo: boolean;
  };
  /**
   * Settings related to the results view.
   */
  results: {
    /**
     * Settings related to the contents of the entity cards in the results list and entity details.
     */
    cardContents: {
      /**
       * The additional contents of [ENTITY_TYPE.Candidate] cards. NB. the order of the items has currently no effect.
       */
      [ENTITY_TYPE.Candidate]: Array<
        /**
         * Show the matching scores for each question category.
         */
        | 'submatches'
        /**
         * Show the entity's answer to a specific question. Only applies to the results list.
         */
        | QuestionInCardContent
      >;
      /**
       * The additional contents of party cards. NB. the order of the items has currently no effect.
       */
      [ENTITY_TYPE.Organization]: Array<
        /**
         * Show the matching scores for each question category.
         */
        | 'submatches'
        /**
         * List the parent entity's children (CandidateNominations) within its card.
         * Only applies to the results list. Named 'children' rather than 'candidates' so that parent-entity children are named uniformly across entity types.
         */
        | 'children'
        /**
         * Show the entity's answer to a specific question. Only applies to the results list.
         */
        | QuestionInCardContent
      >;
      /**
       * The additional contents of alliance cards. NB. the order of the items has currently no effect.
       */
      [ENTITY_TYPE.Alliance]?: Array<
        /**
         * Show the matching scores for each question category.
         */
        | 'submatches'
        /**
         * List the parent entity's children (OrganizationNominations) within its card.
         * An alliance's children are its member organization-nominations.
         */
        | 'children'
        /**
         * Show the entity's answer to a specific question. Only applies to the results list.
         */
        | QuestionInCardContent
      >;
    };
    /**
     * Which entity types to show in the results view. There must be at least one.
     */
    sections: Array<ResultsSection>;
    /**
     * The delay in seconds after which a feedback popup will be shown on the next page load, when the user has reached the results section. The popup will not be shown, if the user has already given some feedback. A value of `0` disables the popup; a stored value that leaves this member out keeps the shipped default.
     */
    showFeedbackPopup?: number;
    /**
     * The delay in seconds after which a survey popup will be shown on the next page load, when the user has reached the results section. The popup will only be shown if the `survey` settings are defined and if the user has not already opened the survey. A value of `0` disables the popup; a stored value that leaves this member out keeps the shipped default.
     */
    showSurveyPopup?: number;
  };
  /**
   * Settings related to election and constituency selection. Apart from `fewNominationsWarning`, these have no effect if there is just one election.
   */
  elections: {
    /**
     * If `true` all elections are selected by default.
     */
    disallowSelection?: boolean;
    /**
     * Whether to show the election tags along the question text.
     */
    showElectionTags: boolean;
    /**
     * If `true` and there are multiple elections, the constituency selection page with this `ConstituencyGroup` as the only option will be shown first and the possible election selection only afterwards. Only those elections that are applicable to the selected constituency or its ancestors are shown. Election selection will be bypassed the same way as normally.
     */
    startFromConstituencyGroup?: Id;
    /**
     * Where, and below which number of nominated entities, a warning shows that an election has few candidates or parties. On the pickers the count is the published nominations; in the results it is the listed entities, after `entities.hideIfMissingAnswers`. Off until a threshold is set. Read it with `fewNominationTypes`.
     */
    fewNominationsWarning: FewNominationsWarningSettings;
  };
  /**
   * Settings related to access to the applications.
   */
  access: {
    /**
     * If `true`, the Contestant App can be accessed. While it is `false`, entity invitations are not honoured and the identity provider registers no one.
     */
    contestantApp: boolean;
    /**
     * If `true`, an under maintenance error page will be shown when attempting to access any part of the app.
     */
    underMaintenance?: boolean;
    /**
     * How far an entity's own users may edit the entity: `open`, everything; `nominationsLocked`, everything but its nominations; `locked`, nothing of it (its answers, profile, images and nominations), and no contestant may register. Project editors and admins are bound by none of these. The database enforces the value from this same stored key, so the app only reads it to say so.
     * @default 'open'
     */
    contestantEditing?: ContestantEditing;
    /**
     * Whether an entity's own users give a second factor, a code from an authenticator app, when they sign in: `off`, a password is enough; `optional`, an account that already has a factor is asked for it, which the Admin App does not offer while the Contestant App has no screen for setting one up by choice; `required`, every account is asked, and sets one up first. Project editors and admins are bound by the deployment's rule for administrators instead. The database enforces it, and holds the project to the deployment's own value when that is stricter.
     * @default 'off'
     */
    contestantSecondFactor?: ContestantSecondFactor;
  };
  /**
   * Settings related to important notifications shown to users.
   */
  notifications: {
    /**
     * The notification shown to users of the Contestant App.
     */
    contestantApp?: NotificationData | null;
    /**
     * The notification shown to users of the Voter App.
     */
    voterApp?: NotificationData | null;
  };
  /**
   * Settings related to the Contestant App.
   */
  contestantApp: {
    /**
     * Settings related to the question view in the Contestant App.
     */
    questions: {
      /**
       * Whether to hide possible video content for questions in the Contestant App.
       */
      hideVideo: boolean;
      /**
       * Whether to hide possible hero content for questions in the Contestant App.
       */
      hideHero: boolean;
    };
    /**
     * Settings related to the nominations a contestant defines in the Contestant App.
     */
    nominations: {
      /**
       * Whether to hide the election symbol field when a contestant defines a nomination in the Contestant App. A symbol already stored is kept by the contestant's save and still shown on the nominations page.
       *
       * The setting only hides the field. The database does not refuse a symbol a contestant writes to their own nomination another way, and such a change removes the nomination's confirmation like any other change.
       */
      hideElectionSymbol: boolean;
    };
    /**
     * The entity types the Contestant App serves, each with the registration modes allowed for it. A type is served when it has a key here: `candidate`, `organization` or both, and never none. The app's name follows the served types. Read the served types with `getServedEntityTypes` and the modes with `getEffectiveRegistrationModes` and `isRegistrationModeAllowed`.
     *
     * A type's `registrationModes` lists any of `identity_provider`, `email` and `code`. A mode named twice counts once, and the list is read in the order `identity_provider`, `email`, `code` whatever order it is stored in. An empty list allows no registration for that type, and with every list empty the app offers sign-in only. An empty list also leaves every open invitation of that entity type unusable until `email` or `code` is allowed (an invitation bound to an address needs `email`, one bound to a code needs `code`), so a new project must set at least one of them for invitations to work. Allowing `identity_provider` also needs the identity provider's environment variables.
     *
     * A stored value replaces the shipped default whole: a type the stored value has no key for is not served.
     */
    servedEntityTypes: Partial<Record<ServedEntityType, { registrationModes: Array<RegistrationMode> }>>;
  };
  /**
   * Settings related to usage analytics.
   */
  analytics: {
    /**
     * Whether usage events other than the identifier-free page-view count are collected. The analytics provider is deployment configuration of the server and is not a setting.
     */
    trackEvents: boolean;
    /**
     * Whether the project collects analytics at all. When `false`, nothing of the project is sent to the analytics provider, the page-view count included. A project stores it in its settings; the shipped value is `true`.
     */
    enabled: boolean;
    /**
     * The project's consent mode, one of `CONSENT_MODES`. A project stores it in its settings; absent, the deployment's environment value applies.
     */
    consentMode?: ConsentMode;
    /**
     * The project's visit-id mode, one of `VISIT_ID_MODES`. A project stores it in its settings; absent, the deployment's environment value applies.
     */
    visitIdMode?: VisitIdMode;
  };
  /**
   * Named setting variants a research deployment selects with `?testCondition=<name>`; a variant is merged over the page settings, lists replace whole. Absent means none.
   */
  testConditions?: TestConditions;
  /**
   * Settings related to the mail the project sends.
   */
  mail: {
    /**
     * The display name the project's mail is sent under, checked by `isMailSenderName`. A project stores it in its settings, `account_access_mail_settings` answers it to the mail functions, and they set it on the From header of every account mail, bulk mail and support notice of the project, with the deployment's one address; absent, the mail is sent from `SMTP_FROM` as written.
     */
    senderName?: string;
  };
  /**
   * The project's public contact. When the project stores an explicit contact, the data provider sets this member per request and its `email` replaces the static `admin.email`; with no explicit contact the member is absent and the static address applies. A project admin who opted in to support-ticket notifications is never placed here.
   */
  admin?: { email: string };
  /**
   * The publisher's own facts that the privacy pages of the Voter App and the Contestant App show beside what the application generates from its other settings. Every member is optional, and absent unless stored. It is as public as the rest of the project's settings.
   */
  privacy?: {
    /** The organisation responsible for the personal data, the controller. */
    controllerName?: string;
    /** The address for questions about personal data. Without it the project's contact address is shown. */
    contactEmail?: string;
    /** The data protection officer, as a name, an address or both. */
    dataProtectionOfficer?: string;
    /** The name of the data protection authority a complaint goes to. */
    supervisoryAuthority?: string;
    /** That authority's web address. */
    supervisoryAuthorityUrl?: string;
    /** The companies that process the data for the publisher, in the publisher's own words, shown below the generated list. */
    processors?: LocalizedString;
    /** Whether a language model processes candidates' and parties' texts, as the Admin App's AI tools do. The Contestant App's privacy page says so when it is `true`. */
    aiProcessing?: boolean;
    /** The day, as `YYYY-MM-DD`, from which the daily clean-up removes the project's invitations, feedback, mailings, contestants' access and the sign-in accounts left with none. Entities and their answers stay. The privacy pages state it. */
    deleteContestantDataOn?: string;
  };
  /**
   * The project's settings of a downstream deployment, an object of arbitrary JSON values the downstream alone defines; absent unless stored. Upstream never reads or writes it and passes it through unchanged. It is as public as the rest of the project's settings, which voters read, so it never holds a secret.
   *
   * A downstream writes it by updating `app_settings.settings` through the signed-in caller's own client under RLS, which allows the update to a holder of `project.edit_app_settings` (project editors hold it too): read the row's `settings` and `updated_at`, replace only the `ext` member of the value read, and update with a filter on the `updated_at` read, so a concurrent write of another member is never overwritten; zero updated rows means the row changed meanwhile, so read it again and retry.
   */
  ext?: Record<string, JsonValue>;
};

/**
 * A JSON value, as a JSONB column holds it.
 */
export type JsonValue = string | number | boolean | null | Array<JsonValue> | { [key: string]: JsonValue };

/**
 * The values of `matching.organizationMatching`:
 * - `none`: organizations, factions and alliances are not matched.
 * - `answersOnly`: organizations, factions and alliances are matched on their own answers only.
 * - `impute`: an organization's or faction's missing answers are imputed from its candidates' answers, and an alliance's from its member organizations'.
 */
export const ORGANIZATION_MATCHING_METHODS = ['none', 'answersOnly', 'impute'] as const;

/**
 * The method with which organizations, factions and alliances are matched. See {@link ORGANIZATION_MATCHING_METHODS}.
 */
export type OrganizationMatchingMethod = (typeof ORGANIZATION_MATCHING_METHODS)[number];

/**
 * The values of `matching.distanceMetric`:
 * - `manhattan`: the sum of the per-question distances
 * - `euclidean`: the square root of the sum of the squared per-question distances
 */
export const DISTANCE_METRIC_NAMES = ['manhattan', 'euclidean'] as const;

/**
 * The distance metric with which the Voter App matches. See {@link DISTANCE_METRIC_NAMES}.
 */
export type DistanceMetricName = (typeof DISTANCE_METRIC_NAMES)[number];

/**
 * The entity types the results view can show a section for.
 */
export const RESULTS_SECTIONS = [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Alliance] as const;

/**
 * An entity type the results view can show a section for.
 */
export type ResultsSection = (typeof RESULTS_SECTIONS)[number];

/**
 * The places a survey prompt can be shown. `resultsPopup` shows it in a popup after `results.showSurveyPopup` seconds on the results page.
 */
export const SURVEY_PLACEMENTS = ['frontpage', 'entityDetails', 'navigation', 'resultsPopup'] as const;

/**
 * A place a survey prompt can be shown.
 */
export type SurveyPlacement = (typeof SURVEY_PLACEMENTS)[number];

/**
 * Used to show the entity's answer to a specific question. Only applies to the results list.
 */
export type QuestionInCardContent = {
  /**
   * The question's id.
   */
  question: string;
  /**
   * Whether to hide the question label in the card.
   */
  hideLabel?: boolean;
  /**
   * How to format the answer.
   */
  format?: QuestionInCardContentFormat;
};

export type QuestionInCardContentFormat =
  /**
   * Use the same format as in EntityDetails.
   */
  | 'default'
  /**
   * Format the answers as a pill or tag.
   */
  | 'tag';

/**
 * The possible content tabs to show for all entities.
 */
export type EntityDetailsContent =
  /**
   * Basic information.
   */
  | 'info'
  /**
   * Answers to opinion questions.
   */
  | 'opinions';

/**
 * The possible content tabs to show for parent entities (Organization, Alliance).
 * The "children" of an Organization are its CandidateNominations; the "children" of an Alliance are its OrganizationNominations. Single shared opt-in keeps the type surface symmetric across parent entity types.
 */
export type ParentEntityDetailsContent =
  /**
   * The parent entity's children (CandidateNominations for Organization, OrganizationNominations for Alliance).
   */
  'children';

/**
 * The data for a notification to be shown to users.
 */
export type NotificationData = {
  /**
   * If `true`, the notification will be shown the next time the user loads the app.
   */
  show?: boolean;
  /**
   * The title of the notification.
   */
  title: LocalizedString;
  /**
   * The content of the notification.
   */
  content: LocalizedString;
  /**
   * The `Icon.name` to display in the notification. @default important NB. The proper type is not accessible to `app-shared`.
   */
  icon?: string;
};

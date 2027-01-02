import { REGISTRATION_MODE } from './contestantAppSettings';
import { FEATURE_KEYWORDS } from './features';

/**
 * What a plan can limit and restrict. A plan and a project's copy of it are data of the database, edited without a release; these lists name the keys this version of the app knows how to count, enforce and describe. The database takes any well-formed key, and one that is not here has no effect.
 */

/**
 * The numbers a plan can limit:
 * - `contestants`: the candidates and organizations that the Contestant App serves, counted together.
 * - `voter_sessions`: the visits to a project's questions and results.
 * - `voter_session_grace`: the percentage of visits let in past `voter_sessions`.
 * - `contestant_days`: the days contestants may edit, from the first one who can sign in.
 * - `voter_days`: the days the Voter App is open, from its first opening.
 * - `protected_days`: the last days before the election, when no limit closes the Voter App.
 * - `daily_mails`: the mails a project may send to many people within 24 hours.
 */
export const PLAN_LIMITS = [
  'contestants',
  'voter_sessions',
  'voter_session_grace',
  'contestant_days',
  'voter_days',
  'protected_days',
  'daily_mails'
] as const;

/** One of {@link PLAN_LIMITS}. */
export type PlanLimit = (typeof PLAN_LIMITS)[number];

/**
 * The features a plan can leave out, every one of {@link FEATURE_KEYWORDS} among them:
 * - `branding`: the project's own colours, font, favicon and publisher's logo.
 * - `hide_credit`: hiding the line in the footer that says the app is made with OpenVAA.
 * - `identity_provider`: registering and signing in with an identity provider.
 * - `llm`: the features that use a language model.
 * - `connected_programs`: programs outside the app, connected by the project's administrators.
 * - `previews`: test candidates and parties, and links that open the closed apps to people without an account.
 */
export const PLAN_FEATURES = ['branding', 'hide_credit', 'identity_provider', 'previews', ...FEATURE_KEYWORDS] as const;

/** One of {@link PLAN_FEATURES}. */
export type PlanFeature = (typeof PLAN_FEATURES)[number];

/** A stored value that belongs to a feature. */
export type PlanFeatureValue = {
  /** The column of `app_settings` that holds the value. */
  column: 'settings' | 'customization';
  /** Where in the column the value is stored. `*` stands for every member of an object. */
  path: ReadonlyArray<string>;
  /** The one item of the list at `path` that belongs to the feature. Unset when the whole value does. */
  item?: string;
};

/**
 * The stored values that have no effect without each feature. The apps leave them out as they read a project, and the Admin App says so where they are set; the database applies its own rules besides. A feature that stores nothing has an empty list and is checked where it is used.
 */
export const PLAN_FEATURE_VALUES: Readonly<Record<PlanFeature, ReadonlyArray<PlanFeatureValue>>> = {
  branding: ['theme', 'font', 'favicon', 'publisherLogo'].map((member) => ({
    column: 'customization',
    path: [member]
  })),
  hide_credit: [{ column: 'settings', path: ['footer', 'showCredit'] }],
  identity_provider: [
    {
      column: 'settings',
      path: ['contestantApp', 'servedEntityTypes', '*', 'registrationModes'],
      item: REGISTRATION_MODE.IdentityProvider
    }
  ],
  previews: [],
  llm: [],
  connected_programs: []
};

/**
 * Whether a project may use a feature.
 * @param allowed - The features of its plan with its extras, or null for a project that may use every one.
 * @param feature - The feature.
 */
export function isFeatureAllowed(allowed: ReadonlyArray<string> | null, feature: PlanFeature): boolean {
  return allowed === null || allowed.includes(feature);
}

/**
 * The features a project may not use, in the order of {@link PLAN_FEATURES}.
 * @param allowed - The features of its plan with its extras, or null for a project that may use every one.
 */
export function withheldFeatures(allowed: ReadonlyArray<string> | null): Array<PlanFeature> {
  return PLAN_FEATURES.filter((feature) => !isFeatureAllowed(allowed, feature));
}

/**
 * Built-in template registry. The CLI's `loadBuiltIns` dynamically imports this module (via `../templates/index.js`) and reads both `BUILT_IN_TEMPLATES` and `BUILT_IN_OVERRIDES`.
 *
 * The map-based design means a new built-in template ships in two edits:
 *   1. Add the template declaration under `packages/dev-seed/src/templates/`.
 *   2. Register the name in both maps below (and matching overrides if any).
 *
 * The CLI resolves a `--template <name>` arg by looking up `BUILT_IN_TEMPLATES` first; a miss falls through to filesystem-path resolution.
 * `BUILT_IN_OVERRIDES` is consulted only after a successful built-in match so the pipeline receives the per-template override map at `runPipeline(tpl, ov)`.
 */

import { defaultOverrides, defaultTemplate } from './default';
import { baseTemplate } from './e2e/base';
import { perm1e1cg1coTemplate } from './e2e/perm/perm-1e1cg1co';
import { perm2eAsymmetricTemplate } from './e2e/perm/perm-2e-asymmetric';
import { perm2eSharedTemplate } from './e2e/perm/perm-2e-shared';
import { permAccessDisableTemplate } from './e2e/perm/perm-access-disable';
import { permAnalyticsTrackingTemplate } from './e2e/perm/perm-analytics-tracking';
import { permAnswersLockedTemplate } from './e2e/perm/perm-answers-locked';
import { permBrandingTemplate } from './e2e/perm/perm-branding';
import { permBrandingEditorTemplate } from './e2e/perm/perm-branding-editor';
import { permBrandingMailTemplate } from './e2e/perm/perm-branding-mail';
import { permCandidateEditingTemplate } from './e2e/perm/perm-candidate-editing';
import { permClosedProjectTemplate } from './e2e/perm/perm-closed-project';
import { permContentPagesTemplate } from './e2e/perm/perm-content-pages';
import { permContestantNominationsTemplate } from './e2e/perm/perm-contestant-nominations';
import { permDisableAllowOpenTemplate } from './e2e/perm/perm-disable-allow-open';
import { permDisableElection1coTemplate } from './e2e/perm/perm-disable-election-1co';
import { permDisableElection2coTemplate } from './e2e/perm/perm-disable-election-2co';
import { permDisjoint1coTemplate } from './e2e/perm/perm-disjoint-1co';
import { permFrontPageTemplate } from './e2e/perm/perm-front-page';
import { permHeaderShowHelpTemplate } from './e2e/perm/perm-header-show-help';
import { permHideAllNominationsTemplate } from './e2e/perm/perm-hide-all-nominations';
import { permHideCategoryTagsTemplate } from './e2e/perm/perm-hide-category-tags';
import { permHideElectionTagsTemplate } from './e2e/perm/perm-hide-election-tags';
import { permHideHeroTemplate } from './e2e/perm/perm-hide-hero';
import { permHideIfMissingAnswersTemplate } from './e2e/perm/perm-hide-if-missing-answers';
import { permIdentityProviderTemplate } from './e2e/perm/perm-identity-provider';
import { permInteractiveInfoTemplate } from './e2e/perm/perm-interactive-info';
import { permLocaleSubsetTemplate } from './e2e/perm/perm-locale-subset';
import { permLocalizationPositiveTemplate } from './e2e/perm/perm-localisation-positive';
import { permMissingNominationsTemplate } from './e2e/perm/perm-missing-nominations';
import { permNotLocated2e2cgTemplate } from './e2e/perm/perm-not-located-2e2cg';
import { permOptionalFeaturesTemplate } from './e2e/perm/perm-optional-features';
import { permOrgMatchingTemplate } from './e2e/perm/perm-org-matching';
import { permOrganizationEditingTemplate } from './e2e/perm/perm-organization-editing';
import { permPerAppNotificationsTemplate } from './e2e/perm/perm-per-app-notifications';
import { permQuestionDraftsTemplate } from './e2e/perm/perm-question-drafts';
import { permQuestionVideoTemplate } from './e2e/perm/perm-question-video';
import { permQuestionWeightsTemplate } from './e2e/perm/perm-question-weights';
import { permStartfromcgTemplate } from './e2e/perm/perm-startfromcg';
import { permUnnominatedEntitiesTemplate } from './e2e/perm/perm-unnominated-entities';
import { showFeedbackSurveyTemplate } from './e2e/perm/show-feedback-survey';
import { loadServedTemplate, loadTemplate } from './load';
import { smokeTemplate } from './smoke';
import type { Template } from '../template/types';
import type { Overrides } from '../types';

/**
 * The built-in templates a non-local seed may write only to the staging project, confirmed by `--confirm-ref`: their thousands of synthetic, voter-visible candidates belong in no other hosted project.
 */
export const STAGING_ONLY_TEMPLATES = ['load', 'load-served'] as const;

/**
 * Built-in template name → Template. The canonical e2e base dataset is registered under the `e2e/base` invocation name. The perm-* minimal-data templates cover the election + constituency permutations test family. The `perm-*` invocation KEYS stay FLAT even though the perm template files live
 * under `e2e/perm/*`.
 */
export const BUILT_IN_TEMPLATES: Record<string, Template> = {
  default: defaultTemplate,
  'e2e/base': baseTemplate,
  'perm-1e1cg1co': perm1e1cg1coTemplate,
  'perm-2e-shared': perm2eSharedTemplate,
  'perm-2e-asymmetric': perm2eAsymmetricTemplate,
  'perm-startfromcg': permStartfromcgTemplate,
  'perm-disjoint-1co': permDisjoint1coTemplate,
  'perm-disable-election-1co': permDisableElection1coTemplate,
  'perm-disable-election-2co': permDisableElection2coTemplate,
  'perm-not-located-2e2cg': permNotLocated2e2cgTemplate,
  // The identity-provider specs' dataset, with its own externalIdPrefix 'e2e-bankauth-idp-'. Its setup adds the identity provider's mode for candidates through `appSettingsOverride`.
  'perm-identity-provider': permIdentityProviderTemplate,
  // Per-app notifications perm. Distinct externalIdPrefix 'e2e-perm-notif-' for parallel safety across the wider suite.
  'perm-per-app-notifications': permPerAppNotificationsTemplate,
  // missing-nominations perm template. Distinct externalIdPrefix 'e2e-perm-missnoms-' (parallel-safe across the perm chains).
  'perm-missing-nominations': permMissingNominationsTemplate,
  // localisation-positive perm template. Distinct externalIdPrefix 'e2e-perm-l10n-pos-'. Uses the 3-locale staticSettings base (en/fi/sv) directly — no runtime override. Spec exercises the langSelector visible-and-switching surface + Finnish-translation authoring on q1/q3.
  'perm-localisation-positive': permLocalizationPositiveTemplate,

  // 9 settings-permutation templates. Each carries its own distinct externalIdPrefix. Some of their setups sign a candidate in and save a Playwright storage-state file for the spec.
  'perm-answers-locked': permAnswersLockedTemplate,
  'perm-hide-hero': permHideHeroTemplate,
  // renamed from the former perm-header-show-feedback key. Keeps header.showFeedback and extends with the survey/feedback-popup result-view surfaces.
  'show-feedback-survey': showFeedbackSurveyTemplate,
  'perm-header-show-help': permHeaderShowHelpTemplate,
  'perm-hide-all-nominations': permHideAllNominationsTemplate,
  'perm-hide-if-missing-answers': permHideIfMissingAnswersTemplate,
  'perm-hide-election-tags': permHideElectionTagsTemplate,
  'perm-hide-category-tags': permHideCategoryTagsTemplate,
  'perm-disable-allow-open': permDisableAllowOpenTemplate,

  // 3 hand-authored perm templates whose layouts buildMinimal cannot express (multi-category video / multi-type opinion / org-own-answers). Each carries its own distinct externalIdPrefix ('e2e-perm-qvid-', 'e2e-perm-iinfo-', 'e2e-perm-orgmatch-') for parallel safety. Keys stay FLAT even though files live under e2e/perm/.
  'perm-question-video': permQuestionVideoTemplate,
  'perm-interactive-info': permInteractiveInfoTemplate,
  'perm-org-matching': permOrgMatchingTemplate,

  // Organization-editing perm. Two organizations, one confirmed and one not, and an unconfirmed candidate, each with a nomination; every opinion question is addressed to organizations. Distinct externalIdPrefix 'e2e-perm-organization-editing-'.
  'perm-organization-editing': permOrganizationEditingTemplate,

  // Unnominated-entities perm. A candidate and an organization with no nomination row and a candidate with one, all confirmed; no question states an entity type. Distinct externalIdPrefix 'e2e-perm-unnominated-entities-'.
  'perm-unnominated-entities': permUnnominatedEntitiesTemplate,

  // Contestant-nominations perm. Three elections of three nomination shapes, parties and alliances with and without a nomination, and a candidate and a party with no nomination row; opinion questions scoped to single elections. Distinct externalIdPrefix 'e2e-perm-contestant-nominations-'.
  'perm-contestant-nominations': permContestantNominationsTemplate,

  // Candidate-editing perm. One candidate with one independent nomination and no answers; two info and two opinion categories, a long-text and a multiple-choice info question, an open-answer opinion question. Distinct externalIdPrefix 'e2e-perm-candidate-editing-'.
  'perm-candidate-editing': permCandidateEditingTemplate,

  // Question-drafts perm. One candidate answering six questions, all seeded published; its setup turns a question, an info question and a category into drafts. Distinct externalIdPrefix 'e2e-perm-qdrafts-'.
  'perm-question-drafts': permQuestionDraftsTemplate,

  // Access-gating perm. Serves both access modes, access.contestantApp and access.underMaintenance, through a per-mode singleton re-seed in its spec, so no dataset of a single mode is registered. Distinct externalIdPrefix 'e2e-perm-access-disable-'.
  'perm-access-disable': permAccessDisableTemplate,

  // Analytics overlay perm. Seeds app_settings analytics.trackEvents:true so the voter-prefs-tracking spec sees usage events beyond the page-view count.
  // Distinct externalIdPrefix 'e2e-perm-analytics-'. Consent NOT seeded — toggled at runtime by the spec.
  'perm-analytics-tracking': permAnalyticsTrackingTemplate,

  // Closed-project perm: leaves its project with open_for_voters = false. Distinct externalIdPrefix 'e2e-perm-closed-project-'.
  'perm-closed-project': permClosedProjectTemplate,

  // Branded perm: a non-default theme, an uploaded font, logo, favicon and poster with dark variants, written to the project's customization. Distinct externalIdPrefix 'e2e-perm-branding-'.
  'perm-branding': permBrandingTemplate,

  // The dataset the branding editor's spec brands through the Admin App; it declares no customization, so its setup empties the column. Distinct externalIdPrefix 'e2e-perm-brand-editor-'.
  'perm-branding-editor': permBrandingEditorTemplate,

  // Branded with a raster light logo, the perm-branding theme and an app name per locale, for the account mails' branding. Distinct externalIdPrefix 'e2e-perm-brand-mail-'.
  'perm-branding-mail': permBrandingMailTemplate,

  // The front pages and sharing: steps and skip on, the share action, posters, a share image, partner logos and text overrides. Distinct externalIdPrefix 'e2e-perm-front-page-'.
  'perm-front-page': permFrontPageTemplate,

  // The content pages: two stored poster pairs a spec points page heroes at, and no page hero of its own. Distinct externalIdPrefix 'e2e-perm-content-'.
  'perm-content-pages': permContentPagesTemplate,

  // Question weights: two Likert-5 questions in one category and two candidates who give both the neutral answer, with weights off. Distinct externalIdPrefix 'e2e-perm-weights-'.
  'perm-question-weights': permQuestionWeightsTemplate,

  // The voter app's small optional features: two constituencies, a Likert-5 and a ranking question, and candidate answers on which the metrics give different scores. Distinct externalIdPrefix 'e2e-perm-optional-features-'.
  'perm-optional-features': permOptionalFeaturesTemplate,

  // Locale-subset perm: questions written in chosen locales only, read while the spec changes the E2E project's offered locales. Distinct externalIdPrefix 'e2e-perm-locale-subset-'.
  'perm-locale-subset': permLocaleSubsetTemplate,

  // Hosted-project smoke dataset: 1001 candidates and 1001 nominations in one project, no auth user. Prefix 'smoke_'.
  smoke: smokeTemplate,

  // Load-test election: 5000 candidates and nominations in one election, 20 opinion questions, no portraits. Prefix 'load_'.
  load: loadTemplate,

  // The load-test election without a settings row, for the project a deployment serves. Prefix 'load_'.
  'load-served': loadServedTemplate
};

/**
 * Built-in template name → Overrides. Paired 1:1 with `BUILT_IN_TEMPLATES` entries. When the CLI resolves a built-in name it ALSO looks up this map and passes the overrides to `runPipeline`.
 *
 * Templates with no overrides register an empty object (`{}`) or are omitted (`loadBuiltIns` falls back to `{}` when the key is missing).
 *
 * The `e2e/base` template ships with NO overrides — every row is expressed as a `fixed[]` entry. The generators handle the fixed[] passthrough; no content-shaping override is needed.
 */
export const BUILT_IN_OVERRIDES: Record<string, Overrides> = {
  default: defaultOverrides
};

// Re-exports for explicit consumer imports.
export { defaultOverrides, defaultTemplate } from './default';
export { BASE_APP_SETTINGS, baseTemplate } from './e2e/base';
export { perm1e1cg1coTemplate } from './e2e/perm/perm-1e1cg1co';
export { perm2eAsymmetricTemplate } from './e2e/perm/perm-2e-asymmetric';
export { perm2eSharedTemplate } from './e2e/perm/perm-2e-shared';
export { permAccessDisableTemplate } from './e2e/perm/perm-access-disable';
export { permAnalyticsTrackingTemplate } from './e2e/perm/perm-analytics-tracking';
export { permAnswersLockedTemplate } from './e2e/perm/perm-answers-locked';
export {
  PERM_BRANDING_ADMIN_POSTER_ALT,
  PERM_BRANDING_CONTESTANT_POSTER_ALT,
  PERM_BRANDING_FONT_FAMILY,
  PERM_BRANDING_POSTER_ALT,
  PERM_BRANDING_THEME,
  permBrandingTemplate
} from './e2e/perm/perm-branding';
export { permBrandingEditorTemplate } from './e2e/perm/perm-branding-editor';
export {
  PERM_BRANDING_MAIL_APP_NAMES,
  PERM_BRANDING_MAIL_CUSTOMIZATION,
  permBrandingMailTemplate
} from './e2e/perm/perm-branding-mail';
export { permCandidateEditingTemplate } from './e2e/perm/perm-candidate-editing';
export { permClosedProjectTemplate } from './e2e/perm/perm-closed-project';
export { permContentPagesTemplate } from './e2e/perm/perm-content-pages';
export { permContestantNominationsTemplate } from './e2e/perm/perm-contestant-nominations';
export { permDisableAllowOpenTemplate } from './e2e/perm/perm-disable-allow-open';
export { permDisableElection1coTemplate } from './e2e/perm/perm-disable-election-1co';
export { permDisableElection2coTemplate } from './e2e/perm/perm-disable-election-2co';
export { permDisjoint1coTemplate } from './e2e/perm/perm-disjoint-1co';
export {
  PERM_FRONT_PAGE_CUSTOMIZATION,
  PERM_FRONT_PAGE_OVERRIDES,
  PERM_FRONT_PAGE_PARTNERS,
  PERM_FRONT_PAGE_SHARE_ALT,
  permFrontPageTemplate
} from './e2e/perm/perm-front-page';
export { permHeaderShowHelpTemplate } from './e2e/perm/perm-header-show-help';
export { permHideAllNominationsTemplate } from './e2e/perm/perm-hide-all-nominations';
export { permHideCategoryTagsTemplate } from './e2e/perm/perm-hide-category-tags';
export { permHideElectionTagsTemplate } from './e2e/perm/perm-hide-election-tags';
export { permHideHeroTemplate } from './e2e/perm/perm-hide-hero';
export { permHideIfMissingAnswersTemplate } from './e2e/perm/perm-hide-if-missing-answers';
export { permIdentityProviderTemplate } from './e2e/perm/perm-identity-provider';
export { permInteractiveInfoTemplate } from './e2e/perm/perm-interactive-info';
export { permLocaleSubsetTemplate } from './e2e/perm/perm-locale-subset';
export { permLocalizationPositiveTemplate } from './e2e/perm/perm-localisation-positive';
export { permMissingNominationsTemplate } from './e2e/perm/perm-missing-nominations';
export { permNotLocated2e2cgTemplate } from './e2e/perm/perm-not-located-2e2cg';
export { PERM_OPTIONAL_FEATURES_PREFIX, permOptionalFeaturesTemplate } from './e2e/perm/perm-optional-features';
export { permOrgMatchingTemplate } from './e2e/perm/perm-org-matching';
export { permOrganizationEditingTemplate } from './e2e/perm/perm-organization-editing';
export { permPerAppNotificationsTemplate } from './e2e/perm/perm-per-app-notifications';
export { permQuestionDraftsTemplate } from './e2e/perm/perm-question-drafts';
export { permQuestionVideoTemplate } from './e2e/perm/perm-question-video';
export { PERM_QUESTION_WEIGHTS_PREFIX, permQuestionWeightsTemplate } from './e2e/perm/perm-question-weights';
export { permStartfromcgTemplate } from './e2e/perm/perm-startfromcg';
export { permUnnominatedEntitiesTemplate } from './e2e/perm/perm-unnominated-entities';
export { showFeedbackSurveyTemplate } from './e2e/perm/show-feedback-survey';
export { LOAD_CANDIDATE_COUNT, LOAD_OPINION_QUESTION_COUNT, loadServedTemplate, loadTemplate } from './load';
export { smokeTemplate } from './smoke';

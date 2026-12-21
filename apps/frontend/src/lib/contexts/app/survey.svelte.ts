import type { ReactiveHandle } from '../utils/reactiveHandle.type';

/** The `{sessionId}` placeholder of `survey.linkTemplate`, tolerating whitespace inside the braces. */
const VISIT_ID_PLACEHOLDER = /\{\s*sessionId\s*\}/g;

/** The `{trackingId}` placeholder of `survey.linkTemplate`, tolerating whitespace inside the braces. */
const TRACKING_ID_PLACEHOLDER = /\{\s*trackingId\s*\}/g;

/**
 * Whether a survey link template holds the `{sessionId}` placeholder, so that the link built from it carries the visit id when one may be filled.
 * @param template - The `survey.linkTemplate` setting, if any.
 */
export function linkTemplateCarriesVisitId(template?: string): boolean {
  return !!template && template.search(VISIT_ID_PLACEHOLDER) !== -1;
}

/**
 * A link to the user survey, including the visit id when it may be filled and the research tracking id when one is held, or `undefined` if the survey is not configured.
 *
 * The visit id replaces the `{sessionId}` placeholder of `survey.linkTemplate`. That placeholder is a published setting, so it keeps its name: it is the one place the visit id is spelled `sessionId`. The tracking id the tab holds replaces the `{trackingId}` placeholder whenever one is held; each placeholder is emptied when its value is missing.
 *
 * Pure-rune producer: reads its `appSettings` / `visitId` / `trackingId` inputs via `.current` getters — no store bridge over the inputs nor the output. The store-shaped exported surface (`$surveyLink` consumers) is owned by the `appContext` seam, which wraps this handle back to a readable store.
 */
class Survey {
  readonly #appSettings: ReactiveHandle<AppSettings>;
  readonly #visitId: ReactiveHandle<string | undefined>;
  readonly #trackingId: ReactiveHandle<string | undefined>;

  #linkValue = $derived.by(() => {
    const linkTemplate = this.#appSettings.current.survey?.linkTemplate;
    return linkTemplate
      ? linkTemplate
          .replace(VISIT_ID_PLACEHOLDER, this.#visitId.current ?? '')
          .replace(TRACKING_ID_PLACEHOLDER, this.#trackingId.current ?? '')
      : undefined;
  });

  constructor({ appSettings, visitId, trackingId }: SurveyLinkInputs) {
    this.#appSettings = appSettings;
    this.#visitId = visitId;
    this.#trackingId = trackingId;
  }

  // Prototype getter is SAFE here: surveyLink is consumed via DIRECT property access at appContext (`surveyLink: survey`), never spread.
  get current(): string | undefined {
    return this.#linkValue;
  }
}

/** The inputs of the survey link producer. */
export type SurveyLinkInputs = {
  appSettings: ReactiveHandle<AppSettings>;
  /** The visit id, when it may be filled. */
  visitId: ReactiveHandle<string | undefined>;
  /** The research tracking id the tab holds, if any. */
  trackingId: ReactiveHandle<string | undefined>;
};

export function surveyLink(inputs: SurveyLinkInputs): ReactiveHandle<string | undefined> {
  return new Survey(inputs);
}

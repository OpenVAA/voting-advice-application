import { dynamicSettings, readTestConditionParam, staticSettings } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { untrack } from 'svelte';
import { INACTIVE_PROJECTION } from '#lib/analytics/modes.ts';
import { createFeedbackWriter } from '#lib/api/feedbackWriter.ts';
import { createSupportWriter } from '#lib/api/supportWriter.ts';
import { FeedbackPopup } from '#lib/dynamic-components/feedback/popup/index.ts';
import { SurveyPopup } from '#lib/dynamic-components/survey/popup/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { previewOfPage } from '#lib/preview/preview.ts';
import { storedVoterData } from '#lib/privacy/index.ts';
import { isAdminRoute } from '#lib/routes/index.ts';
import { mergeInitialAppSettings } from '#lib/utils/settings.ts';
import { browser } from '$app/env';
import { page } from '$app/state';
import { createGetRoute } from './getRoute.svelte';
import { popupState } from './popup';
import { researchSession } from './researchSession.svelte';
import { surveyLink } from './survey.svelte';
import { trackingService } from './tracking';
import { consentPreferenceKey } from './tracking/sendPolicy';
import { getComponentContext } from '../component';
import { getDataContext } from '../data';
import { defineContext } from '../utils/defineContext';
import { inheritContextMembers } from '../utils/inheritContextMembers';
import { requirePageProjectId } from '../utils/pageProject';
import { writableHandle } from '../utils/writableHandle.svelte';
import type { DynamicSettings } from '@openvaa/app-shared';
import type { AnalyticsProjection, AnalyticsUsage } from '#lib/analytics/modes.ts';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { FeedbackData } from '#lib/api/base/feedbackWriter.type.ts';
import type { FileTicketInput, FileTicketOutcome } from '#lib/api/base/supportWriter.type.ts';
import type { SupportOpenInput } from '#lib/support/supportOpenInput.ts';
import type { AppContext, AppType } from './appContext.type';
import type { AppCustomization } from './appCustomization.type';
import type { RouteBuilder } from './getRoute.svelte';
import type { PopupState } from './popup';
import type { ConsentChoice, UserPreferences } from './userPreferences.type';

const context = defineContext<AppContext>('App');

/**
 * The app context (orchestrator) as a Svelte 5 CLASS (`AppContextProvider`).
 * Constructed via `new AppContextProvider()` inside `initAppContext()`, at component-init time — the constructor runs `$effect`, which requires it.
 *
 * ── Spread safety: explicit forwarding, never an instance spread ─────────────
 * This context NEVER spreads an upstream context into itself. Every forwarded member is an EXPLICIT OWN-ENUMERABLE instance property installed in the constructor — explicit getter forwarding, never instance spread — by three mechanisms: an explicit `Object.assign` value copy for the stable componentCtx members and for the forwarded tracking members; `inheritContextMembers`, the shared descriptor-preserving forwarder also used by the three downstream orchestrators, for the WHOLE dataCtx surface; and `Object.defineProperty(…)` / handle-object fields for this context's own reactive members.
 *
 * ── The DECISIVE downstream-spread constraint ────────────────────────────────
 * `contestantContext.svelte.ts`, `adminContext.svelte.ts` and `voterContext.svelte.ts` ALL do `{ ...appContext }`. `{ ...instance }` copies only OWN-ENUMERABLE properties; Svelte 5 compiles bare `$state`/`$derived` class fields AND prototype `get` accessors to PRIVATE backing + PROTOTYPE accessors, which object spread silently drops (proven headlessly by `appContext.spread.svelte.test.ts`). Therefore EVERY member this context exposes is installed as an OWN-ENUMERABLE instance property — never a bare `$state`/`$derived` field, never a prototype getter. This is the load-bearing discipline of this file: a prototype getter here would silently drop the member from the three downstream spreads.
 *
 * ── SSR-correct appSettings / appCustomization merge ─────────────────────────
 * The DB-override merge is a SYNCHRONOUS FIELD INITIALIZER (`#appSettingsValue = $state(mergeInitialAppSettings(...))`) — it runs on the server AND the client, so the server-rendered HTML already carries the DB override (no post-hydration default→override flash). It is NEVER an `$effect` for the INITIAL value (`$effect` does not run on the server).
 * The prev-ref-guarded RE-MERGE `$effect`s live in the CONSTRUCTOR — legal because the class is constructed during component init, an effect context (the same argument as `filterContext`).
 *
 * Detachable methods (`applyResearchParams`, `sendFeedback`, `fileSupportTicket`, `setDataConsent`, `setFeedbackStatus`, `setSurveyStatus`, `startFeedbackPopupCountdown`, `startSurveyPopupCountdown`) are ARROW-FUNCTION FIELDS so they survive detach after the downstream spread + consumer destructure.
 */
/**
 * Exported as a test seam: the own-enumerability spread regression guard (`appContext.spread.svelte.test.ts`) constructs `new AppContextProvider()` headlessly to assert every member survives the downstream `{ ...appContext }` spreads as an own-enumerable property. Production code MUST keep using the `initAppContext()` / `getAppContext()` factory wrappers — never construct the class directly outside the factory.
 */
export class AppContextProvider implements AppContext {
  ////////////////////////////////////////////////////////////////////
  // Private helper contexts (the upstream contexts being forwarded)
  ////////////////////////////////////////////////////////////////////

  #componentCtx = getComponentContext();
  #dataCtx = getDataContext();

  // `getRoute` is a rune-native `{ readonly current: RouteBuilder }` handle.
  // It must be created here (not at module load) because `createGetRoute` uses `$derived.by`, which requires component-init context.
  // The class is constructed during initAppContext at component init, so the call site satisfies that requirement. See `getRoute.svelte.ts` header.
  #getRoute = createGetRoute();

  ////////////////////////////////////////////////////////////////////
  // Private $state backings + persisted handles
  ////////////////////////////////////////////////////////////////////

  /** The test condition and research tracking id the tab keeps. Its reads are `undefined` until the first `applyResearchParams`, which runs after hydration. */
  #research = researchSession();

  /**
   * The name of the test condition whose variant `#appSettingsValue` holds. Initialised from the URL alone, so the server and the hydrating client apply the same variant; after hydration `applyResearchParams` follows the research session, which also keeps the condition for the tab. Declared before `#appSettingsValue`, whose initializer reads it.
   */
  #activeCondition = $state<string | undefined>(
    readTestConditionParam({
      searchParams: new URLSearchParams(page.url.search),
      conditions: storedSettings(page.data?.appSettingsData)?.testConditions
    })
  );

  /**
   * The effective settings: the static settings, the shipped dynamic defaults and the stored settings, merged in that order member by member at every depth, with lists, scalars and `contestantApp.servedEntityTypes` replaced whole (`mergeAppSettings`). A stored value that names one member of a settings group leaves the group's other members at their shipped values.
   *
   * The DB override is folded into the INITIAL `$state` value, read synchronously from `page.data.appSettingsData`. This SYNCHRONOUS FIELD INITIALIZER runs both server-side AND client-side, so the server-rendered HTML already carries the DB override — no post-hydration default→override flash (a real production bug; `$effect` does not run on the server). The constructor `$effect` below handles only post-navigation `page.data` changes. NEVER move this initial derivation into an `$effect`.
   */
  // Kept on one line (prettier-ignore) so the SSR field-initializer gate `mergeInitialAppSettings(staticSettings, dynamicSettings, …)` matches the single-line shape and the synchronous-init semantics are visually obvious.
  // prettier-ignore
  #appSettingsValue = $state<AppSettings>(mergeInitialAppSettings(staticSettings, dynamicSettings, page.data?.appSettingsData as DynamicSettings | Error | undefined, this.#activeCondition));

  // Same synchronous-init treatment for appCustomization: fold the DB override into the initial `$state` value (SSR-correct, no flash).
  #appCustomizationValue = $state<AppCustomization>(
    page.data?.appCustomizationData && !((page.data?.appCustomizationData as AppCustomization | Error) instanceof Error)
      ? (page.data.appCustomizationData as AppCustomization)
      : {}
  );

  // See also the utility methods below.
  #userPreferences = storedVoterData('userPreferences', {} as UserPreferences);

  ////////////////////////////////////////////////////////////////////
  // Producer instances (installed in the constructor — field-init order) The producers read their inputs via `.current`; the input handles (`appSettings`, `userPreferences`) must exist first, so the producers are created in the constructor AFTER the handle objects are installed.
  ////////////////////////////////////////////////////////////////////

  #tracking!: ReturnType<typeof trackingService>;
  #survey!: ReturnType<typeof surveyLink>;
  #popupQueue: PopupState = popupState();

  // Track the previous `data` reference to skip merges when SvelteKit hands us the same loader result on a URL change — without the guard the merge over-fires. Initialized to the init-time DB value so the first post-init run does not re-merge the identical payload already folded into `$state` above.
  #prevAppSettingsData: DynamicSettings | Error | undefined = page.data?.appSettingsData as
    DynamicSettings | Error | undefined;

  #prevAppCustomizationData: AppCustomization | Error | undefined = page.data?.appCustomizationData as
    AppCustomization | Error | undefined;

  // Module-local timeouts become private fields.
  #feedbackTimeout: NodeJS.Timeout | undefined;
  #surveyTimeout: NodeJS.Timeout | undefined;

  ////////////////////////////////////////////////////////////////////
  // OWN-ENUMERABLE members (declared here for typing; INSTALLED in the constructor so the spreads downstream copy them). Definite-assignment `!`.
  ////////////////////////////////////////////////////////////////////

  // Reactive `{ current, set? }` handles.
  readonly appType!: AppContext['appType'];
  // appSettings is a BARE own-enumerable reactive accessor, installed via `Object.defineProperty(…, { enumerable: true })` so it survives the downstream `{ ...appContext }` spreads.
  readonly appSettings!: AppContext['appSettings'];
  readonly appCustomization!: AppContext['appCustomization'];
  readonly openFeedbackModal!: AppContext['openFeedbackModal'];
  readonly openSupportModal!: AppContext['openSupportModal'];
  readonly getRoute!: { readonly current: RouteBuilder };
  readonly surveyLink!: AppContext['surveyLink'];
  readonly research!: AppContext['research'];
  readonly userPreferences!: AppContext['userPreferences'];
  readonly popupQueue!: PopupState;

  // Forwarded STABLE componentCtx members (copied by reference; see the forwarding block).
  readonly locale!: AppContext['locale'];
  readonly locales!: AppContext['locales'];
  readonly t!: AppContext['t'];
  readonly translate!: AppContext['translate'];

  // Forwarded dataCtx members — inherited WHOLESALE from `dataContext` via `inheritContextMembers` (see the forwarding block). `dataRoot` arrives as a LIVE forwarding accessor delegating to the source's own bare reactive accessor on every read, still own-enumerable and therefore still safe across the downstream spreads; `setDataRoot` is an arrow field — reference copied.
  readonly dataRoot!: AppContext['dataRoot'];
  readonly setDataRoot!: AppContext['setDataRoot'];

  // Forwarded tracking members; see the forwarding block in the constructor.
  readonly startPageview!: AppContext['startPageview'];
  readonly track!: AppContext['track'];
  readonly submitAllEvents!: AppContext['submitAllEvents'];
  readonly resetAllEvents!: AppContext['resetAllEvents'];
  readonly setPageVisible!: AppContext['setPageVisible'];
  readonly analyticsPolicy!: AppContext['analyticsPolicy'];

  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the own-enumerable reactive handle getters below use `get current ` / defineProperty getters with their own `this`; `self` captures the instance so they reach the private `$state` backings (the spread-safe class pattern documented at the top of this file).
    const self = this;

    ////////////////////////////////////////////////////////////////////
    // Install the OWN-ENUMERABLE reactive handle objects (spread-safe). `writableHandle` holds its own value; the other getters close over `self` to reach the private `$state` backings.
    ////////////////////////////////////////////////////////////////////

    this.appType = writableHandle<AppType>(undefined);

    // BARE own-enumerable reactive accessor. There is NO external writer (internal writes go through `#appSettingsValue` directly — the re-merge `$effect`s below + the field initializer), so the public surface is read-only and bare rather than a writable `{ current, set, update }` handle.
    // Installed via Object.defineProperty(enumerable:true) so it survives the three downstream `{ ...appContext }` spreads (a prototype getter would be dropped).
    Object.defineProperty(this, 'appSettings', {
      get() {
        return self.#appSettingsValue;
      },
      enumerable: true,
      configurable: true
    });

    this.appCustomization = {
      get current() {
        return self.#appCustomizationValue;
      }
    };

    this.openFeedbackModal = writableHandle<(() => void) | undefined>(undefined);
    this.openSupportModal = writableHandle<((input?: SupportOpenInput) => void) | undefined>(undefined);

    this.research = {
      get testCondition() {
        return self.#activeCondition;
      },
      get holdsTrackingId() {
        return self.#research.trackingId !== undefined;
      }
    };

    // The route-builder + userPreferences + popupQueue handles are held directly.
    this.getRoute = this.#getRoute;
    this.userPreferences = this.#userPreferences;
    this.popupQueue = this.#popupQueue;

    ////////////////////////////////////////////////////////////////////
    // Producers (field-init order): create AFTER the input handles exist.
    // They read `appSettings` / `userPreferences` via `.current`.
    ////////////////////////////////////////////////////////////////////

    // The trackingService + surveyLink producers consume `appSettings` as a `ReactiveHandle<AppSettings>` and read `.current`. The consumer-facing `this.appSettings` surface is BARE, so we wrap `#appSettingsValue` back into a `{ get current() }` handle for the producer INPUTS only — keeping the producers' `ReactiveHandle` input contract unchanged.
    // Only the consumer-facing surface is bare; the producer inputs deliberately stay handles. The getter re-reads `#appSettingsValue` so the producers stay reactive.
    const appSettingsHandle = {
      get current() {
        return self.#appSettingsValue;
      }
    };
    // What the server tells the browser about analytics, from the root layout's data. The getter re-reads `page.data` so the tracking producer's send-policy input stays reactive; with no `analytics` member nothing is kept, so the inactive projection stands in.
    const projectionHandle = {
      get current(): AnalyticsProjection {
        return page.data?.analytics ?? INACTIVE_PROJECTION;
      }
    };
    this.#tracking = trackingService({
      appSettings: appSettingsHandle,
      userPreferences: this.#userPreferences,
      projection: projectionHandle,
      locale: getLocale,
      usage: () => usageOf(self.#appSettingsValue),
      routeId: () => page.route.id,
      actingAs: () => !!page.data?.actAs,
      testCondition: () => self.#activeCondition,
      trackingId: () => self.#research.trackingId
    });
    this.#survey = surveyLink({
      appSettings: appSettingsHandle,
      visitId: this.#tracking.visitId,
      trackingId: {
        get current() {
          return self.#research.trackingId;
        }
      }
    });
    this.surveyLink = this.#survey;

    ////////////////////////////////////////////////////////////////////
    // EXPLICIT FORWARDING of the upstream contexts as OWN properties — this is used INSTEAD of a componentCtx / dataCtx / tracking instance spread.
    // Two mechanisms, chosen per upstream: an explicit value copy for componentCtx, whose members are stable, and for tracking, only some of whose members belong here, and the shared `inheritContextMembers` forwarder for the WHOLE dataCtx surface.
    //
    // Why the shared forwarder rather than a hand-rolled accessor install plus a value copy: it copies each own-enumerable member BY PROPERTY DESCRIPTOR — an accessor is re-installed as a LIVE forwarding accessor that delegates to the source on every read, a data member is copied by value. That distinction is load-bearing here for the same reason it is one layer downstream: a plain value copy of a bare reactive accessor (`dataRoot`) invokes its getter ONCE at construction time and freezes reactivity for every consumer. Keeping it an accessor means the reactive `#version` re-read happens inside the CONSUMER's tracking scope.
    //
    // Everything installed here is own-enumerable — `Object.assign` writes plain own-enumerable data properties, and the forwarder passes `enumerable: true` — so all of it survives the three downstream `{ ...appContext }` spreads, the load-bearing spread-safety discipline documented at the top of this file.
    ////////////////////////////////////////////////////////////////////

    // componentCtx — an EXPLICIT forward of its members. They are STABLE, so they are copied by reference: `locale` is constant within a page lifecycle and `locales`, `t` and `translate` are plain values.
    Object.assign(this, {
      locale: this.#componentCtx.locale,
      locales: this.#componentCtx.locales,
      t: this.#componentCtx.t,
      translate: this.#componentCtx.translate
    });

    // dataCtx — WHOLESALE forward of its two own-enumerable members: `dataRoot` (re-installed as a live forwarding accessor over the source's bare reactive accessor) and the `setDataRoot` arrow-field writer (copied by reference).
    inheritContextMembers(this, this.#dataCtx);

    // tracking — an EXPLICIT list, deliberately NOT wholesale, so a new public member of the producer reaches this context only when it is added here on purpose. The members are data properties on the producer (arrow fields and the `{ current }` send-policy handle `analyticsPolicy`), copied by reference; layouts and components evaluate the send-policy functions against that one handle, and its own getter stays live.
    //
    // WITHHELD, deliberately: `visitId`. Only `surveyLink(...)` above reads it, straight off `#tracking`, so forwarding it would put the visit id on every context and every `{ ...appContext }` spread for no consumer. The research tracking id is withheld the same way: only the tracking and survey producers read it, and `research` exposes only whether one is held.
    Object.assign(this, {
      startPageview: this.#tracking.startPageview,
      track: this.#tracking.track,
      submitAllEvents: this.#tracking.submitAllEvents,
      resetAllEvents: this.#tracking.resetAllEvents,
      setPageVisible: this.#tracking.setPageVisible,
      analyticsPolicy: this.#tracking.analyticsPolicy
    });

    ////////////////////////////////////////////////////////////////////
    // Prev-ref-guarded $effect RE-MERGE. Legal in the constructor — the class is constructed during component init, an effect context (the same argument as `filterContext`). The INITIAL merge stays a field initializer above; these effects handle only post-navigation page.data changes.
    ////////////////////////////////////////////////////////////////////

    // Read appSettingsData directly from page.data.
    // The previous `data` reference is tracked so that the merge is skipped when SvelteKit hands over the same loader result on a URL change (a drawer opening or closing: the root layout loader has no URL dependency, so its data is cached). The merge always answers a new AppSettings object, and assigning one is a state change even when nothing in it differs: it cascades through `entityTypes` → `nominationAndQuestionStore` → `filterStore` and recreates every `FilterGroup`, which shows as the filter badge disappearing when a drawer opens and the portraits reloading when it closes.
    // On a new payload the settings are recomputed from the static settings and the shipped defaults, never merged onto the previous effective value. Two payloads of one session may differ on purpose (an anonymous visitor and a signed-in user read different rows), and a member the earlier payload set and the later one omits has to read its shipped default again.
    $effect(() => {
      const data = page.data?.appSettingsData as DynamicSettings | Error | undefined;
      if (data === this.#prevAppSettingsData) return;
      this.#prevAppSettingsData = data;
      if (!data || data instanceof Error) return;
      this.#appSettingsValue = mergeInitialAppSettings(
        staticSettings,
        dynamicSettings,
        data,
        untrack(() => this.#activeCondition)
      );
    });

    // Same reference-equality guard as appSettingsData above.
    $effect(() => {
      const data = page.data?.appCustomizationData as AppCustomization | Error | undefined;
      if (data === this.#prevAppCustomizationData) return;
      this.#prevAppCustomizationData = data;
      if (!data || data instanceof Error) return;
      this.#appCustomizationValue = data;
    });
  }

  ////////////////////////////////////////////////////////////////////
  // Research parameters (arrow field — survives detach)
  ////////////////////////////////////////////////////////////////////

  // The settings are re-merged only when the active condition's name changes: assigning a new settings object is a state change even when nothing in it differs (see the re-merge `$effect` above).
  applyResearchParams = (url: Pick<URL, 'search'>): void => {
    const data = storedSettings(untrack(() => page.data?.appSettingsData));
    this.#research.applyParams({ searchParams: new URLSearchParams(url.search), conditions: data?.testConditions });
    const name = untrack(() => this.#research.testCondition);
    if (name === untrack(() => this.#activeCondition)) return;
    this.#activeCondition = name;
    if (data) this.#appSettingsValue = mergeInitialAppSettings(staticSettings, dynamicSettings, data, name);
  };

  ////////////////////////////////////////////////////////////////////
  // Sending feedback (arrow field — survives detach)
  ////////////////////////////////////////////////////////////////////

  sendFeedback = async (feedback: FeedbackData): Promise<DataApiActionResult> => {
    if (!browser) error(500, 'sendFeedback() called in a non-browser environment');
    // The guard above is what lets the `browser` arm be named here: the client is the tab's memoized one, and the writer around it exists for this submission only.
    return createFeedbackWriter({ fetch, browser: true, projectId: requirePageProjectId() }).postFeedback(feedback);
  };

  fileSupportTicket = async (projectId: string, input: FileTicketInput): Promise<FileTicketOutcome> => {
    if (!browser) error(500, 'fileSupportTicket() called in a non-browser environment');
    return createSupportWriter({ fetch, browser: true, projectId }).fileTicket(input);
  };

  ////////////////////////////////////////////////////////////////////
  // Utility methods for popups and setting user preferences (arrow fields — survive detach after the downstream spread)
  ////////////////////////////////////////////////////////////////////

  startFeedbackPopupCountdown = (delay: number): void => {
    if (this.#feedbackTimeout) clearTimeout(this.#feedbackTimeout);
    if (delay <= 0) return;
    this.#feedbackTimeout = setTimeout(() => {
      const feedbackStatus = this.#userPreferences.current.feedback?.status;
      if (feedbackStatus !== 'received' && feedbackStatus !== 'dismissed')
        this.#popupQueue.push({
          component: FeedbackPopup,
          onClose: () => {
            // Persist dismissal so the popup doesn't reappear after reload
            if (this.#userPreferences.current.feedback?.status !== 'received') this.setFeedbackStatus('dismissed');
          }
        });
    }, delay * 1000);
  };

  // Repeated arming is SAFE, and the status guard below is what makes it so — not the arming site. The results layout arms this countdown from an `$effect` that deliberately re-runs on every app-settings change (settings arrive after mount, via async data load), so a user who closes the popup will be re-armed again moments later. Only a persisted status can tell that second countdown it has already been answered, which is why the pushed item carries an `onClose` that writes one.
  startSurveyPopupCountdown = (delay: number): void => {
    if (this.#surveyTimeout) clearTimeout(this.#surveyTimeout);
    if (delay <= 0) return;
    this.#surveyTimeout = setTimeout(() => {
      const surveyStatus = this.#userPreferences.current.survey?.status;
      if (surveyStatus !== 'received' && surveyStatus !== 'dismissed')
        this.#popupQueue.push({
          component: SurveyPopup,
          onClose: () => {
            // Persist dismissal so the popup doesn't reappear after reload or re-arming.
            // The `received` check is load-bearing, not symmetry: `SurveyButton` sets `received` and `SurveyPopup` then closes itself on a timeout, so this handler ALWAYS runs after a successful click-through and would otherwise downgrade it to `dismissed`.
            if (this.#userPreferences.current.survey?.status !== 'received') this.setSurveyStatus('dismissed');
          }
        });
    }, delay * 1000);
  };

  setDataConsent = (consent: UserDataCollectionConsent): void => {
    // The Contestant App stores its choice apart from the voter app's, so a choice made in one never answers the other's.
    const key = consentPreferenceKey(page.route.id);
    const choice: ConsentChoice = { consent, date: new Date().toISOString() };
    // The voter's choice keeps whether the text it was made under mentioned a research tracking id.
    if (key === 'dataCollection' && this.research.holdsTrackingId) choice.coversTrackingId = true;
    this.#userPreferences.update((d) => ({ ...d, [key]: choice }));
    // Every change of the choice empties the event buffer, so no event buffered before the change is sent under the new choice. The current view's pageview is kept.
    this.#tracking.resetAllEvents();
    if (consent === 'granted') {
      this.#tracking.track('dataConsent_granted');
    }
  };

  setFeedbackStatus = (status: UserFeedbackStatus): void => {
    this.#userPreferences.update((d) => ({
      ...d,
      feedback: { status, date: new Date().toISOString() }
    }));
  };

  setSurveyStatus = (status: UserFeedbackStatus): void => {
    this.#userPreferences.update((d) => ({
      ...d,
      survey: { status, date: new Date().toISOString() }
    }));
  };
}

/**
 * @param data - The root loader's `appSettingsData`.
 * @returns The stored settings layer, or `undefined` when the loader handed over none or an error.
 */
function storedSettings(data: unknown): DynamicSettings | undefined {
  return data && !(data instanceof Error) ? (data as DynamicSettings) : undefined;
}

/**
 * Whose use of the apps the current page's events record. An app the public can open too is used as the public uses it, whoever the visitor is.
 * @param appSettings - The effective settings.
 * @returns `admin` in the Admin App, `preview` in an app the public cannot open, otherwise `public`.
 */
function usageOf(appSettings: AppSettings): AnalyticsUsage {
  if (isAdminRoute(page.route.id ?? '')) return 'admin';
  return previewOfPage(page.data?.appPreview, page.route.id, appSettings) ? 'preview' : 'public';
}

export function getAppContext() {
  return context.get();
}

/**
 * Initialize and return the context. This must be called before `getAppContext()` and cannot be called twice.
 * @returns The context object
 */
export function initAppContext(): AppContext {
  return context.init(() => new AppContextProvider());
}

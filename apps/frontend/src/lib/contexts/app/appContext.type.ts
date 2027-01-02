import type { FeedbackWriter } from '#lib/api/base/feedbackWriter.type.ts';
import type { FileTicketInput, FileTicketOutcome } from '#lib/api/base/supportWriter.type.ts';
import type { AppCommands } from '#lib/commands/app/index.ts';
import type { SupportOpenInput } from '#lib/support/supportOpenInput.ts';
import type { ComponentContext } from '../component';
import type { DataContext } from '../data';
import type { ReactiveHandle, WritableHandle } from '../utils/reactiveHandle.type';
import type { AppCustomization } from './appCustomization.type';
import type { RouteBuilder } from './getRoute.svelte';
import type { PopupState } from './popup';
import type { TrackingService } from './tracking';
import type { SendPolicyInput } from './tracking/sendPolicy';
import type { UserPreferences } from './userPreferences.type';

/**
 * The AppContext type.
 *
 * The ComponentContext members (`locale`, `locales`, `t`, `translate`) keep the shape ComponentContext gives them.
 */
export type AppContext = ComponentContext &
  DataContext &
  TrackingService & {
    /**
     * The tracking producer's send-policy input — the analytics projection, the Global Privacy Control signal, the `trackEvents` setting and the consent that applies — so that layouts and components evaluate the send-policy functions of `tracking/sendPolicy.ts` against the one input the producer sends under.
     * A reactive `{ readonly current }` handle: read it as `ctx.analyticsPolicy.current` inside a tracking scope, never through a destructured copy of `current`.
     */
    analyticsPolicy: ReactiveHandle<SendPolicyInput>;
    /**
     * The application type we're using. Set this to the current type in the layout containing the app.
     */
    appType: WritableHandle<AppType>;
    /**
     * App customization from `DataProvider`, exposed as a read-only rune handle. Read via `.current`.
     */
    appCustomization: ReactiveHandle<AppCustomization>;
    /**
     * Currently effective app settings, exposed as a BARE reactive accessor.
     * Read directly via `ctx.appSettings`. MUST be read off `ctx` (never destructured) — it is a reactive accessor per CLAUDE.md's Context Destructuring Rule. There is deliberately no writable `set`/`update` surface: internal writes go through the private `#appSettingsValue` $state (re-merge `$effect`s).
     */
    readonly appSettings: AppSettings;
    /**
     * What the voter's tab holds for research: the active test condition's name and whether a research tracking id is held. The tracking id itself is withheld; only the tracking and survey producers read it.
     * A reactive handle: read it as `ctx.research.testCondition` and `ctx.research.holdsTrackingId` inside a tracking scope, never destructured.
     */
    research: {
      readonly testCondition: string | undefined;
      readonly holdsTrackingId: boolean;
    };
    /**
     * Take the research parameters (`?testCondition=`, `?trackingId=`) of a URL into the tab's research session, and apply the active test condition's settings variant when its name changes. The root layout calls it after each navigation, so the server render and the first client render agree.
     * @param url - The page URL; only its search part is read.
     */
    applyResearchParams: (url: Pick<URL, 'search'>) => void;
    /**
     * Rune-native route-builder handle. Read via `getRoute.current(opts)`.
     */
    getRoute: { readonly current: RouteBuilder };
    /**
     * The possible survey link, exposed as a `{ readonly current }` rune handle. Read via `.current`.
     */
    surveyLink: { readonly current: string | undefined };
    /**
     * User (not necessarily a voter) preferences maintained in local storage, exposed as a writable rune handle backed by `localStorageState`.
     */
    userPreferences: {
      readonly current: UserPreferences;
      set(v: UserPreferences): void;
      update(fn: (v: UserPreferences) => UserPreferences): void;
    };
    /**
     * A queue of popup components, read through `current`.
     */
    popupQueue: PopupState;
    /**
     * Holds the function for opening the feedback modal, exposed as a writable rune handle.
     */
    openFeedbackModal: WritableHandle<(() => void) | undefined>;
    /**
     * Holds the function for opening the support modal, exposed as a writable rune handle. The `SupportModal` the root layout mounts sets it on mount and clears it on unmount, so it is `undefined` where no dialog is mounted. Call it as `ctx.openSupportModal.current?.(input)`, passing the failure the user asks about, the entity the request is about and an address to prefill.
     */
    openSupportModal: WritableHandle<((input?: SupportOpenInput) => void) | undefined>;
    /**
     * The Commands every app has, whoever uses it: those that send something to the people who run the project.
     */
    appCommands: AppCommands;
    /**
     * Send feedback: the `sendFeedback` Command.
     */
    sendFeedback: FeedbackWriter['postFeedback'];
    /**
     * File a support ticket, the `fileSupportTicket` Command, in the project named: a request is retried in the project it was begun in, and an error page's data names none.
     */
    fileSupportTicket: (projectId: string, input: FileTicketInput) => Promise<FileTicketOutcome>;
    /**
     * Start the countdown for the feedback popup, after which it will be shown on next page load. This will do nothing, if the user has already given their feedback.
     * @param delay - The delay in seconds.
     */
    startFeedbackPopupCountdown: (delay: number) => void;
    /**
     * Start the countdown for the survey popup, after which it will be shown on next page load. This will do nothing, if the user has already opened the survey.
     * @param delay - The delay in seconds.
     */
    startSurveyPopupCountdown: (delay: number) => void;
    /**
     * Set the user's data consent together with the date of giving or denying the consent. On a Contestant App route the choice is stored as `contestantDataConsent`, elsewhere as `dataCollection` (`consentPreferenceKey`), which also records that the tab held a research tracking id.
     * @param consent - The value for the consent
     */
    setDataConsent: (consent: UserDataCollectionConsent) => void;
    /**
     * Set the user's feedback status together with the date of update.
     * @param status - The value for the status
     */
    setFeedbackStatus: (status: UserFeedbackStatus) => void;
    /**
     * Set the user's survey filling status together with the date of update.
     * @param status - The value for the status
     */
    setSurveyStatus: (status: UserFeedbackStatus) => void;
  };

/**
 * The possible types of the application
 */
export type AppType = 'admin' | 'contestant' | 'voter' | undefined;

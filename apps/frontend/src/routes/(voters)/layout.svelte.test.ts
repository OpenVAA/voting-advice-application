/**
 * The Voter App's layout, mounted for real against a fake voter context that carries the real tracking service, for when it queues the data consent prompt and the dialog about saved answers.
 *
 * The root layout applies the research parameters after the voter layout has mounted, so the tracking id a tab holds is known only then. The cases change the tracking id, the stored choice and the settings under the mounted layout.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { popupState } from '#lib/contexts/app/popup/index.ts';
import type { ConsentChoice, UserPreferences } from '#lib/contexts/app/userPreferences.type.ts';

const DATE = '2026-10-19';
const GRANTED: ConsentChoice = { consent: 'granted', date: DATE };
const GRANTED_TRACKED: ConsentChoice = { ...GRANTED, coversTrackingId: true };
const DENIED: ConsentChoice = { consent: 'denied', date: DATE };

/** What the fake context reads, rune state behind getters as in the real one. */
const state = $state({
  choice: undefined as ConsentChoice | undefined,
  trackingId: undefined as string | undefined,
  projectClosed: false,
  notification: false,
  answers: {} as Record<string, { value: string }>
});

/** The page's route id, read by the layout as it mounts. */
const { page } = vi.hoisted(() => ({
  page: { route: { id: '/(voters)' }, params: {}, url: new URL('http://localhost/') }
}));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

/** The app settings, a new object at each read, as after a re-merge. */
function settings() {
  return {
    projectClosed: state.projectClosed,
    analytics: { trackEvents: true },
    header: { showFeedback: false, showHelp: false, showShare: false },
    notifications: { voterApp: { show: state.notification } }
  };
}

const { contextHolder } = vi.hoisted(() => ({ contextHolder: { current: undefined as unknown } }));

vi.mock('#lib/contexts/voter/index.ts', () => ({ initVoterContext: () => contextHolder.current }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ navigation: {}, useTopBar: () => undefined })
}));

// The components the layout renders or queues, none of which these cases look into. Each stand-in renders nothing.
vi.mock('#layouts/main/index.ts', () => ({ Layout: () => undefined }));
vi.mock('#lib/voterFlow/VoterViewHost.svelte', () => ({ default: () => undefined }));
vi.mock('#lib/voterFlow/screens.ts', () => ({
  SCREENS: new Proxy({}, { get: (_, view) => ({ bare: view === 'maintenance' }) })
}));
vi.mock('#lib/components/notification/index.ts', () => ({ Notification: () => undefined }));
vi.mock('#lib/dynamic-components/clearAnswers/index.ts', () => ({ ClearAnswersModal: () => undefined }));
vi.mock('#lib/dynamic-components/dataConsent/popup/index.ts', () => ({ DataConsentPopup: () => undefined }));
vi.mock('#lib/dynamic-components/navigation/voter/index.ts', () => ({ VoterNav: () => undefined }));
vi.mock('#lib/dynamic-components/openGraphTags/index.ts', () => ({ OpenGraphTags: () => undefined }));
vi.mock('#lib/dynamic-components/savedAnswers/index.ts', () => ({ SavedAnswersPopup: () => undefined }));
vi.mock('#lib/dynamic-components/topBarActions/index.ts', () => ({ VoterTopBarActions: () => undefined }));

const { trackingService } = await import('#lib/contexts/app/tracking/index.ts');
const { DataConsentPopup } = await import('#lib/dynamic-components/dataConsent/popup/index.ts');
const { SavedAnswersPopup } = await import('#lib/dynamic-components/savedAnswers/index.ts');
const { Notification } = await import('#lib/components/notification/index.ts');
const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
const VoterLayout = (await import('./+layout.svelte')).default;

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  Object.assign(state, {
    choice: undefined,
    trackingId: undefined,
    projectClosed: false,
    notification: false,
    answers: {}
  });
  page.route.id = '/(voters)';
  sessionStorage.clear();
});

/** Mount the layout, and return its popup queue. */
function mountLayout() {
  let popupQueue!: ReturnType<typeof popupState>;
  const cleanup = $effect.root(() => {
    popupQueue = popupState();
    const tracking = trackingService({
      appSettings: {
        get current() {
          return settings() as unknown as AppSettings;
        }
      },
      userPreferences: {
        get current() {
          return { dataCollection: state.choice } as UserPreferences;
        }
      },
      projection: {
        current: { active: true, consentMode: 'gated', visitIdMode: 'memory', researchPriorConsent: false }
      },
      locale: () => 'en',
      routeId: () => '/(voters)',
      trackingId: () => state.trackingId
    });
    contextHolder.current = withFlow({
      appType: { set: () => undefined },
      popupQueue,
      t: (key: string) => key,
      analyticsPolicy: tracking.analyticsPolicy,
      answers: {
        get answers() {
          return state.answers;
        }
      },
      get appSettings() {
        return settings();
      }
    });
  });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<div></div>' }));
  const component = mount(VoterLayout, { target, props: { children } as never });
  flushSync();
  teardown = () => {
    void unmount(component);
    cleanup();
    target.remove();
  };
  return popupQueue;
}

/** Record `choice` and close the prompt at the head of the queue, in the order the prompt and the root layout do. */
function answer(popupQueue: ReturnType<typeof popupState>, choice: ConsentChoice): void {
  state.choice = choice;
  popupQueue.current?.onClose?.();
  popupQueue.shift();
  flushSync();
}

describe('the voter layout and the data consent prompt', () => {
  it('queues the prompt on mount when no choice is stored, once however often the settings change', () => {
    const popupQueue = mountLayout();
    expect(popupQueue.current?.component).toBe(DataConsentPopup);

    state.notification = true;
    flushSync();
    answer(popupQueue, GRANTED);
    expect(popupQueue.current).toBeUndefined();
  });

  it('queues it behind the notification', () => {
    state.notification = true;
    const popupQueue = mountLayout();
    expect(popupQueue.current?.component).toBe(Notification);
    popupQueue.shift();
    expect(popupQueue.current?.component).toBe(DataConsentPopup);
  });

  it('asks again when a tracking id arrives after mount and the stored grant does not cover one', () => {
    state.choice = GRANTED;
    const popupQueue = mountLayout();
    expect(popupQueue.current).toBeUndefined();

    state.trackingId = 'r_1';
    flushSync();
    expect(popupQueue.current?.component).toBe(DataConsentPopup);

    answer(popupQueue, GRANTED_TRACKED);
    expect(popupQueue.current).toBeUndefined();
  });

  it('asks again in the same document after an answer given without a tracking id', () => {
    const popupQueue = mountLayout();
    answer(popupQueue, GRANTED);
    expect(popupQueue.current).toBeUndefined();

    state.trackingId = 'r_1';
    flushSync();
    expect(popupQueue.current?.component).toBe(DataConsentPopup);

    answer(popupQueue, DENIED);
    expect(popupQueue.current).toBeUndefined();
  });

  it.each([
    ['a refusal', DENIED],
    ['a grant that covers a tracking id', GRANTED_TRACKED]
  ])('never asks again over %s', (_name, choice) => {
    state.choice = choice;
    const popupQueue = mountLayout();
    state.trackingId = 'r_1';
    flushSync();
    expect(popupQueue.current).toBeUndefined();
  });

  it('queues nothing while the project is closed for voters', () => {
    state.projectClosed = true;
    expect(mountLayout().current).toBeUndefined();
  });
});

describe('the voter layout and the saved answers', () => {
  beforeEach(() => {
    state.choice = DENIED;
    state.answers = { q1: { value: '1' } };
  });

  it('tells of them when the app is loaded, and not again in the same tab', () => {
    expect(mountLayout().current?.component).toBe(SavedAnswersPopup);
    teardown?.();
    expect(mountLayout().current).toBeUndefined();
  });

  it('tells of them after the consent prompt', () => {
    state.choice = undefined;
    const popupQueue = mountLayout();
    expect(popupQueue.current?.component).toBe(DataConsentPopup);
    answer(popupQueue, DENIED);
    expect(popupQueue.current?.component).toBe(SavedAnswersPopup);
  });

  it.each<[string, () => void]>([
    ['without answers', () => (state.answers = {})],
    ['on a page that uses the answers', () => (page.route.id = '/(voters)/(located)/results')],
    ['while the project is closed', () => (state.projectClosed = true)]
  ])('says nothing %s', (_name, set) => {
    set();
    expect(mountLayout().current).toBeUndefined();
  });

  it('says nothing of answers given after the app was opened in the tab', () => {
    state.answers = {};
    mountLayout();
    teardown?.();
    state.answers = { q1: { value: '1' } };
    expect(mountLayout().current).toBeUndefined();
  });
});

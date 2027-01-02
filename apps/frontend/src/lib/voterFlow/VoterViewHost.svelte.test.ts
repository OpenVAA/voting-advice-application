/**
 * The host of the Voter App's views, mounted for real against a fake voter context at the address of a located view: the view waits for the visit to be let in, and a project that takes no more visits shows its own page in place of the view, with one event and no missing-nominations modal.
 */

import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';

const mocks = vi.hoisted(() => ({
  admitVoterSession: vi.fn<() => Promise<boolean>>(),
  track: vi.fn(),
  goto: vi.fn()
}));

/** A project with one election, so that nothing is left to choose. */
const dataRoot = new DataRoot();
dataRoot.provideElectionData([{ id: 'election', name: 'Election', constituencyGroupIds: [] }]);
dataRoot.provideQuestionData({
  categories: [{ id: 'category', name: 'Opinions', type: 'opinion' }],
  questions: [{ id: 'question', type: QUESTION_TYPE.Text, name: 'Why?', categoryId: 'category' }]
});
const questions = [dataRoot.getQuestion('question')];

/** Whether the project shows the introduction of the questions, which the address asks for. */
let showsIntro = true;

const context = {
  get appSettings() {
    return { questions: { questionsIntro: { show: showsIntro } } };
  },
  t: (key: string) => key,
  locale: 'en',
  darkMode: false,
  appType: { current: 'voter' },
  getRoute: { current: (route: string) => `/route/${route}` },
  track: mocks.track,
  openSupportModal: { current: undefined },
  appCustomization: { current: {} },
  dataRoot,
  opinionQuestions: questions,
  selectedQuestionBlocks: { blocks: [questions] },
  selectedElections: [],
  selectedConstituencies: [],
  nominationsAvailable: {}
};

vi.mock('$app/env', async (importOriginal) => ({ ...(await importOriginal<object>()), browser: true }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, beforeNavigate: () => undefined }));
vi.mock('$app/state', () => ({
  page: {
    route: { id: '/(voters)/(located)/questions' },
    params: {},
    data: {
      questionData: Promise.resolve({ categories: [], questions: [] }),
      nominationData: Promise.resolve({ entities: [], nominations: [] })
    },
    url: new URL('http://localhost/questions')
  }
}));
vi.mock('#lib/utils/voterSession.ts', () => ({ admitVoterSession: mocks.admitVoterSession }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));

const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
withFlow(context);

/** The screen of the asked view. */
function Content(anchor: Node): void {
  const content = document.createElement('p');
  content.dataset.testid = 'content';
  anchor.parentNode!.insertBefore(content, anchor);
}
vi.mock('./screens', async () => {
  const full = { screen: (await import('./screens/FullScreen.svelte')).default };
  return { SCREENS: new Proxy({}, { get: (_, view) => (view === 'full' ? full : { screen: Content }) }) };
});

const Host = (await import('./VoterViewHost.svelte')).default;

const restoreDialogs = polyfillDialogs();
let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  showsIntro = true;
  vi.clearAllMocks();
});
afterAll(() => restoreDialogs());

/** Mount the host, and answer the visit when the returned function is called. */
function render(): (admitted: boolean) => void {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  mocks.admitVoterSession.mockReturnValue(promise);
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Host, { target, props: {} });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return resolve;
}

function shown(testId: string): Element | null {
  return document.querySelector(`[data-testid="${testId}"]`);
}

it('shows the content only once the visit is let in', async () => {
  const answer = render();
  // Longer than the layout waits for the nominations to settle, so that only the visit is pending.
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(shown('content')).toBeNull();

  answer(true);
  await vi.waitFor(() => expect(shown('content')).not.toBeNull());
  expect(mocks.track).not.toHaveBeenCalled();
});

it('says that the project is full in place of the content', async () => {
  const answer = render();
  answer(false);
  await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('dynamic.voterAppFull.title'));
  // Longer than the layout waits for the nominations to settle, after which it opens the modal.
  await new Promise((resolve) => setTimeout(resolve, 300));

  expect(shown('voter-app-full')?.textContent?.trim()).toBe('dynamic.voterAppFull.content');
  expect(document.querySelector('main')).toBeNull();
  expect(shown('content')).toBeNull();
  expect(shown('voter-missing-nominations-modal')).toBeNull();
  expect(mocks.track).toHaveBeenCalledExactlyOnceWith('maintenance_shown', { reason: 'full' });
});

it('goes where the controller leads on from the address, and shows no content meanwhile', async () => {
  showsIntro = false;
  const answer = render();
  answer(true);
  await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledExactlyOnceWith(expect.any(String), { replace: true }));
  expect(shown('content')).toBeNull();
});

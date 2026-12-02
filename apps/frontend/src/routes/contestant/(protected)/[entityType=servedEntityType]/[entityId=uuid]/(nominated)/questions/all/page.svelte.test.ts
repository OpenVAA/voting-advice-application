/**
 * The page of every opinion question of the Contestant App, mounted for real against a fake contestant context, with the real `MainContent` and `Button` below it. The answer input is a stub that records the props the page hands it, through which a case chooses an answer or reports a selection out of range.
 *
 * What this file holds:
 *
 * 1. **One view.** Every question of the question blocks, under its category's heading in block order, each with an answer input in the answering mode.
 * 2. **What a choice hands the store.** The question's id and the value, merged over the answer the store holds, so a stored open answer is kept.
 * 3. **The one Save.** It saves once and returns to the questions list; it is disabled while an input reports its selection out of range.
 * 4. **Answers locked.** The inputs are in the display mode, there is no Save and there is a Return button.
 *
 * Messages are their keys, and a route is its name.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';

type FakeCategory = { id: string; name: string };
type FakeQuestion = { id: string; text: string; category: FakeCategory; customData: object };

type Box = {
  answersLocked: boolean;
  hasUnsaved: boolean;
  answers: Record<string, { value: unknown; info?: unknown }>;
  blocks: Array<Array<FakeQuestion>>;
};

const ECONOMY: FakeCategory = { id: 'qc-a', name: 'Economy' };
const ENVIRONMENT: FakeCategory = { id: 'qc-b', name: 'Environment' };

function question(id: string, category: FakeCategory): FakeQuestion {
  return { id, text: `Question ${id}`, category, customData: {} };
}

const A1 = question('a-1', ECONOMY);
const A2 = question('a-2', ECONOMY);
const B1 = question('b-1', ENVIRONMENT);
const B2 = question('b-2', ENVIRONMENT);

const EMPTY_BOX: Box = { answersLocked: false, hasUnsaved: false, answers: {}, blocks: [[A1, A2], [B1, B2], []] };

const { setAnswer, save, resetUnsaved, goto, invalidateAll, readAnswersLocked } = vi.hoisted(() => ({
  readAnswersLocked: vi.fn(),
  setAnswer: vi.fn(),
  save: vi.fn(),
  resetUnsaved: vi.fn(),
  goto: vi.fn(),
  invalidateAll: vi.fn()
}));

const { context, box } = fakeContestantContext(EMPTY_BOX, (held) => ({
  getRoute: {
    current: (route: string | { route: string }) => `/route/${typeof route === 'string' ? route : route.route}`
  },
  appSettings: { elections: { showElectionTags: false } },
  selectedElections: [],
  get questionBlocks() {
    return { blocks: held.current.blocks };
  },
  get opinionQuestions() {
    return held.current.blocks.flat();
  },
  userData: {
    get current() {
      return { entity: { answers: held.current.answers } };
    },
    get hasUnsaved() {
      return held.current.hasUnsaved;
    },
    setAnswer,
    save,
    resetUnsaved
  }
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', async () => {
  const { getContestantContext } = await import('#lib/contexts/contestant/index.ts');
  const { asContestantAppContext } = await import('#lib/contexts/app/contestantAppContext.testUtils.ts');
  return { getAppContext: () => asContestantAppContext(getContestantContext()) };
});
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined }
  })
}));
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  goto,
  invalidateAll
}));
vi.mock('#lib/contestant/utils/readAnswersLocked.ts', () => ({ readAnswersLocked }));

/** The props the page handed each answer input, by its question's id. */
type InputProps = {
  question: FakeQuestion;
  mode: string;
  valid: boolean;
  onChange: (change: { value: unknown; question: unknown }) => void;
};
const inputs = vi.hoisted(() => new Map<string, InputProps>());
vi.mock('#lib/components/questions/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  OpinionQuestionInput: (_anchor: unknown, props: InputProps) => {
    inputs.set(props.question.id, props);
  }
}));

if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const Page = (await import('./+page.svelte')).default;

const CATEGORY = '[data-testid="contestant-questions-all-category"]';
const CARD = '[data-testid="contestant-questions-all-card"]';
const SAVE = '[data-testid="contestant-questions-all-save"]';
const RETURN = '[data-testid="contestant-questions-all-return"]';

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  goto.mockResolvedValue(undefined);
  readAnswersLocked.mockResolvedValue(false);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  inputs.clear();
  box.current = EMPTY_BOX;
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function render(state: Partial<Box> = {}): HTMLElement {
  box.current = { ...EMPTY_BOX, ...state };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Page, { target });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

describe('the page of every opinion question', () => {
  it('shows every question under its category heading, in block order, each with an answering input', () => {
    const target = render();
    const sections = [...target.querySelectorAll<HTMLElement>(CATEGORY)];
    expect(sections.map((section) => section.querySelector('h2')?.textContent?.trim())).toEqual([
      'Economy',
      'Environment'
    ]);
    for (const section of sections) {
      expect(section.getAttribute('aria-labelledby')).toBe(section.querySelector('h2')?.id);
    }
    expect(
      sections.map((section) =>
        [...section.querySelectorAll(CARD)].map((card) => card.querySelector('h3')?.textContent)
      )
    ).toEqual([
      ['Question a-1', 'Question a-2'],
      ['Question b-1', 'Question b-2']
    ]);
    expect([...inputs.keys()]).toEqual(['a-1', 'a-2', 'b-1', 'b-2']);
    expect([...inputs.values()].every((props) => props.mode === 'answer')).toBe(true);
  });

  it('drafts a chosen value over the answer the store holds, keeping its open answer', () => {
    render({ answers: { 'a-1': { value: '1', info: { en: 'Why' } } } });
    inputs.get('a-1')!.onChange({ value: '4', question: A1 });
    inputs.get('b-1')!.onChange({ value: '2', question: B1 });
    expect(setAnswer).toHaveBeenCalledWith('a-1', { value: '4', info: { en: 'Why' } });
    expect(setAnswer).toHaveBeenCalledWith('b-1', { value: '2' });
  });

  it('saves once and returns to the questions list', async () => {
    save.mockResolvedValue({ type: 'success' });
    const target = render({ hasUnsaved: true });
    target.querySelector<HTMLButtonElement>(SAVE)!.click();
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith('/route/ContestantAppQuestions');
  });

  it('stays, keeps the drafts and says that the data changed elsewhere when the save is refused as changed, and the next save stores them', async () => {
    save.mockResolvedValueOnce({ type: 'changed' });
    const target = render({ hasUnsaved: true });
    const region = target.querySelector<HTMLElement>('[data-testid="contestant-questions-all-save-message"]')!;
    target.querySelector<HTMLButtonElement>(SAVE)!.click();
    await settle();
    expect(goto).not.toHaveBeenCalled();
    expect(resetUnsaved).not.toHaveBeenCalled();
    expect(readAnswersLocked).not.toHaveBeenCalled();
    expect(region.getAttribute('role')).toBe('alert');
    const message = region.querySelector('[data-testid="contestant-save-changed"]');
    expect(message?.textContent).toContain('contestantApp.common.changedElsewhere');
    expect(region.textContent).not.toContain('contestantApp.error.saveFailed');
    expect(target.querySelector<HTMLButtonElement>(SAVE)!.disabled).toBe(false);

    save.mockResolvedValueOnce({ type: 'success' });
    target.querySelector<HTMLButtonElement>(SAVE)!.click();
    await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(region.querySelector('[data-testid="contestant-save-changed"]')).toBeNull();
    expect(goto).toHaveBeenCalledWith('/route/ContestantAppQuestions');
  });

  it('hands each input a defined validity to bind, since the input has a fallback for it', () => {
    render();
    expect([...inputs.values()].map((props) => props.valid)).toEqual([true, true, true, true]);
  });

  it('disables Save while an input reports its selection out of range', () => {
    const target = render({ hasUnsaved: true });
    expect(target.querySelector<HTMLButtonElement>(SAVE)!.disabled).toBe(false);
    inputs.get('b-2')!.valid = false;
    flushSync();
    expect(target.querySelector<HTMLButtonElement>(SAVE)!.disabled).toBe(true);
    inputs.get('b-2')!.valid = true;
    flushSync();
    expect(target.querySelector<HTMLButtonElement>(SAVE)!.disabled).toBe(false);
  });

  it('shows the answers without inputs while answers are locked, with a Return button and no Save', () => {
    const target = render({ answersLocked: true, answers: { 'a-1': { value: '1' } } });
    expect([...inputs.values()].every((props) => props.mode === 'display')).toBe(true);
    expect(target.querySelector(SAVE)).toBeNull();
    expect(target.querySelector(RETURN)).not.toBeNull();
  });
});

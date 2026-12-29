/**
 * The autosave over the real answer store, when the entity's layout is torn down while an open answer holds typed text: the input reports the text as it is destroyed, before the layout leaves the entity, so the text is drafted for the entity it was typed on and stored to that entity.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editedAnswersKey, entityUserDataState } from '#lib/contexts/contestant/entityUserDataState.svelte.ts';
import { testContestantAppCommands } from '#lib/testing/contestantAppCommands.testUtils.ts';
import { createAnswerAutosave } from './answerAutosave.svelte';
import type {
  DataWriter,
  EntityUserData,
  LocalizedAnswers,
  LocalizedEntityData,
  SetAnswersResult
} from '#lib/api/base/dataWriter.type.ts';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const EntityLayoutHarness = (await import('./__tests__/EntityLayoutHarness.svelte')).default;

const USER = '0a0a0a0a-0000-4000-8000-00000000000a';
const ENTITY = { type: 'candidate', id: 'cand-1' } as const;

let cleanup: (() => void) | undefined;
let target: HTMLElement | undefined;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  target?.remove();
  target = undefined;
  vi.useRealTimers();
  localStorage.clear();
});

describe('answer autosave, the entity layout torn down while text is pending', () => {
  it('drafts the pending text for the entity it was typed on and writes it to that entity', async () => {
    const updateAnswers = vi.fn(async ({ answers }: { answers: LocalizedAnswers }): Promise<SetAnswersResult> => ({
      type: 'saved',
      answers: { ...answers },
      version: 'v1'
    }));
    let store!: ReturnType<typeof entityUserDataState>;
    cleanup = $effect.root(() => {
      store = entityUserDataState({
        answersLocked: () => false,
        commands: testContestantAppCommands(() => ({ updateAnswers })),
        dataWriter: () => ({}) as DataWriter,
        locale: () => 'en'
      });
    });
    const userData: EntityUserData<true> = {
      entity: { ...ENTITY, firstName: 'A', lastName: 'B', answers: {}, confirmed: false } as LocalizedEntityData,
      nominations: [],
      version: 'v0'
    };
    store.init(userData, USER);
    flushSync();
    const autosave = createAnswerAutosave({ userData: store });
    const order = new Array<string>();

    target = document.createElement('div');
    document.body.appendChild(target);
    const layout = mount(EntityLayoutHarness, {
      target,
      props: {
        onLeave: () => {
          order.push('leave');
          store.leaveEntity();
        },
        onText: (text: string) => {
          order.push('stage');
          autosave.stage('q1', { value: text });
        }
      }
    });
    flushSync();
    const textarea = target.querySelector('textarea');
    if (!textarea) throw new Error('No textarea');
    textarea.value = 'typed before leaving';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    unmount(layout);
    flushSync();
    await vi.runAllTimersAsync();

    expect(order).toEqual(['stage', 'leave']);
    expect(updateAnswers).toHaveBeenCalledTimes(1);
    expect(updateAnswers.mock.calls[0][0]).toMatchObject({
      target: ENTITY,
      answers: { q1: { value: 'typed before leaving' } }
    });
    expect(localStorage.getItem(editedAnswersKey(ENTITY, USER))).not.toContain('typed before leaving');
    expect(autosave.status('q1')).toBe('saved');
  });
});

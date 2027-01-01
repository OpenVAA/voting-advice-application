/**
 * `QuestionExtendedInfoButton` and its `questionInfoDrawer`: what a press opens in the drawer host, and that the drawer closes when the button comes to stand for another question.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import type { AnyQuestionVariant } from '@openvaa/data';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));

const { default: QuestionExtendedInfoButton } = await import('./QuestionExtendedInfoButton.svelte');

function question(id: string): AnyQuestionVariant {
  return { id, text: `Text of ${id}` } as AnyQuestionVariant;
}

const onOpen = vi.fn();
const onSectionExpand = vi.fn();
let unregister: () => void;
let teardown: () => void;

beforeEach(() => (unregister = drawerHost.register()));
afterEach(() => {
  teardown();
  unregister();
  vi.clearAllMocks();
});

/** Mount the button on the first question and press it. */
function open(): { question: AnyQuestionVariant } {
  const props = $state({ question: question('q1'), onOpen, onSectionExpand });
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(QuestionExtendedInfoButton, { target, props });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  target.querySelector('button')!.click();
  return props;
}

it('opens the info of the question and reports its use', () => {
  open();
  expect(drawerHost.current?.title()).toBe('Text of q1');
  expect(drawerHost.current?.props()).toMatchObject({
    question: { id: 'q1' },
    'data-testid': 'voter-questions-popup-info-modal'
  });
  expect(onOpen).toHaveBeenCalledOnce();
  (drawerHost.current?.props() as { onSectionExpand: (title: string) => void }).onSectionExpand('Terms');
  expect(onSectionExpand).toHaveBeenCalledExactlyOnceWith('Terms');
});

it('closes when the question changes', () => {
  const props = open();
  props.question = question('q2');
  flushSync();
  expect(drawerHost.current).toBeNull();
});

it('closes with the button', () => {
  open();
  teardown();
  flushSync();
  expect(drawerHost.current).toBeNull();
});

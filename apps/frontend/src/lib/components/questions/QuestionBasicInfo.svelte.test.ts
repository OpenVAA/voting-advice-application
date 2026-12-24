/**
 * `QuestionBasicInfo` — the info expander, and the pros and cons it shows when it is given the question.
 *
 * - Without `question` the expander holds the info alone.
 * - With a question that has arguments, `QuestionArguments` follows the info inside the expanded region, pros before cons.
 * - With a question without arguments, nothing is added.
 */

import { ARGUMENT_TYPE } from '@openvaa/app-shared';
import { OBJECT_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { QuestionArguments as QuestionArgumentsData } from '@openvaa/app-shared';
import type { QuestionBasicInfoProps } from './QuestionBasicInfo.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    locale: 'en',
    locales: ['en'],
    darkMode: false
  })
}));

const QuestionBasicInfo = (await import('./QuestionBasicInfo.svelte')).default;

const ARGUMENTS = '[data-testid="question-basic-info-arguments"]';
const INFO = '<p>Some info</p>';

/** A question fixture; `getCustomData` is `object.customData ?? {}`, so a plain object literal suffices. */
function question(args?: Array<QuestionArgumentsData>): NonNullable<QuestionBasicInfoProps['question']> {
  return {
    objectType: OBJECT_TYPE.SingleChoiceOrdinalQuestion,
    type: 'singleChoiceOrdinal',
    id: 'q1',
    text: 'A question',
    choices: [],
    getChoice: () => undefined,
    customData: args ? { arguments: args } : {}
  } as unknown as NonNullable<QuestionBasicInfoProps['question']>;
}

const WITH_ARGUMENTS = question([
  { type: ARGUMENT_TYPE.LikertCons, arguments: [{ content: 'Con line' }] },
  { type: ARGUMENT_TYPE.LikertPros, arguments: [{ content: 'Pro line' }] }
]);

let target: HTMLElement;
let teardown: Array<() => void> = [];

afterEach(() => {
  for (const stop of teardown.reverse()) stop();
  teardown = [];
});

/** Mount the component and expand it by clicking its toggle. The single seam every case goes through. */
function mountExpanded(props: Partial<QuestionBasicInfoProps> = {}): HTMLElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(QuestionBasicInfo, { target, props: { info: INFO, ...props } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  target.querySelector('button')!.click();
  flushSync();
  return target.querySelector<HTMLElement>('[aria-expanded="true"] + div')!;
}

/** Assert that the expanded region holds the info paragraph and nothing else. */
function expectInfoAlone(region: HTMLElement): void {
  expect(region.innerHTML).toContain(INFO);
  expect(target.querySelector(ARGUMENTS)).toBeNull();
  expect(region.children).toHaveLength(1);
  expect(region.children[0].outerHTML).toBe(INFO);
}

describe('QuestionBasicInfo arguments', () => {
  it('shows the info alone without a question', () => {
    expectInfoAlone(mountExpanded());
  });

  it('shows the pros and then the cons after the info inside the expanded region', async () => {
    const region = mountExpanded({ question: WITH_ARGUMENTS });
    const args = region.querySelector<HTMLElement>(ARGUMENTS);
    expect(args).not.toBeNull();
    expect(args!.classList).toContain('mt-lg');
    // The info comes before the arguments.
    const info = region.querySelector('p')!;
    expect(info.compareDocumentPosition(args!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const groups = [...args!.querySelectorAll<HTMLElement>('[data-testid^="voter-questions-argument-group-"]')].map(
      (el) => el.dataset.testid
    );
    expect(groups).toEqual(['voter-questions-argument-group-likertPros', 'voter-questions-argument-group-likertCons']);
    await expectNoAxeViolations(target);
  });

  it('adds nothing for a question without arguments', () => {
    expectInfoAlone(mountExpanded({ question: question() }));
  });
});

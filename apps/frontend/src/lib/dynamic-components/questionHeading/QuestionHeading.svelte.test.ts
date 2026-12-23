/**
 * `QuestionHeading` — what the pre-heading shows for each combination of `questions.showCategoryTags` and `questions.showQuestionNumber`.
 *
 * The subject is the third of twenty questions and the second of five in its category, so the overall number reads `3/20` and the in-category suffix `2/5`.
 *
 * - Tags off: `Question 3/20`, whatever `showQuestionNumber` says, with the pinned markup apart from the number span's test id.
 * - Tags on, setting off: the category tag carries the `2/5` suffix and no overall number is shown.
 * - Tags on, setting on: the tag has no suffix and the untagged `Question 3/20` markup follows it as direct children of the pre-heading.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toQuestionBlocks } from '#lib/contexts/utils/questionBlocks.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { FOCUS_ON_NAV_SELECTOR } from '#lib/utils/focusNavigationTarget.ts';
import type { AnyQuestionVariant } from '@openvaa/data';

/** The settings the faked app context answers with; replaced per test. */
const fake = vi.hoisted(() => ({
  appSettings: {} as Record<string, unknown>
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    appType: { current: 'voter' },
    t: (key: string) => key,
    get appSettings() {
      return fake.appSettings;
    },
    get dataRoot() {
      return { elections: [] };
    }
  })
}));

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    get selectedElections() {
      return [];
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { default: QuestionHeading } = await import('./QuestionHeading.svelte');

const NUMBER = '[data-testid="question-heading-number"]';
const TAG = '[data-testid="category-tag"]';

/** A category carrying what `CategoryTag` reads. */
function category(id: string) {
  return { id, name: `Category ${id}`, shortName: id, color: { normal: '#000000', dark: '#ffffff' } };
}

/** A question carrying what the heading reads. */
function question(id: string, cat: ReturnType<typeof category>): AnyQuestionVariant {
  return { id, text: `Question text ${id}`, category: cat, customData: {} } as unknown as AnyQuestionVariant;
}

/** Twenty questions: one in the first category, five in the second and fourteen in a third. */
const CATEGORIES = [category('c1'), category('c2'), category('c3')];
const BLOCKS: Array<Array<AnyQuestionVariant>> = [
  [question('q1', CATEGORIES[0])],
  Array.from({ length: 5 }, (_, i) => question(`q${i + 2}`, CATEGORIES[1])),
  Array.from({ length: 14 }, (_, i) => question(`q${i + 7}`, CATEGORIES[2]))
];
const QUESTION_BLOCKS = toQuestionBlocks(BLOCKS);
const SUBJECT = BLOCKS[1][1];

/**
 * The pinned pre-heading markup with tags off; the number span's test id is removed before comparing.
 */
const UNTAGGED_MARKUP = '<!----><!----> common.question <span class="text-secondary">3/20</span><!----><!---->';

let target: HTMLElement;
let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the heading with the two settings. The single seam every case goes through. */
function mountHeading({ tags, number }: { tags: boolean; number: boolean }): HTMLElement {
  fake.appSettings = {
    elections: { showElectionTags: false },
    questions: { showCategoryTags: tags, showQuestionNumber: number }
  };
  target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(QuestionHeading, {
    target,
    props: { question: SUBJECT, questionBlocks: QUESTION_BLOCKS }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target.querySelector('p')!;
}

describe('QuestionHeading question number', () => {
  it('shows the overall number with tags off and the setting off, in the pinned markup', async () => {
    const preHeading = mountHeading({ tags: false, number: false });
    expect(preHeading.textContent).toContain('common.question');
    const numbers = preHeading.querySelectorAll(NUMBER);
    expect(numbers).toHaveLength(1);
    expect(numbers[0].textContent).toBe('3/20');
    expect(preHeading.querySelector(TAG)).toBeNull();
    expect(preHeading.innerHTML.replace(' data-testid="question-heading-number"', '')).toBe(UNTAGGED_MARKUP);
    await expectNoAxeViolations(target);
  });

  it('renders the same markup with tags off whether the setting is on or off', async () => {
    const off = mountHeading({ tags: false, number: false }).innerHTML;
    const on = mountHeading({ tags: false, number: true });
    expect(on.innerHTML).toBe(off);
    await expectNoAxeViolations(target);
  });

  it('shows the in-category suffix and no overall number with tags on and the setting off', async () => {
    const preHeading = mountHeading({ tags: true, number: false });
    const tag = preHeading.querySelector(TAG)!;
    expect(tag.textContent?.trim()).toMatch(/2\/5$/);
    expect(preHeading.querySelector(NUMBER)).toBeNull();
    expect(preHeading.textContent).not.toContain('common.question');
    await expectNoAxeViolations(target);
  });

  it('shows the overall number after a suffix-less tag with tags on and the setting on', async () => {
    const preHeading = mountHeading({ tags: true, number: true });
    const tag = preHeading.querySelector(TAG)!;
    expect(tag.textContent?.trim()).toBe('Category c2');
    const number = preHeading.querySelector(NUMBER)!;
    expect(number).not.toBeNull();
    expect(number.textContent).toBe('3/20');
    // Both are direct children of the pre-heading: no wrapper alters its flex layout.
    expect(tag.parentElement).toBe(preHeading);
    expect(number.parentElement).toBe(preHeading);
    // The question label sits between the tag and the number.
    const between = document.createRange();
    between.setStartAfter(tag);
    between.setEndBefore(number);
    expect(between.toString().trim()).toBe('common.question');
    await expectNoAxeViolations(target);
  });
});

describe('QuestionHeading focus target', () => {
  it('nominates the heading with the question text alone, and not the group with the number', () => {
    mountHeading({ tags: false, number: false });
    const targets = target.querySelectorAll<HTMLElement>(FOCUS_ON_NAV_SELECTOR);
    expect(targets).toHaveLength(1);
    expect(targets[0].tagName).toBe('H1');
    expect(targets[0].textContent?.trim()).toBe(SUBJECT.text);
    targets[0].focus();
    expect(document.activeElement).toBe(targets[0]);
  });
});

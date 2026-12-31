/**
 * `NumberScaleInput`, mounted for real: which answers it draws, what is read out and which ends of the scale are named.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { entityStub } from './__tests__/entityStub';
import type { NumberScaleInputProps } from './NumberScaleInput.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      key === 'questions.answers.yourAnswer' ? 'You' : `You & ${params?.other}`
  })
}));

const NumberScaleInput = (await import('./NumberScaleInput.svelte')).default;

const question = { id: 'q', text: 'Share?', min: 0, max: 50 } as NumberScaleInputProps['question'];

let target: HTMLElement;
let component: ReturnType<typeof mount>;

afterEach(() => {
  unmount(component);
  target.remove();
});

function render(props: Partial<NumberScaleInputProps>) {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(NumberScaleInput, { target, props: { question, mode: 'display', ...props } });
  flushSync();
}

function find(testId: string): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
}

/** The rows of the list of values, without the initials that the names repeat. */
function listed(): Array<string | undefined> {
  return [...target.querySelectorAll('[data-testid="number-scale-values"] li')].map((row) => {
    const copy = row.cloneNode(true) as HTMLElement;
    for (const marker of copy.querySelectorAll('[aria-hidden]')) marker.remove();
    return copy.textContent?.replace(/\s+/g, ' ').trim();
  });
}

function texts(): Array<string | undefined> {
  return [...target.querySelectorAll('span')].map((s) => s.textContent?.trim());
}

describe('NumberScaleInput in display mode', () => {
  it('draws both answers, their values listed in ascending order, and no slider', async () => {
    render({ value: 35, compare: [{ entity: entityStub('Ann Berg'), value: 20 }] });
    expect(find('number-scale-voter-marker')).toHaveLength(1);
    expect(find('number-scale-entity-marker').map((m) => m.textContent?.trim())).toEqual(['AB']);
    expect(listed()).toEqual(['Ann Berg 20', 'You 35']);
    expect(target.querySelector('input')).toBeNull();
    expect(target.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Share?');
    await expectNoAxeViolations(target);
  });

  it('lists the voter first among equal answers', () => {
    render({ value: 20, compare: [{ entity: entityStub('Ann Berg'), value: 20 }] });
    expect(listed()).toEqual(['You 20', 'Ann Berg 20']);
  });

  it('draws answers that would cover each other one below another', () => {
    render({ compare: [30, 10, 12, 11].map((value) => ({ entity: entityStub(`P${value}`), value })) });
    const levels = find('number-scale-entity-marker').map(({ style }) => /\+ (\d) \*/.exec(style.top)?.[1]);
    expect(levels).toEqual(['0', '1', '2', '0']);
    expect(find('number-scale-voter-marker')).toHaveLength(0);
  });

  it('draws the only answer there is, zero included, with its value under it', () => {
    render({ value: 0 });
    expect(find('number-scale-voter-marker')).toHaveLength(1);
    expect(find('number-scale-values')).toHaveLength(0);
    expect(texts()).toContain('You');
    expect(texts().filter((text) => text === '0')).toHaveLength(1);
  });

  it('leaves out the name of an end that the only answer stands on', () => {
    render({ value: 50 });
    expect(texts().filter((text) => text === '50')).toHaveLength(1);
    expect(texts()).toContain('0');
  });
});

describe('NumberScaleInput in answer mode with the answers of others', () => {
  it('moves the voter’s mark and value with the slider', async () => {
    render({ mode: 'answer', value: 10, compare: [{ entity: entityStub('Ann Berg'), value: 20 }] });
    expect(listed()).toEqual(['You 10', 'Ann Berg 20']);
    const slider = target.querySelector<HTMLInputElement>('input[type="range"]')!;
    slider.value = '30';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(listed()).toEqual(['Ann Berg 20', 'You 30']);
    await expectNoAxeViolations(target);
  });

  it('draws no mark for the voter before they answer', () => {
    render({ mode: 'answer', compare: [{ entity: entityStub('Ann Berg'), value: 20 }] });
    expect(find('number-scale-voter-marker')).toHaveLength(0);
    expect(listed()).toEqual(['Ann Berg 20']);
  });
});

describe('NumberScaleInput in answer mode before an answer', () => {
  function thumb(): string {
    return target.querySelector<HTMLInputElement>('input[type="range"]')!.style.getPropertyValue('--range-thumb');
  }

  it('sets the thumb off from the line where that is drawn thin', () => {
    render({ mode: 'answer', size: 'compact' });
    expect(thumb()).toBe('var(--color-secondary)');
  });

  it('leaves the thumb of an answer in its own colour', () => {
    render({ mode: 'answer', size: 'compact', value: 10 });
    expect(thumb()).toBe('');
  });
});

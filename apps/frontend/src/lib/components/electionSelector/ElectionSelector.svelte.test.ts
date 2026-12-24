/**
 * `ElectionSelector` with unavailable elections and per-election notes: a disabled option is never selected, its note is linked from its checkbox and kept out of its label, and the single-option rule counts the selectable options.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Id } from '@openvaa/core';
import type { Election } from '@openvaa/data';
import type { Component } from 'svelte';

const { ElectionSelector } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Minimal stand-ins for the elections the selector reads. */
function electionsOf(...ids: Array<string>): Array<Election> {
  return ids.map((id) => ({ id, name: `Election ${id}` }) as unknown as Election);
}

/** Mount the selector and return its target and a getter for the bound selection. */
function render(props: Record<string, unknown>): { target: HTMLElement; selected: () => Array<Id> } {
  const target = document.body.appendChild(document.createElement('div'));
  let selected: Array<Id> = (props.selected as Array<Id>) ?? [];
  const mounted = mount(ElectionSelector as Component<never>, {
    target,
    props: {
      ...props,
      get selected() {
        return selected;
      },
      set selected(value: Array<Id>) {
        selected = value;
      }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return { target, selected: () => selected };
}

function checkbox(target: HTMLElement, id: string): HTMLInputElement {
  return target.querySelector<HTMLInputElement>(`input[value="${id}"]`)!;
}

/** The elements a checkbox's `aria-describedby` names. */
function describedBy(target: HTMLElement, input: HTMLInputElement): Array<Element> {
  return (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => target.querySelector(`[id="${id}"]`)!);
}

describe('ElectionSelector', () => {
  it('disables an unavailable election and links its note from outside the label', () => {
    const { target } = render({
      elections: electionsOf('e1', 'e2', 'e3'),
      optionNotes: { e2: { unavailable: 'No candidates yet' } }
    });
    const e2 = checkbox(target, 'e2');
    expect(e2.disabled).toBe(true);
    expect(checkbox(target, 'e1').disabled).toBe(false);
    expect(checkbox(target, 'e3').disabled).toBe(false);

    const [note] = describedBy(target, e2);
    expect(note.tagName).toBe('P');
    expect(note.textContent?.trim()).toBe('No candidates yet');
    expect(note.getAttribute('data-testid')).toBe('election-selector-option-unavailable');
    expect(note.closest('label')).toBeNull();

    const label = e2.closest('label')!;
    expect(label.textContent?.trim()).toBe('Election e2');
    expect(label.classList.contains('cursor-default')).toBe(true);
    expect(label.querySelector('span')?.classList.contains('text-secondary')).toBe(true);
    expect(checkbox(target, 'e1').hasAttribute('aria-describedby')).toBe(false);
  });

  it('keeps an election disabled when its unavailable note is empty', () => {
    const { target } = render({
      elections: electionsOf('e1', 'e2', 'e3'),
      optionNotes: { e2: { unavailable: '' } }
    });
    expect(checkbox(target, 'e2').disabled).toBe(true);
    expect(checkbox(target, 'e1').disabled).toBe(false);
  });

  it('keeps the elections in their order', () => {
    const { target } = render({
      elections: electionsOf('e1', 'e2', 'e3'),
      optionNotes: { e1: { unavailable: 'No candidates yet' } }
    });
    expect(
      [...target.querySelectorAll<HTMLInputElement>('[data-testid="election-selector-option"]')].map((i) => i.value)
    ).toEqual(['e1', 'e2', 'e3']);
  });

  it('selects and locks the only selectable election', () => {
    const { target, selected } = render({
      elections: electionsOf('e1', 'e2'),
      optionNotes: { e2: { unavailable: 'No candidates yet' } }
    });
    expect(selected()).toEqual(['e1']);
    expect(checkbox(target, 'e1').disabled).toBe(true);
    expect(checkbox(target, 'e1').closest('label')?.classList.contains('pointer-events-none')).toBe(true);
    expect(selected()).not.toContain('e2');
  });

  it('links a few-nominations warning, and both notes when an election has both', () => {
    const { target } = render({
      elections: electionsOf('e1', 'e2', 'e3'),
      optionNotes: {
        e1: { warnings: ['Only a few candidates are standing.'] },
        e3: { unavailable: 'No candidates yet', warnings: ['Only a few parties are standing.'] }
      }
    });
    const [warning] = describedBy(target, checkbox(target, 'e1'));
    expect(warning.getAttribute('data-testid')).toBe('election-selector-option-warning');
    expect(warning.textContent?.trim()).toBe('Only a few candidates are standing.');
    expect(warning.previousElementSibling?.tagName).toBe('LABEL');

    const notes = describedBy(target, checkbox(target, 'e3'));
    expect(notes.map((n) => n.getAttribute('data-testid'))).toEqual([
      'election-selector-option-unavailable',
      'election-selector-option-warning'
    ]);
    expect(new Set(notes.map((n) => n.id)).size).toBe(2);
  });

  it('renders no option rows without notes, and the same markup for empty ones', () => {
    const elections = electionsOf('e1', 'e2');
    const plain = render({ elections }).target.innerHTML;
    const empty = render({ elections, optionNotes: {} }).target.innerHTML;
    expect(empty.replace(/name="[^"]*"/g, '')).toBe(plain.replace(/name="[^"]*"/g, ''));
    expect(plain).not.toContain('election-selector-option-row');
  });

  it('passes axe with an unavailable election and its note', async () => {
    const { target } = render({
      elections: electionsOf('e1', 'e2', 'e3'),
      optionNotes: { e2: { unavailable: 'No candidates yet' } }
    });
    await expectNoAxeViolations(target);
  });

  it('passes axe with a few-nominations warning', async () => {
    const { target } = render({
      elections: electionsOf('e1', 'e2'),
      optionNotes: { e1: { warnings: ['Only a few candidates are standing.'] } }
    });
    await expectNoAxeViolations(target);
  });
});

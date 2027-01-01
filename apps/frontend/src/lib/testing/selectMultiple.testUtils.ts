/**
 * Drives a `select-multiple` `Input` in a mounted component: what its open list offers, choosing an option and removing a selected one.
 */

import { flushSync, tick } from 'svelte';

function optionsOf(combobox: HTMLElement): Array<HTMLElement> {
  const list = document.getElementById(combobox.getAttribute('aria-controls') ?? '');
  return [...(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
}

/**
 * Open the list of a `select-multiple` input.
 * @param combobox - The input's combobox.
 * @returns The labels of the options offered.
 */
export function offeredOptions(combobox: HTMLElement): Array<string | undefined> {
  // jsdom does not lay out, and has no `scrollIntoView`, which moving the highlight calls.
  Element.prototype.scrollIntoView ??= () => undefined;
  combobox.focus();
  combobox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  flushSync();
  return optionsOf(combobox).map((option) => option.textContent?.trim());
}

/**
 * Choose an option of a `select-multiple` input.
 * @param combobox - The input's combobox.
 * @param label - The option's label.
 */
export async function pickOption(combobox: HTMLElement, label: string): Promise<void> {
  offeredOptions(combobox);
  const option = optionsOf(combobox).find((candidate) => candidate.textContent?.trim() === label);
  if (!option) throw new Error(`No option "${label}" is offered`);
  option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  option.click();
  flushSync();
  await tick();
  flushSync();
}

/**
 * Remove a selected option of a `select-multiple` input.
 * @param container - The input's container.
 * @param label - The option's label.
 */
export async function removeSelected(container: ParentNode, label: string): Promise<void> {
  const rows = [...container.querySelectorAll<HTMLElement>('[data-testid="input-option-selected"]')];
  const row = rows.find((candidate) => candidate.textContent?.trim() === label);
  const remove = row?.closest('li')?.querySelector<HTMLElement>('[data-testid="input-option-remove"]');
  if (!remove) throw new Error(`No selected option "${label}" to remove`);
  remove.click();
  flushSync();
  await tick();
  flushSync();
}

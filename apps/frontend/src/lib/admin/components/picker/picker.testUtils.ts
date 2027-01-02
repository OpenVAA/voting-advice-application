/**
 * Drives a `Picker` in a mounted component: what its open list offers, choosing an option and removing a chosen one. The test calls `mockLayout` first.
 */

import { press, settle } from '../popup/popup.testUtils';

/**
 * The text box of a picker.
 * @param picker - The picker's wrapper.
 */
export function pickerInput(picker: ParentNode): HTMLInputElement {
  return picker.querySelector<HTMLInputElement>('[role="combobox"]')!;
}

/**
 * Open a picker, read its list and close it.
 * @param picker - The picker's wrapper.
 * @returns The labels of the options offered.
 */
export async function offeredOptions(picker: ParentNode): Promise<Array<string | undefined>> {
  await openList(picker);
  const labels = listedOptions().map((option) => option.textContent?.trim());
  await press('Escape');
  return labels;
}

/**
 * Choose an option of a picker, or take back one that is chosen, and close its list.
 * @param picker - The picker's wrapper.
 * @param label - The option's label.
 */
export async function pickOption(picker: ParentNode, label: string): Promise<void> {
  await openList(picker);
  const option = listedOptions().find((candidate) => candidate.textContent?.trim() === label);
  if (!option) throw new Error(`No option "${label}" is offered`);
  option.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse' }));
  await settle();
  await press('Escape');
}

/**
 * Remove a chosen option of a picker.
 * @param picker - The picker's wrapper.
 * @param label - The option's label.
 */
export async function removeChosen(picker: ParentNode, label: string): Promise<void> {
  const chosen = [...picker.querySelectorAll('li')].find((candidate) => candidate.textContent?.trim() === label);
  const remove = chosen?.querySelector('button');
  if (!remove) throw new Error(`No chosen option "${label}" to remove`);
  remove.click();
  await settle();
}

async function openList(picker: ParentNode): Promise<void> {
  pickerInput(picker).focus();
  await press('ArrowDown');
}

function listedOptions(): Array<HTMLElement> {
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')];
}

/**
 * `ActionMenu.svelte`, mounted for real: its links and buttons, a disabled action with its reason, and the focus after Escape.
 */

import { mount, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { ActionMenu } from './index';
import { mockLayout, press, settle } from '../popup/popup.testUtils';

let component: ReturnType<typeof mount> | undefined;

beforeAll(() => mockLayout());

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

function byTestId(id: string): HTMLElement | null {
  return document.querySelector(`[data-testid="${id}"]`);
}

/** Render a menu of a link, a button and a disabled action, and open it from the keyboard. */
async function open(onSelect = vi.fn()): Promise<HTMLElement> {
  const items = [
    { label: 'Edit', href: '/edit', testId: 'edit' },
    { label: 'Duplicate', onSelect, testId: 'duplicate' },
    { label: 'Delete', disabled: true, disabledReason: 'It is in use', onSelect, danger: true, testId: 'delete' }
  ];
  component = mount(ActionMenu, {
    target: document.body,
    props: { label: 'Actions of Oak', items, 'data-testid': 'menu' }
  });
  const trigger = byTestId('menu')!;
  trigger.focus();
  await press('Enter');
  return trigger;
}

describe('ActionMenu', () => {
  it('is a button with its name, which opens links and actions', async () => {
    const onSelect = vi.fn();
    const trigger = await open(onSelect);
    expect(trigger.getAttribute('aria-label')).toBe('Actions of Oak');
    expect(byTestId('edit')?.getAttribute('href')).toBe('/edit');
    await expectNoAxeViolations(document.body);
    byTestId('duplicate')!.click();
    await settle();
    expect(onSelect).toHaveBeenCalledOnce();
    expect(byTestId('duplicate')).toBeNull();
  });

  it('says why an action is disabled and does not run it', async () => {
    const onSelect = vi.fn();
    await open(onSelect);
    const item = byTestId('delete')!;
    expect(item.getAttribute('aria-disabled')).toBe('true');
    expect(item.textContent).toContain('It is in use');
    item.click();
    await settle();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('lets the keyboard reach a disabled action, which Enter does not run', async () => {
    const onSelect = vi.fn();
    await open(onSelect);
    const item = byTestId('delete')!;
    for (let presses = 0; presses < 3 && document.activeElement !== item; presses++) await press('ArrowDown');
    expect(document.activeElement).toBe(item);
    expect(item.getAttribute('aria-disabled')).toBe('true');
    await press('Enter');
    expect(onSelect).not.toHaveBeenCalled();
    expect(byTestId('delete')).not.toBeNull();
  });

  it('closes on Escape and gives the focus back', async () => {
    const trigger = await open();
    await press('Escape');
    expect(byTestId('edit')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

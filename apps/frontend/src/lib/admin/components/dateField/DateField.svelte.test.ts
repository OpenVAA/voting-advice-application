/**
 * `DateField.svelte`: the parts' order and names by locale, typing, the calendar, the posted value and clearing.
 */

import { mount, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout, press, settle } from '../popup/popup.testUtils';
import type { DateFieldProps } from './DateField.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
const ctx = { t, locale: 'en' };

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ctx }));

const DateField = (await import('./DateField.svelte')).default;

let teardown: Array<() => void> = [];

beforeAll(() => {
  mockLayout();
  // The library writes its announcements with `innerText`, which jsdom lacks.
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    set(this: HTMLElement, text: string) {
      this.textContent = text;
    }
  });
});

afterEach(async () => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  ctx.locale = 'en';
  await settle();
});

async function render(props: Partial<DateFieldProps> = {}): Promise<HTMLElement> {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(DateField, { target, props: { label: 'Election day', id: 'd', name: 'date', ...props } });
  await settle();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function parts(target: HTMLElement): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>('[role="spinbutton"]')];
}
/** The texts of the library's live regions. */
function announced(): Array<string | null> {
  return [...document.querySelectorAll('[data-bits-announcer] [aria-live] > *')].map(({ textContent }) => textContent);
}
function posted(target: HTMLElement): string | undefined {
  return target.querySelector<HTMLInputElement>('input[type="hidden"][name="date"]')?.value;
}

describe('DateField', () => {
  it.each([
    ['en', ['month', 'day', 'year']],
    ['fi', ['päivä', 'kuukausi', 'vuosi']]
  ])('names and orders the parts as %s does', async (locale, names) => {
    ctx.locale = locale;
    const target = await render({ value: '2027-04-18', hint: 'A hint' });
    expect(parts(target).map((part) => part.getAttribute('aria-label'))).toEqual(names);
    expect(parts(target)[0].id).toBe('d');
    expect(parts(target)[0].getAttribute('aria-describedby')).toBe('d-hint');
    await expectNoAxeViolations(target);
  });

  it('is empty until every part is typed, then posts an ISO date and tells the form', async () => {
    ctx.locale = 'fi';
    const onChange = vi.fn();
    const target = await render({ onChange });
    const formHeard = vi.fn();
    target.addEventListener('change', formHeard);
    expect(parts(target)[0].getAttribute('aria-valuetext')).toBe('adminApp.components.dateField.empty');
    parts(target)[0].focus();
    for (const key of ['1', '8']) await press(key);
    for (const key of ['0', '4']) await press(key);
    expect(posted(target)).toBe('');
    for (const key of ['2', '0', '2', '7']) await press(key);
    expect(posted(target)).toBe('2027-04-18');
    expect(onChange).toHaveBeenLastCalledWith('2027-04-18');
    expect(formHeard).toHaveBeenCalled();
  });

  it('chooses a date from the calendar by keyboard, without violations while it is open', async () => {
    const target = await render({ value: '2027-04-18' });
    target.querySelector<HTMLElement>('button[aria-label^="adminApp.components.dateField.open"]')!.click();
    await settle();
    expect(document.activeElement?.getAttribute('data-value')).toBe('2027-04-18');
    await expectNoAxeViolations(document.body);
    await press('ArrowRight');
    await press('Enter');
    expect(posted(target)).toBe('2027-04-19');
    expect(document.querySelector('[role="grid"]')).toBeNull();
  });

  it('names an emptied part in the words of the interface, and announces no English one', async () => {
    const target = await render({ value: '2027-04-08' });
    parts(target)[0].focus();
    await press('Backspace');
    expect(parts(target)[0].getAttribute('aria-valuetext')).toBe('adminApp.components.dateField.empty');
    expect(announced()).not.toContain('Empty');
  });

  it('announces a day chosen in the calendar in the words of the interface, the same day as well', async () => {
    ctx.locale = 'fi';
    const target = await render({ value: '2027-04-18' });
    for (const [key, day] of [
      ['ArrowRight', 19],
      ['Shift', 19]
    ] as const) {
      target.querySelector<HTMLElement>('button[aria-label^="adminApp.components.dateField.open"]')!.click();
      await settle();
      await press(key);
      await press('Enter');
      expect(announced().at(-1)).toMatch(
        new RegExp(`^adminApp\\.components\\.dateField\\.selected\\{"date":".*${day}\\. huhtikuuta 2027"\\}$`)
      );
    }
    expect(announced().join()).not.toContain('Selected Date');
  });

  it('refuses a date outside its bounds in the calendar', async () => {
    const target = await render({ value: '2027-04-18', min: '2027-04-10' });
    target.querySelector<HTMLElement>('button[aria-label^="adminApp.components.dateField.open"]')!.click();
    await settle();
    const day = document.querySelector<HTMLElement>('[data-bits-day][data-value="2027-04-09"]')!;
    expect(day.getAttribute('aria-disabled')).toBe('true');
  });

  it('clears an optional date and offers no clearing of a required one', async () => {
    const target = await render({ value: '2027-04-18' });
    target.querySelector<HTMLElement>('button[aria-label^="adminApp.components.dateField.clear"]')!.click();
    await settle();
    expect(posted(target)).toBe('');
    expect(document.activeElement).toBe(parts(target)[0]);
    const required = await render({ value: '2027-04-18', required: true });
    expect(required.querySelector('button[aria-label^="adminApp.components.dateField.clear"]')).toBeNull();
  });

  it('reads a malformed value as empty and posts nothing while disabled', async () => {
    const malformed = await render({ value: 'soon' });
    expect(parts(malformed)[0].getAttribute('aria-valuetext')).toBe('adminApp.components.dateField.empty');
    const disabled = await render({ value: '2027-04-18', disabled: true });
    expect(posted(disabled)).toBeUndefined();
  });
});

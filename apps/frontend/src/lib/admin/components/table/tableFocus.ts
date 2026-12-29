import { GROUP_PREFIX } from './tableDrop';

/**
 * Give focus to the menu of a row or a group of an `AdminTable`, such as after its own action moved it.
 * @param id - The row's id, or the group's.
 * @param kind - Which of the two it is.
 * @returns Whether it is shown and has a menu.
 */
export function focusTableMenu(id: string, kind: 'row' | 'group' = 'row'): boolean {
  const key = kind === 'group' ? GROUP_PREFIX + id : id;
  const entry = [...document.querySelectorAll<HTMLElement>('tr[data-entry]')].find((tr) => tr.dataset.entry === key);
  const menu = entry?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
  menu?.focus();
  return !!menu;
}

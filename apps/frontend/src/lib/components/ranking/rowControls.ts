/**
 * Finding and focusing the buttons `RowButtons` renders for the rows of an ordered list.
 */

/** A direction in which a row can be moved. */
export type MoveDirection = 'up' | 'down';

/**
 * Focus the move button of `direction` of the row at `index`, or its other one when that one is disabled.
 * @param direction - The direction of the button that was pressed.
 */
export function focusMoveButton(root: HTMLElement | undefined, index: number, direction: MoveDirection): void {
  firstRowButton(root, index, direction === 'up' ? ['up', 'down'] : ['down', 'up'])?.focus();
}

/**
 * The first enabled button of the row at `index` that is there among `actions`.
 * @param actions - The buttons to try, in order. @default Move up, Move down, Remove
 */
export function firstRowButton(
  root: HTMLElement | undefined,
  index: number,
  actions: ReadonlyArray<MoveDirection | 'remove'> = ['up', 'down', 'remove']
): HTMLButtonElement | undefined {
  return actions.map((action) => rowButton(root, index, action)).find((button) => button && !button.disabled);
}

/**
 * The button of the row at `index`, as rendered now.
 * @param root - The element that holds the list.
 */
export function rowButton(
  root: HTMLElement | undefined,
  index: number,
  action: MoveDirection | 'remove'
): HTMLButtonElement | undefined {
  const selector = action === 'remove' ? '[data-remove]' : `[data-move="${action}"]`;
  return root?.querySelector<HTMLButtonElement>(`${selector}[data-index="${index}"]`) ?? undefined;
}

import { afterEach, describe, expect, it } from 'vitest';
import { firstRowButton, focusMoveButton, rowButton } from './rowControls';

function render(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

function row(index: number, { up = '', down = '' } = {}): string {
  return `<button data-move="up" data-index="${index}" ${up}></button><button data-move="down" data-index="${index}" ${down}></button><button data-remove data-index="${index}"></button>`;
}

afterEach(() => (document.body.innerHTML = ''));

describe('rowButton', () => {
  it('finds the button of a row and an action', () => {
    const root = render(row(0) + row(1));
    const button = rowButton(root, 1, 'remove');
    expect(button?.dataset).toMatchObject({ index: '1', remove: '' });
    expect(rowButton(root, 2, 'remove')).toBeUndefined();
    expect(rowButton(undefined, 0, 'up')).toBeUndefined();
  });
});

describe('firstRowButton', () => {
  it('passes over disabled buttons', () => {
    const root = render(row(0, { up: 'disabled', down: 'disabled' }));
    expect(firstRowButton(root, 0)).toBe(rowButton(root, 0, 'remove'));
  });
});

describe('focusMoveButton', () => {
  it('focuses the button of the pressed direction while it is enabled', () => {
    const root = render(row(0));
    focusMoveButton(root, 0, 'down');
    expect(document.activeElement).toBe(rowButton(root, 0, 'down'));
  });

  it('focuses the other button when the pressed one is disabled', () => {
    const root = render(row(0, { up: 'disabled' }));
    focusMoveButton(root, 0, 'up');
    expect(document.activeElement).toBe(rowButton(root, 0, 'down'));
  });
});

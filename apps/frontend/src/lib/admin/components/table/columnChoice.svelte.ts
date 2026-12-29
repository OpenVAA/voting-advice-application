import { onMount } from 'svelte';

/** The columns a user has chosen to see or not, by id. A column that is not in it is shown as the table has it. */
export type ColumnChoice = Readonly<Record<string, boolean>>;

/**
 * Hold a user's choice of a table's columns, kept for the browser session.
 *
 * Call it while a component initialises. The stored choice is read once mounted, so the first render is the server's.
 * @param key - The name the choice is stored under; without one it lasts as long as the table.
 * @returns The choice, and its setter.
 */
export function createColumnChoice(key: () => string | undefined): { current: ColumnChoice } {
  let choice = $state.raw<ColumnChoice>({});

  onMount(() => {
    if (!key()) return;
    try {
      choice = JSON.parse(sessionStorage.getItem(storeKey(key()!)) ?? '{}');
    } catch {
      // An unreadable choice counts as none.
    }
  });

  return {
    get current() {
      return choice;
    },
    set current(next) {
      choice = next;
      if (!key()) return;
      try {
        sessionStorage.setItem(storeKey(key()!), JSON.stringify(next));
      } catch {
        // Without storage the choice lasts as long as the table.
      }
    }
  };
}

function storeKey(key: string): string {
  return `adminApp-columns-${key}`;
}

import { SvelteSet } from 'svelte/reactivity';

/**
 * Something on an Admin page that holds changes not yet saved, such as a form.
 */
export interface UnsavedWork {
  /** Whether there are unsaved changes now. It runs inside tracking scopes, so it must not throw and must not write state. */
  isDirty(): boolean;
  /** Bring the work into view, because the user chose to stay. */
  keep?(): void;
  /** Let go of the changes, because the session that held them has ended. */
  discard?(): void;
}

// Filled in `onMount` alone, which the server never runs, so nothing of one visitor reaches another.
const works = new SvelteSet<UnsavedWork>();

/**
 * Make unsaved work known to the Admin App's one leave guard. Call it in `onMount` and return its result as the cleanup.
 * @param work - The work.
 * @returns The function that removes it.
 */
export function registerUnsavedWork(work: UnsavedWork): () => void {
  works.add(work);
  return () => {
    works.delete(work);
  };
}

/**
 * Whether any registered work holds unsaved changes.
 * @returns `true` while one does.
 */
export function hasUnsavedWork(): boolean {
  return dirtyWorks().length > 0;
}

/**
 * Bring the first work with unsaved changes into view.
 */
export function keepUnsavedWork(): void {
  dirtyWorks()[0]?.keep?.();
}

/**
 * Tell every work with unsaved changes to let go of them.
 */
export function discardUnsavedWork(): void {
  for (const work of dirtyWorks()) work.discard?.();
}

function dirtyWorks(): Array<UnsavedWork> {
  return [...works].filter((work) => work.isDirty());
}

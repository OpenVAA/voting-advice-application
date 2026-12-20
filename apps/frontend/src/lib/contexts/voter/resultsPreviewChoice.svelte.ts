import { sessionStorageState } from '../utils/persistedState.svelte';

/**
 * The voter's own open or closed choice for the results preview on the question pages.
 */
export interface ResultsPreviewChoice {
  /** `true` when the voter opened the preview, `false` when they closed it, `null` when they have not chosen. A reactive read. */
  readonly current: boolean | null;
  /** Store the voter's choice for the rest of the session. */
  set(open: boolean): void;
  /** Forget the choice, so the preview follows its setting again. */
  reset(): void;
}

/**
 * Create the voter's open or closed choice for the results preview, kept in `sessionStorage` under `voterContext-resultsPreviewOpen`. A stored value that is not a boolean reads as `null`.
 * @returns The choice handle.
 */
export function resultsPreviewChoice(): ResultsPreviewChoice {
  const stored = sessionStorageState<boolean | null>('voterContext-resultsPreviewOpen', null);
  return {
    get current() {
      const value: unknown = stored.current;
      return typeof value === 'boolean' ? value : null;
    },
    set: (open: boolean) => stored.set(open),
    reset: () => stored.set(null)
  };
}

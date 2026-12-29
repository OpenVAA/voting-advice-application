/**
 * What applying a preview did.
 * - `applied`: the change was made. `languages` says whether it was one of the project's languages, and `counts` how many rows an import created and updated.
 * - `gone`: there is no such preview: it was applied, a newer one replaced it, or it is more than an hour old.
 * - `changed`: something the change depends on has changed since the preview, and nothing was changed.
 */
export type ApplyPreviewOutcome =
  | { type: 'applied'; languages: boolean; counts: { created: number; updated: number } | null }
  | { type: 'gone' }
  | { type: 'changed' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/** What became of a change that was tried for a program: it was kept as a preview, or refused for a reason that only a program is refused for. */
export type LatestPreview = { type: 'saved'; id: string } | { type: 'tooLarge' } | { type: 'changesOpinions' };

import type { ParseIssue } from '#lib/api/base/parseIssue.type.ts';

/**
 * Where a JSONB value came from, carried into the parse-failure record so the report names the read rather than just its shape.
 *
 * Only a column name and a row id are ever carried. The offending value is deliberately absent: a `custom_data` or `answers` blob is author-supplied content, and copying it into a log record would move it into a sink that was never in scope for it.
 *
 * Declared here rather than in `./parseJsonbColumn` on purpose: this module is the seam every read path depends on, so it depends on nothing inside the adapter itself. Both parse helpers take this type.
 */
export type ParseSource = {
  /** The `table.column` the value was read from. */
  column: string;
  /** The id of the row the value belongs to, when the read has one to hand. */
  id?: string | null;
};

/**
 * The result of validating one JSONB value at the adapter boundary.
 *
 * Three statuses, never an empty value that means two things:
 * - `absent` — the column held `null`/`undefined`. Absence is not a failure and emits no record.
 * - `ok` — the whole value parsed.
 * - `malformed` — it did not. `value` carries the re-parsed survivor when partial-preserve saved one and `undefined` when nothing could be preserved; `issues` always names what was rejected.
 *
 * `absent` and `malformed` are distinguishable WITHOUT any narrowing helper: a consumer that does nothing special still sees two different `status` literals, where a degrade-to-empty would make them the same VALUE at every call site.
 *
 * The field names are load-bearing rather than stylistic. `status` rather than `type`, because `type` is already the discriminant on `DataApiActionResult` (`#lib/api/base/actionResult.type.ts`) and on every entity variant, and reusing it invites a comparison typo that typechecks against the wrong union. `value` rather than `data`, because `data` is the Supabase destructuring name in every adapter method. `issues` rather than `errors`, because it matches zod's own `error.issues` and is the identifier a lint guard selector keys on — renaming it silently weakens that guard.
 *
 * The `issues?: undefined` and `value?: undefined` members on the arms that do not carry them are deliberate: TypeScript allows a property access when every arm declares it, so `outcome.issues` is readable without narrowing. That is what keeps the ten `parseImageColumn` call sites from each needing a type guard just to compile.
 *
 * This is a plain object union, deliberately not a `class`. The value crosses SvelteKit's `devalue` load-data serialization boundary, where a constructed instance does not survive and a plain object does, and the Instance Checks note of `CLAUDE.md` records prior `instanceof` trouble in this repository (commit `87efe19a`). It is not a two-state `Result`-alike either: the point of the type is that `absent` is a THIRD state and not an error.
 */
export type ParseOutcome<TValue> =
  | { status: 'ok'; value: TValue; issues?: undefined }
  | { status: 'absent'; value?: undefined; issues?: undefined }
  | { status: 'malformed'; value: TValue | undefined; issues: Array<ParseIssue> };

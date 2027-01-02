import type { z } from 'zod';

/**
 * The error vocabulary of the interchange formats: every code its parse, its table form and the CSV reader can answer, and the mapping of zod's own issues onto it.
 *
 * An issue carries a code, a path and, where they help, parameters; it never carries an English message, so each consumer renders the codes in its user's language.
 */

/**
 * Every code an interchange issue can carry, grouped as follows.
 * - envelope: `not_an_object`, `unsupported_format`, `unsupported_version`
 * - shape: `invalid_type`, `invalid_value`, `out_of_range`, `invalid_format`, `unknown_key`, `forbidden_key`, `null_value`, `invalid_locale`, `empty_external_id`
 * - references: `uuid_reference`, `duplicate_external_id`, `duplicate_reference`
 * - per question type: `choices_required`, `choices_not_allowed`, `too_few_choices`, `duplicate_choice_id`, `blank_choice_id` (a choice id that is blank), `invalid_selection_bounds`, `missing_normalizable_value`, `zero_value_range` (an ordinal question's choice values, or a number question's `min` and `max`, that are all equal), `scale_not_monotonic` (an ordinal question's choice values that do not all rise or all fall from each choice to the next)
 * - stored rows: `missing_external_id`, `unresolved_reference`, `image_omitted` (a notice, not a refusal)
 * - table form: `missing_column`, `unknown_column`, `duplicate_column`, `ragged_row`, `unknown_kind`, `cell_not_allowed_for_kind`, `invalid_json_cell`, `invalid_boolean`, `invalid_integer`, `invalid_number`, `missing_version`, `mixed_versions`
 * - CSV: `not_utf8`, `unclosed_quote`
 * - import: `conflicting_value` (a JSON cell and a dotted column give one path different values), `unknown_choice_id` (a dotted choice column names an id the row neither stores nor declares), `clear_required` (the clear token on a value that cannot be empty), `clear_not_allowed` (the clear token where clearing is not offered, and anywhere in a document read whole), `near_clear_token` (the clear token apart from case or surrounding spaces)
 */
export const INTERCHANGE_ERROR_CODES = [
  'not_an_object',
  'unsupported_format',
  'unsupported_version',
  'invalid_type',
  'invalid_value',
  'out_of_range',
  'invalid_format',
  'unknown_key',
  'forbidden_key',
  'null_value',
  'invalid_locale',
  'empty_external_id',
  'uuid_reference',
  'duplicate_external_id',
  'duplicate_reference',
  'choices_required',
  'choices_not_allowed',
  'too_few_choices',
  'duplicate_choice_id',
  'blank_choice_id',
  'invalid_selection_bounds',
  'missing_normalizable_value',
  'zero_value_range',
  'scale_not_monotonic',
  'missing_external_id',
  'unresolved_reference',
  'image_omitted',
  'missing_column',
  'unknown_column',
  'duplicate_column',
  'ragged_row',
  'unknown_kind',
  'cell_not_allowed_for_kind',
  'invalid_json_cell',
  'invalid_boolean',
  'invalid_integer',
  'invalid_number',
  'missing_version',
  'mixed_versions',
  'not_utf8',
  'unclosed_quote',
  'conflicting_value',
  'unknown_choice_id',
  'clear_required',
  'clear_not_allowed',
  'near_clear_token'
] as const;

/** A code an interchange issue can carry. */
export type InterchangeErrorCode = (typeof INTERCHANGE_ERROR_CODES)[number];

/**
 * One problem found in an interchange document, or one notice about it.
 * - `code`: what the problem is.
 * - `path`: where it is in the document, as object keys and array indices, e.g. `['questions', 3, 'choices', 1, 'id']`; empty for the document itself.
 * - `row`: in the table form only, the 1-based data row.
 * - `column`: in the table form only, the header text of the column.
 * - `params`: the values a message about the code needs, e.g. `{ key: 'project_id' }`.
 */
export type InterchangeIssue = {
  code: InterchangeErrorCode;
  path: ReadonlyArray<string | number>;
  row?: number;
  column?: string;
  params?: Record<string, string | number>;
};

/**
 * Whether a value is one of the interchange codes.
 * @param value - Any value.
 */
function isInterchangeErrorCode(value: unknown): value is InterchangeErrorCode {
  return typeof value === 'string' && (INTERCHANGE_ERROR_CODES as ReadonlyArray<string>).includes(value);
}

/**
 * Map zod issues onto interchange issues, dropping zod's English messages.
 *
 * A custom issue answers the code in its `params.code` (`invalid_value` when that is not an interchange code) with its other string and number params. A null input answers `null_value`, so the issues must come from a parse run with `reportInput: true` for null to be told apart. An unrecognized key answers one issue per key: `forbidden_key` for a key in `forbiddenKeys`, `unknown_key` for any other.
 * @param issues - The issues of a failed zod parse.
 * @param forbiddenKeys - The keys a document must not carry.
 * @returns The interchange issues, in the order of the zod issues.
 */
export function issuesFromZod(
  issues: ReadonlyArray<z.core.$ZodIssue>,
  forbiddenKeys: ReadonlyArray<string>
): Array<InterchangeIssue> {
  return issues.flatMap((issue) => issueFromZod(issue, forbiddenKeys));
}

/**
 * Map one zod issue. The switch covers every code of zod's issue union, so a zod version that adds one fails to compile here.
 */
function issueFromZod(issue: z.core.$ZodIssue, forbiddenKeys: ReadonlyArray<string>): Array<InterchangeIssue> {
  const path = issue.path.map((segment) => (typeof segment === 'number' ? segment : String(segment)));
  const isNull = 'input' in issue && issue.input === null;
  switch (issue.code) {
    case 'custom': {
      const { code, ...rest } = issue.params ?? {};
      if (!isInterchangeErrorCode(code)) return [{ code: 'invalid_value', path }];
      const params = scalarParams(rest);
      return [params ? { code, path, params } : { code, path }];
    }
    case 'invalid_type':
      return isNull
        ? [{ code: 'null_value', path }]
        : [{ code: 'invalid_type', path, params: { expected: issue.expected } }];
    case 'invalid_union':
      return [{ code: isNull ? 'null_value' : 'invalid_value', path }];
    case 'unrecognized_keys':
      return issue.keys.map((key) => ({
        code: forbiddenKeys.includes(key) ? 'forbidden_key' : 'unknown_key',
        path: [...path, key],
        params: { key }
      }));
    case 'too_big':
      return [{ code: 'out_of_range', path, params: { maximum: scalar(issue.maximum) } }];
    case 'too_small':
      return [{ code: 'out_of_range', path, params: { minimum: scalar(issue.minimum) } }];
    case 'not_multiple_of':
      return [{ code: 'out_of_range', path, params: { divisor: issue.divisor } }];
    case 'invalid_format':
      return [{ code: 'invalid_format', path, params: { format: issue.format } }];
    case 'invalid_value':
    case 'invalid_key':
    case 'invalid_element':
      return [{ code: 'invalid_value', path }];
    default: {
      const unhandled: never = issue;
      return unhandled;
    }
  }
}

/** A number as itself, a bigint as its decimal string. */
function scalar(value: number | bigint): number | string {
  return typeof value === 'bigint' ? value.toString() : value;
}

/** The string and number members of a params object, or `undefined` when there are none. */
function scalarParams(params: Record<string, unknown>): Record<string, string | number> | undefined {
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string | number] => typeof entry[1] === 'string' || typeof entry[1] === 'number'
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

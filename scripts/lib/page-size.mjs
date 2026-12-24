/**
 * A line reader for `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, shared by the guard and the probe that
 * read the frontend's page size without building the frontend.
 *
 * Node built-ins only, no build step: the guards that import it run before anything is built.
 */

/** A line that assigns `SUPABASE_PAGE_SIZE`, once `//` comments are removed. */
const ASSIGNMENT = /\bSUPABASE_PAGE_SIZE\s*=/;

/** The one form of that line the reader reads. The value is group 1. */
const DECLARATION = /^\s*export const SUPABASE_PAGE_SIZE = (\d+);\s*$/;

/**
 * `SUPABASE_PAGE_SIZE`, by a line `export const SUPABASE_PAGE_SIZE = <digits>;` of the module. A `//` comment is ignored.
 *
 * @param text - The module text.
 * @returns `{ ok: true, value }`, or `{ ok: false, what }` when the line is missing, written in another form or written
 *   more than once.
 */
export function readPageSize(text) {
  const values = [];
  for (const line of text.split('\n')) {
    const code = line.replace(/\/\/.*$/, '');
    if (!ASSIGNMENT.test(code)) continue;
    const m = DECLARATION.exec(code);
    if (!m)
      return {
        ok: false,
        what: `unreadable line '${line.trim()}': the line read reads only \`export const SUPABASE_PAGE_SIZE = <digits>;\``
      };
    values.push(Number(m[1]));
  }
  if (values.length === 0) return { ok: false, what: 'no SUPABASE_PAGE_SIZE line was found' };
  if (values.length > 1) return { ok: false, what: `SUPABASE_PAGE_SIZE is written ${values.length} times` };
  return { ok: true, value: values[0] };
}

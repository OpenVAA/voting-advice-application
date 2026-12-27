import { log } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerMismatch } from './parseOutcome';
import { isRefusal, REFUSAL_CODES } from './refusalCodes';
import type { Json } from '@openvaa/supabase-types';
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

/**
 * How a connected program changes a project: a change is tried and undone by `public.save_program_preview`, which keeps it, and made by `public.apply_program_preview`. The database lets a program write in no other way.
 */

type Client = SupabaseClient<SupabaseDatabase>;

/** The functions a program may preview, the same as `private.make_program_change` takes. */
const PREVIEWED_FUNCTIONS: ReadonlyArray<string> = [
  'admin_import_project',
  'admin_save_app_settings',
  'admin_save_project_settings'
];

/** The SQLSTATE of a change larger than the deployment lets a program preview. */
const TOO_LARGE = '54000';

const SavedPreviewSchema = z.object({ id: z.string(), result: z.json() });

const AppliedPreviewSchema = z.object({
  change: z.string(),
  result: z.object({ created: z.number(), updated: z.number() }).nullable()
});

/** What a client of {@link previewingClient} has previewed. `latest`: what became of its latest preview, not set when the database refused it as it would the write itself. */
export type PreviewRecord = {
  latest?: { type: 'saved'; id: string } | { type: 'tooLarge' } | { type: 'changesOpinions' };
};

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

/**
 * A client whose writes that a program may preview are previewed instead. Each answers what the write itself would, so a writer made with it cannot tell. Every other call goes on as it is, and the database refuses it if it writes.
 * @param client - The program's own client.
 * @returns The client, and a record of its latest preview.
 */
export function previewingClient(client: Client): { client: Client; preview: PreviewRecord } {
  const preview: PreviewRecord = {};

  async function save(change: string, { p_project_id, ...given }: { p_project_id: string }) {
    const { data, error } = await client.rpc('save_program_preview', {
      p_project_id,
      p_change: change,
      p_arguments: given as Json
    });
    if (error) {
      preview.latest = refusedToPrograms(error);
      return { data: null, error };
    }
    const { id, result } = SavedPreviewSchema.parse(data);
    preview.latest = { type: 'saved', id };
    return { data: result, error: null };
  }

  function rpc(name: string, ...rest: Array<unknown>) {
    if (!PREVIEWED_FUNCTIONS.includes(name)) return client.rpc(name as never, ...(rest as []));
    const answer = save(name, rest[0] as { p_project_id: string });
    // A person's confirmation is a header of the request, which is not sent on: a program has none to give.
    return Object.assign(answer, { setHeader: () => answer });
  }

  return { client: Object.create(client, { rpc: { value: rpc } }), preview };
}

/** Why a preview was refused, when it is for a reason that only a program is refused for. */
function refusedToPrograms(error: PostgrestError): PreviewRecord['latest'] {
  if (error.code === TOO_LARGE) return { type: 'tooLarge' };
  return isRefusal(error, 'opinionAnswerKept') ? { type: 'changesOpinions' } : undefined;
}

/**
 * Make a change that was previewed.
 * @param client - The program's own client.
 * @param projectId - The project it was previewed in.
 * @param previewId - The preview.
 */
export async function applyProgramPreview(
  client: Client,
  projectId: string,
  previewId: string
): Promise<ApplyPreviewOutcome> {
  const call = 'apply_program_preview';
  const { data, error } = await client.rpc(call, { p_project_id: projectId, p_preview_id: previewId });
  if (error) {
    if (isRefusal(error, 'notFound')) return { type: 'gone' };
    if (isRefusal(error, 'forbidden')) return { type: 'forbidden' };
    // The change was possible when it was previewed, so any other refusal comes of what has changed since.
    if (Object.values<string>(REFUSAL_CODES).includes(error.code)) return { type: 'changed' };
    log.error('A previewed change could not be made.', { call, code: error.code });
    return { type: 'failure' };
  }
  const parsed = AppliedPreviewSchema.safeParse(data);
  if (!parsed.success) return reportAnswerMismatch('A previewed change did not match its schema.', call, parsed.error);
  const { change, result } = parsed.data;
  return { type: 'applied', languages: change === 'admin_save_project_settings', counts: result };
}

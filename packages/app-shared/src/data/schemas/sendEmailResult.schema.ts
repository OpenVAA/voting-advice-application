import { z } from 'zod';

/**
 * One per-recipient outcome, mirroring `RecipientResult` in `apps/supabase/supabase/functions/send-email/bulkSend.ts`.
 *
 * Every entry carries `user_id` and `email`, so both are required here. The remaining members are per outcome: `status` is `'sent'` or `'failed'`, `error` accompanies `'failed'` only, and `subject` / `body` appear only for a message a dry run rendered, which has no `status`. A recipient whose mail is complete in neither their preferred language nor the project's default language is `'failed'` with a fixed `error`, in a send and in a dry run alike.
 */
const RecipientResultSchema = z.strictObject({
  /** The recipient's auth user id. */
  user_id: z.string(),
  /** The recipient's email address. */
  email: z.string(),
  /** The outcome discriminant. Absent for a message a dry run rendered. */
  status: z.enum(['sent', 'failed']).optional(),
  /** Why the recipient failed: the transport's error message, or the fixed error of a mail that is complete in no permitted language. Present with `failed` only. */
  error: z.string().optional(),
  /** The rendered subject, present for a message a dry run rendered. */
  subject: z.string().optional(),
  /** The rendered body, present for a message a dry run rendered. */
  body: z.string().optional()
});

/**
 * The return shape of the `send-email` Edge Function, as `supabase.functions.invoke('send-email')` delivers it in `data`.
 *
 * The function has three return branches. The 200 success branch and the 500 all-failed branch both return `{ success, sent, failed, dry_run, results }`; the dry-run branch returns `{ success, dry_run, results }` with no counts. `success`, `dry_run` and `results` are therefore required, so a response missing any of them is rejected at the boundary, and the counts are optional, so a dry run parses.
 *
 * Only the two 200 branches reach this schema in the frontend. `functions.invoke` turns every non-2xx response into `{ data: null, error: FunctionsHttpError }`, so the adapter throws on the 500 branch before parsing, and that branch's per-recipient results are not read. The schema still accepts the 500 shape, because it mirrors what the function returns.
 *
 * Strict at both levels, because strictness is per-object and does not descend into an array element.
 */
export const SendEmailResultSchema = z.strictObject({
  /** `true` on both 200 branches, `false` on the 500 all-failed branch, which `functions.invoke` does not deliver in `data`. */
  success: z.boolean(),
  /** The number of messages sent. Absent on the dry-run branch. */
  sent: z.number().optional(),
  /** The number of messages that failed. Absent on the dry-run branch. */
  failed: z.number().optional(),
  /** Whether the call was a dry run. */
  dry_run: z.boolean(),
  /** The per-recipient outcomes. */
  results: z.array(RecipientResultSchema)
});

/**
 * The return shape of the `send-email` Edge Function.
 */
export type SendEmailResult = z.infer<typeof SendEmailResultSchema>;

/**
 * One per-recipient outcome within {@link SendEmailResult}.
 */
export type RecipientResult = z.infer<typeof RecipientResultSchema>;

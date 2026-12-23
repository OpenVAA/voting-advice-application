/**
 * Send-email Edge Function: the Admin App's bulk mail to the accounts of one project, rendered from the caller's templates with each recipient's variables.
 *
 * POST /functions/v1/send-email, JSON in and out, with the caller's own access token in `Authorization`. The body carries `templates` (by locale), `recipient_user_ids`, `project_id`, optionally `from` (accepted only when it is the configured sender) and `dry_run`.
 *
 * The order: the body validated, the caller verified, the caller's `project.edit_entities` on the named project asked of the database, then the service-role client and the served-project decision of `_shared/servedProjectEnv.ts` (single mode: the deployment's one project, PUBLIC_PROJECT_ID; host mode: every project with a verified primary host). An unserved project is answered `Invalid project_id`, after the authority check, so an unauthenticated caller learns nothing about which projects are served. Recipients are resolved in the served project only.
 *
 * Every message is sent from SMTP_FROM's address under the project's display name, when it has one, with the project's explicit contact, else MAIL_REPLY_TO, as its Reply-To. Every line the function writes is one JSON object; every line of a served request carries its project, each served request writes one `call` line and each recipient's send one `mail` line, and no line names an address.
 *
 * Environment variables:
 * - PROJECT_RESOLUTION, PUBLIC_PROJECT_ID, ADMIN_ORIGIN, SITE_URL: read by the served-project decision (`_shared/servedProjectEnv.ts`); a mode it cannot read, or an unset SITE_URL, answers every authorised call with the internal error
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender; SMTP_USER, SMTP_PASS optional
 * - MAIL_REPLY_TO: the deployment's default contact (optional)
 * - SUPABASE_URL and the platform's key dictionaries, read through `_shared/clients.ts`
 */

import nodemailer from 'npm:nodemailer@10.6.1';
import { sendBulk } from './bulkSend.ts';
import { pickTemplateLocale, renderTemplate, renderTemplateHtml } from './templateVars.ts';
import { callerMayOnProject } from '../_shared/callerAuthority.ts';
import { publishableClient, secretClient } from '../_shared/clients.ts';
import { BASE_CORS_HEADERS, jsonAnswer } from '../_shared/cors.ts';
import { bindLog, describeFailure, makeLog } from '../_shared/failureDetail.ts';
import { defaultReplyTo, smtpEnv } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import { bareAddress, configuredSender, smtpTransportConfig } from '../_shared/mailTransport.ts';
import { servedProject } from '../_shared/servedProjectEnv.ts';
import type { SupabaseClient } from '../_shared/clients.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { ServedProjectDecision } from '../_shared/servedProject.ts';
import type { BulkMail } from './bulkSend.ts';

interface SendEmailRequest {
  templates: Record<string, { subject: string; body: string }>;
  recipient_user_ids: Array<string>;
  /** The project whose candidate, organization and nomination names may be rendered into these messages. Required, and honoured only when the function serves it. */
  project_id: string;
  from?: string;
  dry_run?: boolean;
}

interface RecipientResult {
  user_id: string;
  email: string;
  status?: string;
  error?: string;
  subject?: string;
  body?: string;
}

/** The function's logger. Only the lines before the served decision are written through it; a served request writes through it bound to its project. */
const log = makeLog('send-email');

/** The handler of every request: the body validated, the caller's authority, the served project, then the served request and its one `call` line. */
async function handleRequest(req: Request): Promise<Response> {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: BASE_CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonAnswer({ error: 'Method not allowed' }, 405);
  }

  try {
    // -------------------------------------------------------------------------
    // 1. Parse and validate request body
    // -------------------------------------------------------------------------
    let body: SendEmailRequest;
    try {
      body = await req.json();
    } catch {
      return jsonAnswer({ error: 'Invalid or missing request body' }, 400);
    }

    const { templates, recipient_user_ids, project_id, dry_run } = body;

    // Validate templates
    if (!templates || typeof templates !== 'object' || Object.keys(templates).length === 0) {
      return jsonAnswer({ error: 'templates must be a non-empty object with locale keys' }, 400);
    }

    for (const [locale, tmpl] of Object.entries(templates)) {
      if (!tmpl || typeof tmpl.subject !== 'string' || typeof tmpl.body !== 'string') {
        return jsonAnswer(
          {
            error: `Template for locale "${locale}" must have "subject" and "body" strings`
          },
          400
        );
      }
    }

    // Validate recipient_user_ids
    if (!Array.isArray(recipient_user_ids) || recipient_user_ids.length === 0) {
      return jsonAnswer({ error: 'recipient_user_ids must be a non-empty array' }, 400);
    }

    // -------------------------------------------------------------------------
    // 2. Verify caller is admin
    // -------------------------------------------------------------------------
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonAnswer({ error: 'Missing Authorization header' }, 401);
    }

    // Verify the token is valid server-side via getUser()
    const callerClient = publishableClient({
      global: { headers: { Authorization: authHeader } }
    });

    const {
      data: { user: callerUser },
      error: userError
    } = await callerClient.auth.getUser();

    if (userError || !callerUser) {
      return jsonAnswer({ error: 'Invalid or expired authentication token' }, 401);
    }

    // THE PERMISSION BULK SEND ASKS FOR IS `project.edit_entities`, ON THE PROJECT NAMED IN THE REQUEST. It is an existing member of the permission vocabulary, so nothing is widened to accommodate this gate. No entity grant holds it, which is what keeps a candidate or an organization editor from mailing every recipient in the project.
    //
    // THE DECISION IS THE DATABASE'S, asked through the caller's own token. A TypeScript copy of the matrix over the raw `grants` claim cannot make it: resolving which account owns the project is a reach rule only `user_can` holds, so a copy's account arm admits an account admin of ANY account.
    //
    // A non-string or blank project_id is a denial inside the helper, before any round trip -- so an absent value can never compare equal to anything. The request's project_id is additionally required to name a project the function serves, just below.
    const mayBulkSend = await callerMayOnProject(callerClient, project_id, 'project.edit_entities');

    if (!mayBulkSend) {
      return jsonAnswer({ error: 'Forbidden: caller may not send bulk email for this project' }, 403);
    }

    // -------------------------------------------------------------------------
    // 3. Create admin client (service_role) and decide the served project
    // -------------------------------------------------------------------------
    const supabaseAdmin = secretClient();

    // The project comes from the served-project decision, never from the request alone: the request's project_id is a claim, honoured only when the function serves that project. The decision sits AFTER the authority check so that "served" and "not served" is not an answer an unauthenticated caller can read off this endpoint; the refusal is a fixed string echoing no value.
    let served: ServedProjectDecision;
    try {
      served = await servedProject(project_id, supabaseAdmin);
    } catch (error) {
      log('the served project could not be decided; nothing sent', describeFailure(error));
      return jsonAnswer({ error: 'Internal server error' }, 500);
    }
    if (!served.served) return jsonAnswer({ error: 'Invalid project_id' }, 400);
    const requestLog = bindLog(log, { project: served.projectId });
    const response = await sendForProject(body, served.projectId, supabaseAdmin, requestLog);
    requestLog('call', { event: 'call', operation: dry_run === true ? 'dry-run' : 'bulk', status: response.status });
    return response;
  } catch (err) {
    // A FIXED LITERAL goes to the caller, with nothing interpolated, and the line holds only the failure's name and code: a thrown message can name an environment variable or a value.
    log('the request failed', describeFailure(err));
    return jsonAnswer({ error: 'Internal server error' }, 500);
  }
}

/** The work of a request for a served project: the sender check, the recipients resolved in that project, the messages rendered and sent or, on a dry run, returned. Every line it writes goes through `requestLog`. */
async function sendForProject(
  body: SendEmailRequest,
  projectId: string,
  supabaseAdmin: SupabaseClient,
  requestLog: Log
): Promise<Response> {
  const { templates, recipient_user_ids, from, dry_run } = body;
  try {
    // A caller-supplied sender is refused unless it IS the configured sender, as written or as its bare address: the deployment's SMTP identity is not the caller's to spoof. Checked after the authority gate so an unauthenticated caller cannot probe the configured address, and answered with a fixed string that echoes neither value.
    if (from !== undefined && from !== null) {
      const sender = configuredSender(smtpEnv());
      const accepted = [sender, bareAddress(sender)]
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim().toLowerCase());
      if (typeof from !== 'string' || !accepted.includes(from.trim().toLowerCase())) {
        return jsonAnswer({ error: 'Invalid from' }, 400);
      }
    }

    // Argument names must match the SQL function's parameter names exactly: PostgREST resolves overloads by named argument, and `resolve_email_variables` declares p_project_id / p_user_ids / p_template_body / p_template_subject (schema/502-email-helpers.sql).
    const { data: recipients, error: rpcError } = await supabaseAdmin.rpc('resolve_email_variables', {
      p_project_id: projectId,
      p_user_ids: recipient_user_ids,
      p_template_body: '',
      p_template_subject: ''
    });

    if (rpcError) {
      return jsonAnswer({ error: 'Failed to resolve template variables', details: rpcError.message }, 500);
    }

    if (!recipients || recipients.length === 0) {
      return jsonAnswer({ error: 'No valid recipients found for the provided user IDs' }, 400);
    }

    // -------------------------------------------------------------------------
    // 4. Render templates per recipient
    // -------------------------------------------------------------------------
    const availableLocales = Object.keys(templates);

    const renderedEmails: Array<BulkMail & { user_id: string }> = [];

    for (const recipient of recipients) {
      // The recipient's locale, else the project's default locale, else the first template sent.
      const locale = pickTemplateLocale({
        preferred: recipient.preferred_locale,
        projectDefault: recipient.default_locale,
        available: availableLocales
      });

      const template = templates[locale];
      const vars: Record<string, string> = recipient.variables || {};

      // Render this recipient's subject and body, substituting `{{ key }}` placeholders with the variables the RPC resolved above; surrounding spaces are tolerated. The key-lookup contract, including why a dotted key is a flat key rather than a path, lives with the pattern in `templateVars.ts`.
      renderedEmails.push({
        user_id: recipient.user_id,
        email: recipient.email,
        locale,
        subject: renderTemplate(template.subject, vars),
        text: renderTemplate(template.body, vars),
        // The HTML part escapes every substituted value; the template markup itself is the operator's and is left as written.
        html: renderTemplateHtml(template.body, vars)
      });
    }

    // -------------------------------------------------------------------------
    // 5. Dry-run: return rendered content without sending
    // -------------------------------------------------------------------------
    if (dry_run === true) {
      const dryResults: Array<RecipientResult> = renderedEmails.map((r) => ({
        user_id: r.user_id,
        email: r.email,
        subject: r.subject,
        body: r.text
      }));

      return jsonAnswer(
        {
          success: true,
          dry_run: true,
          results: dryResults
        },
        200
      );
    }

    // -------------------------------------------------------------------------
    // 6. Send emails via SMTP, as the served project
    // -------------------------------------------------------------------------
    const smtp = smtpEnv();
    const outcomes = await sendBulk(projectId, renderedEmails, {
      mailSettings: () => fetchMailSettings(supabaseAdmin, projectId),
      smtpFrom: configuredSender(smtp),
      defaultReplyTo: defaultReplyTo(),
      transport: nodemailer.createTransport(smtpTransportConfig(smtp)),
      log: requestLog
    });

    const results: Array<RecipientResult> = renderedEmails.map((rendered, index) => {
      const sent = outcomes[index];
      return sent.outcome === 'sent'
        ? { user_id: rendered.user_id, email: rendered.email, status: 'sent' }
        : { user_id: rendered.user_id, email: rendered.email, status: 'failed', error: sent.error };
    });
    const sentCount = outcomes.filter((sent) => sent.outcome === 'sent').length;
    const failedCount = outcomes.length - sentCount;

    // If ALL sends failed, return 500
    if (sentCount === 0 && failedCount > 0) {
      return jsonAnswer(
        {
          success: false,
          sent: 0,
          failed: failedCount,
          dry_run: false,
          results
        },
        500
      );
    }

    return jsonAnswer(
      {
        success: true,
        sent: sentCount,
        failed: failedCount,
        dry_run: false,
        results
      },
      200
    );
  } catch (error) {
    requestLog('the bulk send failed', describeFailure(error));
    return jsonAnswer({ error: 'Internal server error' }, 500);
  }
}

Deno.serve(handleRequest);

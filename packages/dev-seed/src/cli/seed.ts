#!/usr/bin/env tsx
/**
 * `yarn workspace @openvaa/dev-seed seed` — CLI entry point.
 *
 * Sequence:
 *   1. parseArgs — node:util built-in (keygen.ts precedent, NOT commander/yargs).
 *   2. --help short-circuit => print USAGE => exit 0.
 *   3. resolveTemplate(--template) => validated Template.
 *   4. Apply --seed / --external-id-prefix / --project-id overrides to the template. A non-local SUPABASE_URL requires `--project-id`, whichever opt-out is used, so a remote seed always names its project.
 *   5. new Writer({ projectId: template.projectId }) — throws with messages on missing env, and refuses a non-local SUPABASE_URL unless `--allow-remote` or `DEV_SEED_ALLOW_REMOTE=1` opts out; CLI catches.
 *   6. runPipeline(template) — the generator orchestrator.
 *   7. fanOutLocales(rows, template, seed) — no-op if the flag is off.
 *   8. writer.write(rows, prefix, { openForVoters, portraits, templateName }). The third argument carries what the writer cannot read from rows: the template's `openForVoters`, which the writer's last pass applies to the project when the template declares it, the template's `portraits`, whose `false` skips the portrait upload, and `templateName` (the `--template` argument), which a refusal of the template's settings names. Optionally returns `{ portraits }`. This CLI tolerates both a `void` return and the `{ portraits: number }` shape, so the writer's signature can move without re-touching it.
 *   9. formatSummary(...) => stdout.
 *   10. exit 0 on success, 1 on any error.
 *
 * error handling:
 *   - Missing env => Writer constructor throws with exact message; CLI prints + exit(1).
 *   - Non-local SUPABASE_URL without --project-id => CLI prints + exit(1) before connecting, whichever opt-out is set.
 *   - Non-local SUPABASE_URL without an opt-out => the admin client refuses it before connecting; CLI prints + exit(1).
 *   - Template not found => resolveTemplate throws with built-in list + path suggestion; CLI prints + exit(1).
 *   - Template validation failed => field-path message from validateTemplate; CLI prints + exit(1).
 *   - Supabase unreachable => supabase-js throws `fetch failed`; CLI rephrases to `Cannot reach Supabase at ${url}. Is 'supabase start' running?`
 *   - Any other error => re-raised as `Error: ${err.message}`.
 */

import { parseArgs } from 'node:util';
import { USAGE } from './help';
import { resolveTemplate } from './resolve-template';
import { formatSummary } from './summary';
import { fanOutLocales } from '../locales';
import { isLocalSupabaseUrl } from '../localSupabaseUrl';
import { runPipeline } from '../pipeline';
import { UUID_SHAPE } from '../template/schema';
import { Writer } from '../writer';
import type { Template } from '../template/types';
import type { Overrides } from '../types';

// Load repo-root .env if present (Node 22+ built-in). Silent no-op if missing.
// The monorepo convention keeps Supabase URL/keys in the root .env, shared with the frontend. SvelteKit exposes them as PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY; server-only tools use SUPABASE_URL / SUPABASE_SECRET_KEY. URL is identical between the two namespaces.
try {
  process.loadEnvFile(new URL('../../../../.env', import.meta.url).pathname);
} catch {
  // no .env at repo root — env must be exported manually
}
// Fall back to PUBLIC_SUPABASE_URL when SUPABASE_URL is absent — the URL is not sensitive, only the secret key is. Dev ergonomics: the single `.env` shared with the frontend works for seed too.
if (!process.env.SUPABASE_URL && process.env.PUBLIC_SUPABASE_URL) {
  process.env.SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL;
}

const { values } = parseArgs({
  options: {
    template: { type: 'string', short: 't' },
    seed: { type: 'string' },
    'external-id-prefix': { type: 'string' },
    'project-id': { type: 'string' },
    'allow-remote': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  },
  strict: true,
  allowPositionals: false
});

if (values.help) {
  process.stdout.write(USAGE);
  process.exit(0);
}

const templateArg = values.template ?? 'default';

const supabaseUrl = process.env.SUPABASE_URL;
if (supabaseUrl && !isLocalSupabaseUrl(supabaseUrl) && values['project-id'] === undefined) {
  process.stderr.write(
    "Error: a non-local Supabase host requires --project-id <uuid>: name the deployment's public_project_id.\n"
  );
  process.exit(1);
}

try {
  // Lazy-load the built-in template map + per-template overrides map; `loadBuiltIns` tolerates an absent module via its catch.
  const builtIns = await loadBuiltIns();
  // The prefix goes in before resolution: a question interchange file bakes it into its category references.
  const externalIdPrefix = values['external-id-prefix'];
  const template = await resolveTemplate(templateArg, builtIns.templates, { externalIdPrefix });

  // Apply --seed override (parse string to int; reject non-integer). Validate the FULL token first — `Number.parseInt('12abc', 10)` returns 12, silently accepting a typo'd seed as a different-but-valid deterministic dataset.
  // A strict integer-only regex rejects partial-numeric/garbage input loudly.
  if (values.seed !== undefined) {
    if (!/^-?\d+$/.test(values.seed)) {
      process.stderr.write(`Error: --seed must be an integer (got '${values.seed}').\n`);
      process.exit(1);
    }
    const parsed = Number.parseInt(values.seed, 10);
    (template as Template & { seed?: number }).seed = parsed;
  }

  // Apply --external-id-prefix override. For a question interchange file it sets the value the conversion already used.
  if (externalIdPrefix !== undefined) {
    (template as Template & { externalIdPrefix?: string }).externalIdPrefix = externalIdPrefix;
  }

  // Apply --project-id override. The template schema's UUID-shape check is not re-run after resolveTemplate, so the flag is checked here.
  if (values['project-id'] !== undefined) {
    if (!UUID_SHAPE.test(values['project-id'])) {
      process.stderr.write(`Error: --project-id must be a UUID (got '${values['project-id']}').\n`);
      process.exit(1);
    }
    template.projectId = values['project-id'];
  }

  const seed = (template as Template & { seed?: number }).seed ?? 42;

  // Writer constructor reads env + throws messages if missing or non-local.
  const writer = new Writer({ allowRemote: values['allow-remote'] === true, projectId: template.projectId });

  // Look up per-template overrides — built-in templates may ship paired Overrides (e.g. the `default` template's non-uniform candidate distribution). Custom filesystem templates can express the same by shipping a sibling `Overrides` export; see the authoring guide in the package README. Custom templates otherwise resolve to `{}` (no overrides).
  const overrides: Overrides = builtIns.overrides[templateArg] ?? {};

  const start = Date.now();
  const rows = runPipeline(template, overrides);
  fanOutLocales(rows, template, seed);

  // Writer.write has two tolerated signatures:
  //   write(rows) => Promise<void> write(rows, prefix?) => Promise<{ portraits: number }> The CLI defers to runtime inspection of the resolved value so the writer's signature can move without re-editing this file.

  const writeResult: unknown = await (writer.write as (...args: Array<unknown>) => Promise<unknown>)(
    rows,
    (template as Template & { externalIdPrefix?: string }).externalIdPrefix ?? 'seed_',
    { openForVoters: template.openForVoters, portraits: template.portraits, templateName: templateArg }
  );
  const portraits = extractPortraitCount(writeResult);

  const elapsedMs = Date.now() - start;

  const rowCounts = Object.fromEntries(Object.entries(rows).map(([table, array]) => [table, array.length]));

  process.stdout.write(
    formatSummary({
      templateName: describeTemplateSource(templateArg, builtIns.templates),
      seed,
      elapsedMs,
      portraits,
      rowCounts
    })
  );
  process.exit(0);
} catch (err) {
  const message = normalizeError(err);
  process.stderr.write(`Error: ${message}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function loadBuiltIns(): Promise<{
  templates: Record<string, Template>;
  overrides: Record<string, Overrides>;
}> {
  try {
    // `.js` extension for ESM resolution at runtime (tsx transforms .ts to .js at load time).
    //
    // The import path is built at runtime to keep TypeScript from statically resolving it. If the module is absent (or fails to load), the catch branch returns empty maps.
    const modulePath = '../templates/index.js';
    const mod = (await import(/* @vite-ignore */ modulePath)) as {
      BUILT_IN_TEMPLATES?: Record<string, Template>;
      BUILT_IN_OVERRIDES?: Record<string, Overrides>;
    };
    return {
      templates: mod.BUILT_IN_TEMPLATES ?? {},
      overrides: mod.BUILT_IN_OVERRIDES ?? {}
    };
  } catch (err) {
    // The registry failed to load. Fall back to empty built-ins so a filesystem-path template still works — but REPORT THE CAUSE first.
    // Without this line the failure is invisible: resolveTemplate then throws `Unknown template: 'default'. Built-in templates: (none registered yet).`, which names the wrong problem and sends the reader off to check their spelling instead of the stack trace they actually need.
    process.stderr.write(
      `Warning: could not load the built-in template registry (${(err as Error)?.message ?? String(err)}). ` +
        'Built-in template names will not resolve; filesystem-path templates still will.\n'
    );
    return { templates: {}, overrides: {} };
  }
}

function describeTemplateSource(arg: string, builtIns: Record<string, Template>): string {
  if (arg in builtIns) return `${arg} (built-in)`;
  return `custom (${arg})`;
}

/**
 * Extract `portraits` count from a Writer.write return value.
 *
 * - write returns `undefined` / `void` => 0 portraits.
 * - write returns `{ portraits: number }` => pass through.
 *
 * Accepts any shape defensively; anything that's not `{ portraits: <number> }` is reported as 0. Keeps the CLI forward-compatible without coupling to the exact Writer signature.
 */
function extractPortraitCount(result: unknown): number {
  if (result && typeof result === 'object' && 'portraits' in result) {
    const p = (result as { portraits: unknown }).portraits;
    if (typeof p === 'number' && Number.isFinite(p)) return p;
  }
  return 0;
}

function normalizeError(err: unknown): string {
  const msg = (err as Error)?.message ?? String(err);
  // Rephrase supabase-js fetch failures into actionable form.
  if (/fetch failed|ECONNREFUSED|ENOTFOUND/.test(msg)) {
    const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
    return `Cannot reach Supabase at ${url}. Is 'supabase start' running?`;
  }
  return msg;
}

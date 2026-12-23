import { randomBytes } from 'node:crypto';
import { staticSettings } from '@openvaa/app-shared';
import path from 'path';
import { assertServedApp } from './tests/support/preflight';
import { assertServedProject, assertServedProjectByHost } from './tests/support/servedProject';
import { centralOriginFromEnv, frontendHostMode, runOriginFromEnv } from './tests/utils/runOrigin';
import { awaitServedLocales } from './tests/utils/servedLocales';
import { resolveE2eProjectId, SupabaseAdminClient } from './tests/utils/supabaseAdminClient';
import { supabasePublishableKey } from './tests/utils/supabasePublishableKey';
import { supabaseUrl } from './tests/utils/supabaseUrl';
import { TESTS_DIR } from './tests/utils/testsDir';
import type { FullConfig } from '@playwright/test';

/**
 * PLAYWRIGHT GLOBAL SETUP — the served-application gate.
 *
 * Thin adapter: it reads the target off the resolved config, derives this checkout's root, and hands both to `assertServedApp`. All the logic lives in `tests/support/preflight.ts` so it can be exercised without Playwright.
 *
 * This hook was measured to run on every invocation shape that executes specs — a full run, `--project=X`, `--grep` (including a `--grep` that matches nothing), and `--shard`. It deliberately does NOT run on `--list`, which `tests/README.md` advertises as usable without a dev server; the config-load orphan-probe guard in `playwright.config.ts` covers that path instead.
 *
 * There is no bypass here by design: no environment variable skips the gate and there is no CI early return. `FRONTEND_PORT` is the legitimate escape hatch — it points the suite at the operator's OWN server on another port, which the gate then verifies rather than trusts.
 *
 * In a run that serves the frontend in host mode (`PLAYWRIGHT_FRONTEND_HOST_MODE`), the served-project gate is `assertServedProjectByHost`, which also proves that the host decides the project; this file supplies its reads of the server and the database.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  // READ the target; never recompute it. A second copy of the `use.baseURL` expression in playwright.config.ts is a second thing that can drift, and drift is the bug class this gate exists to eliminate. The fallback is the same `runOriginFromEnv()` call only so the preflight can never probe the literal string `undefined`; today all projects inherit the single top-level `baseURL`.
  const baseURL = config.projects[0]?.use?.baseURL ?? runOriginFromEnv();

  // `TESTS_DIR` is `<repo-root>/tests/tests`, so the root is two levels up.
  // Reusing the existing helper rather than adding a second `import.meta.url` derivation keeps one answer to "where am I".
  const repoRoot = path.resolve(TESTS_DIR, '..', '..');

  // 120s in CI is exactly the budget the CI wait loop already granted (60 x 2s), so replacing that loop with this gate is strictly an improvement rather than a tolerance change smuggled into an integrity gate. It is NOT derived from observed CI step timings: the newest workflow run available when this was written was over two weeks stale, and per-step timings that old are not a sound basis for a ceiling. 30s locally is ~6x the measured 5.2s cold start.
  const deadlineMs = process.env.CI ? 120_000 : 30_000;

  if (frontendHostMode()) {
    // The frontend host-mode gate reads the database's mapping of the tenant host first, then runs the served-checkout check, then the project checks: a correct host-mode server answers 404 on a tenant host the database does not map, which the checkout check alone would report as a foreign server.
    await assertServedProjectByHost({
      baseURL,
      centralOrigin: centralOriginFromEnv(),
      expectedProjectId: resolveE2eProjectId(),
      getHtml: async (url, redirect) => {
        const res = await fetch(url, { redirect });
        return { status: res.status, html: await res.text() };
      },
      projectForHost,
      freshLabel: () => `preflight-${randomBytes(4).toString('hex')}`,
      servedCheckout: () => assertServedApp({ baseURL, repoRoot, deadlineMs })
    });
  } else {
    await assertServedApp({ baseURL, repoRoot, deadlineMs });

    // ORDERING: the checkout is established above, the project immediately after it, and only then is anything written. Both are questions about the server the specs are about to drive, and both have to be answered before a row exists anywhere.
    await assertServedProject({ baseURL, expectedProjectId: resolveE2eProjectId() });
  }

  // ORDERING: the served-application assertion above runs FIRST and stays first. A run against the wrong checkout has to be reported as that; creating rows before the identity is confirmed would report it as a database problem instead, in a database the run had no business writing to.
  //
  // The client defaults to the project this suite owns, and creating it is idempotent — a second run finds it already there. Nothing deletes it: the per-family `teardown:` projects clear the run's content by external_id prefix, which is what makes back-to-back runs work without a reset.
  const client = new SupabaseAdminClient();
  await client.ensureProject();

  // Every locale offered and English the default, as the specs expect: a run that crashed inside the locale-subset spec cannot leave the next run in another language. A reused dev server may still hold that spec's locales in its memo, so the restore is awaited on the served root before any spec runs; a server already serving them is read once.
  await client.setProjectLocales(null, 'en');
  await awaitServedLocales({
    read: async () => (await fetch(baseURL, { redirect: 'follow' })).text(),
    expected: { defaultLocale: 'en', locales: staticSettings.supportedLocales.map(({ code }) => code) }
  });
}

/**
 * The database's project for a host, read as an anonymous caller through `project_for_host`.
 *
 * @param host - The host to look up.
 * @returns The project id, or `null` when the database maps no project to the host.
 * @throws Error naming the status when the database does not answer 2xx, so a failed read is never taken for an unmapped host.
 */
async function projectForHost(host: string): Promise<string | null> {
  const key = supabasePublishableKey();
  const res = await fetch(`${supabaseUrl()}/rest/v1/rpc/project_for_host`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_host: host })
  });
  if (!res.ok) throw new Error(`project_for_host(${host}) answered ${res.status}: ${await res.text()}`);
  return (await res.json()) as string | null;
}

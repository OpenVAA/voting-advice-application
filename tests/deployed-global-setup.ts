import path from 'path';
import { hostGateFailureMessage, runHostGates, smokeHostsFor } from './tests/utils/deployedHosts';
import {
  DEPLOYED_GATE_HEADLINE,
  gateFailureMessage,
  gateTargetLine,
  readSmokeDeployment,
  runDeployedGate
} from './tests/utils/deployedTarget';
import { TESTS_DIR } from './tests/utils/testsDir';
import type { FullConfig } from '@playwright/test';

/**
 * Global setup of the deployed smoke entry: runs the deployed-target gate before any spec.
 *
 * A thin adapter. It reads the target off the resolved config rather than recomputing it, derives the repository root and the deployment key, `SMOKE_DEPLOYMENT`, and hands them with the process environment to `runDeployedGate`. It prints each check's line and throws the gate's failure message when a check failed. When the environment lists further hosts, it admits them against the deployment's committed files before any request and, once the base gate has passed, runs `runHostGates` over them the same way. It creates no client and writes nothing.
 *
 * @param config - The resolved Playwright configuration.
 * @throws When the configuration names no `baseURL`, when a listed host is refused, or when any gate check failed.
 */
export default async function deployedGlobalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use?.baseURL;
  if (typeof baseURL !== 'string') {
    throw new Error(`${DEPLOYED_GATE_HEADLINE} — the resolved config names no baseURL`);
  }

  // `TESTS_DIR` is `<repo-root>/tests/tests`, so the root is two levels up.
  const repoRoot = path.resolve(TESTS_DIR, '..', '..');

  console.log(gateTargetLine(baseURL));
  const deployment = readSmokeDeployment(process.env);
  const hosts = smokeHostsFor(process.env, repoRoot, deployment);
  const result = await runDeployedGate({ env: process.env, baseURL, repoRoot, deployment });
  for (const line of result.lines) console.log(line);

  if (result.failed > 0) throw new Error(gateFailureMessage(result));

  if (hosts.length > 0) {
    const hostResult = await runHostGates({ env: process.env, hosts, repoRoot, deployment });
    for (const line of hostResult.lines) console.log(line);
    if (hostResult.failed > 0) throw new Error(hostGateFailureMessage(hostResult));
  }

  const build = result.checks.find((check) => check.name === 'sha')?.observed ?? '';
  console.log(
    `DEPLOYED SMOKE GATE OK build=${build} ref=${result.dedicated.projectRef} project=${result.dedicated.publicProjectId}`
  );
}

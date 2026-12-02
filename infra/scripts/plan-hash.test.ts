/**
 * The plan-hash library, `scripts/lib/plan-hash.sh`, sourced in bash and run on small stand-ins for the JSON that
 * `terraform show -json` writes of a saved plan.
 *
 * Each case hashes two plans with `plan_section_hashes` and prints what `plan_sections_differing` names of them, the
 * comparison the deploy job makes between the plan shown before approval and its own. Two plans of one tree list their
 * `relevant_attributes` in no stable order, so a reordering alone names no section, while a change of their content, a
 * change of a resource change, and a reordering of a list whose order means something each name their section.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const LIBRARY = join(HERE, '../../scripts/lib/plan-hash.sh');

const COMPARE = [
  'set -uo pipefail',
  '. "$PLAN_HASH_LIB"',
  'shown=$(plan_section_hashes "$1" "$3/shown-normalized.json") || exit 11',
  'made=$(plan_section_hashes "$2" "$3/made-normalized.json") || exit 12',
  'plan_sections_differing "$shown" "$made" || exit 13'
].join('\n');

interface RelevantAttribute {
  resource: string;
  attribute: Array<string | number>;
}

const RELEVANT_ATTRIBUTES: Array<RelevantAttribute> = [
  { resource: 'module.frontend.aws_ecs_service.this', attribute: ['desired_count'] },
  { resource: 'module.frontend.aws_ecs_service.this', attribute: ['task_definition'] },
  { resource: 'module.frontend.aws_ecs_task_definition.this', attribute: ['container_definitions'] },
  { resource: 'module.frontend.aws_cloudfront_distribution.this', attribute: ['origin', 0, 'domain_name'] }
];

/** A stand-in for the JSON of a saved plan; the defaults make two calls describe the same plan. */
function plan(
  overrides: { relevantAttributes?: Array<RelevantAttribute> | null; actions?: Array<string> } = {}
): Record<string, unknown> {
  const json: Record<string, unknown> = {
    format_version: '1.2',
    terraform_version: '1.17.2',
    timestamp: '2026-12-02T10:00:00Z',
    variables: { image_digest: { value: `sha256:${'0'.repeat(64)}` } },
    planned_values: {
      root_module: {
        resources: [{ address: 'module.frontend.aws_ecs_service.this', values: { desired_count: 1 } }]
      }
    },
    resource_changes: [
      {
        address: 'module.frontend.aws_ecs_service.this',
        change: { actions: overrides.actions ?? ['update'] }
      }
    ],
    configuration: { root_module: { variables: { image_digest: {} } } },
    checks: [
      {
        address: { kind: 'resource', to_display: 'module.frontend.aws_ecs_service.this' },
        status: 'pass',
        instances: [{ address: { to_display: 'module.frontend.aws_ecs_service.this' }, status: 'pass' }]
      }
    ],
    applyable: true,
    complete: true,
    errored: false
  };
  if (overrides.relevantAttributes !== null)
    json.relevant_attributes = overrides.relevantAttributes ?? RELEVANT_ATTRIBUTES;
  return json;
}

const dirs: Array<string> = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** What `plan_sections_differing` prints of the plans `shown` and `made`, with the status of the bash run. */
function differing(
  shown: Record<string, unknown>,
  made: Record<string, unknown>
): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), 'plan-hash-test-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'shown.json'), JSON.stringify(shown));
  writeFileSync(join(dir, 'made.json'), JSON.stringify(made));
  const result = spawnSync('bash', ['-c', COMPARE, 'compare', join(dir, 'shown.json'), join(dir, 'made.json'), dir], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', PLAN_HASH_LIB: LIBRARY },
    timeout: 30_000
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe('plan_sections_differing on the hashes of plan_section_hashes', () => {
  it('names no section when the plans differ only in the order of relevant_attributes', () => {
    const run = differing(plan(), plan({ relevantAttributes: [...RELEVANT_ATTRIBUTES].reverse() }));
    expect(run.stderr).toBe('');
    expect(run.stdout).toBe('\n');
    expect(run.status).toBe(0);
  });

  it('names relevant_attributes when an attribute in it differs', () => {
    const changed = RELEVANT_ATTRIBUTES.map((entry, index) =>
      index === 3 ? { ...entry, attribute: ['origin', 1, 'domain_name'] } : entry
    );
    const run = differing(plan(), plan({ relevantAttributes: changed }));
    expect(run.stdout).toBe('relevant_attributes\n');
    expect(run.status).toBe(0);
  });

  it('names relevant_attributes when one side has an attribute the other has not', () => {
    const run = differing(plan(), plan({ relevantAttributes: RELEVANT_ATTRIBUTES.slice(1) }));
    expect(run.stdout).toBe('relevant_attributes\n');
    expect(run.status).toBe(0);
  });

  it('names resource_changes when a resource change differs', () => {
    const run = differing(plan(), plan({ actions: ['delete', 'create'] }));
    expect(run.stdout).toBe('resource_changes\n');
    expect(run.status).toBe(0);
  });

  it('names resource_changes when the actions of a change come in another order', () => {
    const run = differing(plan({ actions: ['create', 'delete'] }), plan({ actions: ['delete', 'create'] }));
    expect(run.stdout).toBe('resource_changes\n');
    expect(run.status).toBe(0);
  });

  it('names no section for two plans that both have no relevant_attributes', () => {
    const run = differing(plan({ relevantAttributes: null }), plan({ relevantAttributes: null }));
    expect(run.stderr).toBe('');
    expect(run.stdout).toBe('\n');
    expect(run.status).toBe(0);
  });
});

/**
 * Holds a deployment's `tenant_zone` equal in the three places it is written: its entry of the bootstrap root's deployment map, its AWS root's variable file and its Supabase root's. Each case builds a small `infra` tree in a temporary directory, and one case reads the repository's own. The files are read as text; no Terraform runs.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { tenantZoneFindings } from './tenantZone';
import type { TenantZoneFinding } from './tenantZone';

const INFRA = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const KEY = 'demo';
const DOMAIN = 'vaa.example.org';
const ZONE = 'tenants.vaa.example.org';

const MAP_FILE = 'bootstrap/deployments.auto.tfvars.json';
const AWS_FILE = `envs/${KEY}/aws/terraform.tfvars`;
const SUPABASE_FILE = `envs/${KEY}/supabase/terraform.tfvars`;

/** What one fixture tree says of its one deployment. `undefined` leaves a value, or a root, out. */
interface FixtureTree {
  /** The `tenant_zone` of the map entry. */
  entryZone?: string;
  /** The `tenant_zone` of the AWS root's variable file. */
  awsZone?: string;
  /** The `tenant_zone` of the Supabase root's variable file. */
  supabaseZone?: string;
  /** The Supabase root's `public_origin`. */
  publicOrigin?: string;
  /** False for a deployment the map names and no `envs/<key>/` directory holds. */
  roots?: boolean;
}

const trees: Array<string> = [];

afterEach(() => {
  for (const tree of trees.splice(0)) rmSync(tree, { recursive: true, force: true });
});

/**
 * Writes one fixture tree and returns its `infra` directory.
 * @param tree - What the tree says of its deployment.
 */
function infraTree({
  entryZone,
  awsZone,
  supabaseZone,
  publicOrigin = `https://${DOMAIN}`,
  roots = true
}: FixtureTree): string {
  const infra = mkdtempSync(join(tmpdir(), 'tenant-zone-'));
  trees.push(infra);
  mkdirSync(join(infra, 'bootstrap'));
  const entry = { domain: DOMAIN, ...(entryZone === undefined ? {} : { tenant_zone: entryZone }) };
  writeFileSync(
    join(infra, 'bootstrap/deployments.auto.tfvars.json'),
    JSON.stringify({ deployments: { [KEY]: entry } })
  );
  if (!roots) return infra;
  for (const root of ['aws', 'supabase']) mkdirSync(join(infra, 'envs', KEY, root), { recursive: true });
  writeFileSync(
    join(infra, 'envs', KEY, 'aws/terraform.tfvars'),
    [`domain = "${DOMAIN}"`, ...(awsZone === undefined ? [] : [`tenant_zone = "${awsZone}"`]), ''].join('\n')
  );
  writeFileSync(
    join(infra, 'envs', KEY, 'supabase/terraform.tfvars'),
    [
      `public_origin = "${publicOrigin}"`,
      ...(supabaseZone === undefined ? [] : [`tenant_zone = "${supabaseZone}"`]),
      ''
    ].join('\n')
  );
  return infra;
}

/** The kinds of the findings of one fixture tree, in order. */
function kinds(tree: FixtureTree): Array<string> {
  return tenantZoneFindings(infraTree(tree)).map((finding) => finding.kind);
}

/** Checks that a finding's message names the deployment and each given text. */
function expectMessage({ message }: TenantZoneFinding, ...texts: Array<string>): void {
  for (const text of [KEY, ...texts]) expect(message).toContain(text);
}

describe('a deployment whose three values agree', () => {
  it('has no finding when none of the three is set', () => {
    expect(tenantZoneFindings(infraTree({}))).toEqual([]);
  });

  it('has no finding when all three name the domain itself', () => {
    expect(tenantZoneFindings(infraTree({ entryZone: DOMAIN, awsZone: DOMAIN, supabaseZone: DOMAIN }))).toEqual([]);
  });

  it('has no finding when all three name the same zone under the domain', () => {
    expect(tenantZoneFindings(infraTree({ entryZone: ZONE, awsZone: ZONE, supabaseZone: ZONE }))).toEqual([]);
  });

  it('has no finding when only the map entry is set, the first step of applying a zone', () => {
    expect(tenantZoneFindings(infraTree({ entryZone: ZONE }))).toEqual([]);
  });
});

describe('the two roots', () => {
  it('disagree when the AWS root is set and the Supabase root is not', () => {
    const findings = tenantZoneFindings(infraTree({ entryZone: ZONE, awsZone: ZONE }));

    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('roots-disagree');
    expectMessage(findings[0], AWS_FILE, SUPABASE_FILE, ZONE, 'unset');
  });

  it('disagree when they name different zones', () => {
    const other = `other.${DOMAIN}`;
    const findings = tenantZoneFindings(infraTree({ entryZone: ZONE, awsZone: ZONE, supabaseZone: other }));

    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('roots-disagree');
    expectMessage(findings[0], ZONE, other);
  });

  it('disagree when the Supabase root is set and the AWS root is not', () => {
    const findings = tenantZoneFindings(infraTree({ entryZone: ZONE, supabaseZone: ZONE }));

    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('roots-disagree');
    expectMessage(findings[0], 'unset', ZONE);
  });
});

describe('the map entry', () => {
  it('lacks the grants when a root is set and the entry has no tenant_zone', () => {
    const findings = tenantZoneFindings(infraTree({ awsZone: ZONE, supabaseZone: ZONE }));

    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('entry-lacks-zone');
    expectMessage(findings[0], MAP_FILE, AWS_FILE, 'unset', ZONE, 'deploy role');
  });

  it('disagrees when it names another zone than the roots', () => {
    const other = `other.${DOMAIN}`;
    const findings = tenantZoneFindings(infraTree({ entryZone: other, awsZone: ZONE, supabaseZone: ZONE }));

    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('entry-disagrees');
    expectMessage(findings[0], other, ZONE);
  });
});

describe('a zone outside the deployment domain', () => {
  it.each([
    ['a sibling of the domain', 'tenants.example.org'],
    ['a name that only ends with the domain text', `tenants${DOMAIN}`]
  ])('is a finding in every file that names it: %s', (_, zone) => {
    const findings = tenantZoneFindings(infraTree({ entryZone: zone, awsZone: zone, supabaseZone: zone }));

    expect(findings.map((finding) => finding.kind)).toEqual(['outside-domain', 'outside-domain', 'outside-domain']);
    [MAP_FILE, AWS_FILE, SUPABASE_FILE].forEach((file, index) => expectMessage(findings[index], file, zone, DOMAIN));
  });

  it('is a finding when only the map entry is set', () => {
    expect(kinds({ entryZone: 'tenants.example.org' })).toEqual(['outside-domain']);
  });

  it('is the only rule checked for a deployment with no roots', () => {
    expect(kinds({ entryZone: 'tenants.example.org', roots: false })).toEqual(['outside-domain']);
    expect(kinds({ entryZone: ZONE, roots: false })).toEqual([]);
  });
});

describe("the Supabase root's public origin", () => {
  it('is a finding when its host is not the deployment domain and a zone is set', () => {
    const findings = tenantZoneFindings(
      infraTree({ entryZone: ZONE, awsZone: ZONE, supabaseZone: ZONE, publicOrigin: 'https://app.example.org' })
    );

    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe('origin-not-domain');
    expectMessage(findings[0], 'https://app.example.org', DOMAIN);
  });
});

describe('the repository', () => {
  it('holds every deployment to the rule', () => {
    expect(tenantZoneFindings(INFRA)).toEqual([]);
  });
});

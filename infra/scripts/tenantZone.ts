/**
 * The three places a deployment's `tenant_zone` is written, read as text and compared: its entry of the bootstrap root's deployment map, its AWS root's variable file and its Supabase root's.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readTfvarsString } from '../../scripts/lib/tfvars.mjs';

/** The deployment map, relative to the `infra` directory. */
const MAP_FILE = 'bootstrap/deployments.auto.tfvars.json';

/** The fields of a deployment map entry that are read here. */
interface DeploymentEntry {
  domain: string;
  tenant_zone?: string | null;
}

/** What a finding is about. */
export type TenantZoneFindingKind =
  /** The AWS root and the Supabase root do not name the same zone, or only one of them names one. */
  | 'roots-disagree'
  /** A root names a zone and the map entry names none, so the deploy role lacks the grants the zone needs. */
  | 'entry-lacks-zone'
  /** The map entry names another zone than the roots. */
  | 'entry-disagrees'
  /** A zone is not a strict subdomain of the deployment's domain. */
  | 'outside-domain'
  /** The host of the Supabase root's `public_origin` is not the deployment's domain. */
  | 'origin-not-domain'
  /** A variable file's assignment could not be read. */
  | 'unreadable';

/** One disagreement in a deployment's tenant zone. */
export interface TenantZoneFinding {
  /** The deployment's key in the map. */
  deployment: string;
  kind: TenantZoneFindingKind;
  /** The files that hold the values, relative to the `infra` directory. */
  files: Array<string>;
  /** The values compared, in the order of the sentence; `null` for a value that is not set. */
  values: Array<string | null>;
  /** The finding as a sentence an operator can act on. */
  message: string;
}

/** Whether `zone` is a name strictly under `domain`. */
function isStrictSubdomain(zone: string, domain: string): boolean {
  return zone !== domain && zone.endsWith(`.${domain}`);
}

/** How a value reads in a sentence. */
function shown(value: string | null): string {
  return value === null ? 'unset' : `"${value}"`;
}

/**
 * Compares every deployment's `tenant_zone` across its map entry and its two roots.
 *
 * A zone may be set in the map entry alone, which is the first step of applying one. Set in a root, it must be the same in the other root and in the entry. Every value that is set must be a strict subdomain of the entry's `domain`, and the Supabase root's `public_origin` must then be on that domain. A deployment the map names and no `envs/<key>/` directory holds has only its entry checked.
 *
 * @param infraDir - The path of the `infra` directory.
 * @returns The findings, empty when every deployment holds.
 * @throws When the deployment map is missing or is not JSON.
 */
export function tenantZoneFindings(infraDir: string): Array<TenantZoneFinding> {
  const map = JSON.parse(readFileSync(join(infraDir, MAP_FILE), 'utf8')) as {
    deployments: Record<string, DeploymentEntry>;
  };
  const findings: Array<TenantZoneFinding> = [];

  for (const [deployment, entry] of Object.entries(map.deployments)) {
    function add(
      kind: TenantZoneFindingKind,
      files: Array<string>,
      values: Array<string | null>,
      message: string
    ): void {
      findings.push({ deployment, kind, files, values, message: `${deployment}: ${message}` });
    }

    /** A string assignment of one root's variable file, `null` when the file or the assignment is absent. */
    function read(file: string, name: string): string | null {
      const path = join(infraDir, file);
      if (!existsSync(path)) return null;
      const result = readTfvarsString(readFileSync(path, 'utf8'), name);
      if (result.ok) return result.value;
      add('unreadable', [file], [], `${file}: ${result.what}`);
      return null;
    }

    const awsFile = `envs/${deployment}/aws/terraform.tfvars`;
    const supabaseFile = `envs/${deployment}/supabase/terraform.tfvars`;
    const entryZone = entry.tenant_zone ?? null;
    const awsZone = read(awsFile, 'tenant_zone');
    const supabaseZone = read(supabaseFile, 'tenant_zone');

    for (const [file, zone] of [
      [MAP_FILE, entryZone],
      [awsFile, awsZone],
      [supabaseFile, supabaseZone]
    ] as const) {
      if (zone !== null && !isStrictSubdomain(zone, entry.domain)) {
        add(
          'outside-domain',
          [file],
          [zone, entry.domain],
          `tenant_zone ${shown(zone)} in ${file} is not a name under the deployment's domain "${entry.domain}".`
        );
      }
    }

    const rootZone = awsZone ?? supabaseZone;
    if (rootZone === null) continue;

    const publicOrigin = read(supabaseFile, 'public_origin');
    if (publicOrigin !== null && (!URL.canParse(publicOrigin) || new URL(publicOrigin).hostname !== entry.domain)) {
      add(
        'origin-not-domain',
        [supabaseFile, MAP_FILE],
        [publicOrigin, entry.domain],
        `public_origin ${shown(publicOrigin)} in ${supabaseFile} is not on the deployment's domain "${entry.domain}", which its tenant zone is held under.`
      );
    }

    if (awsZone !== supabaseZone) {
      add(
        'roots-disagree',
        [awsFile, supabaseFile],
        [awsZone, supabaseZone],
        `tenant_zone is ${shown(awsZone)} in ${awsFile} and ${shown(supabaseZone)} in ${supabaseFile}. The hosts the AWS root serves and the hosts the auth service redirects a sign-in link to must be the same: set both to one zone.`
      );
    }

    const rootFile = awsZone === null ? supabaseFile : awsFile;
    if (entryZone === null) {
      add(
        'entry-lacks-zone',
        [MAP_FILE, rootFile],
        [null, rootZone],
        `tenant_zone is ${shown(rootZone)} in ${rootFile} and unset in the deployment's entry of ${MAP_FILE}, so the deploy role lacks the grants the zone needs. Add it to the entry and apply the bootstrap root first.`
      );
    } else if (entryZone !== rootZone) {
      add(
        'entry-disagrees',
        [MAP_FILE, rootFile],
        [entryZone, rootZone],
        `tenant_zone is ${shown(entryZone)} in the deployment's entry of ${MAP_FILE} and ${shown(rootZone)} in ${rootFile}, so the deploy role is scoped to another zone than the root applies.`
      );
    }
  }

  return findings;
}

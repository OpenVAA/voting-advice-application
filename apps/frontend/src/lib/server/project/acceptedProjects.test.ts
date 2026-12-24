/**
 * The caller's accepted projects: filtered by the role's grant shape, ordered by name and then id.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { ADMIN_GRANTS } from '#lib/auth/index.ts';
import { acceptedProjects } from './acceptedProjects';
import type { UserProject } from '@openvaa/app-shared';

function project(
  id: string,
  name: string,
  { scope, role }: UserProject['role'] = { scope: 'project', role: 'admin' },
  status: UserProject['status'] = 'active'
): UserProject {
  return {
    project_id: id,
    account_id: 'account',
    name,
    status,
    default_locale: 'en',
    role: { scope, role },
    permissions: []
  };
}

function idsOf(projects: ReadonlyArray<UserProject>): Array<string> {
  return acceptedProjects(projects, ADMIN_GRANTS).map(({ project_id }) => project_id);
}

describe('acceptedProjects', () => {
  it('keeps only the projects whose role is an accepted grant shape', () => {
    expect(
      idsOf([
        project('editor', 'A', { scope: 'entity', role: 'editor' }),
        project('project', 'B'),
        project('account', 'C', { scope: 'account', role: 'admin' }),
        project('global', 'D', { scope: 'global', role: 'admin' })
      ])
    ).toEqual(['project', 'account', 'global']);
  });

  it('orders by name and then id, whatever the status', () => {
    expect(
      idsOf([project('3', 'B'), project('2', 'A'), project('1', 'A', undefined, 'archived'), project('0', 'C')])
    ).toEqual(['1', '2', '3', '0']);
  });

  it('leaves the given list as it was', () => {
    const projects = [project('2', 'B'), project('1', 'A')];
    idsOf(projects);
    expect(projects.map(({ project_id }) => project_id)).toEqual(['2', '1']);
  });
});

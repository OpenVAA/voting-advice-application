import { bed } from './bed.svelte';

export type Status = 'active' | 'suspended' | 'archived';
export type Project = { id: string; name: string; account: string; address: string; status: Status; access: 'closed' | 'candidates' | 'both'; day: string; tasks: number };
export type Account = { id: string; name: string; suspended: boolean; maxProjects: number; maxArchived: number; admins: Array<{ id: string; name: string; email: string; state: 'in' | 'invited' }> };

const P = (id: string, name: string, account: string, access: Project['access'], day: string, tasks = 0, status: Status = 'active'): Project => ({ id, name, account, address: `${id}.example.org`, status, access, day, tasks });
const A = (id: string, name: string, maxProjects: number, people: Array<[string, boolean]>, suspended = false): Account => ({
  id, name, suspended, maxProjects, maxArchived: 10,
  admins: people.map(([person, signedIn], i) => ({ id: `${id}-${i}`, name: person, email: `${person.toLowerCase().replace(' ', '.')}@example.org`, state: signedIn ? 'in' : 'invited' }))
});

/** The projects and accounts of an invented service. */
class Service {
  projects = $state<Array<Project>>([
    P('parliament', 'Parliamentary 2027', 'meridian', 'candidates', '2027-04-18', 7),
    P('regional', 'Regional 2027', 'meridian', 'closed', '2027-10-03', 2),
    P('youth', 'Youth election 2027', 'meridian', 'both', '2027-02-12'),
    P('municipal25', 'Municipal 2025', 'meridian', 'over', '2025-04-13', 0, 'archived'),
    P('coast', 'Coast council 2027', 'coastline', 'both', '2027-01-24', 1),
    P('harbour', 'Harbour referendum', 'coastline', 'closed', ''),
    P('students', 'Student union 2027', 'campus', 'candidates', '2027-03-02', 14),
    P('faculty', 'Faculty councils', 'campus', 'closed', '2027-05-20'),
    P('board', 'Cooperative board 2027', 'grange', 'closed', '2027-06-01', 0, 'suspended'),
    P('hills', 'Hill towns 2027', 'grange', 'closed', '2027-06-08', 3, 'suspended'),
    P('lakes', 'Lakeland municipal 2027', 'lakeland', 'candidates', '2027-06-13', 4)
  ]);
  accounts = $state<Array<Account>>([
    A('meridian', 'Meridian Media', 5, [['Robin Alder', true], ['Kim Birch', true], ['Sam Cedar', false]]),
    A('coastline', 'Coastline Weekly', 3, [['Alex Dale', true]]),
    A('campus', 'Campus Union', 2, [['Jo Elm', true], ['Lee Fern', true]]),
    A('grange', 'Grange Cooperative', 4, [['Max Grove', true]], true),
    A('lakeland', 'Lakeland Press', 1, [['Pat Heath', false]])
  ]);
  /** The open project. */
  current = $state('parliament');
  /** Whether a project is open, or the pages above the projects are. */
  inside = $state(true);

  one = $derived(bed.knobs.who === 'one');
  operates = $derived(bed.knobs.who === 'service');
  /** The projects that the person signed in administers. */
  mine = $derived(this.operates ? this.projects : this.projects.filter((p) => p.account === 'meridian'));
  project = $derived(this.projects.find((p) => p.id === this.current)!);
  accountOf(id: string): Account {
    return this.accounts.find((a) => a.id === id) ?? this.accounts[0];
  }
  count(account: string, status?: 'archived'): number {
    return this.projects.filter((p) => p.account === account && (p.status === 'archived') === (status === 'archived')).length;
  }
}
export const service = new Service();

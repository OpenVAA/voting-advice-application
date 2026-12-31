import { buildRoute } from '#lib/routes/index.ts';
import { getEmailUrl } from './email';
import { unwrapEntity } from './entities';
import { entityText } from './entityText';
import { absoluteUrl } from './shareImage';
import type { Constituency, Election, EntityType } from '@openvaa/data';
import type { AppContext } from '#lib/contexts/app/index.ts';
import type { Bookmark } from '#lib/contexts/voter/index.ts';
import type { MatchTree } from '#lib/contexts/voter/matchState.svelte.ts';
import type { EmailUrlResult } from './email';

/** The bookmarked entities of one election, in the order they were bookmarked. */
export interface BookmarkGroup {
  election: Election;
  constituency: Constituency;
  /** The nominations, with their matches when there are any. */
  entities: Array<MaybeWrappedEntityVariant>;
}

export interface ResolvedBookmarks {
  /** The bookmarks found in the results, by election. An election with none is left out. */
  groups: Array<BookmarkGroup>;
  /** The bookmarks of an election or constituency that is not selected, whose nominations are not loaded. */
  otherSelection: Array<Bookmark>;
  /** The bookmarks of the selection that the results do not hold. */
  gone: Array<Bookmark>;
}

/**
 * Find the bookmarked entities in the results of the selected elections and constituencies.
 */
export function resolveBookmarks({
  bookmarks,
  constituencies,
  elections,
  matches
}: {
  bookmarks: ReadonlyArray<Bookmark>;
  constituencies: Array<Constituency>;
  elections: Array<Election>;
  matches: MatchTree;
}): ResolvedBookmarks {
  const groups = new Map<string, BookmarkGroup>();
  for (const election of elections) {
    const constituency = election.getMostSpecificConstituency(constituencies);
    if (constituency) groups.set(election.id, { election, constituency, entities: [] });
  }
  const otherSelection = new Array<Bookmark>();
  const gone = new Array<Bookmark>();
  for (const bookmark of bookmarks) {
    const { entityType, entityId, electionId, constituencyId } = bookmark;
    const group = groups.get(electionId);
    if (group?.constituency.id !== constituencyId) {
      otherSelection.push(bookmark);
      continue;
    }
    const entity = matches[electionId]?.[entityType]?.find((match) => unwrapEntity(match).entity.id === entityId);
    if (entity) group.entities.push(entity);
    else gone.push(bookmark);
  }
  return { groups: [...groups.values()].filter(({ entities }) => entities.length), otherSelection, gone };
}

/** Bookmarked entities of one type in one election, which can be compared with each other. */
export interface TypedBookmarkGroup extends BookmarkGroup {
  entityType: EntityType;
}

/** Split groups by the type of their entities. */
export function groupByType(groups: ReadonlyArray<BookmarkGroup>): Array<TypedBookmarkGroup> {
  return groups.flatMap((group) => {
    const entityTypes = [...new Set(group.entities.map((item) => unwrapEntity(item).entity.type))];
    return entityTypes.map((entityType) => ({
      ...group,
      entityType,
      entities: group.entities.filter((item) => unwrapEntity(item).entity.type === entityType)
    }));
  });
}

/** The name of a group: the election's, and the constituency's where the election has several. */
export function groupName({ election, constituency }: Pick<BookmarkGroup, 'constituency' | 'election'>): string {
  return election.singleConstituency ? election.name : `${election.name}, ${constituency.name}`;
}

/**
 * Write a list of bookmarks as plain text: a heading with a link to the app, and under each election and constituency a line for each entity.
 * @param options.origin - The origin the link is made absolute with.
 * @param options.limit - The greatest number of entities to write. A last line tells how many are left out. Default: all
 */
export function bookmarksText({
  groups,
  heading,
  limit = Infinity,
  origin,
  t
}: {
  groups: ReadonlyArray<BookmarkGroup>;
  heading: string;
  limit?: number;
  origin: string;
  t: AppContext['t'];
}): string {
  let room = limit;
  const sections = groups.flatMap(({ election, constituency, entities }) => {
    const written = entities.slice(0, room);
    room -= written.length;
    if (!written.length) return [];
    const lines = written.map((entity) => `- ${entityText(entity, t)}`);
    return [[groupName({ election, constituency }), ...lines].join('\n')];
  });
  const numLeftOut = countBookmarks(groups) - limit;
  return [
    `${heading}\n${absoluteUrl(buildRoute({ route: 'Home' }), origin)}`,
    ...sections,
    ...(numLeftOut > 0 ? [t('bookmarks.export.leftOut', { numBookmarks: numLeftOut })] : [])
  ].join('\n\n');
}

/**
 * Make an email link with a list of bookmarks. A list too long for one loses its last entities.
 * @returns The link, and whether entities are left out.
 */
export function bookmarksEmail(options: Omit<Parameters<typeof bookmarksText>[0], 'limit'>): EmailUrlResult {
  const { groups, heading } = options;
  function write(limit?: number): EmailUrlResult {
    return getEmailUrl({ subject: heading, to: '', body: bookmarksText({ ...options, limit }) });
  }

  let email = write();
  if (!email.truncated) return email;
  for (let limit = 1; limit < countBookmarks(groups); limit++) {
    const longer = write(limit);
    if (longer.truncated) break;
    email = longer;
  }
  return { ...email, truncated: true };
}

/** The number of entities in the groups. */
export function countBookmarks(groups: ReadonlyArray<BookmarkGroup>): number {
  return groups.reduce((sum, { entities }) => sum + entities.length, 0);
}

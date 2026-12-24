import qs from 'qs';
import { parseParams } from './parseParams';
import type { Id } from '@openvaa/core';
import type { DataRoot } from '@openvaa/data';

/**
 * The address without the election and constituency ids that name nothing in the data root, such as those of a link to an earlier election's application.
 *
 * The Voter App's layout load redirects to it before the selection is decided, so that neither the lookups by id, the voter context, which reads the ids from the address, nor a `next=` target made of the address meets an unknown id. The ids that are known and every other search parameter are kept.
 *
 * @param dataRoot - The data root that holds the elections and the constituencies.
 * @param pathname - The path of the address, returned as it is.
 * @param search - The search part of the address.
 * @returns The path and the search without the unknown ids, or `undefined` when the address holds none.
 */
export function addressWithoutUnknownIds({
  dataRoot,
  pathname,
  search
}: {
  dataRoot: DataRoot;
  pathname: string;
  search: string;
}): string | undefined {
  const params = parseParams({ url: { search } });
  const electionIds = [params.electionId ?? []].flat();
  const constituencyIds = [params.constituencyId ?? []].flat();
  const electionId = knownIds(electionIds, dataRoot.elections);
  const constituencyId = knownIds(constituencyIds, dataRoot.constituencies);
  if (electionId.length === electionIds.length && constituencyId.length === constituencyIds.length) return undefined;
  const cleaned = qs.stringify(
    { ...qs.parse(search.replace(/^\?/, '')), electionId, constituencyId },
    { encodeValuesOnly: true }
  );
  return `${pathname}${cleaned ? `?${cleaned}` : ''}`;
}

/** The ids that name one of the objects, in the order given. */
function knownIds(ids: Array<Id>, objects: Array<{ id: Id }>): Array<Id> {
  const known = new Set(objects.map((o) => o.id));
  return ids.filter((id) => known.has(id));
}

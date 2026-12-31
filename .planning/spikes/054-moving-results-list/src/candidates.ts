import { nominations as first, root } from '../../048-answer-table-test-bed/src/data';
import type { CandidateNomination } from '@openvaa/data';

/** Spike 048's candidates and enough made from them for 640, each with some answers of another, so that few scores are equal. */
const MOST = 640;
const own = first.map((n) => n.entity.data as unknown as Record<string, any>);
const extra = Array.from({ length: MOST - own.length }, (_, i) => {
  const a = own[i % own.length];
  const b = own[(i * 7 + 3 + Math.floor(i / own.length)) % own.length];
  const answers = Object.fromEntries(Object.entries(a.answers).map(([id, v], j) => [id, (i * 5 + j * 3) % 7 < 3 ? (b.answers[id] ?? v) : v]));
  return { ...a, id: `x${i}`, firstName: a.firstName, lastName: `${b.lastName} ${i + own.length + 1}`, answers };
});
root.update(() => {
  root.provideEntityData(extra as never);
  root.provideNominationData(
    extra.map((c, i) => ({
      id: `nx${i}`,
      entityType: 'candidate',
      entityId: c.id,
      electionId: 'e',
      constituencyId: 'k',
      electionSymbol: String(100 + i),
      parentNominationId: first[i % own.length].parentNomination!.id,
      parentNominationType: 'organization'
    })) as never
  );
});
export const nominations = root.candidateNominations as Array<CandidateNomination>;

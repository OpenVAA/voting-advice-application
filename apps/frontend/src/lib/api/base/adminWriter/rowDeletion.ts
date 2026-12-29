import { z } from 'zod';

/** What deleting a row of the structure does: the nominations that go with it, the links and the nested or grouped constituencies that lose it, and the questions and categories that apply to it among others. `stranded_nominations` and `sole_scopes` are what stands in the way of the delete. */
export const StructureDeletionSchema = z.strictObject({
  nominations: z.number(),
  links: z.number(),
  constituencies: z.number(),
  scopes: z.number(),
  stranded_nominations: z.number(),
  sole_scopes: z.number()
});

/** What deleting an entity does: the answers, nominations, factions and invitations that go with it, and the accounts that can no longer edit it. `listed_nominations` is what stands in the way of the delete. */
export const EntityDeletionSchema = z.strictObject({
  answers: z.number(),
  nominations: z.number(),
  factions: z.number(),
  accounts: z.number(),
  invitations: z.number(),
  listed_nominations: z.number()
});

/** What deleting a row does, which a delete names again so that it does nothing else. */
export const RowDeletionSchema = z.union([StructureDeletionSchema, EntityDeletionSchema]);

/** What deleting a row does. */
export type RowDeletion = z.infer<typeof RowDeletionSchema>;

/** One of the counts of a {@link RowDeletion}. */
export type DeletionCount = keyof z.infer<typeof StructureDeletionSchema> | keyof z.infer<typeof EntityDeletionSchema>;

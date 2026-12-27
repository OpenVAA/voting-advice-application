import { z } from 'zod';
import { FeatureListSchema } from '../../settings/features';

/** The numbers of a plan by key; see `PLAN_LIMITS`. */
const LimitsSchema = z.record(z.string(), z.number().int().nonnegative());

/** One plan of `plans`. `features` is null for a plan with every feature, and `projects` counts the projects that were given it. */
const PlanSchema = z.strictObject({
  key: z.string(),
  name: z.string(),
  limits: LimitsSchema,
  features: FeatureListSchema.nullable(),
  is_default: z.boolean(),
  projects: z.number()
});

/** One plan. */
export type Plan = z.infer<typeof PlanSchema>;

/** The answer of `plans`, in the order they were made. */
export const PlansSchema = z.array(PlanSchema);

/**
 * The answer of `project_entitlements`: what a project was given and what it has used.
 *
 * `plan` is null for a project without limits, and its `changed` says that the plan of that key is no longer what the project was given. `max` of a limit holds its `extra`, the sum of what every key of `extras` adds, and `used` is null for one that is not counted. `features.plan` is null for every feature, and `features.extra` holds each extra feature once. `extras` is null for a caller who does not manage the project's account. `protected` says that no limit closes the Voter App now.
 */
export const ProjectEntitlementsSchema = z.strictObject({
  plan: z.strictObject({ key: z.string(), name: z.string(), given_at: z.string(), changed: z.boolean() }).nullable(),
  limits: z.array(z.strictObject({ key: z.string(), max: z.number(), extra: z.number(), used: z.number().nullable() })),
  features: z.strictObject({ plan: FeatureListSchema.nullable(), extra: FeatureListSchema }),
  extras: z.array(z.strictObject({ key: z.string(), limits: LimitsSchema, features: FeatureListSchema })).nullable(),
  voters_close_at: z.string().nullable(),
  contestants_close_at: z.string().nullable(),
  protected: z.boolean()
});

/** What a project was given and what it has used. */
export type ProjectEntitlements = z.infer<typeof ProjectEntitlementsSchema>;

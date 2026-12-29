import { z } from 'zod';

/** The feature keywords this codebase gates. The database accepts any well-formed keyword. */
export const FEATURE_KEYWORDS = ['llm', 'connected_programs'] as const;

/** One of {@link FEATURE_KEYWORDS}. */
export type FeatureKeyword = (typeof FEATURE_KEYWORDS)[number];

/** One keyword: a lower-case letter, then up to 31 of lower-case letters, digits, `_` and `-`. The same pattern is the CHECK of `projects.features`. */
export const FEATURE_KEYWORD_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;

/** A list of keywords as the database answers it: each matches {@link FEATURE_KEYWORD_PATTERN}, and none repeats. */
export const FeatureListSchema = z
  .array(z.string().regex(FEATURE_KEYWORD_PATTERN))
  .refine((list) => new Set(list).size === list.length, { message: 'A feature keyword is repeated' });

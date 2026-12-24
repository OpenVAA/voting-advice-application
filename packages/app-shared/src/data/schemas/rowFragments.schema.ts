import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';

/** A version: an `updated_at` string as PostgREST delivered it. */
export const VersionSchema = /* @__PURE__ */ z.string().min(1);

/** A contestant's name: a candidate's first and last name as one string, another entity's localized name. */
export const ContestantNameSchema = /* @__PURE__ */ z
  .union([/* @__PURE__ */ z.string(), LocalizedStringSchema])
  .nullable();

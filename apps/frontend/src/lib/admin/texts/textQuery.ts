import { choiceKey, defineListQuery, pageKey, searchKey } from '#lib/admin/utils/listQuery.ts';
import { TEXT_APPS } from './textRules';
import type { ListQueryOf } from '#lib/admin/utils/listQuery.ts';

/**
 * What a text's state can be filtered by. `changed`: the project has its own text in some language. `broken`: one of those breaks a rule. `unused`: the project has its own text for a key that the apps no longer have.
 */
export const TEXT_STATES = ['changed', 'broken', 'unused'] as const;

/** One of {@link TEXT_STATES}. */
export type TextState = (typeof TEXT_STATES)[number];

const SPEC = { app: choiceKey(TEXT_APPS), state: choiceKey(TEXT_STATES), q: searchKey(), page: pageKey() };

/** The query of the list of texts. */
export const TEXT_QUERY = /* @__PURE__ */ defineListQuery(SPEC);

/** A query of the list of texts. */
export type TextQuery = ListQueryOf<typeof SPEC>;

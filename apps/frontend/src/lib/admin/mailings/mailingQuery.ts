import { defineListQuery, pageKey } from '#lib/admin/utils/listQuery.ts';

/** The query of the list of mailings. */
export const MAILING_QUERY = /* @__PURE__ */ defineListQuery({ page: pageKey() });

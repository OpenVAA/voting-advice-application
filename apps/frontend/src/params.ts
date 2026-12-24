import { defineParams } from '@sveltejs/kit/params';
import { match as matchContestantEntityPage } from '#lib/routes/matchers/contestantEntityPage.ts';
import { match as matchEtPl } from '#lib/routes/matchers/etPl.ts';
import { match as matchEtSg } from '#lib/routes/matchers/etSg.ts';
import { match as matchExtPage } from '#lib/routes/matchers/extPage.ts';
import { match as matchServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
import { match as matchUuid } from '#lib/routes/matchers/uuid.ts';

/**
 * The route param matchers. Each key is the name a route uses in its brackets, such as `[[entityTab=etPl]]`, and each matcher returns the param when it matches and `undefined` otherwise, which SvelteKit answers with its built-in 404.
 */
export const params = defineParams({
  contestantEntityPage: (param) => (matchContestantEntityPage(param) ? param : undefined),
  etPl: (param) => (matchEtPl(param) ? param : undefined),
  etSg: (param) => (matchEtSg(param) ? param : undefined),
  extPage: (param) => (matchExtPage(param) ? param : undefined),
  servedEntityType: (param) => (matchServedEntityType(param) ? param : undefined),
  uuid: (param) => (matchUuid(param) ? param : undefined)
});

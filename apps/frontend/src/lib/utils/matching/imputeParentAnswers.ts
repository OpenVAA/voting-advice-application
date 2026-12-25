import { log } from '@openvaa/app-shared';
import { isObjectType, OBJECT_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { oneNominationPerEntity } from '#lib/utils/entities.ts';
import { borda } from './borda';
import { MatchingProxy } from './imputeParentAnswers.type';
import { median } from './median';
import { mode } from './mode';
import type { AnswerDict, Id } from '@openvaa/core';
import type {
  AllianceNomination,
  Answer,
  AnyNominationVariant,
  AnyQuestionVariant,
  FactionNomination,
  OrganizationNomination
} from '@openvaa/data';

/**
 * Impute the answers for the provided `Nomination`s from their child `Nomination`s.
 *
 * A parent's own answer always wins: only the matchable questions the parent's entity leaves unanswered are imputed. The children are an alliance nomination's organization nominations, all candidate nominations of an organization nomination, those of its factions included, and a faction nomination's own. A candidate nominated in two places under the parent counts once. The imputed value depends on the question type: the median choice for ordinal questions, the mode for categorical ones, the median for numbers and a Borda count for preference orders.
 *
 * # Two passes
 *
 *   - **Organizations and factions:** candidate nominations (children) → organization and faction nominations (parents).
 *   - **Alliances:** organization nominations (children) → alliance nominations (parents). An organization usually holds no answers of its own, so this pass reads each child's answers from the proxy the first pass made for it, passed in `childProxies`.
 *
 * # Why proxies
 *
 * The imputed answers are written to a `MatchingProxy` that wraps the nomination, never to the entity with `entity.setAnswer()`. Writing to the entity would leak imputed values into every other read path (filters, entity details, info questions) and could not be undone. `algorithm.match()` accepts the proxies directly, and they are discarded once matching is done.
 *
 * # `childProxies`
 *
 * Without `childProxies`, each child's answer is read from `child.entity.getAnswer(question)`, which is what the organization and faction pass uses. With it, a child that has a proxy in the map is read from `proxy.answers[question.id]`, which composes the alliance pass on top of the organization pass.
 *
 * # Organizations before alliances
 *
 * The caller, `contexts/voter/matchState.svelte.ts`, must run the organization pass before the alliance pass within each election, so the organization proxies exist when the alliance pass reads them.
 *
 * @param nominations - The parent-entity nominations to impute answers for.
 * @param questions - The question pool to consider; only matchable opinion questions are imputed.
 * @param childProxies - Optional map of pre-imputed proxy answers, keyed by child nomination id. When a child has a proxy in this map, its `proxy.answers[questionId]?.value` is read instead of `child.entity.getAnswer(question)?.value`. Enables Pass 2 cascading.
 * @returns An array of `MatchingProxy<TNomination>` — one per input nomination, with imputed answers attached.
 */
export function imputeParentAnswers<
  TNomination extends OrganizationNomination | FactionNomination | AllianceNomination
>({
  nominations,
  questions,
  childProxies
}: {
  nominations: Array<TNomination>;
  questions: Array<AnyQuestionVariant>;
  childProxies?: Map<Id, MatchingProxy<AnyNominationVariant>>;
}): Array<MatchingProxy<TNomination>> {
  // The base for proxy answers
  const proxyAnswers: Array<AnswerDict> = nominations.map((n) => structuredClone(n.answers ?? {}));

  // Build the output
  function buildProxies(): Array<MatchingProxy<TNomination>> {
    const proxies: Array<MatchingProxy<TNomination>> = [];
    for (let i = 0; i < nominations.length; i++) proxies.push(new MatchingProxy(nominations[i], proxyAnswers[i]));
    return proxies;
  }

  const matchableQuestions = questions.filter((q) => q.isMatchable);
  if (matchableQuestions.length === 0) return buildProxies();

  for (let i = 0; i < nominations.length; i++) {
    const parent = nominations[i];
    let children: ReadonlyArray<AnyNominationVariant>;
    if (isObjectType(parent, OBJECT_TYPE.AllianceNomination)) {
      children = parent.organizationNominations;
    } else if (isObjectType(parent, OBJECT_TYPE.OrganizationNomination)) {
      children = oneNominationPerEntity(parent.allCandidateNominations);
    } else {
      children = (parent as FactionNomination).candidateNominations;
    }
    if (children.length === 0) continue;

    // Only impute the answer if it's missing NB. If we enable different imputation methods, we should overwrite answers imputed with a different method
    const unansweredQuestions = matchableQuestions.filter((q) => parent.entity.getAnswer(q) == null);
    if (unansweredQuestions.length === 0) continue;

    for (const question of unansweredQuestions) {
      const answers = children
        .map((c) => {
          const proxy = childProxies?.get(c.id);
          if (proxy) return proxy.answers[question.id]?.value;
          return c.entity.getAnswer(question)?.value;
        })
        .filter((v) => v != null);
      if (answers.length === 0) continue;

      // Impute the answer based on the question type
      let value: Id | number | Array<Id> | undefined;

      try {
        // 1. Ordinal questions use median (assuming the choices are in the correct order) NB. We do not consider the possible uneven spacing of the choices’ normalizedValues NB. In case of ties, the first encountered choice is used
        if (isObjectType(question, OBJECT_TYPE.SingleChoiceOrdinalQuestion)) {
          const choiceIds = question.choices.map((c) => c.id);
          const indexAnswers = answers.map((a) => choiceIds.indexOf(a as Id)).filter((i) => i >= 0);
          const imputedIndex =
            indexAnswers.length > 0 ? median(indexAnswers, { returnFirstWhenTied: true }) : undefined;
          if (imputedIndex != null) value = question.choices[imputedIndex].id;
          // 2. Categorical questions use mode NB. In case of draws, the first encountered choice is used
        } else if (isObjectType(question, OBJECT_TYPE.SingleChoiceCategoricalQuestion)) {
          value = mode(answers as Array<Id>);
          // 3. Number questions use median NB. An option to use mean could be provided
        } else if (isObjectType(question, OBJECT_TYPE.NumberQuestion)) {
          value = median(answers.filter((v) => typeof v === 'number'));
          // 4. Preference order questions use the Borda count NB. In case of ties, the first choice in the question's order is used. Child values that ensure to missing are skipped and stale ids dropped
        } else if (isObjectType(question, OBJECT_TYPE.PreferenceOrderQuestion)) {
          const rankings = answers.map((a) => question.ensureValue(a)).filter((v) => Array.isArray(v));
          const ranking = borda({
            choiceIds: question.choices.map((c) => c.id),
            rankings,
            maxLength: question.effectiveMaxSelections
          });
          if (ranking.length > 0) value = ranking;
        }
      } catch (e) {
        log.error(`Matching.imputeParentAnswers: Error imputing answer for question ${question.id}`, { err: e });
        continue;
      }

      // Store the imputed answer
      if (value != null) {
        proxyAnswers[i][question.id] = {
          value: value
        } as Answer<typeof value>;
      }
    }
  }

  return buildProxies();
}

/**
 * Unwrap a proxied `Match`.
 */
export function unwrapProxiedMatch<TNomination extends AnyNominationVariant>({
  distance,
  subMatches,
  target: proxy
}: Match<MatchingProxy<TNomination>>): Match<TNomination> {
  return new Match({ distance, target: proxy.target, subMatches });
}

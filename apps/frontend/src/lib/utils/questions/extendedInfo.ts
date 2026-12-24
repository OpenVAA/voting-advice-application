import { getCustomData } from '@openvaa/app-shared';
import type { AnyQuestionVariant } from '@openvaa/data';

/**
 * Whether the question has content for the extended-info popup: info text, info sections, arguments or terms.
 * @param question - The question to check.
 * @returns `true` if the question has info text or at least one info section, argument or term.
 */
export function hasExtendedInfo(question: AnyQuestionVariant): boolean {
  const { infoSections, terms } = getCustomData(question);
  return !!question.info || !!infoSections?.length || hasArguments(question) || !!terms?.length;
}

/**
 * Whether the question has pro or con arguments to show.
 * @param question - The question to check.
 * @returns `true` if at least one of the question's argument groups holds an argument.
 */
export function hasArguments(question: AnyQuestionVariant): boolean {
  return !!getCustomData(question).arguments?.some((group) => !!group.arguments?.length);
}

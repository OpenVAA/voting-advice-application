import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { QuestionExtendedInfo } from '#lib/components/questions/index.ts';
import type { AnyQuestionVariant } from '@openvaa/data';

/** Opens a question's info in the app's drawer, as the info button of the answering flow does. */
export function showInfo(question: AnyQuestionVariant) {
  drawerHost.open({ key: drawerHost.newKey('question-info'), title: () => question.text, component: QuestionExtendedInfo, props: () => ({ question, class: 'p-lg' }) });
}

import type { Answer, AnswerValue, Choice, Image } from '@openvaa/data';
import type {
  Emoji,
  HeroContent,
  QuestionArguments,
  QuestionInfoSection,
  TermDefinition,
  VideoContent
} from './customData.type';

/**
 * Mapping between localized types and translated versions.
 */
export type TranslatedMap<TType extends Localized> = TType extends LocalizedString
  ? string
  : TType extends LocalizedObject<infer TValue>
    ? TValue
    : TType extends LocalizedChoice
      ? Choice
      : TType extends LocalizedAnswer<infer TValue>
        ? Answer<TValue>
        : TType extends LocalizedHeroContent
          ? HeroContent
          : TType extends LocalizedVideoContent
            ? VideoContent
            : never;

/**
 * Any localized type.
 */
export type Localized =
  | LocalizedString
  | LocalizedObject
  | LocalizedChoice
  | LocalizedAnswer
  | LocalizedQuestionArguments
  | LocalizedQuestionInfoSections
  | LocalizedTermDefinitions
  | LocalizedHeroContent
  | LocalizedVideoContent;

/**
 * A string translated into different languages.
 */
export type LocalizedString = {
  [locale: string]: string;
};

/**
 * A generic object translated into different languages.
 */
export type LocalizedObject<TValue = unknown> = Record<string, TValue>;

/**
 * A localized `Choice` object.
 */
export type LocalizedChoice = Omit<Choice, 'label'> & {
  label: LocalizedString | string;
};

/**
 * A localized `Answer` object.
 */
export type LocalizedAnswer<TValue extends AnswerValue | unknown = unknown> = Omit<Answer<TValue>, 'info'> & {
  info?: LocalizedString | null;
};

/**
 * A localized `HeroContent` object.
 */
export type LocalizedHeroContent = LocalizedObject<Emoji> | LocalizedObject<Image>;

/**
 * The stored `customData.arguments` of a question: its argument groups for each locale, each locale's list written whole. The data provider resolves the list of the requested locale.
 * @example { fi: [{ type: 'likertPros', arguments: [{ content: 'Perustelu' }] }], sv: [...] }
 */
export type LocalizedQuestionArguments = LocalizedObject<Array<QuestionArguments>>;

/**
 * The stored `customData.infoSections` of a question: its info sections for each locale, each locale's list written whole. The data provider resolves the list of the requested locale.
 */
export type LocalizedQuestionInfoSections = LocalizedObject<Array<QuestionInfoSection>>;

/**
 * The stored `customData.terms` of a question: its term definitions for each locale, each locale's list written whole. The data provider resolves the list of the requested locale.
 */
export type LocalizedTermDefinitions = LocalizedObject<Array<TermDefinition>>;

/**
 * A localized `VideoContent` object.
 */
export type LocalizedVideoContent = LocalizedObject<VideoContent>;

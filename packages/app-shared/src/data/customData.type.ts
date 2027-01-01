import type { Id } from '@openvaa/core';
import type { AnyNominationVariant, AnyQuestionVariant, Image, QuestionCategory } from '@openvaa/data';
import type { ArgumentType } from './argumentType';
import type {
  LocalizedQuestionArguments,
  LocalizedQuestionInfoSections,
  LocalizedTermDefinitions
} from './localized.type';
import type { StoredVideoField } from './schemas/storedVideo.schema';

/**
 * Custom data properties for different `DataObject`s.
 * Be sure to update the mapping below when adding new custom data properties.
 */
export type CustomData = {
  /**
   * Typing of `customData` for any `Nomination` objects.
   */
  Nomination: {
    /**
     * A nomination can be marked as unconfirmed if the candidate registers in the app before the official electoral lists are published.
     */
    unconfirmed?: boolean;
    /**
     * The name of a parent organization or alliance that the nomination's editor typed in the Contestant App because the application does not list it.
     */
    requestedParentOrganization?: string;
  };
  /**
   * Typing of `customData` for any `Question` objects.
   */
  Question: {
    /**
     * Whether an open answer can be added in the Contestant App.
     */
    allowOpen?: boolean;
    /**
     * For `QuestionInput`. If `true`, translations cannot be entered.
     */
    disableMultilingual?: boolean;
    /**
     * Optional instructions shown to the candidate when filling out any question, info or opinion, but not to the voters. Stored as a plain string, shown in every locale, or as a `LocalizedString`; this is the text of the locale the data was read in.
     */
    fillingInfo?: string;
    /**
     * Whether the question can be used for filtering in the results section of the Voter App.
     */
    filterable?: boolean;
    /**
     * Optional hero content for the category to be displayed as an illustration.
     */
    hero?: HeroContent;
    /**
     * If `true`, the question will be hidden in the Voter App but still visible in the Contestant App. Default `false`.
     */
    hidden?: boolean;
    /**
     * If `true`, Candidates cannot edit the question. A locked question is never considered `required`. Has no effect on opinion questions. Default `false`.
     */
    locked?: boolean;
    /**
     * For `QuestionInput`. If `true` for a text input, a `textarea` will be used instead of a `text` input.
     */
    longText?: boolean;
    /**
     * For number questions: the maximum answer value. When both `min` and `max` are set the question is matchable; the Supabase data provider bridges these into `NumberQuestionData.min`/`max`. The database refuses a greater answer.
     */
    max?: number;
    /**
     * For `MultipleTextInput`: the maximum number of value rows. Once reached, adding further rows is disabled, and the database refuses a longer list.
     */
    maxItems?: number;
    /**
     * For text questions: the most characters an answer has in each language. The inputs set it as their `maxlength`, and the database refuses a longer answer.
     */
    maxlength?: number;
    /**
     * For multiple-choice questions, both multi-choice categorical (`multipleChoiceCategorical`) and ranking (`preferenceOrder`): the most choices a valid answer selects or ranks. With neither `minSelections` nor `maxSelections` set, a categorical answer selects at least one choice and a ranking ranks every choice. The database refuses a ranking bound outside 1 to the number of choices and a `minSelections` above the `maxSelections`. The Supabase data provider bridges both bounds into the question data's `minSelections`/`maxSelections`. The database refuses an answer with more choices.
     */
    maxSelections?: number;
    /**
     * For image questions: the most bytes an uploaded answer file holds, a whole number from 1 to 20971520 (20 MiB). Without it the limit is 20 MiB. The database refuses any other value, and refuses an upload slot for a larger file.
     */
    maxUploadBytes?: number;
    /**
     * For number questions: the minimum answer value. When both `min` and `max` are set the question is matchable; the Supabase data provider bridges these into `NumberQuestionData.min`/`max`. The database refuses a smaller answer.
     */
    min?: number;
    /**
     * For `MultipleTextInput`: the minimum number of value rows. A value greater than 1 renders that many rows initially and prevents deletion below it.
     */
    minItems?: number;
    /**
     * For multiple-choice questions, both multi-choice categorical (`multipleChoiceCategorical`) and ranking (`preferenceOrder`): the fewest choices a valid answer selects or ranks. Zero selections is always treated as unanswered. With neither `minSelections` nor `maxSelections` set, a categorical answer selects at least one choice and a ranking ranks every choice. The database refuses a ranking bound outside 1 to the number of choices and a `minSelections` above the `maxSelections`. The Supabase data provider bridges both bounds into the question data's `minSelections`/`maxSelections`.
     */
    minSelections?: number;
    /**
     * Whether a multiple-choice question’s options should be displayed vertically instead of the default horizontal layout.
     */
    vertical?: boolean;
    /**
     * Properties for arguments for the question, such as pros and cons distilled from the open answers supplied by the candidates. Stored for each locale as {@link LocalizedQuestionArguments}; this is the list of the locale the data was read in.
     */
    arguments?: Array<QuestionArguments>;
    /**
     * Properties for further information for the question, organized into sections. Stored for each locale as {@link LocalizedQuestionInfoSections}; this is the list of the locale the data was read in.
     */
    infoSections?: Array<QuestionInfoSection>;
    /**
     * Properties for definitions of terms used in the question text. Stored for each locale as {@link LocalizedTermDefinitions}; this is the list of the locale the data was read in.
     */
    terms?: Array<TermDefinition>;
    /**
     * For a preference-order question: the labels shown at the top and the bottom of the ranked list. Each is stored as a `LocalizedString` and resolved by the provider to the locale the data was read in.
     */
    rangeLabels?: RankingRangeLabels;
    /**
     * Properties for optional video content for the question.
     */
    video?: StoredVideoField;
  };
  /**
   * Typing of `customData` for `QuestionCategory` objects.
   */
  QuestionCategory: {
    /**
     * Optional hero content for the category to be displayed as an illustration.
     */
    hero?: HeroContent;
    /**
     * Properties for optional video content for the question category, displayed on the category into page.
     */
    video?: StoredVideoField;
  };
};

/**
 * Mapping between different `DataObject`s and their custom data properties.
 */
export type CustomDataMap<TData> = TData extends AnyNominationVariant
  ? CustomData['Nomination']
  : TData extends AnyQuestionVariant
    ? CustomData['Question']
    : TData extends QuestionCategory
      ? CustomData['QuestionCategory']
      : object;

/**
 * Content to show as a hero figure for supported objects.
 */
export type HeroContent = Emoji | Image;

/**
 * An emoji to be displayed as a hero figure.
 * @example { emoji: '🎃' }
 */
export type Emoji = {
  /** A single emoji character or emoji sequence */
  emoji: string;
};

/**
 * The labels of the two ends of a ranking question's ranked list.
 */
export type RankingRangeLabels = {
  /**
   * The label at the top of the ranked list, such as "Most important".
   */
  top?: string;
  /**
   * The label at the bottom of the ranked list, such as "Least important".
   */
  bottom?: string;
};

/**
 * A set of arguments extracted from comment.
 */
export type QuestionArguments = {
  /**
   * The arguments.
   */
  arguments: Array<Argument>;
  /**
   * The type of the arguments.
   */
  type: ArgumentType;
  /**
   * Possible reference to a specific choice in case of categorical arguments.
   */
  choiceId?: Id;
  /**
   * Set when a language model wrote the arguments.
   */
  ai?: AiProvenance;
};

/**
 * Where a text a language model wrote came from, and whether a person has approved it.
 *
 * A text that carries this and is not approved is a draft: it is stored, an administrator sees it for review, and no reader of the published data gets it. An approved text is shown as plain text with a statement that AI wrote it.
 */
export type AiProvenance = {
  /**
   * The model that wrote the text, as its provider names it.
   */
  model: string;
  /**
   * When the text was generated, as an ISO 8601 time.
   */
  generatedAt: string;
  /**
   * Whether an administrator has approved the text for publication.
   */
  approved?: boolean;
};

/**
 * Represents a condensed argument extracted from comments.
 */
export type Argument = {
  /**
   * The unique identifier for this argument (currently a mock id generated by the LLM)
   */
  id?: string;
  /**
   * The condensed argument text
   */
  content: string;
};

/**
 * The properties for defining generated question info in customData
 */
export type QuestionInfoSection = {
  /**
   * The title of the section.
   */
  title: string;
  /**
   * The (html) content of the section. Plain text when {@link QuestionInfoSection.ai} is set.
   */
  content: string;
  /**
   * Set when a language model wrote the section.
   */
  ai?: AiProvenance;
};

/**
 * The properties for defining term definitions in customData
 */
export type TermDefinition = {
  /**
   * The strings that trigger the popup. There may in theory be many different forms in the same question.
   */
  triggers: Array<string>;
  /**
   * Title of the term explanation (the term)
   */
  title?: string;
  /**
   * Term explanation. Plain text when {@link TermDefinition.ai} is set.
   */
  content: string;
  /**
   * Set when a language model wrote the explanation.
   */
  ai?: AiProvenance;
};

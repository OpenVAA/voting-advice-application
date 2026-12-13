import type { Id } from '@openvaa/core';
import type { AnyNominationVariant, AnyQuestionVariant, Image, QuestionCategory } from '@openvaa/data';
import type { VideoAlignment } from '../settings/videoSettings';
import type { ArgumentType } from './argumentType';
import type {
  LocalizedQuestionArguments,
  LocalizedQuestionInfoSections,
  LocalizedTermDefinitions
} from './localized.type';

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
     * Optional information shown to the candidate when filling out the question, but not the voters.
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
     * For number questions: the maximum answer value. When both `min` and `max` are set the question is matchable; the Supabase data provider bridges these into `NumberQuestionData.min`/`max`.
     */
    max?: number;
    /**
     * For `MultipleTextInput`: the maximum number of value rows. Once reached, adding further rows is disabled.
     */
    maxItems?: number;
    /**
     * For `QuestionInput`. If provided, will set the `maxlength` of text inputs.
     */
    maxlength?: number;
    /**
     * For multiple-choice questions, both multi-choice categorical (`multipleChoiceCategorical`) and ranking (`preferenceOrder`): the most choices a valid answer selects or ranks. With neither `minSelections` nor `maxSelections` set, a categorical answer selects at least one choice and a ranking ranks every choice. The database refuses a ranking bound outside 1 to the number of choices and a `minSelections` above the `maxSelections`. The Supabase data provider bridges both bounds into the question data's `minSelections`/`maxSelections`.
     */
    maxSelections?: number;
    /**
     * For number questions: the minimum answer value. When both `min` and `max` are set the question is matchable; the Supabase data provider bridges these into `NumberQuestionData.min`/`max`.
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
     * Properties for optional video content for the question.
     */
    video?: VideoContent;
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
    video?: VideoContent;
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
   * The (html) content of the section.
   */
  content: string;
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
   * Term explanation
   */
  content: string;
};

/**
 * The properties for defining video content in customData. See the `Video` component for more details.
 */
export type VideoContent = {
  /**
   * The title of the video for labelling.
   */
  title: string;
  /**
   * The source URLs of the video.
   */
  sources: Array<string>;
  /**
   * The source URL for the video's captions.
   */
  captions: string;
  /**
   * The poster image URL for the video.
   */
  poster: string;
  /**
   * The source URLs of an optional short, silent loop shown muted before the voter presses play. It is only played when the project's `video.waitingLoop` setting is on.
   */
  waitingSources?: Array<string>;
  /**
   * The aspect ratio of the video's box. When given, the box keeps this ratio and the video is drawn inside it, letterboxed if its own ratio differs. When absent, the box fills its container and the video covers it, cropped as `alignment` sets.
   */
  aspectRatio?: number;
  /**
   * Which part of the video stays visible when it is cropped to fill its box. Only used when `aspectRatio` is absent. Default: `center`.
   */
  alignment?: VideoAlignment;
  /**
   * Optional transcript text for the video as a HTML string. If empty, `captions` will be used instead.
   */
  transcript?: string;
};

import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ExpanderProps = Omit<SvelteHTMLElements['div'], 'title'> & {
  /**
   * The content of the expander.
   */
  children?: Snippet;
  /**
   * The visible text of the toggle button, which also names the button for assistive technology. A snippet renders inside the button, so it must contain phrasing content only.
   */
  title: string | Snippet;
  /**
   * The color of the next-icon that is used in the expander.
   *
   * @default 'secondary'
   */
  iconColor?: Color;
  /**
   * The position of the next-icon that is used in the expander.
   *
   * @default 'text'
   */
  iconPos?: string;
  /**
   * Variable with which to configure the expanders title if no variants are in use.
   */
  titleClass?: string;
  /**
   * Variable with which to configure the expanders content if no variants are in use.
   */
  contentClass?: string;
  /**
   * Variable used to define if the expander is expanded or not by default.
   */
  defaultExpanded?: boolean;
  /**
   * Whether the expander is expanded. Bindable, for a caller that holds the state.
   *
   * @default defaultExpanded
   */
  expanded?: boolean;
  /**
   * The level of the heading that the toggle button is wrapped in. Without it, the button is in no heading.
   */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /**
   * Attributes of the toggle button, such as its `id`. The type, the state, the class and the click handler are the expander's own.
   */
  buttonProps?: Omit<
    SvelteHTMLElements['button'],
    'type' | 'aria-expanded' | 'aria-controls' | 'onclick' | 'class' | 'children'
  >;
  /**
   * Variable used to define a variant for the expander.
   */
  variant?: 'read-more' | 'category' | 'question' | 'question-help';
  /**
   * Callback fired when the expander is expanded.
   */
  onExpand?: () => void;
  /**
   * Callback fired when the expander is collapsed.
   */
  onCollapse?: () => void;
};

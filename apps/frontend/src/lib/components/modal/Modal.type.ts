import type { Snippet } from 'svelte';
import type { IconName } from '#lib/components/icon/index.ts';
import type { ModalContainerProps } from './ModalContainer.type';

export type ModalProps = Omit<ModalContainerProps, 'children'> & {
  /**
   * The name of an icon shown above the title as decoration.
   */
  icon?: IconName;
  /**
   * The content of the modal.
   */
  children?: Snippet;
  /**
   * The action buttons to display.
   */
  actions?: Snippet;
  /**
   * Optional classes to add to the dialog box itself. Note that the basic `class` property is applied to the `<dialog>` element, which is rarely needed.
   */
  boxClass?: string;
};

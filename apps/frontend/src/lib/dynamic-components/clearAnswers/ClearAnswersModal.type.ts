export type ClearAnswersModalProps = {
  /**
   * Called once the answers are cleared and the dialog has closed and given the focus back, so that the caller can move it. @default undefined
   */
  onClear?: () => void;
};

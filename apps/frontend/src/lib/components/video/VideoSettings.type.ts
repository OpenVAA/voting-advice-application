import type { VideoViewerPreferences } from './videoViewerPreferences';

/**
 * The settings dialog's properties. Named apart from `VideoSettingsProps`, the project's start settings of `Video`.
 */
export type VideoSettingsDialogProps = {
  /**
   * The viewer's current preferences, shown as the chosen options.
   */
  preferences: VideoViewerPreferences;
  /**
   * Whether to offer the caption size, colour and background. `false` for a video without speech, which has no captions: only the playback speed is offered.
   */
  showCaptionOptions: boolean;
  /**
   * Called with the whole changed preferences each time the viewer chooses an option.
   */
  onChange: (preferences: VideoViewerPreferences) => void;
  /**
   * Called when the dialog closes. Note that the dialog may still be transitioning to `hidden`.
   */
  onClose?: () => void;
};

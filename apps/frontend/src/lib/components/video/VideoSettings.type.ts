import type { VideoViewerPreferences } from './videoViewerPreferences';

/**
 * The settings dialog's properties.
 */
export type VideoSettingsProps = {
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
};

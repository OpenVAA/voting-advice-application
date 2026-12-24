# Additional data for the voter application

Some of the application data is not needed for the candidate application and can, thus, be provided a bit later. These include:

- [ ] Content for the introduction views in the voter application
- [ ] Additional supporting information for statements, such as video
- [ ] Text content only visible in the voter application

## Videos

A statement or a question category can have a short video. For each video, prepare:

- **The video file**, preferably in two formats (for example `mp4` and `webm`), and a **poster image** shown before it plays.
- **A title** in every language of the application.
- **Captions in every language**, as WebVTT (`.vtt`) or SRT (`.srt`) files. The application shows the captions of the voter's language, and the captions of the default language when that language has none. A video with speech cannot be published without captions.
- **Optionally a transcript**, the spoken words as text. Without one, the application builds the transcript from the captions.

**A video without speech.** When a video has no speech and no meaningful sound, it needs no captions. It must instead be marked as having no speech and have a **short description** of what it shows, in every language. Screen-reader users get the description instead of the picture.

**A described version.** When the picture shows something that the speech does not tell — text on screen, a chart, a gesture that carries meaning — blind voters miss it, and the accessibility standard the application follows (WCAG 2.1 AA) requires a **described version**: a version of the video whose narration also tells what is shown. A transcript alone is not enough. The easiest way is to plan for it when the video is made: say aloud what is shown, or avoid information that is only visible.

The technical details, including the caption formats and the exact data, are in [Video content](/developers-guide/configuration/video-content).

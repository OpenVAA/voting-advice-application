# VideoLoopToggle

The control that pauses and resumes a video's waiting loop, separate from the play button that starts the video itself. It sits in the bottom-left corner over the loop.

The button has no visible text: its accessible name and tooltip name the action it performs, "pause" while the loop plays and "resume" while it is paused, and its icon shows the same action.

### Properties

- `paused`: Whether the waiting loop is paused.
- `onToggle`: Called when the button is pressed.
- Any valid attributes of a `Button`, including `class`, except `text`, `icon`, `variant`, `color` and `onclick`.

### Usage

```tsx
<VideoLoopToggle paused={playback.phase === 'loop-paused'} onToggle={toggleLoop} />
```

## Source

- Component: [apps/frontend/src/lib/components/video/VideoLoopToggle.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoLoopToggle.svelte)
- Types: [apps/frontend/src/lib/components/video/VideoLoopToggle.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoLoopToggle.type.ts)

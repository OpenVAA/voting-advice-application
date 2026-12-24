# ProjectTheme

Put a project's theme and font into the page head, so the first server-rendered paint shows them in both colour schemes without JavaScript.

It emits one `<style id="project-theme">` built by `projectThemeCss`, whose rules outrank the build-time theme of `app.css`; for an uploaded font, the preload of its regular face; for a stylesheet font, the link of that stylesheet. The CSS is built only from schema-restricted values: hex colours, family names and storage URLs. Without a theme and a font it emits nothing.

### Properties

- `theme`: The project's palette in both schemes.
- `font`: The project's font.

### Usage

```tsx
<ProjectTheme theme={appCtx.appCustomization.current.theme} font={appCtx.appCustomization.current.font} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.type.ts)

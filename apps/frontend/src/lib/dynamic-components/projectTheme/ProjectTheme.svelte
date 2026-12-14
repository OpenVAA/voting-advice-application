<!--
@component Put a project's theme and font into the page head, so the first server-rendered paint shows them in both colour schemes without JavaScript.

It emits one `<style id="project-theme">` built by `projectThemeCss`, whose rules outrank the build-time theme of `app.css`; for an uploaded font, the preload of its regular face; for a stylesheet font, the link of that stylesheet. The CSS is built only from schema-restricted values: hex colours, family names and storage URLs. Without a theme and a font it emits nothing.

### Properties

- `theme`: The project's palette in both schemes.
- `font`: The project's font.

### Usage

```tsx
<ProjectTheme theme={appCtx.appCustomization.current.theme} font={appCtx.appCustomization.current.font} />
```
-->

<script lang="ts">
  import { projectThemeCss } from '#lib/utils/color/projectThemeCss.ts';
  import type { ProjectThemeProps } from './ProjectTheme.type';

  let { theme, font }: ProjectThemeProps = $props();

  const css = $derived(projectThemeCss({ theme, font }));
</script>

<svelte:head>
  {#if css}
    <!-- The one unsanitised {@html}: projectThemeCss splices only schema-restricted values and throws on "<", so the text cannot leave the element. A <style> written in markup would not interpolate its contents. -->
    {@html `<style id="project-theme">${css}</style>`}
  {/if}
  {#if font?.source === 'upload'}
    <link rel="preload" as="font" type="font/woff2" href={font.preloadUrl} crossorigin="anonymous" />
  {:else if font?.source === 'stylesheet'}
    <link rel="stylesheet" href={font.stylesheetUrl} />
  {/if}
</svelte:head>

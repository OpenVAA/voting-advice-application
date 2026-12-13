# PosterImage

Display a decorative poster across the width of its container, in its dark variant when the system prefers the dark colour scheme. The variant is chosen by the browser, so the first server-rendered paint is already the right one.

### Properties

- `src`: The address of the poster.
- `srcDark`: The address of the poster in the dark colour scheme. When it is not given, `src` is shown in both.
- Any valid attributes of an `<img>` element other than `src` and `alt`. The poster is decorative, so its `alt` is empty.

### Usage

```tsx
<PosterImage src="/images/hero.png" srcDark="/images/hero-dark.png" />
```

## Source

- Component: [apps/frontend/src/lib/components/posterImage/PosterImage.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/posterImage/PosterImage.svelte)
- Types: [apps/frontend/src/lib/components/posterImage/PosterImage.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/posterImage/PosterImage.type.ts)

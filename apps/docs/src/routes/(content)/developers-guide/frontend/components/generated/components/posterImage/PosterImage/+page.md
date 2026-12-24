# PosterImage

Display a poster that fills the width of its container, or in a container that centers its items is no wider than its file. It shows its dark variant when the system prefers the dark colour scheme. The variant is chosen by the browser, so the first server-rendered paint is already the right one.

### Properties

- `src`: The address of the poster.
- `srcDark`: The address of the poster in the dark colour scheme. When it is not given, `src` is shown in both.
- `alt`: The description of the poster, for a poster that carries content. When it is absent or empty, the poster is decorative and its `alt` is empty.
- Any valid attributes of an `<img>` element other than `src` and `alt`.

### Usage

```tsx
<PosterImage src="/images/hero.png" srcDark="/images/hero-dark.png" />
<PosterImage src={poster.url} alt={poster.alt} />
```

## Source

- Component: [apps/frontend/src/lib/components/posterImage/PosterImage.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/posterImage/PosterImage.svelte)
- Types: [apps/frontend/src/lib/components/posterImage/PosterImage.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/posterImage/PosterImage.type.ts)

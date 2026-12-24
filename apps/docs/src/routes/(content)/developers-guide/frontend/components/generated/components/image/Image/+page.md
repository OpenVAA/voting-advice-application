# Image

Display an `@openvaa/data: Image` object, in its dark variant when it has one and the system prefers the dark colour scheme. The variant is chosen by the browser through a `<picture>`, so the first server-rendered paint is already the right one. The `<picture>` generates no box: the `<img>` is laid out as a child of the parent element.

### Properties

- `image`: The `Image` object to display.
- `format`: The preferred format of the image. The default one will be used if the format is not defined or not available.
- `alt`: The alt text. When it is absent or empty, the image object's own `alt` is used, and without that the image is decorative.
- Any valid attributes of an `<img>` element

### Usage

```tsx
<Image image={candidate.image} format="thumbnail" onload={() => console.info('Loaded!')} />
```

## Source

- Component: [apps/frontend/src/lib/components/image/Image.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/image/Image.svelte)
- Types: [apps/frontend/src/lib/components/image/Image.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/image/Image.type.ts)

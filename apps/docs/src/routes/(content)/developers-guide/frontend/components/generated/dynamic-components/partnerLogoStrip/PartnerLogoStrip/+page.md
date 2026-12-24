# PartnerLogoStrip

# Partner logo strip

The project's partner logos as one labelled list that wraps, in their stored order, on the front page of every app: the Voter App's home and the Contestant App's and the Admin App's login screens. The logos are already resolved for the current locale: each holds the locale's replacement image when it has one, and the locale's alt text.

- A logo with a dark image shows it when the system prefers the dark colour scheme.
- A logo with a link is a link that opens in a new tab with `rel="noopener noreferrer"`. Its accessible name is the alt, or `Partner: <host>` when the alt is empty, with the image then decorative.
- A logo with no link and an empty alt is decorative.
- Renders nothing when `logos` is empty or absent.

Test ids: `voter-home-partner-logos` on the list, `voter-home-partner-logo` on each item.

### Properties

- `logos`: The partner logos, resolved for the current locale. Nothing is rendered when the list is empty or absent.
- Any valid attributes of a `<ul>` element.

### Usage

```tsx
<PartnerLogoStrip logos={ctx.appCustomization.current.partnerLogos} class="mt-xl" />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/partnerLogoStrip/PartnerLogoStrip.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/partnerLogoStrip/PartnerLogoStrip.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/partnerLogoStrip/PartnerLogoStrip.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/partnerLogoStrip/PartnerLogoStrip.type.ts)

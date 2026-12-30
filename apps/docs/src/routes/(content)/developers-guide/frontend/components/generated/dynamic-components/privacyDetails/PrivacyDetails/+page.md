# PrivacyDetails

# Privacy details

The sections of a privacy page that the app generates from the project's settings: who is responsible for the data, who processes it for the publisher and the reader's rights.

### Properties

- `settings`: The project's effective settings, read as described below.
- `audience`: The app the page is in, `voter` or `contestant`. Mail, bank identification and AI processing are described to contestants only.
- `analyticsActive`: Whether an analytics provider receives usage data.
- `headingClass`: Classes of the section headings, for a page whose own layout does not space them. Default: none.

### Settings

- `privacy`: The publisher's own details. A member not stored leaves its sentence out, except the contact address, which falls back to `admin.email`.
- `contestantApp.servedEntityTypes`: A registration mode `identity_provider` adds the bank identification line.

### Usage

```tsx
<PrivacyDetails settings={ctx.appSettings} audience="voter" analyticsActive={policy.projection.active} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/privacyDetails/PrivacyDetails.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/privacyDetails/PrivacyDetails.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/privacyDetails/PrivacyDetails.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/privacyDetails/PrivacyDetails.type.ts)

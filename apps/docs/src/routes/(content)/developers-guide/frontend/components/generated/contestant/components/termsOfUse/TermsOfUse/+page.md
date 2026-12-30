# TermsOfUse

A utility component for displaying contestant app terms of use and privacy statement.

After the two dynamic texts it shows a section on usage data, `privacy.usageData.title` and `privacy.usageData.content.gated` or `privacy.usageData.content.free` by the consent mode (`projection.consentMode`), when `analytics.trackEvents` is on and analytics is active (`projection.active` of the app context's `analyticsPolicy`). The keys are not dynamic, so an override of the dynamic texts does not remove the section. The visitor's own Global Privacy Control signal does not hide it: the terms are the same for every user.

Last it shows a section on artificial intelligence, `privacy.aiProcessing.title` and `privacy.aiProcessing.content`, when the publisher has turned on `privacy.aiProcessing`.

### Dynamic component

Accesses `AppContext`: `appSettings` and `analyticsPolicy`.

A dynamic text shown in another language than the page carries that language as its `lang`.

### Usage

```tsx
<TermsOfUse />
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUse.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUse.svelte)

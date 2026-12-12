# Phase 219: Runtime Per-Project Branding - Discussion Log

> **Audit trail only.**

**Date:** 2026-12-12

- **Validation:** the options were Zod + deriveTheme in the app, or also a DB-side check. Chosen: **Zod + deriveTheme in the app** ✓.
- **Fonts:** the options were woff2 uploads only, or uploads or a stylesheet URL. Chosen: **uploads or a stylesheet URL** ✓. The option's description said this breaks the "no third-party font host" criterion; SC2 and BRAND-02 were amended to make the URL an opt-in.
- **Font weights:** the options were 400 + 700 with italics optional, or any set with the missing weights synthesized. Chosen: **400 + 700, italics optional** ✓.
- **Dark assets:** the options were the light asset in both schemes, or a static default dark asset. Chosen: **light asset in both** ✓.

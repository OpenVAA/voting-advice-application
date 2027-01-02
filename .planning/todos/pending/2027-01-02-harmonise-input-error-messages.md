---
created: 2027-01-02
title: Harmonise Input and related error messages in a more prominent format without emoji
area: frontend
tags: [voter, contestant, admin, ui, improvement]
keywords: [error, Input, ErrorMessage, LiveErrorMessage, StatusMessage, FormField, emoji, icon]
source: "Operator, in the Admin App second-round thread"
files:
  - apps/frontend/src/lib/components/statusMessage/StatusMessage.svelte
  - apps/frontend/src/lib/components/errorMessage/ErrorMessage.svelte
  - apps/frontend/src/lib/components/errorMessage/LiveErrorMessage.svelte
  - apps/frontend/src/lib/components/input/Input.svelte
  - apps/frontend/src/lib/components/input/RadioGroup.svelte
  - apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte
  - apps/frontend/src/lib/admin/components/formField/FieldMessages.svelte
  - apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte
  - apps/frontend/src/lib/components/passwordValidator/PasswordValidator.svelte
---

## Problem

The operator asked: "Harmonise all Input and related error messages to use a non-emoji, more prominent format."

Errors of fields come in several formats:

- `Input` and `RadioGroup` use `LiveErrorMessage`, whose inline `StatusMessage` puts an emoji (`dynamic.error.heroEmoji`) before plain `text-error` text.
- The Admin App's `FieldMessages` and `CheckboxGroup` write their own small line with the `warning` icon. `CheckboxGroup` uses a conditional `role="alert"`, which `LiveErrorMessage` exists to avoid.
- `PasswordValidator` lists its errors as bare `text-error` items.

All are easy to miss beside a field.

## Solution

One inline error format, with an icon instead of an emoji and more weight than a line of small red text, used by every field and by the forms around them. Design it on a test bed first.

- Change it in the shared component, so that `Input`'s callers get it without changes, and let the Admin App's field messages use the same component.
- Keep the always-rendered live region and the `aria-describedby` tie, and check the contrast on white and on base-200.
- To decide: whether the inline success message follows (same component), and whether the large centred error page keeps its emoji. The request names only Input and related errors.
- See also `2027-01-02-smooth-reveal-and-removal-in-the-layout-flow.md`: an appearing error is one of its cases.

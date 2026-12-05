---
created: 2026-11-29T00:00:00.000Z
title: The hosted probe's auth.smtp check ignores the send-email hook
area: infra
severity: minor
files:
  - infra/scripts/probe/checks.mjs
  - infra/modules/supabase/settings.tf
---

## Problem

The nuorten-2027 downstream session reported this on 2026-11-29, and the code at fdad04f3c confirms it.

`smtpCheck` in `infra/scripts/probe/checks.mjs` compares the served auth SMTP settings with the root's `smtp` object and does not look at the send-email hook. But `infra/modules/supabase/settings.tf` sends those settings only while the hook is off: `auth_smtp_sent = var.smtp != null && !var.enable_send_email_hook`.

On a fresh project with the hook on, such as nuorten-2027's, the settings are deliberately never sent. So `smtp_host`, `smtp_port`, `smtp_admin_email` and `smtp_sender_name` are null and `smtp_user` is unset, and the probe reports `auth.smtp` FAIL against the intended state. Staging most likely passes only because values sent before the hook was switched on are still stored there, unused.

The downstream accepts this as a known FAIL in its phase 194-04.

## Solution

When `enable_send_email_hook` is true, `smtpCheck` either skips, saying it skipped because the hook takes the mail, or expects the SMTP fields to be unmanaged. The probe already reads the hook switch for its own check.

Add `probe-hosted.test.ts` cases for:
- hook on with null SMTP: pass, or skip;
- hook off with matching SMTP: pass;
- hook off with differing SMTP: fail.

## Resolved

Fixed in 97fd5e6e0: `smtpCheck` passes while `enable_send_email_hook` is on. `probe-hosted.test.ts` covers hook on with nothing sent, hook on with differing stored values, hook on without an smtp object, hook off matching, and hook off differing. test:unit:infra 830/830.

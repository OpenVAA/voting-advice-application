# Phase 284 context: Predefined nominations and invitations

**Goal:** an admin sets an entity's nominations in advance and invites its editor. Requirements NOM-01 to NOM-05. Started on the coordinator's go-ahead (2026-12-24), a reversible choice. No real mail is sent.

## Decisions
- **D-01 One nomination at a time.** `admin_save_nomination` adds or edits one nomination of any of the four types over its version. The contestant's own writer replaces the whole set, which an admin beside them must not do.
- **D-02 The parent's nomination is made when it is missing,** unconfirmed, and the page says so. Publishing a party is a decision of its own.
- **D-03 A refusal is told apart by its SQLSTATE:** OV016 for the election's nomination shape, OV008 for a missing parent, OV005 for nominations listed under one that is moved or removed, OV017 for a registration mode the project does not allow.
- **D-04 Create, nominate and invite is one transaction** (`admin_create_contestant`), so a refusal leaves nothing half made.
- **D-05 Codes stay hashes** (assumption A3). They are in one answer and in the file the browser makes from it, nowhere else.
- **D-06 A bulk invitation is by code.** Addresses of a selection are not known here; inviting many by email comes with the import (286).
- **D-07 A bulk invitation skips whoever can already be reached,** unless the admin asks for new codes in place of unused ones.
- **D-08 The announcement is claimed before it is mailed,** per request and address, so a repeat after a failure mails nobody twice. It carries no token.
- **D-09 The election symbol** follows the election's own setting as the deployment-readiness fix `4fa66b3db` does for contestants: an admin always sees the field.

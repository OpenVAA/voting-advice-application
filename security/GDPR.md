# GDPR gap analysis

Version 0.1 (2026-12-27), judged at `6be8b3771`. It covers the open source application as a deployer receives it. It is a gap analysis by an engineer's reading of the Regulation (EU) 2016/679, the ePrivacy rules on terminal storage and the Finnish Data Protection Act (1050/2018); it is not legal advice, and the points marked **legal** need a lawyer's reading before a deployment relies on them.

## Who is who

- **Controller:** whoever publishes a voting advice application with this software (the deployer). OpenVAA, as the software's author, is not a controller of a deployment's data; for the hosted service it is a processor (judged in the SaaS phase).
- **Processors a deployment uses:** Supabase (database, authentication, storage, functions), AWS (hosting, mail through SES, logs), and optionally PostHog (analytics, EU cloud by default), OpenAI (the two AI features; United States), Idura (bank identification).
- **Data subjects:** voters, candidates and party officials, administrators, people who write to support or leave feedback.

## Verdicts by principle and article

Verdicts: **met** by the software, **partly**, **gap**, or **deployer** (the software allows it; the controller must do it).

| Article | Subject | Verdict | Evidence and gap |
| --- | --- | --- | --- |
| 5(1)(a), 12 to 14 | Transparency | partly | The Voter App and Contestant App have privacy pages that describe analytics, storage on the device, support tickets and research identifiers precisely (`messages/en/privacy.json`, `contestantApp.privacy.json`). They do not name the controller, its contact, the legal bases, the processors, retention times, the rights or the supervisory authority; nothing prompts a deployer to add them. F-033. |
| 5(1)(b) | Purpose limitation | met | Each store has one use, stated in its schema comment. The bank identifiers are kept for one purpose (matching the official nomination list). |
| 5(1)(c), 25 | Data minimisation, by design and by default | partly | Strong: voters' answers never leave the browser unless analytics events are on; analytics is off by default, goes through the site's own server, reads no network address, user agent or cookie, honours Global Privacy Control, and asks consent by default. Gaps: the bank identifiers (personal identity code, birth date) are kept at every bank sign-in whether or not the project uses an official list (F-032); feedback stores the full URL and user agent. |
| 5(1)(d) | Accuracy | met | Contestants edit their own data; administrators can correct it; the official list comparison shows differences. |
| 5(1)(e) | Storage limitation | gap | Only support tickets (180 days after resolution) and throttle rows have a retention rule. Feedback, the audit log, invitations with e-mail addresses, contestant accounts, bank identifiers and mailing records are kept without limit, and feedback outlives its project. Nothing runs on a schedule: the ticket purge runs only when the next ticket is filed. F-031. |
| 5(1)(f), 32 | Security | partly | See the ASVS findings. Most relevant here: F-002, F-011, F-016, F-026, and F-032 (identity codes readable in the database). |
| 5(2), 24, 30 | Accountability, records of processing | deployer, no help | No record-of-processing template or list of the data the software holds was shipped. `security/SYSTEM.md` and `security/templates/ROPA.md` now provide them. F-033. |
| 6 | Lawful basis | deployer | Candidates: consent or legitimate interest through the terms of use, whose acceptance is recorded (`terms_of_use_acceptances`). Voters' analytics: consent in `gated` mode. **Legal:** the basis for `free` mode, where answer events are sent without asking (F-023). |
| 7 | Conditions for consent | met | The prompt is separate, refusal is as easy as consent, a refusal is not asked again, the choice can be changed on the privacy page, and consent given without a research identifier does not cover one. |
| 8 | Children's consent | deployer | In Finland a child under 13 cannot consent alone to an information society service. A deployment aimed at school pupils that relies on consent for usage events has no way to check age. Recommended: keep `analytics.trackEvents` off, or use the page-view count only, in such deployments. F-035. |
| 9 | Special categories | partly | Candidates' and parties' answers are political opinions they publish themselves (9(2)(e)), after accepting the terms. Voters' answers are political opinions: they stay in the browser, except as analytics `answer` events (question and value). In `gated` mode that needs the visitor's explicit consent, which the prompt's text supports. In `free` mode the events carry no identifier, but each carries its time, and a research `trackingId` goes with them. F-023. **Legal.** |
| 10, 87; Finnish DPA § 29 | National identification number | gap | The personal identity code may be processed only with consent or where the law provides, and only when identifying the person unambiguously is necessary. It is stored readable (`private.identity_identifiers.value`) for every bank sign-in. F-032. **Legal.** |
| 15, 20 | Access and portability | partly | A contestant sees and edits all their own profile data in the Contestant App; there is no export of it as a file, and the audit log, tickets and stored identifiers about a person can be gathered only by an administrator with database access. |
| 16 | Rectification | met | Contestant App, Admin App. |
| 17 | Erasure | gap | An administrator can delete a candidate's or party's row. Nothing in the application deletes the sign-in account behind it, the bank identifiers go only with that account, and no "delete my account" exists. F-031. |
| 18, 21 | Restriction, objection | partly | Usage data: opt-out on the privacy page and by Global Privacy Control. A candidate can be unpublished by an administrator. |
| 22 | Automated decisions | met | The matching result is advice to the voter with no legal or similarly significant effect on them; it is computed in the browser. See the AI Act analysis for the candidates' side. |
| 25 | By design and default | partly | See 5(1)(c). Defaults are the private ones: analytics `none`, consent `gated`. |
| 28 | Processors | deployer, no help | No list of processors with what each receives, where, and which agreement applies. `security/SYSTEM.md` lists them; `ROPA.md` asks for the agreements. OpenAI is not mentioned in any user-facing text (F-034). |
| 32 | Security of processing | partly | As 5(1)(f). |
| 33, 34 | Breach notification | deployer, no help | No procedure shipped. `security/POLICY.md` § 7 now gives one (72 hours to the authority). Detection is weak (F-026). |
| 35, 36 | Impact assessment | deployer, likely required | Political opinions, possibly of many people, with new technology (AI summaries), and possibly minors: an assessment is very likely needed whenever answer events or the bank sign-in are used. `security/templates/DPIA.md` is a starting point. F-033. |
| 37 to 39 | Data protection officer | deployer | Needed if the deployer's core activity is large-scale processing of special categories; otherwise optional. **Legal.** |
| 44 to 49 | Transfers | deployer | Supabase and AWS regions are the deployer's choice (EU available). PostHog defaults to the EU cloud. OpenAI is in the United States: candidates' free-text answers go there when argument condensation runs (EU-US Data Privacy Framework or standard clauses needed; zero-retention API terms advisable). F-034. |
| ePrivacy 5(3) | Storage on the device | met | Session cookies for signed-in users and the voter's own answers in `localStorage` are necessary for the service asked for. The consent choice is stored. The research identifiers stay in `sessionStorage` and are named on the privacy page. No analytics cookie or identifier is stored. |

## What the software does well

It is worth keeping these properties under test, since each is easy to lose: the analytics relay that reads no address, user agent or cookie (unit test `noAddress…`), the default of no analytics, Global Privacy Control, consent that does not silently extend to a research identifier, support tickets erased after 180 days, logs that never carry an address or a token, and voters' answers computed and kept in the browser.

## Actions

1. Retention and erasure (F-031): a retention table in `security/`, scheduled clean-up (pg_cron or a called function), deletion of an account with its entity, and an end-of-election clean-up action for a project.
2. Bank identifiers (F-032): keep them only in projects that use the official list, delete them when matching is done or the election ends, and encrypt the column. Lawyer's reading of § 29.
3. Controller's documents (F-033): ship `ROPA.md` and `DPIA.md`, a privacy-notice section for the controller's own facts that the Admin App asks for at set-up, and the breach procedure.
4. Analytics in `free` mode and research links (F-023): lawyer's reading; technically, coarsen event times and do not send `trackingId` in `free` mode without the prompt.
5. AI features (F-034): name the provider and the transfer in the terms candidates accept and in the processor list; use a zero-retention arrangement.
6. Deployments for minors (F-035): documented recommendation and a setting preset.

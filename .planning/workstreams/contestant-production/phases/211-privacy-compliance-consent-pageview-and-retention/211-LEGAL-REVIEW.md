# Phase 211 source: legal first pass on analytics and privacy (2026-11-30)

Pasted by the operator on 2026-11-30 as the input to Phase 211. It is a first pass written by an AI assistant, not a legal opinion. Its own caveats apply: the Finnish and EDPB points were checked against search summaries, not the full texts, and a qualified reviewer must verify them (PRIV-09).

## Operator decisions on the open forks (2026-11-30)

- **Q7, linked political answers:** path 2, accept that they are personal data. Rewrite the prompt for explicit Article 9 consent and complete the privacy notice, with the DPIA left to the operator. **Make sure the texts displayed match the live configuration of the app based on current settings.**
- **Q1–Q3, the pageview:** count page requests on the server, with no script-measured duration. **Start collecting the duration-including events when consent is given.**
- **Q4–Q5, the Contestant App and the Admin App:** a separate, unticked opt-in in **both** apps. The review advised no detailed events in the Admin App; the operator chose an opt-in there instead, so the Admin App's choice must be its own, specific and recorded, and must never be inherited.

---

## Claude's legal review (verbatim)

I'll check the current state of the key authorities (Article 5(3) guidance, Finnish cookie rules, recent CJEU case law, the Digital Omnibus, PostHog's terms) and then answer each question.
I'm not a lawyer, so treat this as a prepared first pass for your qualified reviewer, not a legal opinion.

### Summary

* Clearly non-compliant as built: consent in the candidate and party app (Q4) and in the admin app (Q5).
* Biggest substantive risk: the linked political answers (Q7) should be treated as special-category personal data unless the design changes, and the current consent text would then be inaccurate.
* Probably fine under GDPR, but exposed under ePrivacy: the pre-consent pageview (Q1–Q3).
* Fine: dismissal counting as refusal (Q8).
* Paperwork to complete: PostHog agreement, retention period, transfer documentation and a DPIA (Q9).

### Q1. Pageview before consent

This is an ePrivacy question, not a GDPR one, and Article 5(3) applies whether or not the data is personal.

* Scope: the EDPB's final guidelines on the technical scope of Article 5(3) date from 7 October 2024. As I recall them, they read "gaining access" broadly enough to cover a script that makes the device generate and send information, which would catch the visibility timer.
* Exemption: analytics is unlikely to count as "strictly necessary" in Finland. Finnish authorities read analytics as needing consent, and section 205 leaves no room for a legitimate-interest basis.
* Lower-risk design: count page requests on the server with no script-measured duration, or hold the pageview until a choice is made.
* Pending reform: the Digital Omnibus may relax this, but as of early November 2026 it is not law: Parliament has no position and trilogue has not started.

### Q2. Is the pageview personal data?

The fixed list is a good start, but the content of the record is not the whole test. The test is whether anyone can link it to a person by means reasonably likely to be used (Recital 26). Three things for the reviewer to check:

* Infrastructure logs. If CloudFront, load balancer or server logs record the visitor's address and time for requests to the usage-data path, the operator can join them to pageviews by receive time. The brief doesn't say whether such logs exist.
* Timing. Pageviews and consented events sharing a batch and a receive timestamp are linkable in practice at low traffic, despite the fresh codes.
* Small populations. An admin-app pageview, or a candidate-app one for a small party, is effectively attributable to a known person.

Coarsening the timestamp and duration, and excluding the analytics path from address-bearing logs, would make the anonymity claim much stronger.

### Q3. Pageview regardless of the tracking setting

If the pageview is anonymous, GDPR does not restrict it, so the answer follows Q1 and Q2. If it is not, it needs an Article 6 basis. Legitimate interests is plausible, with Global Privacy Control serving as the objection route. Either way, the privacy notice must say pageviews flow when "tracking" is off, or the setting's name is misleading.

### Q4. Consent via terms with an opt-out box

This is not valid consent.

* GDPR requires an unambiguous affirmative act (Article 4(11), Recital 32).
* An unticked opt-out box is equivalent to the pre-ticked box rejected in Planet49 (C-673/17).
* Bundling it with terms acceptance adds an Article 7(2) and 7(4) problem.

Two fixes: make it an unticked opt-in box separate from the terms, or stop calling it consent and rely on legitimate interests with the box as an objection. The second works only if Article 5(3) is not engaged.

### Q5. Admin app inheriting the voter app's choice

This is not valid either. Consent must be specific and informed, and the controller must show that the data subject gave it (Article 7(1)). Here it was given in another context, for other data, possibly by another person.
Admins are also few and identifiable, and often employees. Employee consent is weak, and the Finnish Act on the Protection of Privacy in Working Life has a necessity requirement I believe consent cannot override; the reviewer should confirm. The simplest fix is no detailed events in the admin app.

### Q6. Projects not yet open

GDPR gives no direct rule, but data protection by default (Article 25) and minimisation point to treating tracking as off. Pre-launch traffic is mostly a small, identifiable set of candidates and staff, and it serves neither stated purpose well.

### Q7. Linked political answers

Personal data? I would assume yes.

* A full answer vector is close to unique, and Recital 26 counts "singling out".
* The same log-joining risk as in Q2 applies.
* The survey link matters most. If the survey tool logs addresses, or the survey asks demographics or contact details, the visit id ties them to the answers.
* Under EDPS v SRB, pseudonymised data is not automatically personal; it turns on whether the holder can reasonably re-identify. That may help for PostHog, but the operator holds more. EDPB guidance on this is being reassessed, so a conservative reading is safer.

Special category? If personal, yes. Statement answers reveal political opinions, and the CJEU reads Article 9 broadly (C-184/20).
Is the consent explicit and accurate? A clear agree button can be explicit consent, but not with this text:

* "Completely anonymously" and "cannot be connected to you" would be untrue, so the consent is not informed.
* The first layer doesn't mention political answers.
* Two purposes are bundled.
* The controller, PostHog, the retention period and the right to withdraw are missing.

Two coherent paths:

1. Make it anonymous. Use the per-event random codes of the consent-free mode for sensitive events, drop the survey join and fix the logs. The text then becomes roughly true.
2. Accept personal data. Rewrite the prompt for explicit Article 9 consent, complete the privacy notice and run a DPIA. The research exemption in the Finnish Data Protection Act may be worth the reviewer's check, for the research purpose only.

### Q8. Dismissal as refusal

This is appropriate and conservative: no affirmative act means no consent. A lasting refusal without re-prompting is also sound, since repeated asking is the pattern regulators criticise. Two things to verify:

* Agree and refuse are equally prominent. Traficom has faulted mechanisms that make accepting easier than rejecting.
* The privacy page is reachable from every page, so withdrawing is as easy as agreeing (Article 7(3)).

### Q9. PostHog, AWS, CloudFront

* Processor agreement. Article 28 requires one if the data is personal. PostHog signs these on request, so it must actually be executed.
* Transfers. The EU cloud's listed subprocessors process in Germany, with one security vendor in Germany and France, but PostHog is a US company, so remote access counts as a transfer. Its agreement incorporates the 2021 standard contractual clauses. The EU–US adequacy decision survived at the General Court, though an appeal lodged on 31 October 2025 is pending as C-703/25 P.
* AWS and CloudFront. AWS's processing terms cover the server. Requests, including consented answers, may terminate at edges in the US or Israel. Israel has an adequacy decision. Document the US leg and consider geo-restricting viewers.
* Retention. Yes, set one. Article 5(1)(e) requires a defined period tied to the purpose.

### Outside the questions

The feedback form keeps network addresses with no expiry. That is personal data under Breyer (C-582/14) and a storage-limitation problem on its face.

I checked the Finnish and EDPB points against search summaries, not the full texts, so the reviewer should verify them at source. I can turn this into a document for the reviewer if useful.

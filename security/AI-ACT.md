# EU AI Act analysis

Version 0.1 (2026-12-27), judged at `6be8b3771`. An engineer's classification under Regulation (EU) 2024/1689 as amended by the Digital Omnibus on AI (Regulation (EU) 2026/1744). It is not legal advice. The points marked **legal** decide the outcome and need a lawyer's reading.

**Sources and their limits.** EUR-Lex and the Commission's site could not be reached from the audit environment. The Regulation's articles are cited from the adopted 2024 text; the amended dates and the Commission's draft guidelines on high-risk classification (published 2026-05-19, consultation to 2026-07-23, final version expected by the end of 2026) are known from secondary summaries, which agree on the dates and partly disagree on the voter-advice example. Re-check both against the official texts before relying on this page; `STANDARDS.md` § 9 of the policy sets the re-check.

## Dates that matter

| Date       | What applies                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 2025-02-02 | Prohibited practices (Article 5); AI literacy (Article 4)                                                                          |
| 2026-08-02 | Transparency duties (Article 50). Systems already on the market are reported to have until 2026-12-02 (Article 111(4) as inserted) |
| 2027-12-02 | High-risk rules for Annex III systems (moved from 2026-08-02 by the Omnibus)                                                       |

## The parts of the software, one by one

| Part                                                                                   | What it does                                                                                                                                | AI system (Article 3(1))?                                                                                                                                                                                               | Class                                            |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Matching (`@openvaa/matching`)                                                         | Computes a distance between the voter's answers and each candidate's, by fixed formulas (Manhattan, Euclidean, directional), in the browser | Most likely **no**. It runs rules written entirely by people, learns nothing and infers nothing beyond the arithmetic; the Commission's guidelines on the definition (February 2025) leave such systems out. **Legal.** | Outside the Act if so                            |
| Filters, sorting, results lists                                                        | Deterministic                                                                                                                               | No                                                                                                                                                                                                                      | Outside                                          |
| Argument condensation (`packages/argument-condensation`, Claude on Bedrock by default) | A language model summarises candidates' comments into "for" and "against" arguments shown to voters on the question page                    | **Yes**                                                                                                                                                                                                                 | Article 50 applies now. High-risk question below |
| Question information (`packages/question-info`)                                        | A language model writes background text and term explanations shown to voters                                                               | **Yes**                                                                                                                                                                                                                 | The same                                         |
| Connected programs (`/admin/programs`)                                                 | Lets an administrator's own AI agent act through the API                                                                                    | The agent is the administrator's system, not this software's                                                                                                                                                            | The deployer's and the agent provider's duties   |

## Is a deployment high-risk? (Annex III, point 8(b))

Point 8(b) covers "AI systems intended to be used for influencing the outcome of an election or referendum or the voting behaviour of natural persons in the exercise of their vote", except systems to whose output people are not directly exposed (campaign logistics tools).

- The Commission's draft guidelines are reported to give "AI-enabled voter advice applications" as an example under this point, described as an AI system that recommends parties or candidates by comparing a user's answers with their positions, and to ask that the system be specifically intended to affect the electorate's choice or turnout. Summaries differ on details, and the text is a draft.
- **The matching alone.** If the matching is not an AI system, a deployment without the two language-model features is not an "AI-enabled" voter advice application, and the Act does not reach it. This is the position to document and defend. Its weak point: an authority may read "AI system" broadly once the Commission's own example names voter advice applications without saying which technique it has in mind. **Legal.**
- **With the language-model features on.** Their output is shown directly to voters, on the page where they form their answer, in an application whose whole purpose is to inform a voting choice. That is plausibly within point 8(b). The way out is Article 6(3): a system is not high-risk if it poses no significant risk and, for example, performs a narrow procedural task or a task preparatory to an assessment. Summarising published comments for an editor who then checks and publishes the text fits "preparatory" far better than publishing the model's text unreviewed, which is what the software does today (F-027). A provider relying on Article 6(3) must document the assessment before placing the system on the market and register it (Articles 6(4) and 49(2)). **Legal.**

If a deployment is high-risk from 2027-12-02, the provider (whoever places the system on the market under its name: OpenVAA for the software, or a deployer who modifies it substantially) needs a risk management system, data governance, technical documentation, logging, transparency to deployers, human oversight, accuracy and robustness measures, a quality management system, a conformity assessment and registration (Articles 9 to 17, 43, 49); the deployer needs human oversight, log keeping, information to affected people, and a fundamental rights impact assessment if it is a public body (Articles 26, 27). This is a heavy load for an open source project and for a small publisher; the design choice that avoids it is worth far more than the feature.

**Open source.** Article 2(12) exempts free and open source AI systems, but not when they are high-risk or fall under Article 50. So the exemption does not help exactly where it would be needed.

## What applies today: Article 50 and Article 4

- **Article 50(2), provider:** AI-generated text must be marked as such in a machine-readable way, unless the system only assists standard editing or does not substantially alter the input. The arguments and question information are new text. No marking exists.
- **Article 50(4), deployer:** text generated by AI and published to inform the public on matters of public interest must be disclosed as AI-generated, unless it has undergone human review or editorial control and a person or organisation holds editorial responsibility for it. Election information is such a matter. No disclosure exists, and no review step exists (F-027).
- **Article 4, AI literacy:** providers and deployers must make sure the people who operate the AI features understand them. The Admin App's pages for the two features explain what they do; nothing explains their risks (steering by candidate text, errors) or asks the administrator to check the result.
- **Article 5, prohibited practices:** nothing in the software manipulates or exploits vulnerabilities by design. A slanted AI summary in the application's neutral voice (F-027) is the kind of effect the article's manipulation ban has in view if it were deliberate; the review step removes the concern.

## Verdict

| Question                                                           | Answer                                                                                                                              |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Is the core application, with matching only, regulated by the Act? | Most likely not; write the assessment down. **Legal.**                                                                              |
| Do the language-model features bring Article 50 duties now?        | Yes: disclosure and marking are missing. F-036.                                                                                     |
| Do they make a deployment high-risk from 2027-12-02?               | Plausibly, as built. With review by a person before publication and a documented Article 6(3) assessment, plausibly not. **Legal.** |
| What should a deployer do before the final guidelines arrive?      | Keep the `llm` feature off for an election deployment, or use it only with a person's review of every text and a visible label.     |

## Actions

1. Build the review-and-publish step, the label and plain-text rendering of F-027. This one change answers Article 50(4), supports Article 6(3) and removes the manipulation concern.
2. Mark AI-written fields in the data (a `generatedBy` property the page renders as a label and exposes in the markup) for Article 50(2).
3. Write `security/AI-ASSESSMENT.md`: why the matching is not an AI system, and the Article 6(3) assessment of the two features, signed and dated; revise when the final guidelines appear.
4. Add risks and the duty to review to the Admin App's feature pages and the guide (Article 4).
5. Have a lawyer read this page; ask the national market surveillance authority or the Commission's AI Act Service Desk if the classification stays unclear.
6. Re-check when the Commission adopts the final high-risk guidelines.

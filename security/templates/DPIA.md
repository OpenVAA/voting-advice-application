# Data protection impact assessment (template)

For the controller of a deployment (GDPR Article 35). An assessment is very likely required when the deployment collects voters' answers as usage events, uses bank identification, or is aimed at minors. `security/SYSTEM.md` describes the processing; `security/GDPR.md` and `security/FINDINGS.md` list the known risks of the software itself.

1. **Description.** Which election, which apps are open and when, expected numbers of voters and contestants, which optional parts are on (analytics provider and consent mode, research links, bank identification, official list matching, AI summaries, mass mail).
2. **Necessity and proportionality.** For each optional part: what it is for, whether the purpose can be met with less (page views only, no identifier, no AI), the legal basis, how people are told, how long data is kept.
3. **Consultation.** Views of data subjects or their representatives (candidates' parties, youth organisations, schools), and of the data protection officer.
4. **Risks to people.** At least:
   - a voter's political opinions revealed through usage events, a shared device (F-024) or a third party (F-023);
   - a candidate's account taken over and their published opinions changed (F-010, F-011, F-016);
   - voters misled by content a contestant or a model placed in the application (F-002, F-027);
   - personal identity codes exposed (F-032);
   - data kept after the election (F-031);
   - minors' data collected on consent they cannot give (F-035).
     For each: likelihood, severity, existing measures, residual risk.
5. **Measures.** The settings chosen, the findings fixed or accepted (with the exception record of `security/POLICY.md` § 8), the processors' agreements, the retention schedule, the breach procedure.
6. **Outcome.** Residual risk accepted by _name, role, date_; prior consultation of the authority (Article 36) needed: _yes / no, why_.
7. **Review.** Before each election and when an optional part is switched on.

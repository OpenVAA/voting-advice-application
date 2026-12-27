# Record of processing activities (template)

For the controller of a deployment (GDPR Article 30). Fill one row per activity; the rows below are what the software does, with the parts only the controller knows left open. Keep it with the deployment's records and review it before each election.

**Controller:** _name, address, contact_ · **Data protection contact or officer:** _…_ · **Date:** _…_

| Activity | Purpose | Data subjects | Data | Legal basis | Recipients and processors | Outside the EU/EEA | Kept until | Security |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Contestant accounts and profiles | Publishing candidates' and parties' answers to voters | Candidates, party officials | Name, e-mail, portrait, profile fields, answers and comments (political opinions), terms acceptance | _consent / legitimate interest; Art. 9(2)(e) for published opinions_ | Supabase; AWS | _region_ | _e.g. 6 months after the election_ | Row-level security, column grants, TLS |
| Bank identification | Making sure an account belongs to the nominated person | Candidates, party officials | Provider's subject id, name, personal identity code or birth date | _consent; Finnish DPA § 29_ | Idura; Supabase | _…_ | _until list matching is done_ | Protected table, server access only |
| Invitations and mail | Inviting and informing contestants | Candidates, party officials | E-mail address, invitation state, mailing records | _legitimate interest_ | AWS SES; Supabase | _…_ | _…_ | |
| Administration | Running the application | Administrators | Account, grants, audit log of changes | _legitimate interest_ | Supabase | _…_ | _with the project_ | |
| Support and feedback | Answering users | Anyone | Message, reply address, user agent, page address | _legitimate interest_ | Supabase; e-mail to administrators | _…_ | Tickets 180 days after resolution; feedback _…_ | |
| Usage analytics (if on) | Improving the application; research | Voters, contestants, administrators | Page views; with consent, events including answers; research identifier if a link carries one | _consent, Art. 9(2)(a) for answer events_ | PostHog (EU) or own logs | _…_ | _…_ | No address, user agent or cookie is collected |
| AI summaries (if used) | Summarising candidates' comments, explaining questions | Candidates | Free-text answers | _legitimate interest; published data_ | OpenAI | United States: _DPF / SCC_ | Provider's retention: _…_ | |
| Logs | Security and fault finding | Anyone | Request metadata at the edge (network address in CloudFront and WAF logs if enabled), application log lines without addresses | _legitimate interest_ | AWS; Supabase | _…_ | _log retention days_ | |

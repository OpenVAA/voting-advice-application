# Security policy

## Reporting a vulnerability

Report a vulnerability privately. Do not open a public issue or pull request for it, and do not include its details in one.

Use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability**, or go to <https://github.com/OpenVAA/voting-advice-application/security/advisories/new>. Only the maintainers can read the report.

If you cannot use GitHub, write to <security@openvaa.org>.

Please include:

- what an attacker can do and to whom (voters, candidates, administrators, a deployment's operator);
- the steps or a proof of concept, and the version or commit you tested;
- whether you tested a deployment that is not your own. Please test a local stack (`yarn dev`) instead: a live voting advice application may be serving an election.

## What to expect

- We acknowledge a report within 3 working days.
- Once we have confirmed it, we release a fix within 7 days for a critical vulnerability, 30 days for a high one and 90 days for the rest.
- We publish a fixed vulnerability as a GitHub security advisory naming the versions affected, and credit the reporter unless they ask us not to.

## Supported versions

Fixes are made on `main` and released in the next version of the `@openvaa/*` packages. Older versions get no fixes. A deployment gets a fix by upgrading to a release that has it.

## Deployments

Each voting advice application built on OpenVAA is run by its own publisher, who is responsible for its data and its hosting. A vulnerability in OpenVAA's code is reported here. A problem that concerns only one deployment, such as its configuration or its content, is reported to that deployment's publisher, whose contact is on its privacy page.

## Exploited vulnerabilities and incidents

When the maintainers learn that a vulnerability in OpenVAA is being exploited, they tell the publishers they know of without delay, through the security advisory and directly where they have a contact, and say what to do before a fix is out. Notifications that the law requires of the OpenVAA Association, such as those of the EU Cyber Resilience Act to the national CSIRT and ENISA (an early warning within 24 hours and a notification within 72 hours of becoming aware), are made by the association's security contact.

The rules the project holds itself to are in [`security/POLICY.md`](security/POLICY.md).

# Registers

One row per requirement, one verdict per row. The requirement texts are the standards' own (ASVS and AISVS are CC BY-SA 4.0, © OWASP Foundation), copied at the versions `../STANDARDS.md` names.

| Column      | Meaning                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verdict`   | `pass`, `fail`, `partial`, `not applicable` or `deployment` (only a deployment's operator can meet it). Empty: not yet judged.                                   |
| `evidence`  | A file and line, a test, a configuration value, or a command and its output. Required for every verdict but `not applicable`, which gives its reason in `notes`. |
| `finding`   | The finding's number in `../FINDINGS.md`, for `fail` and `partial`.                                                                                              |
| `judged_at` | The commit the verdict was judged at.                                                                                                                            |

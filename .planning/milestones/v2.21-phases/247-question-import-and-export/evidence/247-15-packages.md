# 247-15 XLSX package resolution

Read-only resolution on 2026-12-16 (11:39 UTC) with `npm view` through the session proxy. Nothing was installed for this record. `.yarnrc.yml` holds `npmMinimalAgeGate: 7d`, so a version qualifies when it was published on or before 2026-12-09 11:39 UTC.

The npm `xlsx` package (SheetJS) is not involved: it is neither resolved, approved nor installed by this plan.

## Packages

| | `read-excel-file` | `write-excel-file` |
|---|---|---|
| Approved version (exact pin) | **9.3.25** | **4.1.9** |
| Publish date | 2026-12-07T15:11:01Z (9 days old) | 2026-12-08T15:57:33Z (8 days old) |
| First published | 2018-03-21 | 2021-06-17 |
| Repository | git+https://gitlab.com/catamphetamine/read-excel-file.git | git+https://gitlab.com/catamphetamine/write-excel-file.git |
| Maintainers | catamphetamine | catamphetamine |
| Licence | MIT | MIT |
| `exports["./browser"]` | yes (`types`, `import`, `require`) | yes (`types`, `import`, `require`) |
| Tarball integrity | `sha512-95ScAaMtCbk9WJpWsS0y96WvUtJY7yH0uidRbDvrhVB0+cUPwpx32PByEGPQh000BgyRFFMUP3A9ZEK6pIZyBw==` | `sha512-B04QMf1Yv+6C2+GoEvGEKofaD1ljw4Ebm/lSGzv0QJHI+FY5dDLfoMd1WSGTP/BMNUrM4hxqjvjF4Urd5C3YXA==` |
| Newer versions, inside the gate | 9.3.26 (2026-12-11) to 9.3.29 (2026-12-16) | 4.1.11 (2026-12-10) to 4.1.17 (2026-12-14) |

`read-excel-file` 9.3.25 is the newest version that passes the age gate. For `write-excel-file`, 4.1.9 was the newest passing version when the operator decided; 4.1.10 (2026-12-09T11:28:05Z) crossed the 7-day line about ten minutes before this resolution. The approved pin, 4.1.9, stands.

## Transitive dependencies (declared ranges)

| Package | Declared by | Range | Repository | Maintainer | Licence | First published |
|---|---|---|---|---|---|---|
| `fflate` | both | `^0.8.3` / `^0.8.4` | github.com/101arrowz/fflate | 101arrowz | MIT | 2020-09-20 (already in `yarn.lock`) |
| `saxen` | read | `^11.1.0` | github.com/nikku/saxen | nikku | MIT | 2017-11-06 |
| `worker-f` | read | `^0.1.12` | gitlab.com/catamphetamine/worker-f | catamphetamine | MIT | 2026-07-08 |
| `unzipper-esm` | read | `^0.13.3` | github.com/catamphetamine/node-unzipper | catamphetamine | MIT | 2026-06-11 |
| `archiver-node` | write | `^8.0.9` | github.com/catamphetamine/node-archiver | catamphetamine | MIT | 2026-02-23 |

The age gate applies to every transitive resolution as well.

## Human approval

Approved by the operator on 2026-12-16, on a decision card in this session: "Approve both versions": `read-excel-file` **9.3.25** and `write-excel-file` **4.1.9**, exact pins. Both versions exist, both pass the 7-day gate, and both repositories are under gitlab.com/catamphetamine with the MIT licence, as recorded above, so Task 2 installs exactly these two versions.

# Roadmap: OpenVAA

This file is the roadmap of the `multi-tenant` workstream (branch `feat/multi-tenant-foundations`). It holds one milestone, v2.23. The roadmap at the top of `.planning/` and the other workstreams' roadmaps are not repeated here. Phase numbers are shared across the workstreams: 201 to 216 belong to earlier workstreams, 217 to 229 to v2.20 (workstream `voter-production`) and 240 to 248 to v2.21 (workstream `admin-content`, this branch's base). **Phases 260 and up are reserved for `multi-tenant`**, so this milestone starts at 260 and does not continue from the highest phase number of the shared roadmap.

## Milestones

- ✅ **v2.23 Multi-Tenant Foundations** — Phases 260-275 (shipped 2026-12-23 with Known Gaps; audit `tech_debt`)

## Phases

<details>
<summary>✅ v2.23 Multi-Tenant Foundations (Phases 260-275) — SHIPPED 2026-12-23</summary>

Archives: `.planning/milestones/v2.23-ROADMAP.md`, `v2.23-REQUIREMENTS.md`, `v2.23-MILESTONE-AUDIT.md`, `v2.23-phases/`; the operator's review points: `v2.23-MILESTONE-CLOSE-REVIEW.md`. The research stays in `.planning/research/multi-tenant/`, the restack notes in `restack/`.

- [x] Phase 260: Configuration Audit (2/2 plans) — completed 2026-12-13
- [x] Phase 261: Global Contestant Users Audit (1/1 plans) — completed 2026-12-13
- [x] Phase 262: Tenancy Data Model and Lifecycle (6/6 plans) — completed 2026-12-13
- [x] Phase 263: Analytics Project Stamping (2/2 plans) — completed 2026-12-13
- [ ] Phase 264: Wildcard Tenant Zone Infrastructure (4/5 plans) — Built and tested; the operator's hosted apply (criterion 4) is pending
- [x] Phase 265: Request-Scoped Project Resolution (11/11 plans) — completed 2026-12-16
- [x] Phase 266: Authority, Queue and Audit RPCs (7/7 plans) — completed 2026-12-14
- [x] Phase 267: Per-Project Settings and Admin Contact (9/9 plans) — completed 2026-12-14
- [x] Phase 268: Per-Project Locale Subsets (13/13 plans) — completed 2026-12-17
- [ ] Phase 269: StaticSettings Pruned (5/TBD plans) — Round 1 complete (STATIC-02/03/06); STATIC-04/05 held on v2.20 BRAND-01/02
- [x] Phase 270: Edge Functions per Project (10/10 plans) — completed 2026-12-18
- [x] Phase 270.1: Support Tickets (14/14 plans) — completed 2026-12-18
- [x] Phase 271: Downstream Contract and Seams (12/12 plans) — completed 2026-12-20
- [x] Phase 272: Central Bank-ID Callback and Multi-Host Probes (16/16 plans) — completed 2026-12-21
- [x] Phase 273: Two-Project Isolation Proof (6/6 plans) — completed 2026-12-21
- [x] Phase 274: Multi-Tenant Sign-off, Upgrade Proof and Docs (7/7 plans) — completed 2026-12-22
- [x] Phase 275: Admin Flows Across Hosts (5/5 plans) — completed 2026-12-23

</details>

## Open after the close

- **STATIC-04, STATIC-05** (Phase 269): colours, font and logo per project wait for v2.20's BRAND-01/02 on this branch's base.
- **INFRA-01, INFRA-02, INFRA-03** (Phase 264): the wildcard tenant zone is built and tested, and its hosted applies are pending (`264-HUMAN-UAT.md`).
- **Hosted checks:** bank-ID sign-in through the central callback, the hosted smoke and the load run (`272-HUMAN-UAT.md` 1 to 3); the v2.21 upgrade on staging (`274-HUMAN-UAT.md` 1); the log queries (`270-VERIFICATION.md`); a support notice on a hosted deployment and in a real mail client (`270.1-VERIFICATION.md`).
- **Translations:** no native speaker is recorded as having reviewed the Danish, Estonian, French, Luxembourgish or Swedish support texts.

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 260. Configuration Audit | v2.23 | 2/2 | Complete | 2026-12-13 |
| 261. Global Contestant Users Audit | v2.23 | 1/1 | Complete | 2026-12-13 |
| 262. Tenancy Data Model and Lifecycle | v2.23 | 6/6 | Complete | 2026-12-13 |
| 263. Analytics Project Stamping | v2.23 | 2/2 | Complete | 2026-12-13 |
| 264. Wildcard Tenant Zone Infrastructure | v2.23 | 4/5 | Built and tested; the operator's hosted apply (criterion 4) is pending | - |
| 265. Request-Scoped Project Resolution | v2.23 | 11/11 | Complete | 2026-12-16 |
| 266. Authority, Queue and Audit RPCs | v2.23 | 7/7 | Complete    | 2026-12-14 |
| 267. Per-Project Settings and Admin Contact | v2.23 | 9/9 | Complete    | 2026-12-14 |
| 268. Per-Project Locale Subsets | v2.23 | 13/13 | Complete    | 2026-12-17 |
| 269. StaticSettings Pruned | v2.23 | 5/TBD | Round 1 complete (STATIC-02/03/06); STATIC-04/05 held on v2.20 BRAND-01/02 | - |
| 270. Edge Functions per Project | v2.23 | 10/10 | Complete | 2026-12-18 |
| 270.1. Support Tickets | v2.23 | 14/14 | Complete | 2026-12-18 |
| 271. Downstream Contract and Seams | v2.23 | 12/12 | Complete | 2026-12-20 |
| 272. Central Bank-ID Callback and Multi-Host Probes | v2.23 | 16/16 | Complete | 2026-12-21 |
| 273. Two-Project Isolation Proof | v2.23 | 6/6 | Complete | 2026-12-21 |
| 274. Multi-Tenant Sign-off, Upgrade Proof and Docs | v2.23 | 7/7 | Complete | 2026-12-22 |
| 275. Admin Flows Across Hosts | v2.23 | 5/5 | Complete | 2026-12-23 |

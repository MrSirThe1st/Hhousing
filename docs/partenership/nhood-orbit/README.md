# Nhood Orbit Core — planning pack export

**Exported / revised:** 2026-12-12 (Africa/Lubumbashi)  
**Canonical location in local Hhousing workspace:** `docs/partenership/nhood-orbit/`  
**Status:** Planning pack + Phase 0–2 closed + **Phase 3 complete** (see `11-PHASE3_EVIDENCE.md`). `0073`–`0079` applied. Outstanding: WhatsApp deferred; NHO-2 Partial. Phase 4 not started (Marc gate).

## Files (canonical set — copy these)

| File | Role |
|---|---|
| `00-EXECUTIVE_SUMMARY.md` | High-level summary + approval asks + corrected sequence |
| `01-REQUIREMENTS.md` | Requirements catalog |
| `02-CAPABILITY_MATRIX.md` | Capability matrix (audit evidence; not re-run) |
| `03-GAP_ANALYSIS.md` | Gap analysis + corrected dependency graph |
| `04-BACKLOG.md` | **Canonical revised development backlog** (`NHO-*`) |
| `05-IMPLEMENTATION_PLAN.md` | Phased implementation plan (aligned to backlog) |
| `06-PILOT_READINESS.md` | Pilot readiness and acceptance criteria |
| `07-ARCHITECTURAL_DECISIONS.md` | Locked + proposed architectural decisions |
| `08-PHASE0_VERIFICATION.md` | Phase 0 verification results (NHO-0…6) |
| `09-PHASE1_EVIDENCE.md` | Phase 1 security implementation evidence (NHO-40/41/42/55) |
| `10-PHASE2_EVIDENCE.md` | Phase 2 ledger-primary evidence (NHO-20–24 + void slice); `0071`/`0072` + backfill 2026-12-14 |
| `11-PHASE3_EVIDENCE.md` | Phase 3 leases/invoices/FX evidence (NHO-30–36); `0073`–`0079` prepared not applied |
| `16-PHASE6_AUDIT.md` | Phase 6 read-only audit and approval-gated NHO-54 plan (2026-12-19) |
| `17-PHASE6_EVIDENCE.md` | Phase 6 reporting deploy and production smoke evidence, including historical reporting-currency conversion; scenario 5 FX settlement unverified |
| `runbooks/phase1-storage-deploy-sequence.md` | Deploy / env / migration / post-verify sequence for Storage privatisation |
| `runbooks/vendor-backup-restore.md` | NHO-2 non-destructive backup/PITR runbook |

## 2026-12-12 backlog revision (summary)

- Phases reordered: **0 verify → 1 security → 2 ledger → 3 leases/FX → 4 white-label/reseller → 5 remaining Core → 6 owner reporting → 7 polish/config → 8 acceptance**.
- Existing NHO task IDs, work types, and scope decisions preserved; tasks strengthened per finance/security/IO guidance.
- NHO-55–64 assessed: keep / merge / Outside / recommended safeguard — see `04-BACKLOG.md` coverage table.
- No application code changes; no new competing backlog; audit not re-run.

## Suggested alternate folder spelling (optional normalize later)

```
docs/partnerships/nhood-orbit/
```

Prefer a single canonical copy — do not maintain divergent duplicates.

Already in repo (do not replace casually): `docs/context/white-label-core-pilot.md`.

## Notes

- Classifications use: Implemented / Configuration required / Partially implemented / Missing / Defective / Requires verification / Outside the pilot scope.
- Gate: Marc approval (`NHO-0`) before coding, migrations, or production config.
- Specialist finding notes under historical Cursor store `internal/nhood-orbit/` were **not** re-exported (audit inputs, not planning deliverables).

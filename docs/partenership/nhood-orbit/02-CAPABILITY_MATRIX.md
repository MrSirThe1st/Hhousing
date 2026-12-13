# Nhood Orbit Core — capability matrix (revised)

Legend: `REQUIREMENTS.md` §2. Evidence is absolute paths under `/agent/repos/Hhousing` unless noted.

**Locked posture:** complete existing ledger; reuse Tawk/PostHog; white-label Orbit beside Haraka; no dedicated-env prerequisite; verify Storage before declaring documents public.

**Knowledge file:** `/agent/repos/Hhousing/docs/context/white-label-core-pilot.md` — Core modules 01/02/03/04/07/10/18/20; FX + CSV import/export + reseller isolation + module 18 **in**; branded native apps / offline / live MM integrations **out** unless approved.

---

## A. Architecture and APIs

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-ARCH-01 | **Implemented** | `apps/web-manager` BFF; `packages/{domain,api-contracts,data-access}`; `db/migrations`; org = `organization_id` |
| REQ-API-01 | **Outside the pilot scope** unless Marc requires partner REST | Internal BFF; no OpenAPI. Many reads are RSC |
| REQ-API-02 | **Implemented** | Cookie operators; Bearer mobile; `CRON_SECRET`; PawaPay signed deposits. WhatsApp POST unsigned → security polish later |
| REQ-API-03 | **Outside the pilot scope** unless partner API is in | None in app |

## B. Partner / white-label / platform

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-RSL-01 | **Missing** | No reseller/partner/brand entity in schema/APIs (SCI). Needed for Orbit-as-partner |
| REQ-RSL-02 | **Partially implemented** | Self-serve org create; admin cannot provision partner customers |
| REQ-RSL-03 | **Missing** | Org roles + team functions only; platform admin is cross-org |
| REQ-RSL-04 | **Missing** / Partial platform usage only | Partner **packaging/entitlements** required by knowledge; today usage SaaS + static `V1_DEFERRED_FEATURES` only |
| REQ-RSL-05 | **Partially implemented** | Counts all units, not “active” |
| REQ-RSL-06 | **Implemented** | Admin org/user suspend; session drops suspended |
| REQ-RSL-07 | **Missing** | No partner-filtered usage |
| REQ-PLT-01 | **Implemented** | `/admin` + `/api/admin/*` |
| REQ-WL-01 | **Partially implemented** | Org `logo_url` used in sidebar/invoice/email (`organization-settings-form.tsx`, `invoice-document.ts`, `resend.ts`). Colours/name/domain/auth **Missing**. Haraka hard-coded in layout/legal/SaaS PDF. See web-findings WEB-WL-* |

## C. Portfolio and occupants

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-PF-01 | **Partially implemented** | Org→Property→Unit; no Building entity — acceptance needs 10-unit building representation |
| REQ-PF-02 | **Missing** (elevated into Core for acceptance seed) | No use-class; knowledge requires mixed-use + ground-floor retail demo — minimal attributes (NHO-37), not full CAM |
| REQ-PF-03 | **Partially implemented** | `size_sqm`, beds/baths, vacant/occupied/inactive |
| REQ-PF-04 | **Implemented** | `owners`, `management_context` |
| REQ-PF-05 | **Partially implemented** | Lease history, no occupancy-event table |
| REQ-OCC-01 | **Implemented** | `tenants` + invite + mobile |
| REQ-OCC-02 | **Outside the pilot scope** / Missing on tenants | Company flag on owners only |
| REQ-OCC-03 | **Implemented** + **Configuration required** (Resend/WhatsApp) | Invite/accept paths |
| REQ-OCC-04 | **Partially implemented** | `document_type=id`; no guarantor |
| REQ-OCC-05 | **Partially implemented** | Move-in writes `payments`. V1 Fin de location; ledger close `FEATURE_DISABLED` |
| REQ-OCC-06 | **Implemented** | Mobile-only tenant portal |

## D. Documents / tasks / comms

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-DOC-01 | **Partially implemented** | Types + attachments; not maintenance |
| REQ-DOC-02 | **Outside the pilot scope** / Missing | No version/expiry/archive |
| REQ-DOC-03 | **Defective** (Phase 0 NHO-1) | Live `documents.public=true` (project `limhbsmlftgiaqxpoxkf`); unauth public object read confirmed. Clients call `getPublicUrl`. `0045` sets `maintenance-photos` **public=true** (NHO-41 decision). Remediate via NHO-40 |
| REQ-DOC-04 | **Missing** (web) / **Partially implemented** (mobile quality 0.7) | WEB-UX-04: original `File` uploads |
| REQ-TSK-01 | **Partially implemented** — **in Core (module 18)** | Schema+API; `tasksCalendar` V1-deferred — must re-enable or substitute (NHO-48) |
| REQ-COM-01 | **Partially implemented** — **in Core (module 18)** | Messaging V1-deferred; no mobile screens — Core web path required |
| REQ-COM-02 | **Partially implemented** | WhatsApp opt-in; no operator prefs |
| REQ-COM-03 | **Partially implemented** | No durable retry queue |

## E. Import / export / privacy

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-IO-01 | **Missing** — **in Core** | Knowledge requires CSV migration |
| REQ-IO-02 | **Partially implemented** — export bundle **Missing**; **in Core** | Finance/owner CSV only; attachments pack required (NHO-47) |
| REQ-IO-03 | **Partially implemented** | Tenant grace-delete; operator org wipe destructive |

## F. Support and analytics

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-SUP-01 | **Outside the pilot scope** | `0057` then `0058_drop_support_tickets.sql`. Product decision: Tawk |
| REQ-SUP-02 | **Configuration required** | `tawk-to-widget.tsx` env `NEXT_PUBLIC_TAWK_*`; Haraka defaults in source; Orbit needs own property/widget |
| REQ-SUP-03 | **Outside the pilot scope** / Missing | No time-boxed impersonation |
| REQ-ANL-01 | **Implemented** | PostHog client + server. **Not** finance reporting |

## G. Payments architecture

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-PAY-01 | **Partially implemented** + **Configuration required** | PawaPay deposit path; flags off (`EXPO_PUBLIC_MOBILE_PAYMENTS_ENABLED`) |
| REQ-PAY-02 | **Partially implemented** / Afrimoney **Outside** | Orange/Airtel/M-Pesa codes |
| REQ-PAY-03 | **Missing** | No `payment_method` on `payments` |

## H. Infrastructure

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-INF-01 | **Outside the pilot scope** as prerequisite | Decision: no dedicated project gate. Optional later hygiene |
| REQ-INF-02 | **Partially implemented** + **Requires verification** | Vercel + Supabase named; region/plan verify in dashboards |
| REQ-INF-03 | **Configuration required** / **Requires verification** | No app backup job; use Supabase vendor backups/PITR |
| REQ-INF-04 | **Configuration required** / **Requires verification** | Document restore drill on vendor; not in-app product |
| REQ-INF-05 | **Partially implemented** | PostHog exceptions; no uptime product — use vendor/status as needed |
| REQ-INF-06 | **Partially implemented** / **Requires verification** | Vercel deploy/rollback; no `.github` CI |
| REQ-INF-07 | **Partially implemented** | Pool/cron limits documented in code |
| REQ-INF-08 | **Partially implemented** | Org SQL, deletion paths, legal pages — not legal compliance |

## I. Lease finance

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-LS-01 | **Partially implemented** | Create + proration → `payments`, not ledger. Ops-sound |
| REQ-LS-02 | **Partially implemented** | PATCH end/status/signing only (`UpdateLeaseRecordInput`, `updateLease` SQL) |
| REQ-LS-03 | **Outside the pilot scope** / Missing | No version table |
| REQ-LS-04 | **Outside the pilot scope** | No lease_type |
| REQ-LS-05 | **Partially implemented** | Per-lease charge templates at create |
| REQ-LS-06 | **Defective** vs finance-controls | Deposits as `payment_kind='deposit'`; ledger categories unused; move-out disposition metadata only |
| REQ-LS-07 | **Missing** | Rent not updatable via API |
| REQ-LS-08 | **Partially implemented** | Cron → `payments`; unique period keys sound |
| REQ-LS-09 | **Partially implemented** | `auto_renew_to_monthly` unused |
| REQ-LS-10 | **Partially implemented** | V1 Fin de location; ledger close disabled |
| REQ-LS-11 | **Partially implemented** | Dashboard ending-soon; tasks deferred |
| REQ-LS-12 | **Partially implemented** | Past payments not rewritten (amends barely exist) |
| REQ-LS-13 | **Partially implemented** (schema) + **Missing** (posting service) | `0035`; no INSERT writers. **Complete, don’t replace** |

## J. Multi-currency

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-FX-01 | **Partially implemented** | Row currency labels; no org base currency |
| REQ-FX-02 | **Missing** + apply path **Defective** — **in Core** | Partial CDF vs USD required; apply ignores currency |
| REQ-FX-03 | **Missing** — **in Core** | No rate tables; immutable historical rate required |
| REQ-FX-04 | **Missing** — **in Core** | Replay at original rate |
| REQ-FX-05 | **Missing** — **in Core** (via ledger) | Gain/loss through posting service |
| REQ-FX-06 | **Defective** (owner/mobile mix) / manager reports OK | Owner portal sums under `primaryCurrencyCode` |
| REQ-FX-07 | **Partially implemented** | `numeric(12,2)`; Vodacom integer rounding |

## K. Billing / collections

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-COL-01 | **Defective** vs issue-then-collect | Lazy invoice in `syncInvoiceForPaidPayment`; `total_amount = input.amount` |
| REQ-COL-02 | **Partially implemented** | Invoice `partial`; payment rows atomic |
| REQ-COL-03 | **Partially implemented** / credit consume **Missing** | Credits increment; never consumed; void credits without unwinding payments |
| REQ-COL-04 | **Partially implemented** | One payment → one invoice application |
| REQ-COL-05 | **Missing** until posting lands | Ops balances ≠ ledger |
| REQ-COL-06 | **Partially implemented** | Overdue on payments page load; no aging buckets |
| REQ-COL-07 | **Partially implemented** | Invoice void only |
| REQ-COL-08 | **Partially implemented** | “Reçus” = invoice HTML |
| REQ-COL-09 | **Partially implemented** | Strong on generated charges; weak on manual |

## L. Owner reporting

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-OWN-01 | **Partially implemented** | `/owner-portal` payments + occupancy |
| REQ-OWN-02 | **Partially implemented** | Payment CSV/statement; no expenses/fees/net |
| REQ-OWN-03 | **Partially implemented** | By property; manager finance no ownerId filter |
| REQ-OWN-04 | **Defective** on portal mix | Manager finance groups by currency |
| REQ-OWN-05 | **Partially implemented** | Manager from/to; owner period-only |
| REQ-OWN-06 | **Partially implemented** | Manager CSV; owner CSV; owner PDF missing |
| REQ-OWN-07 | **Missing** until ledger SoT | Reports from `payments`/`expenses` |

## M. Security

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-SEC-01 | **Partially implemented** | App org filters; DB role bypasses RLS |
| REQ-SEC-02 | **Missing** | No partner isolation |
| REQ-SEC-03 | **Partially implemented** | Zero team functions → write allowed |
| REQ-SEC-04 | **Partially implemented** | Per-handler convention |
| REQ-SEC-05 | **Requires verification** | Migrations present; live Data API/RLS unknown |
| REQ-SEC-06 | **Partially implemented** | Audit best-effort; deletable on org wipe |
| REQ-SEC-07 | **Missing** | No IDOR / two-org tests |

## N. Mobile / French / operator web

| ID | Status | Evidence / notes |
|---|---|---|
| REQ-MOB-01 | **Implemented** + store **Configuration required** | Expo Android `com.hhousing.tenant` |
| REQ-MOB-02…12 | See prior mobile-findings | Mostly **Partially implemented**; offline **Outside (optional)**; branded native apps **Outside**; push/docs screens Missing/Outside |
| REQ-FR-01 | **Partially implemented** | Chrome FR; reports CSV Implemented; invoices/API/`global-error` EN leaks |
| REQ-FR-02 | **Implemented** | Mobile i18n `fr` |
| REQ-FR-03 | **Partially implemented** | UTC finance “today”; XAF email fallback |
| REQ-WEB-01 | **Partially implemented** | Responsive shell; Android Chrome **Requires verification** |
| REQ-WEB-02 | **Partially implemented** | Loaders partial; duplicate-submit UI-only |
| REQ-WEB-03 | **Missing** | No web image compression |

---

## Reuse-first (do not rebuild)

- Org logo upload and use on sidebar/invoice/email
- Lease create + unique active lease + recurring charge uniqueness
- Manager finance CSV currency grouping
- Platform admin suspend
- Tenant invite + mobile French default
- Tawk widget + PostHog product analytics
- PawaPay deposit architecture (enable via config when ready)
- French operator reports/CSV labels (WEB-LOC-05)

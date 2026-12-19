# Phase 6 — Financial reporting and owner statements (audit + plan)

**Follow-up (2026-12-19):** Marc approved this plan, including shared-package ledger reads. Implementation and deploy evidence are in `17-PHASE6_EVIDENCE.md`. Scenario 5 is still not fully acceptance-verified because the synthetic CDF settlement returned HTTP 500. Tenant manager-dashboard denial was rechecked after deploy. No migration was required or applied.

**Date:** 2026-12-19  
**Workspace:** `/Users/marcim/Hhousing`  
**Scope:** Read-only audit of NHO-54 and REQ-OWN-01–07. No application code, migration, seed, or deploy.  
**Constraints kept:** Platform maintenance mode stayed enabled. The Orbit demonstration seed was not run. Phase 7 was not started.  
**Finance review:** Independent finance-auditor **PASS WITH NOTES** on the proposed methodology. Current owner reporting still has blocking ledger/currency defects.

Status vocabulary for this audit: **Implemented** / **Partially implemented** / **Missing** / **Defective**. Acceptance-verified is not claimed.

The 2026-12-12 capability matrix is stale for manager reports. NHO-24 moved manager collected income, expenses, and deposit activity onto `finance_ledger_entries`. Owner-portal money paths were only partly cut over.

---

## Outstanding Phase 4, 4B, and 5 acceptance

These items stay open. This audit did not re-run them and does not mark them verified.

### Phase 4

- NHO-10, NHO-11, NHO-13, NHO-14, and NHO-15 are implemented and deployed. Acceptance remains Partial in `04-BACKLOG.md` and `12-PHASE4_EVIDENCE.md`.
- NHO-12 / scenario 9 remains Partial. Orbit Tawk IDs are unset. Ticket open→close evidence is not captured.
- NHO-43 automated reseller isolation is implemented. Live scenario 7 isolation evidence is still Partial.
- `12-PHASE4_EVIDENCE.md` still says the Phase 4 app commit is pending. Later deploys happened; that file was not rewritten here.
- External config still open where previously recorded: Orbit Tawk, Orbit Resend from-address, and any remaining host/auth callback mapping.
- `orbit-synthetic.vercel.app` remains unmapped. Use `orbit-demo.harakaproperty.com`.
- NHO-2 remains Partial (vendor PITR window / restore drill). WhatsApp App Secret stays deferred.
- Partner legal copy on synthetic Orbit may still be Haraka. This audit did not re-check that surface.

### Phase 4B

- NHO-70–75 are implemented and deployed (`0084` + app). Manual acceptance is still pending Marc.
- The dual-hat workspace switcher click-path is not UI-verified.
- The fresh invite and activate URL remain in `13-PHASE4B_EVIDENCE.md`.
- NHO-76 evidence pack exists; manual acceptance is not signed.

### Phase 5

- Manual Phase 5 acceptance is still open (`15-PHASE5_EVIDENCE.md`).
- Authorized Orbit operator messaging was not signed in. `reseller3@seed.demo` messaging 403 is the empty team-function deny for a non-owner `property_manager`.
- NHO-37 mixed-use/retail create was smoked. Portfolio verification NHO-57 remains the earlier record plus that smoke; manual acceptance is open.
- NHO-38 Orbit demonstration seed was verified only on a disposable database. Production and the Orbit demonstration database were not seeded.
- NHO-39 import and opening collection passed production re-smoke after `e15977c`. Manual acceptance is open. The earlier smoke import key still points at an unused generated invoice id.
- NHO-47 export returned a ZIP; synthetic `https://seed.demo` documents are withheld. Manual acceptance is open.
- NHO-48 tasks passed on Haraka after `e15977c`. Tenant mobile inbox stays deferred. Task list API still returns at most 50 rows.
- NHO-49 maintenance resolve and mobile Bearer bypass passed production re-smoke. Manual acceptance is open.
- NHO-60 landlord deletion fails closed with HTTP 409. The permanent deletion plan is not approved to implement.
- Database password rotation remains a dashboard step.
- Residuals unchanged: due-date month matching for null `charge_period`; ordinary repository writes still depend on a writable pooler session; PawaPay finalize is still not one database transaction.
- The documented 10 pre-existing web-manager test failures remain, including the owner portfolio paid-total expectation. This audit re-ran `owner-portfolio-view.test.ts`: 1 failed, 1 passed. Without a ledger overlay the view now returns paid `0`, while the stale test still expects operational paid `1000`.

Phase 4, 4B, and 5 are not closed by this document.

---

## Requirement classification (NHO-54 / module 20)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| REQ-OWN-01 | Owner dashboard | **Partially implemented** | `/owner-portal/dashboard` exists. Paid KPI uses ledger overlay, then collapses currencies. Pending/overdue mix currencies. Properties and payments pages omit the overlay. |
| REQ-OWN-02 | Owner statement | **Partially implemented / Defective** | `/owner-portal/dashboard/reports` shows payment rows, ledger paid, and ops pending/overdue. No expenses, fees, net, deposits, opening/closing, or FX snapshots. Period filter is payment `chargePeriod`, not ledger `effective_date`. |
| REQ-OWN-03 | Breakdown by owner/property | **Partially implemented** | Owner portal is scoped to `owner_portal_accesses`. Manager `/dashboard/reports` filters by `propertyId` only. Client detail `/dashboard/clients/[id]` still sums operational payments and includes deposits in collected/overdue. |
| REQ-OWN-04 | Currency-safe reporting | **Defective** on owner portal; **Implemented** grouping on manager reports | Manager reports keep `CurrencyTotal[]`. Owner loader adds USD+CDF amounts and labels the blend with `primaryCurrencyCode`. |
| REQ-OWN-05 | Date filters | **Partially implemented** | Manager reports: inclusive `from`/`to`, default last 12 months. Owner statement: month buttons from monthly income; no from/to. |
| REQ-OWN-06 | PDF / CSV | **Partially implemented** | Manager CSV `/api/reports/finance/export` and printable HTML `/reports/finance/print`. Owner CSV exists but exports operational payment rows. Owner PDF missing. No binary PDF engine; print-to-PDF is the existing path. |
| REQ-OWN-07 | Ledger-consistent numbers | **Partially implemented** | Manager reports, revenues, expenses, dashboard paid MTD: ledger. Owner dashboard/reports paid: ledger overlay with currency collapse. Owner properties Encaisse: silent ops fallback. Owner CSV: payments. Empty ledger must stay zero; payments page currently shows paid `0` because overlay is omitted, which hides collected income rather than falling back. |
| NHO-54 | Owner statement acceptance | **Not started** | Depends on NHO-24 and NHO-33. Scenario 5 is not acceptance-ready. |
| NHO-59 | Property dashboards / ops analytics | **Merged** | Reuse owner/manager finance views. Do not build a BI product. PostHog stays product analytics (NHO-4). |

---

## What exists today

### Manager financial dashboard and reports

- `/dashboard` paid MTD and collected trend read ledger `tenant_payment` for one selected currency (`sumDashboardCollectedInPeriod`). Overdue stays operational payments.
- `/dashboard/revenues`, `/dashboard/expenses`, `/dashboard/reports` load ledger collected revenue, period `deposit_received` activity, and operating expenses.
- Totals, monthly buckets, and property cards stay grouped by currency (`formatCurrencySummary`).
- Net = collected `tenant_payment` minus `operating_expense_charge`, per currency (`subtractCurrencyTotals`).
- Deposits are excluded from revenue. The reports/print label **Cautions (passif)** is period intake, not as-of liability. Refunds are not subtracted in `sumDepositLiabilityActivity`.
- Filters: `propertyId`, `from`, `to`. No `ownerId`. No receivables. No opening/closing balances.
- Org-general expenses (`property_id` null) appear as **Organisation générale**.
- `sumOperatingExpenses` returns no rows when `leaseIds` is set (`and false`). Owner expense scope must use property IDs.

### Owner statements and portal

- Session: active `owner_portal_accesses`. Portfolio loads properties with `ownerId`, then leases and payments for those units.
- Ledger overlay: `sumCollectedRevenue` for the owner's lease IDs, wide window `1970-01-01`..`2999-12-31`.
- Overlay then does `totals.reduce((sum, total) => sum + total.amount)` across currencies (`owner-portfolio.ts`).
- Dashboard and reports pass the overlay. Payments, properties, and CSV export call `buildOwnerPortfolioView` without it.
- Without overlay, view `paidAmount` is `0` (no payments fallback), but property-row `paidAmount` still falls back to operational paid sums.
- Statement rows and CSV are operational payments: id, period, due date, paid date, status, property, unit, tenant, amount, currency. Deposits are excluded from rows.
- Statement `paidAmount` prefers ledger overlay. `pendingAmount`/`overdueAmount` sum payment amounts across currencies. `totalAmount` adds ledger paid + ops pending + ops overdue.
- Reports copy still says monthly history is based on payments marked paid, while the amounts come from the ledger overlay.
- Owner CSV period filter uses payment `chargePeriod` or due-date month.

### Rental income, receivables, expenses, fees, owner balances

| Concern | Current source | Gap |
|---|---|---|
| Collected rental income | Posted `tenant_payment` credits on manager reports and owner overlay | Owner UI collapses currency. FX settlement posts invoice-currency converted amount; owner payment rows still show original payment amount/currency. |
| Outstanding receivables | Ops pending/overdue on owner portal; NHO-35 aging API uses issued/partial invoice remaining | Owner statement has no ledger AR. Aging is org-wide, current remaining, unlabeled as workflow. `sumLeaseReceivableBalance` is lease-only, all-time, default USD. |
| Expenses | Manager ledger `operating_expense_charge` | Absent from owner statement. |
| Tenant fees | `fee_charge` posts to tenant receivable; collection becomes `tenant_payment` | Not shown as a statement line. Not a management fee. |
| Management fees | None | No honoraires category, no percentage, no remittance posting. |
| Owner balance | None | Ledger accounts are only `tenant_receivable`, `deposit_liability`, `operating_expense`. No owner cash account. Performance net exists only on manager reports. |
| Deposits | Manager period `deposit_received`; `sumOrgDepositLiabilityBalance` exists unused by reports | Reports label intake as liability. Owner statement omits deposits. |

### Ledger-backed calculations already reusable

- Posting service and posted-only reads.
- `sumCollectedRevenue`, `sumOperatingExpenses`, `listRevenueLedgerPage`, `listExpenseLedgerPage`.
- `sumOrgDepositLiabilityBalance`, `sumLeaseReceivableBalance` (need as-of, multi-currency, scoped extensions; no new books).
- FX settlement override: cross-currency mark-paid posts `tenant_payment` in invoice currency for the converted amount.
- Immutable FX snapshots on `invoice_payment_applications`: original amount/currency, applied rate, rate id, converted amount, `rate_selected_at`.
- Invoice issue posts receivable charges. Mark-paid is settlement only.
- Currency-grouped manager totals and print/CSV.

### USD / CDF and historical FX

- Rate book and application snapshots are live from Phase 3 (`0074`–`0076`).
- Ordinary conversion does not auto-post `fx_gain`/`fx_loss` (`fx-gain-loss.ts`). Reports must not synthesize G/L.
- Manager reports present posted ledger currency. After FX, that is the settlement currency.
- `listRevenueLedgerPage` joins payments for labels and does not return application FX fields.
- `organizations.reporting_currency` exists (`0075`, default `USD`) and is documented as presentation-only. `getOrganizationById` does not select or map it. Invoice HTML can mention it only if a caller already has the field.
- Unmatched FX (`FX_RATE_REQUIRED`) can post `tenant_payment` in the original payment currency. Reports must show what posted.

### Periods and opening/closing balances

- Manager reports use inclusive `from`/`to` on ledger `effective_date`.
- Dashboard collected uses month start inclusive and month end exclusive. Do not mix those conventions on statements.
- Invoice charges post on due date; collections post on paid date.
- No statement opening or closing AR or deposit liability.
- Owner all-time window is not a period statement.
- Live reports follow currently posted rows. A later void changes a regenerated statement. These are not move-out closure snapshots.

### PDF and CSV

- Manager CSV: ledger summary + property/month + detail rows, currency-safe, entitlement + `VIEW_PAYMENTS`. Hard cap 1,000 revenue rows and 1,000 expense rows; over-cap silently stops paging.
- Manager PDF: printable HTML with org name/logo and brand primary accent. Browser print. Not in the middleware matcher (`/reports/finance/print`), so the maintenance gate and dashboard auth redirects do not run on that path. The page checks a session and org membership, then loads org-wide finance data. It does not call `requireDashboardSectionAccess("finances")`.
- Owner CSV: payment export, French headers, no ledger overlay, no expenses.
- Owner PDF: missing.
- No `pdfkit` / Puppeteer / jsPDF dependency. Reuse printable HTML.

### Permissions and portfolio restrictions

- Landlord and property_manager are organization operators. Owner portal is a separate read-only surface.
- Owner data is limited to active portal accesses. Multi-access merge currently concatenates portfolios; totals must not blend unlabeled owners/orgs.
- Manager reports require finances section access. CSV also requires `VIEW_PAYMENTS` and `analytics_owner` entitlement.
- Print page is weaker than the reports page.
- Owner export checks portal session only. It does not call `rejectIfApiPathModuleNotEntitled`.
- Reseller UI has no customer finance reports. Phase 6 must not add them. Reseller admin is not `platform_admin`.
- There is no per-property staff assignment beyond organization membership and team functions. Portfolio restriction for owners is `owner_portal_accesses` + property `ownerId`.

### Brand presentation (Haraka and Orbit)

- Owner-portal sidebar uses `BrandProvider` display name and logo.
- Manager print and invoices use organization identity plus brand primary color, with Haraka `#0063fe` fallback after sanitization.
- Owner reports/CSV have no brand header, no org identity block, and hard-coded `#0063fe` export buttons.
- Orbit must not inherit Haraka chrome when brand tokens exist. Unknown host presentation stays the Phase 4 rule.

---

## Defects Phase 6 must treat as blocking for NHO-54

1. Owner money paths are not consistently ledger-primary (properties ops fallback; payments KPI zero; CSV from payments).
2. Owner totals add USD and CDF and label the blend with one currency.
3. Statement total mixes ledger collected with operational pending/overdue.
4. Owner statement omits expenses, performance net, deposit liability, receivables, and FX snapshots.
5. FX collected KPI can disagree with payment-row amounts/currencies.
6. Deposit activity is labeled as liability.
7. Client-detail collected/overdue still use operational payments and do not exclude deposits from collected.
8. No as-of scoped AR or deposit-liability stock queries.
9. Owner expenses cannot reuse the current `leaseIds` expense filter.
10. `reporting_currency` is not loaded.
11. Print path authorization and maintenance matcher gap.
12. Stale owner paid-total unit test.

These are reporting read-path defects. They do not justify a second ledger.

---

## Proposed reporting architecture

Keep `finance_ledger_entries` as the only money source of truth. Extend existing ledger readers. Do not add a reporting ledger, owner cash book, or report-time FX engine.

```
Posted finance_ledger_entries
        │
        ├─ tenant_payment credits          → collected income
        ├─ operating_expense_charge debits → expenses
        ├─ tenant_receivable signed stock  → opening / closing AR
        └─ deposit_liability signed stock  → opening / closing liability
                │
                ▼
     Shared statement loader (org / owner properties / period / currency groups)
                │
     ┌──────────┼──────────┬────────────┐
     ▼          ▼          ▼            ▼
 Manager     Owner      CSV          Printable HTML
 reports     portal     exports      (existing PDF path)
```

Operational `payments` remain workflow lists and badges. NHO-35 invoice aging remains a labeled collections view. Neither replaces ledger totals.

### Methodology (finance-auditor amended)

**A. Source of truth.** Money totals on manager reports, owner dashboards, statements, PDF, and CSV come from posted ledger rows. Empty ledger ⇒ zero. No silent payments/expenses fallback. Pending/overdue lists stay operational and currency-labeled per row. Do not add ledger paid to ops pending in one total.

**B. Collected income.** Posted `tenant_payment` credits only. Never deposits. FX totals use the posted ledger amount and currency (full converted receipt, not `applied_amount`). Detail joins application snapshots for original amount, original currency, applied rate, rate id, converted amount, and timestamp (`rate_selected_at`, else application/rate-book `created_at`). No report-time reconversion. Unmatched FX shows the posted currency and flags the mismatch.

**C. Receivables.** Two labeled views:
- Financial outstanding: signed posted `tenant_receivable` as of the closing date, grouped by currency, scoped. Include credit balances.
- Collections aging: reuse NHO-35, labeled as current issued-invoice remaining unless as-of remaining is reconstructed. Reconcile to ledger AR; mismatches are findings.

**D. Expenses.** Posted `operating_expense_charge` debits, grouped by currency. Owner scope uses the owner's property IDs. Org-general expenses stay on manager org reports and are not allocated to an owner.

**E. Management fees.** Do not invent a percentage. Core/pilot uses E1: a management fee appears only if already posted as an operating expense, labeled as an expense. Distinct fee line + remittance (E2) stays Missing until a posting design is approved. Tenant `fee_charge` is never a manager fee.

**F. Balances.** No owner cash balance. Per currency, posted rows only:

```
opening_AR (effective_date < from)
+ period AR debits
− period AR credits
= closing_AR (effective_date <= to)
```

Include posted charges, collections, credits, write-offs, and FX adjustments. Expenses do not enter AR. Performance net = collected `tenant_payment` − operating expenses, labeled as performance, not cash held or remitted.

Deposit liability, per currency: opening, period received, period refunded, closing. Never income or owner net.

**G. Periods.** Inclusive `from`/`to` on `effective_date`. Opening stock `< from`. Closing stock `<= to`. Live reports, not immutable snapshots, unless a later period-close is approved.

**H. USD/CDF.** Default presentation is currency-grouped totals. `reporting_currency` is a label after the mapper loads it. Conversion only from the immutable settlement snapshot. Mixed-currency addition is forbidden. Show posted FX G/L only.

**I. PDF/CSV.** Same loader as the screen. FX columns on detail. Reuse manager print/CSV and owner CSV. Add owner printable HTML. Do not add a PDF library. Do not silently truncate; fail or page with an explicit cap error, matching the portability export rule.

**J. Scope.** Owner portal stays on portal accesses. Manager `ownerId` resolves inside `session.organizationId`. Owner A cannot read owner B. Reseller sessions do not gain customer finance reports.

### Reuse

- `loadReportsPageData` / `loadFinanceExportDatasets` / print page / finance CSV
- Owner portal session, portfolio lease/property resolution, existing CSV helper (rewrite amounts to ledger)
- Brand print accent + owner-portal brand chrome
- NHO-35 aging API for the labeled collections panel
- Existing French report labels

### Shared-package work (approval required before coding)

Read-only ledger queries, no schema if the approved plan stays on E1:
- as-of signed AR by currency, scoped by org / property IDs / lease IDs
- as-of deposit liability by currency, with period received and refunded
- expense sums scoped by property IDs
- revenue detail join to FX application snapshots
- map `organizations.reporting_currency` on organization reads

No migration is proposed for the E1 plan. Mapping `reporting_currency` is a read-path change. A later E2 fee/remittance design would need separate schema and posting approval.

---

## Phase 6 implementation plan (approval-gated)

Do not implement until Marc approves this plan. After approval, still ask before shared-package changes. Do not apply migrations, run the Orbit demonstration seed, turn maintenance off, deploy, or start Phase 7 without separate approval.

### Slice 0 — Approval and failing tests

- Record plan approval.
- Add failing tests for the blocking defects before production edits.
- Keep the stale owner paid-total test from being “fixed” by restoring an ops fallback.

### Slice 1 — Ledger statement readers

- Add as-of AR and deposit-liability queries on the existing ledger repository.
- Scope owner expenses by property IDs.
- Join FX snapshots on collected detail.
- Load `reporting_currency`.

### Slice 2 — Shared statement model

- One server loader returns currency-grouped collected, expenses, performance net, AR roll-forward, deposit roll-forward, FX detail, and labeled operational/aging panels.
- Owner scope from portal accesses. Manager scope from org, optional `ownerId` / `propertyId` / period.

### Slice 3 — Owner portal

- Dashboard, properties, payments, and reports use the loader.
- Currency stacks, not blended totals.
- Statement: period, collected, expenses, performance net, AR, deposits, FX detail.
- CSV and printable HTML from the same loader.
- Brand header for Haraka and Orbit.

### Slice 4 — Manager reports and client detail

- Add owner filter, receivables, opening/closing, deposit liability stock vs period intake labels.
- Client-detail collected/overdue money KPIs read the ledger; deposits excluded from collected.
- Print page uses finances access, `VIEW_PAYMENTS`, and the maintenance matcher.
- Owner export entitlement follows `analytics_owner` if the customer org is entitlement-gated; owner portal session remains required.

### Slice 5 — Authorization tests and reconcile

- Owner isolation, manager owner filter, reseller non-access, tenant deny, empty ledger zeros, mixed USD/CDF, FX snapshot, AR identity, deposit roll-forward, CSV/print = screen.

### Slice 6 — Evidence only after deploy approval

- Scenario 5 evidence is a later acceptance step. This plan does not mark NHO-54 acceptance-verified.
- Maintenance stays on. Orbit demonstration seed stays unrun unless separately approved.

Out of scope: Phase 7 French/Android polish, Tawk scenario 9, password rotation, permanent deletion, owner cash remittance, computed management-fee percentages, PostHog finance dashboards, binary PDF engine, live FX feeds.

---

## Measurable acceptance criteria

NHO-54 / scenario 5 is acceptable only when all of the following are true. None of these are verified by this audit.

1. **Ledger SoT.** For a fixture org, manager report, owner dashboard, owner statement, CSV, and print collected totals equal posted `tenant_payment` credits for the same scope and period, per currency. Empty ledger shows zero. A payments-table mismatch does not change the money total.
2. **Deposits.** A paid deposit does not change collected income or performance net. Statement shows deposit liability separately. Closing liability equals posted `deposit_liability` stock, including refunds.
3. **Expenses and net.** Statement expenses equal posted `operating_expense_charge` for the scope, per currency. Owner scope excludes another owner's properties and does not absorb org-general expenses. Performance net equals collected minus expenses, per currency, and is labeled as performance, not cash remitted.
4. **Receivables.** Closing AR equals signed posted `tenant_receivable` as of `to`, per currency. Opening + period movements = closing. Invoice aging, if shown, is labeled as issued-invoice remaining and is not used as the money total.
5. **USD/CDF.** A mixed USD+CDF fixture never shows a summed blend. Each total carries its currency. `reporting_currency` appears only as a label.
6. **Historical FX.** A USD invoice settled with a partial CDF receipt shows original CDF amount, applied rate, timestamp, converted USD amount, and remaining invoice-currency balance. Statement collected uses the posted USD `tenant_payment`. Changing the current rate book does not change the historical statement. Ordinary conversion does not invent `fx_gain`/`fx_loss`.
7. **Periods.** `from`/`to` change opening, flows, and closing. A collection on `from` is included. A collection on the day before `from` is in opening AR/collected history, not in period collected.
8. **PDF and CSV.** Owner and manager exports use the same totals as the screen. CSV includes currency and FX columns. Printable statement shows org identity and the request brand (Haraka vs Orbit). Over-cap export fails instead of truncating.
9. **Permissions.** Owner A cannot read owner B. Manager `ownerId` outside the organization returns empty/404. Tenant and reseller-admin-without-customer-membership cannot read customer statements. Print and CSV deny a property_manager with no finances access. Cross-org IDs stay isolated.
10. **Brand.** Haraka print/portal keep Haraka identity. Orbit host uses Orbit tokens and does not fall back to Haraka Tawk or Haraka wordmark.
11. **No competing books.** Diff contains no second ledger table and no report-time fee percentage or current-rate conversion of historical totals.
12. **Finance-auditor sign-off.** Post-implementation review of the loader, roll-forwards, FX presentation, and tests is PASS or PASS WITH NOTES with no blocking invariant break.
13. **Checks.** Affected package tests, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` are run and actual results recorded. Known pre-existing failures stay listed until separately fixed.
14. **Ops constraints.** Maintenance remains enabled unless Marc turns it off. Orbit demonstration seed is not executed as part of Phase 6 unless separately approved. Phase 4/4B/5 open acceptance items remain open until their own evidence exists.

Scenario 5 script minimum: open the owner statement for a portfolio with USD rent, a CDF partial settlement, an expense, a deposit, and an outstanding receivable; confirm currency-safe totals, FX history, PDF/CSV, and ledger reconcile.

---

## Finance-auditor review

**Verdict: PASS WITH NOTES.**

Approved direction: ledger-primary totals, currency-grouped presentation, no report-time FX rewrite, no computed management-fee or owner-cash balance, reuse of existing reports.

Required amendments incorporated above: no mixed ledger/ops totals; FX collected uses full converted receipt; AR identity includes charges and adjustments; owner expenses scoped by property IDs; deposit liability is stock, not period intake; print/CSV share the loader; NHO-35 aging stays labeled workflow.

Management-fee remittance and owner cash remittance cannot enter scope without approved posting design.

Reviewer agent: finance-auditor, 2026-12-19.

---

## Not done at audit time

The list below records the audit-time state. Implementation after plan approval is recorded in `17-PHASE6_EVIDENCE.md`. Scenario 5 is still not acceptance-verified.

- No implementation
- No migration
- No deploy
- Maintenance mode left enabled
- Orbit demonstration seed not executed
- Phase 7 not started
- Phase 4, 4B, and 5 acceptance not marked verified
- NHO-54 not started

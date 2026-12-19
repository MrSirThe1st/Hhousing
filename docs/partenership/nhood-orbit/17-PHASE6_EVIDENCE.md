# Phase 6 — Financial reporting and owner statements (implementation evidence)

**Status:** Code complete pending deploy. No migration was required. Scenario 5 is not acceptance-verified.  
**Date:** 2026-12-19  
**Constraints:** Platform maintenance stayed enabled. The Orbit demonstration seed was not run. No production writes or deploy in this revision. Phase 7 was not started. Phase 4, 4B, and 5 manual acceptance stay open.

## Scope delivered

NHO-54 reporting now reads posted `finance_ledger_entries` as the money source of truth.

- Shared domain totals: currency-grouped collected, expenses, performance net, receivable roll-forward, deposit-liability roll-forward.
- Shared data-access loader: `loadFinancialStatement`.
- Manager reports, print, and CSV share that loader. Owner dashboard, properties, payments, reports, print, and CSV share the owner statement loader.
- Operational payment sums are no longer used as collected income.
- USD and CDF stay in separate totals. `organizations.reporting_currency` is used for historical conversion of consolidated totals. Missing rates fail closed and do not show mixed unconverted consolidated amounts.
- Opening AR/deposits convert as of the day before `from`. Closing AR/deposits convert as of `to`. Period collected income and expenses convert each posted row at its paid/expense date.
- Owner dashboard monthly and property charts convert posted revenue rows at `paidDate`. Charts hide when conversion is unavailable or the 1,000-row cap is hit.
- Collected detail joins immutable `invoice_payment_applications` snapshots: original amount/currency, applied rate, converted amount, timestamp, and remaining invoice-currency balance.
- Owner expenses use property IDs and exclude org-general expenses.
- Manager `ownerId` is resolved inside the session organization. Unknown owners yield an empty property scope.
- Print routes require report authorization. `/reports/:path*` and `/owner-portal/reports` are on the maintenance matcher.
- Export above 1,000 ledger rows fails instead of truncating. Owner reports, print, and CSV rethrow that cap.
- Management fees appear only if already posted as operating expenses (E1). No second ledger.
- Owner reports and print deny a portal session whose organizations are all entitlement-denied, matching CSV.
- Printable PDF is HTML plus `window.print()`, with brand name/accent and organization name/logo.

## Schema

No Phase 6 migration was prepared. `0075_org_reporting_currency.sql` already provides `organizations.reporting_currency`. Reporting reads existing ledger, invoice, application, and `exchange_rates` tables.

## Reviews

| Review | Verdict |
|---|---|
| Finance-auditor | PASS WITH NOTES after conversion, owner-chart, and owner-cap fixes. No blocking invariant break. |
| Security-auditor | PASS WITH NOTES. Org, owner, print, entitlement, maintenance, and org-scoped FX controls hold. |
| QA | CONDITIONAL GO. Converted reporting-currency totals, grouped USD/CDF, fail-closed missing rates, owner chart conversion, print branding, dashboard currency toggle, owner export cap, and maintenance gates checked out. Scenario 5 live walkthrough remains pending deploy. |

Residual notes:

- Owner portal session is not host/brand-scoped and does not re-check account/org suspension.
- Owner dashboard, properties, and payments still load portfolio data when `analytics_owner` is denied. Reports, print, and CSV deny.
- Roll-forward identity flags warn on manager reports and are not fail-closed. Owner reports/print do not show the warning.
- Invoice remaining on collected detail is the live invoice balance, not remaining as of `to`.
- Manager dashboard MTD collected is a selected-currency ledger slice, not the full statement roll-forward.
- Conversion pages up to 1,000 collected/expense rows. Grouped SQL totals are uncapped; conversion fails closed above the cap.
- Unmapped collected rows without a property ID stay in portfolio totals.
- Live database reconcile and Scenario 5 were not run before this deploy revision.

## Checks

| Command | Result |
|---|---|
| `pnpm -C packages/domain test` | 63 passed |
| `pnpm -C packages/data-access test` | 57 passed |
| `pnpm lint` | passed (`tsc --noEmit`) |
| `pnpm typecheck` | passed |
| `pnpm test` | 430 passed, 9 failed, 4 skipped. Failures are the documented pre-existing tenant grace-days and `cookies()` cases. |
| `pnpm build` | completed |

Local runtime under maintenance:

- `GET /reports/finance/print` and `GET /owner-portal/reports/print` rewrite to `/maintenance`.
- `GET /api/reports/finance/export` and `GET /api/owner-portal/reports/export` return HTTP 503.
- Authenticated statement screens, PDF/CSV contents, and Scenario 5 were not exercised while maintenance stayed on.

## Not done

- No migration apply or Orbit demonstration seed.
- Production deploy and Scenario 5 live statement walkthrough.
- Phase 7.

# Phase 6 — Financial reporting and owner statements (evidence)

**Status:** Deployed as `33c87fa`. Ledger-primary reporting and historical reporting-currency conversion are live. Scenario 5 is not fully acceptance-verified: the USD invoice / partial CDF settlement step failed closed.  
**Date:** 2026-12-19  
**Constraints:** Platform maintenance stayed enabled. The Orbit demonstration seed was not run. No Phase 6 migration was applied. Phase 7 was not started. Phase 4, 4B, and 5 manual acceptance stay open.

## Scope delivered

NHO-54 reporting reads posted `finance_ledger_entries` as the money source of truth.

- Shared domain totals: currency-grouped collected, expenses, performance net, receivable roll-forward, deposit-liability roll-forward.
- Shared data-access loader: `loadFinancialStatement`.
- Manager reports, print, and CSV share that loader. Owner dashboard, properties, payments, reports, print, and CSV share the owner statement loader.
- Operational payment sums are not used as collected income.
- USD and CDF stay in separate totals. `organizations.reporting_currency` converts consolidated totals with historical rates. Missing rates fail closed and do not show mixed unconverted consolidated amounts.
- Opening AR/deposits convert as of the day before `from`. Closing AR/deposits convert as of `to`. Period collected income and expenses convert each posted row at its paid/expense date.
- Owner dashboard monthly and property charts convert posted revenue rows at `paidDate`. Charts hide when conversion is unavailable or the 1,000-row cap is hit.
- Collected detail is prepared to join immutable `invoice_payment_applications` snapshots: original amount/currency, applied rate, converted amount, timestamp, and remaining invoice-currency balance.
- Owner expenses use property IDs and exclude org-general expenses.
- Manager `ownerId` is resolved inside the session organization. Unknown owners yield an empty property scope.
- Print routes require report authorization. `/reports/:path*` and `/owner-portal/reports` are on the maintenance matcher.
- Export above 1,000 ledger rows fails instead of truncating. Owner reports, print, and CSV rethrow that cap.
- Management fees appear only if already posted as operating expenses (E1). No second ledger.
- Owner reports and print deny a portal session whose organizations are all entitlement-denied, matching CSV.
- Printable PDF is HTML plus `window.print()`, with brand name/accent and organization name/logo.

## Schema

No Phase 6 migration was prepared or applied. `0075_org_reporting_currency.sql` already provides `organizations.reporting_currency`. Reporting reads existing ledger, invoice, application, and `exchange_rates` tables.

## Reviews

| Review | Verdict |
|---|---|
| Finance-auditor | PASS WITH NOTES after conversion, owner-chart, and owner-cap fixes. No blocking invariant break. |
| Security-auditor | PASS WITH NOTES. Org, owner, print, entitlement, maintenance, and org-scoped FX controls hold. |
| QA | CONDITIONAL GO. Converted reporting-currency totals, grouped USD/CDF, fail-closed missing rates, owner chart conversion, print branding, dashboard currency toggle, owner export cap, and maintenance gates checked out. Scenario 5 live walkthrough was pending deploy and is recorded below. |

Residual notes:

- Owner portal session is not host/brand-scoped and does not re-check account/org suspension.
- Owner dashboard, properties, and payments still load portfolio data when `analytics_owner` is denied. Reports, print, and CSV deny.
- Roll-forward identity flags warn on manager reports and are not fail-closed. Owner reports/print do not show the warning.
- Invoice remaining on collected detail is the live invoice balance, not remaining as of `to`.
- Manager dashboard MTD collected is a selected-currency ledger slice, not the full statement roll-forward.
- Conversion pages up to 1,000 collected/expense rows. Grouped SQL totals are uncapped; conversion fails closed above the cap.
- Unmapped collected rows without a property ID stay in portfolio totals.
- CSV consolidated amounts can show IEEE float noise, for example `178524.3099999999`.
- Per-row conversion rounding differs from converting a currency total in one step. Manager collected converted 178,524.31 USD versus 178,524.36 at total level. Owner collected converted 39,540.75 USD versus 39,540.80 at total level.

## Checks

| Command | Result |
|---|---|
| `pnpm -C packages/domain test` | 63 passed |
| `pnpm -C packages/data-access test` | 57 passed |
| `pnpm lint` | passed (`tsc --noEmit`) |
| `pnpm typecheck` | passed |
| `pnpm test` | 430 passed, 9 failed, 4 skipped. Failures are the documented pre-existing tenant grace-days and `cookies()` cases. |
| `pnpm build` | completed |

## Deploy

| Item | Result |
|---|---|
| Commit | `33c87fa` — Ship Phase 6 ledger-primary reporting with historical currency conversion |
| Full SHA | `33c87fad6b69a0f8b04dfa2c029548cf4b5f8355` |
| Method | `git push origin main` → Vercel |
| Vercel status | success, "Deployment has completed" |
| Target | `https://vercel.com/marcs-projects-fc10bd11/hhousing-web-manager/A5ocsxcqFBnhcbRDUd7ZiksxBz7C` |
| Maintenance after deploy | Anonymous Haraka and Orbit hosts still rewrite to `/maintenance`. Login stays on `/login`. Report export APIs return 503. |

## Production smoke

Authorized bypass accounts: `landlord1@seed.demo`, `owner1@seed.demo`. Period `2026-01-01` to `2026-12-31`. Organization `seed_org_01`. Reporting currency USD.

### Maintenance and isolation

| Check | Result |
|---|---|
| Anonymous `https://www.harakaproperty.com/` | 200, maintenance screen |
| Anonymous `/login` | 200, login form |
| Anonymous `/reports/finance/print` and `/owner-portal/reports/print` | 200, maintenance screen |
| Anonymous manager and owner report export | HTTP 503 |
| Anonymous Orbit home | 200, maintenance screen |
| Owner hitting `/dashboard` | redirected to `/owner-portal/dashboard` |
| Tenant `tenant1@seed.demo` after login | `/dashboard`, `/dashboard/reports`, and `/reports/finance/print` redirected to `/account-type`. Manager export returned 403 `Tenants are not permitted to access the operator system`. Owner portal dashboard also redirected to `/account-type`. |

### Fail-closed conversion before a covering rate

The only pre-smoke rate was USD/CDF `2250` effective `2026-12-14` (`er_9ed6b25b02634bee82605dcfbc9a5228`). Collections start `2026-05-03` and opening as-of is `2025-12-31`. Manager reports kept USD and CDF grouped and did not show a mixed unconverted consolidated total.

A synthetic covering rate was then appended through the landlord rate book: USD/CDF `2250` effective `2025-12-01`, id `er_e33728c9b35141129f6077951d67cf5e`. The earlier rate remains.

### Manager statement reconcile

Posted ledger, print, and CSV matched for `seed_org_01`:

| Total | CDF | USD |
|---|---|---|
| Collected | 107,658,656 | 130,676.07 |
| Expenses | 1,515,211 | 12,865 |
| Performance net | 106,143,445 | 117,811.07 |
| Opening AR | 0 | 0 |
| Closing AR | 255,956,119 | 286,504.77 |
| Closing deposits | 92,417,797 | 88,727.98 |

After the covering rate, consolidated USD totals were collected 178,524.31, expenses 13,538.43, performance net 164,985.88, closing AR 400,263.05, opening deposits 85,372.44, closing deposits 129,802.56. Screen and print matched. CSV matched the same figures, with float noise on the collected consolidated amount.

Those collected and receivable totals were unchanged after the later failed CDF collection attempts.

### Owner statement

`owner1` maps to `seed_own_0002` Claire Tshibangu and only Villa Palmira KIN-6.

| Surface | Result |
|---|---|
| Collected | 88,966,801 CDF |
| Expense | 2,375 USD |
| Closing AR | 164,903,983 CDF |
| Closing deposits | 67,486,259 CDF |
| Converted collected | 39,540.75 USD |
| Print | Haraka brand, organization name, converted totals, Villa Palmira only |
| CSV | same owner totals and FX columns present but empty |

This owner portfolio has CDF rent, a USD expense, deposits, and outstanding receivables. It does not contain USD rent or a CDF partial settlement.

### Scenario 5 FX settlement

The seed organization had one issued invoice before this smoke: paid USD 25 `INV-2026-000001`, with no FX snapshot.

To exercise historical FX, the landlord session:

1. Issued `INV-2026-000002` for Anémone Perrin, lease `seed_lease_000013`, property Immeuble Nyota KIN-5, period `2026-11`. The UI reported the legacy charge linked. Invoice total `2,334.12` USD, paid `0`, status issued. That total equals the two November operational charges of `1,167.06` USD each.
2. Recorded payment `pay_1797687765997_iipb6iuo_wx7l`: `22,500` CDF, due `2026-11-11`, note `Phase 6 Scenario 5 synthetic CDF partial`. Create succeeded. At `1 USD = 2,250 CDF` this receipt is `10.00` USD.
3. Marked that payment paid twice with rate `er_9ed6b25b02634bee82605dcfbc9a5228`. Both attempts returned HTTP 500 `Ledger posting failed after payment mark paid`.

After those failures:

- `INV-2026-000002` stayed issued, paid `0`, remaining `2,334.12`, with no applications.
- Manager collected, AR, and consolidated totals stayed at the pre-attempt figures above.
- The synthetic CDF payment remains an operational overdue row. The payments screen loads 50 rows ordered by due date, so that row was not reachable from the first payments page.

A later read-only recheck, without another collection attempt, still showed:

- `GET /api/invoices/inv_db4f1f1d4cf846babc1c29f4c605a085`: `INV-2026-000002` issued, `amountPaid` `0`, `applications` empty.
- `GET /api/payments/pay_1797687765997_iipb6iuo_wx7l`: status `overdue`, `paidDate` null, `22500` CDF, `paymentKind` `other`, `chargePeriod` null.
- Applicable CDF→USD rates as of `2026-12-19` still include `er_9ed6b25b02634bee82605dcfbc9a5228` and `er_e33728c9b35141129f6077951d67cf5e`, both `2250`.
- Manager 2026 reports still showed collected CDF `107,658,656` / USD `130,676.07` and consolidated collected `178,524.31` USD.

The production mark-paid route runs collection inside one finance transaction and maps any thrown error to HTTP 500 `Ledger posting failed after payment mark paid`. The underlying exception was not recovered: Vercel CLI is not authenticated in this workspace, so runtime logs were not read. Collection was not retried.

Scenario 5 therefore still lacks a live USD invoice settled by a partial CDF receipt showing original CDF, applied rate, converted USD, and remaining invoice balance.

## Synthetic production writes left in place

- Exchange rate `er_e33728c9b35141129f6077951d67cf5e`
- Invoice `INV-2026-000002`
- Unpaid payment `pay_1797687765997_iipb6iuo_wx7l`

## Not done

- Scenario 5 historical FX settlement snapshot on a collected row
- Diagnosis of the mark-paid HTTP 500 from production runtime logs
- Direct SQL confirmation of `global_maintenance_enabled` in this revision; anonymous HTTP gates still show maintenance on
- Orbit demonstration seed
- Phase 7
- Phase 4, 4B, and 5 manual acceptance

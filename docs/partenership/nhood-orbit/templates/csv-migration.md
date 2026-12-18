# CSV migration templates (NHO-39)

`POST /api/imports/csv` accepts JSON. Every CSV string is optional. At least the sections you need must be present. The whole file is validated before any write. One invalid row rejects the import. The same `idempotencyKey` returns the stored report and does not post again. Migration `0086` must be applied first; otherwise the route returns HTTP 503.

Headers:

- properties: `external_key,name,address,city,country_code,property_type,use_class`
- units: `external_key,property_external_key,unit_number,monthly_rent_amount,deposit_amount,currency_code,use_class`. Optional: `bedroom_count`, `bathroom_count`, `size_sqm`. A blank deposit is stored as 0.
- tenants: `external_key,full_name,email,phone`
- leases: `external_key,unit_external_key,tenant_external_key,start_date,end_date,monthly_rent_amount,currency_code,due_day_of_month,deposit_amount`
- opening balances: `external_key,lease_external_key,kind,amount,currency_code,period,issue_date,due_date`

`use_class` on a property is `residential` or `mixed_use`. On a unit it is `residential` or `retail`. Currency is `USD` or `CDF`. `kind` is `receivable` or `deposit_liability`. A receivable requires `period` as `YYYY-MM`. `due_day_of_month` is 1–28. Amounts must be greater than zero. Duplicate external keys or duplicate emails in the file are rejected.

A receivable becomes an issued rent invoice with nothing paid, so a later payment allocation can collect it. A deposit becomes one paid deposit payment and a deposit-liability ledger entry. Neither path converts currency.

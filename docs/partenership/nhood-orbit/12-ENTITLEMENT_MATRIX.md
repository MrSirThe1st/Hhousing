# NHO-14 — Core module entitlement matrix

Commercial entitlements for reseller-scoped organizations. Haraka-direct orgs (`reseller_id` null) receive all Core modules.

Entitlements **deny** disabled modules; they never grant RBAC beyond the operator’s org role and team functions.

| Module key | FR label | API prefixes (representative) |
|---|---|---|
| `portfolio` | Portefeuille | `/api/properties`, `/api/units` |
| `occupants` | Occupants | `/api/tenants` |
| `leases` | Baux | `/api/leases`, `/api/move-outs` |
| `billing` | Facturation | `/api/payments`, `/api/invoices`, `/api/expenses`, `/api/exchange-rates` |
| `maintenance` | Maintenance | `/api/maintenance`, `/api/prestataires` |
| `documents` | Documents | `/api/documents` |
| `tasks_comms` | Tâches / comms | `/api/tasks`, `/api/messages`, `/api/calendar-events`, `/api/emails` |
| `analytics_owner` | Rapports / propriétaire | `/api/reports`, `/api/owner-clients`, `/api/owners`, `/api/owner-portal` |

**Subscription access:** `active` and `past_due` allow operator access (past_due = soft). `suspended`, `cancelled`, and `pending_activation` deny operator APIs.

Source of truth in code: `apps/web-manager/src/lib/entitlements/core-module-coverage.ts`.

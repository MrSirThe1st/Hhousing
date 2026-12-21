# Account deletion remediation (historical Phase 5 plan)

Current Phase 6B behaviour supersedes the temporary landlord 409 safeguard below. `POST /api/profile/delete` refuses principals of any organization and any platform or reseller administrator assignment. Operator deletion removes only the caller’s operator memberships. Auth is kept while tenant memberships, owner-portal access, principal status, or administrator assignments remain. Organizations and financial rows are never wiped by account deletion. See `docs/architecture/PHASE6B_MIGRATION_DEPLOYMENT_RUNBOOK.md`.

This file records the earlier permanent plan. That plan was not implemented as written. The temporary safeguard at the time refused `POST /api/profile/delete` when the caller was landlord of any organization, before any delete and before the auth user was removed. The `applications` statement was not renamed.

## Current temporary behaviour

- A landlord receives HTTP 409 `ACCOUNT_DELETION_UNAVAILABLE`. Organizations, ledger rows, invoices, payments, and move-out records stay in place.
- A caller who is not a landlord still follows the existing membership and auth-user deletion path.
- Tenant deletion stays on the 30-day grace flow in `tenant-delete-account.ts`. That flow was not changed.

## Permanent design, for a later approval

1. Account deletion and organization deletion are separate actions. Deleting a login does not delete an organization.
2. The caller names one organization. The server checks that this user is the landlord of that organization and no other active landlord remains, or requires every remaining landlord to confirm.
3. Reseller-managed organizations and `reseller_operating` organizations are refused on this endpoint. A reseller administrator removes a customer through the reseller tools, which deactivate the subscription and keep the books.
4. Financial rows stay. Ledger entries, deposit liabilities, invoices, payments, and move-out snapshots are retained. Closure history is not deleted. If a legal erasure is ever required, archive those rows first and record a surviving audit event. Do not `DELETE` them in the request that removes the login.
5. The organization is deactivated (`status = suspended` or an explicit closed state), not dropped. Memberships for that user become inactive.
6. Storage cleanup lists object paths from `documents` and organization-scoped maintenance photos for that organization only, deletes those objects, and leaves user-prefixed legacy photos until a reviewed copy confirms they belong to that organization alone.
7. The auth user is removed only after the organization step has committed, and only when the user has no remaining active membership. A failure to delete the auth user does not roll back the retained financial records.

Security and finance approved the temporary HTTP 409 safeguard. They did not approve this permanent design for implementation. Before any later implementation, the plan must also:

1. Delete the landlord wipe SQL. Do not repair the `applications` statement so that the wipe can commit.
2. Require a server-side step-up before the organization is deactivated.
3. Refuse to delete the auth user while a `reseller_admins` or `platform_admins` row exists for that user.

Do not implement this design until those three conditions are in the approved plan.

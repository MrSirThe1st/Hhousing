# Hhousing Agent Rules

## Product Scope
Core entities: Organization, Property, Unit, Lease, Tenant, Payment, Maintenance, Conversation, Document.
- Organization operators (`operator`) → access within their organization in web-manager according to principal status and assigned team functions. Confirm capabilities in `docs/context/roles-and-auth.md` and the authorization code.
- Tenants → mobile-tenant only.
- Platform admin → cross-organization SaaS ops in web-manager `/admin`, distinct from organization operators.
- Future investor / owner-portal surfaces may be read-only; do not treat organization operators as read-only.
- Defer or reject listing-only work that doesn't advance operations.

## Before Every Task
1. Read `project-updates.md` first.
2. If the task is ambiguous or touches schema, auth, packages, or large refactors → ask before proceeding.

## Standards (always enforced)
- TypeScript strict — `any` banned in non-trivial code
- Validate all external input at API boundaries with Zod
- Auth check on every protected server operation
- Return `ApiResult<T>` — never raw DB or provider errors
- No DB or privileged service calls from client/UI code
- Reuse existing types, components, and logic before creating new
- **Web UI consistency:** follow `docs/context/web-ui-consistency.md` (UniversalLoadingState overlay, TableSkeleton `loading.tsx`, shared alerts/buttons, create/upload stay-and-clear via `CreateSuccessBanner`) for every new web-manager screen or form
```ts
type ApiResult<T> = { success: true; data: T } | { success: false; error: string };
```

## Workflow
1. Read `project-updates.md` + relevant files.
2. Implement the smallest working slice.
3. Run root checks for web-manager work: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
   These root scripts target web-manager only. Root `lint` is TypeScript checking (`tsc --noEmit`), not ESLint.
   For affected mobile, desktop, or data-access changes, also run the relevant package checks (for example `pnpm -C apps/mobile-tenant typecheck`, `pnpm -C apps/desktop typecheck`, `pnpm -C packages/data-access test`).
4. Append to `project-updates.md` if the change is meaningful.

## PR is blocked if
- Any required check above fails
- Unvalidated external input exists
- A protected route lacks an auth check
- `any` is introduced in non-trivial code

## Minimum Test Coverage
- New API route: success, validation failure, auth failure
- New business logic: happy path + at least one failure path

## Delivery Priority
1. Onboarding (org → property → unit → invite tenant)
2. Rent flow (invoice → payment → ledger/status)
3. Maintenance flow (request → assignment → resolution)
4. Messaging and document continuity
5. Operator portfolio and reporting views
6. Platform admin org and plan controls

## project-updates.md Format
Append-only. One entry per meaningful change. Keep entries concise.
```
## YYYY-MM-DD
- Type: DB | API | Frontend | Mobile | Infra | Other
- Description: what changed
- Impact: tables, routes, contracts, folders affected
- Tests: added | updated | deferred (reason)
```

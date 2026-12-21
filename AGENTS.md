# Hhousing (Haraka Property)

Existing operations-first property management SaaS for DRC. Do not treat as greenfield.

## Required context
Read project-updates.md first, then docs/blueprint/ai/AGENT_RULES.md and relevant sections of project-context.md. Consult docs/context/ for the affected domain. For white-label, reseller, or Core pilot partner work, also read `docs/context/white-label-core-pilot.md` before planning or implementing. Preserve the blueprint's standards, approval gates, test requirements and append-only update format.

Known documentation drift: ADR-001 describes historical app names and Prisma; current package manifests use pnpm workspaces and pg. Older landlord/property_manager membership wording is obsolete: consult docs/context/roles-and-auth.md and verify actual authorization code. Flag other conflicts rather than silently changing policy.

## Architecture and safety
- Next.js web-manager (including platform admin), Expo mobile-tenant, Electron desktop; shared domain, api-contracts and data-access packages; SQL migrations with pg repositories (not Prisma).
- Strict TypeScript, Zod at external boundaries, existing ApiResult contracts, server-side authorization and parameterized SQL. Reuse existing patterns. No new dependencies or architectural layers without approval.
- Enforce organization isolation and persisted roles/capabilities. Organization membership roles are `operator` and `tenant`. Organization ownership is `organizations.principal_user_id`. Tenants are mobile-only; platform and reseller admins are distinct from organization operators.
- Follow docs/context/finance-controls.md: ledger is authoritative; deposits are liabilities; immutable closure snapshots; shared proration and finance posting services.
- Ask before schema/auth/shared package changes or large refactors. Never run migrations, seed/wipe/refresh commands, production writes or deployments without explicit approval. Do not expose secrets.

## Delegation
The parent agent owns planning, integration and final verification. Use relevant specialists only when useful; pass task scope, constraints and relevant references. Avoid concurrent edits to overlapping files. Require independent finance/security review for changes affecting their respective invariants.

## Verification
Follow the blueprint's required checks: pnpm lint, pnpm typecheck, pnpm test, pnpm build. These root scripts target web-manager only; lint is currently TypeScript checking, not ESLint. For affected mobile, desktop and data-access code additionally run their relevant package checks. Inspect commands and environment before execution; do not run against live data. Report actual results and blocked checks; never claim unexecuted tests passed.
Append meaningful changes to project-updates.md using its established format. Report changes, decisions, tests and remaining risks.

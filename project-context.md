# Project Context - Hhousing

## Product Direction

Hhousing is a full property operations SaaS (TenantCloud-style), not a listing-centric app.

## Product Inspiration

Primary inspiration: TenantCloud.

Use inspiration for:
- End-to-end rental operations flow (tenant, manager, owner, admin)
- Operational clarity (leases, rent lifecycle, maintenance lifecycle)
- Practical dashboards and workflow-first UX

Do not copy directly:
- Brand assets, visual identity, or proprietary copy
- Exact UX text or screen structure as a clone

Hhousing should adapt the model for DRC realities (French-first UX, local payment behavior, local operations constraints).

## Product Sides

1. **Tenant side (mobile app only)**
   - End-user renting a unit
   - Sees lease, pays rent, submits maintenance, chats with manager, views documents
   - Role: `tenant` (cannot access web-manager)

2. **Organization operator side (web app)**
   - Operates properties, units, tenants, rent, maintenance, communication, and documents
   - Membership role: `operator` (with optional `canOwnProperties`)
   - Organization Owner is the persisted principal; Team Members use assigned functions
   - This is the primary operator interface

3. **Property Owner (Investor) side**
   - Read-only performance view in `web-manager` `/owner-portal` (first slice live)
   - Income, occupancy, statements

4. **Platform Admin side (internal SaaS ops)**
   - Role-gated routes in `web-manager` at `/admin` (not a separate app)
   - Source of truth: `platform_admins` table + role `platform_admin`
   - MVP: cross-org users/orgs, suspend/activate, platform audit
   - Slice 2: org health, audit polish, grant/revoke platform admin; operator support via Tawk.to (no in-app tickets; PostHog for product analytics)
   - Slice 3: usage-based SaaS billing (free < 2 properties, then $/unit), admin invoice generate/confirm, operator view-only `/dashboard/billing` (PawaPay for SaaS later)
   - Deferred: live PawaPay for SaaS, hard lock, feature flags

## Core Data Backbone

All modules must map to these entities:
- Organization
- Property
- Unit
- Lease (tenant <-> unit)
- Tenant
- Payment
- Maintenance Request
- Message / Conversation
- Document
- Service Provider (Prestataires directory; property-assigned visibility)

If a feature does not strengthen one of these entities or their workflows, it is not a priority.

## Core Workflows

1. Renting flow:
   - Tenant assigned to unit -> invoice/schedule -> payment -> lease/payment state update -> operator dashboard update -> owner income update

2. Maintenance flow:
   - Tenant creates request -> operator receives -> assigns contractor -> status updates -> tenant notified until resolved

3. Onboarding flow:
   - Operator principal creates organization -> adds property -> creates units -> invites tenants -> tenant joins and sees lease/rent

## Product Priorities and Non-Goals

Priority now:
- Property operations (properties/units/leases/tenants)
- Rent and payments
- Maintenance lifecycle
- Messaging and documents
- Platform admin SaaS control plane (users/orgs/suspend/audit/org health/billing) — Tawk.to for operator support; PawaPay for SaaS later; domain intake (`reports` / `contact_requests`) later

Not current priority:
- Marketplace-style listing growth work
- Cosmetic listing enhancements disconnected from operations
- AI recommendations
- Separate `apps/web-admin` Next app (unused stub; admin lives in web-manager `/admin`)
- Mortgage tooling

## Fixed Technical Decisions

| Concern | Decision |
|---|---|
| Web | Next.js App Router (operators only; tenants use mobile app) |
| Mobile | Expo (tenants exclusively) |
| Language | TypeScript strict, no `any` |
| Auth | Supabase Auth (login/signup provider) |
| Data | PostgreSQL relational backbone |
| Role source | `organization_memberships` table (DB source of truth, not Supabase metadata) |
| Validation | Zod at API boundaries |
| API shape | `{ success: true; data: T }` or `{ success: false; error: string; code: string }` |
| Authorization | Server-side checks only; enforced via session resolution and capability guards |
| Shared logic | Keep in shared packages, no duplication |
| Multi-org access | Explicit org header/body on API calls; org cookie for server pages |
| One role per org | Yes; users need invite/re-signup to join second org |
| Invite flow | Phase 2 (stubs only for now) |

## Domain Glossary

| Term | Definition |
|---|---|
| Organization | Account/data boundary for permissions |
| Property | Building/house under management |
| Unit | Rentable sub-entity in a property |
| Lease | Contract linking tenant to a unit over time |
| Tenant | Renter assigned to lease(s) |
| Payment | Monetary transaction for lease charges |
| Maintenance Request | Tenant-reported issue with lifecycle state |
| Conversation | Message thread between tenant and management |
| Document | Lease files, receipts, notices, IDs, contracts |

## Detailed Context Modules (Load On Demand)

Use these focused docs only when the task needs them:
- `docs/context/roles-and-auth.md` — membership model, auth rules, role capabilities
- `docs/context/features-tenant.md` — tenant mobile features and screens
- `docs/context/features-manager.md` — manager web features and screens
- `docs/context/finance-controls.md` — finance invariants, ledger/source-of-truth rules, reconciliation controls
- `docs/context/features-owner-admin.md` — owner portal + platform admin (`/admin` in web-manager)
- `docs/context/brand.md` — colors, typography, localization
- `docs/context/web-ui-consistency.md` — web-manager loaders, buttons, alerts, create/upload stay-and-clear (`CreateSuccessBanner`), list/create patterns
- `docs/context/white-label-core-pilot.md` — white-label / reseller Core pilot engineering scope, modules, acceptance criteria (read before partner or multi-brand work; planning only until plan approval)

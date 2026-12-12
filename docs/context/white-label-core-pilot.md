# White-label Core pilot — engineering context

Status: planning; not a signed commercial commitment. This public-safe engineering brief intentionally omits partner identity, confidential source documents, commercial terms and detailed security findings. The project owner can map this brief to the current partner engagement.

## Scope and constraints
- Existing Hhousing monorepo, existing production infrastructure (currently no real customers, per project owner). No separate repository, application or dedicated Supabase project prerequisite. Use synthetic data and safe migrations; never perform destructive recovery exercises against production.
- Preserve Haraka direct-brand behavior. Proposed direction: configurable brands and reseller-scoped organizations within the same codebase; validate architecture before implementation.
- Core pilot modules: 01 portfolio, 02 occupants, 03 leases, 04 billing and collections, 07 maintenance, 10 documents, 18 tasks and communications, 20 analytics and owner reporting. Other modules are separately scoped.
- Partner controls customer-facing brand/domain, packaging, entitlements and commercial accounts; vendor handles provisioning, migration, hosting, technical training, support, security, releases and recovery. Do not confuse reseller commercial access with unrestricted platform administration.
- White-label login/workspace, invitations/recovery, emails, reports/receipts and helpdesk. Branded native apps separately scoped.
- French-first, Android-friendly responsive web, throttled 3G testing; English secondary. Offline capture optional.
- USD billing and CDF receipts with original amounts, currencies, applied historical FX rate, timestamp, resulting balances and reporting currency. Preserve canonical ledger controls; no custody of customer funds or regulated payment functionality without separate approval.
- Existing Tawk.to support and PostHog product analytics must be reused where suitable. Operational property/financial reports are distinct from product analytics.
- CSV migration, structured records and attachments export, authorization, retention/deletion, recovery and documented interfaces. Validate applicable DRC data protection, tax and payment obligations with qualified owners; do not assume unverified legal deadlines or hosting requirements.
- Assess bank and mobile money interfaces (Orange, Airtel, M-Pesa, Afrimoney, PawaPay); actual integrations separately scoped unless approved.
- Service levels, recovery objectives, support coverage and pilot dates require explicit agreement; no automatic contractual commitments.

## Acceptance
Use synthetic French demo data: 10-unit mixed-use building including ground-floor retail; create tenant and lease, amend lease, issue USD invoice before collection, record partial CDF receipt, verify immutable FX history, arrears and owner statement, resolve maintenance, prove organization and reseller isolation, export records and attachments, close a support ticket and demonstrate safe recovery. Verify Android/3G and direct-brand regression. Record evidence and unresolved gaps.

## Agent workflow
Read existing canonical context and finance controls first. Classify each requirement as implemented, configuration required, partial, missing, defective, unverified or outside scope. Cite source paths and tests; distinguish code evidence from runtime verification. Do not rebuild existing functionality or begin implementation before plan approval. See [backlog](white-label-core-backlog.md).

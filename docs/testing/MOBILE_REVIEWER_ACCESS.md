# Mon Espace reviewer and tester access

This note prepares Google Play closed testing and Apple TestFlight review. It does not contain credentials.

## Accounts

Use the existing synthetic Haraka tenants only:

| Account | Intended use |
| --- | --- |
| `tenant1` | Internal QA |
| `tenant2` | Google Play review |
| `tenant3` | Apple review |

Keep tenant-only permissions and organization isolation. Do not grant platform-admin or operator roles. Assign unique reviewer passwords outside source control, application binaries, and committed documentation. Supply those credentials privately in Play Console and App Store Connect.

## Maintenance

Keep global maintenance enabled. Reviewer and tester accounts must remain on `maintenance_bypass_users`. Bypass skips only the maintenance gate. Tenant authorization, brand checks, and organization isolation still apply.

## English reviewer instructions

Mon Espace is an invitation-based tenant application for Haraka Property. A fully activated demonstration account is provided. Select English or French, enter the supplied Congolese telephone number and password, and skip optional biometric setup if prompted. The account contains a sample lease, payment history, outstanding rent, maintenance requests, and property services. No SMS verification, invitation acceptance, or real financial transaction is required. In-app Mobile Money checkout is disabled.

## Before submission

1. Confirm each reviewer account logs in from a clean install using the mobile phone form.
2. Confirm visible contacts, properties, and financial records are synthetic.
3. Confirm the reviewer can open home, lease, payments, maintenance, services, and account screens during maintenance.
4. Confirm logout and a second account cannot see the previous tenant session.
5. Keep the credentials available for the full review period.

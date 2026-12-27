# mobile-tenant

Tenant mobile application (Expo) — **Mon Espace**.

## Current surface

- Auth (login, forgot password, HTTPS `/invite` deep links, invite accept)
- Home + payments history (in-app Mobile Money checkout gated off by default)
- Maintenance requests with camera or system photo picker
- Services / prestataires
- Account (profile, lease, settings, about, delete account with 30-day cancellation)
- Biometric unlock of the local session, language onboarding, maintenance and timeout retry states

Out of scope for this release: messages, general documents, push notifications, and advanced offline use.

## Setup

1. Install dependencies from repo root:
	- `pnpm install`
2. Copy env file:
	- `cp apps/mobile-tenant/.env.example apps/mobile-tenant/.env`
3. Fill env values in `apps/mobile-tenant/.env`
4. Start app:
	- `pnpm -C apps/mobile-tenant dev`

## Environment variables

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_API_BASE_URL` — set this to `https://www.harakaproperty.com` for the hosted web-manager API
- `EXPO_PUBLIC_MOBILE_PAYMENTS_ENABLED` — leave `false` until PawaPay production is ready

## Release notes

- iOS bundle ID: `com.marcim.monespace`, Android package: `com.hhousing.tenant`
- Expo SDK 54 / React Native 0.81
- Version `1.0.0`. EAS production uses remote app versioning with `autoIncrement`. Confirm the next unused Play `versionCode` and App Store `CFBundleVersion` before uploading.
- Sessions persist in SecureStore. Existing installs need one fresh login after this upgrade.
- Auth uses the web-manager mobile API. Tenants remain mobile-only.
- Production builds: `eas build --profile production --platform android|ios`
- Closed testing / TestFlight submit after a successful production build: `eas submit --profile production --platform android|ios`

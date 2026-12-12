# Scoped instructions

Follow root AGENTS.md.

Inspect existing Electron main/preload and local web server lifecycle before changes. Preserve context isolation and minimal preload exposure; do not enable Node integration in renderer or expose credentials. Verify pnpm -C apps/desktop typecheck and report any untested launch/auth behavior.

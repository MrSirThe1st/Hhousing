# Grok Build setup

Open Hhousing locally in the desktop IDE after merging this configuration. Inspect existing untracked/local Cursor settings before pulling. In Customize, verify workspace agents and Skills are discovered; reload if necessary. The .cursor paths target the desktop Agents Window; terminal compatibility may differ. Use root AGENTS.md as shared instructions and verify discovery before copying configuration into another format.

## Project
Create a Project named Haraka Property in Grok Build and select MrSirThe1st/Hhousing when configuring repository workers. The Project itself is application-side state, not created by these files.

Suggested Project preferences: repository is technical source of truth; follow AGENTS.md; coordinator owns planning and integration; delegate independent tasks to relevant specialists; avoid overlapping edits; require approval for schema/auth/architecture changes and production actions. Keep credentials out of shared context.

Use Project notes for current tasks, blockers and approvals, not a duplicate of project-updates.md.

## First coordinator session
Read AGENTS.md and existing project context. Inspect repository architecture and discovered agents/Skills. Report documentation conflicts and verification gaps without editing files or executing database operations. Use explore for independent investigation. Wait for approval before implementation.

## Daily usage
Use ordinary Agent sessions for small changes; use Plan and specialized workers for substantial changes. Use finance-auditor and security-auditor for sensitive changes, qa-reviewer for independent verification. Invoke Skills by name through the available picker. Use separate branches/worktrees for parallel edits; isolate databases and ports separately.

Configuration is not a permission sandbox. Configure tool approvals and use development-only credentials. Verify actual discovery and delegation in the installed app.

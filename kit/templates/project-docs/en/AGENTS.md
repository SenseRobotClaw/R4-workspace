# App Agent Instructions

Read README.md, app.json, r4.config.json, and the [kit instructions (Chinese)]({kit}/AGENTS.md). Work within this App and preserve existing Git changes. Read plan.md and agents.local.md when present.

A new App requires device verification for any hardware claims. Use the [UI guide (Chinese)]({kit}/docs/guides/ui.md), the [key reference (Chinese)]({kit}/docs/reference/keys.md), and the [lifecycle reference (Chinese)]({kit}/docs/reference/lifecycle.md). Check resources before reinitializing a camera and preserve an unknown motion outcome. Device access and actions follow the current task's authorization.

Run `./r4 check`, `./r4 test`, `./r4 package`, and `./r4 verify-docs` with the App path. Run `npm ci` and `npm run build` first for a build-based project. Report host, simulation, and device results with their verification boundary. See the [verification checklist (Chinese)]({kit}/docs/reference/app-validation.md).

Keep behavior changes in CHANGELOG.md and record observed results in the App's verification docs. Refresh generated SDK files through the kit.

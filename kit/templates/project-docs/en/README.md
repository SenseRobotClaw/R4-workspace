# R4 App

See the [English R4 Quickstart]({kit}/docs/getting-started/quickstart-en.md) for preview, testing, and packaging.

- `app.json` declares the App ID, version, entry page, and device permissions.
- `r4.config.json` lists runtime resources and plugin dependencies for packaging.
- Run `./r4 sync-sdk <app-path>` from the workspace after updating the kit. For TypeScript projects, run `npm ci` and `npm run build` before packaging.

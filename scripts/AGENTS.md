# scripts/AGENTS.md

## Scope

Repository automation: package/app builds, docs, locale coverage, changelog, and release publishing. These scripts can delete directories and publish packages; treat them as production tooling.

## Key scripts

| Script | Purpose |
| --- | --- |
| `buildPackage.js` / `buildBase.js` | esbuild package bundles + Sass |
| `build-node.js` | Node-target build |
| `build-version.js` | app version metadata |
| `buildDocs.js` | docs build helper |
| `build-locales-coverage.js` | regenerates `locales/percentages.json` |
| `locales-coverage-description.js` | Crowdin coverage description |
| `updateChangelog.js` | changelog generation |
| `release.js` | publishes packages; destructive/irreversible |

## Rules

- Never run `yarn release`, publish, or deploy unless explicitly requested.
- Build scripts remove/recreate `dist`/`types`; do not run them just to inspect output, and never commit generated artifacts.
- Keep the package build order consistent with dependency direction.
- Locale scripts derive data from `packages/excalidraw/locales`; do not write `percentages.json` by hand.
- Release/changelog edits must preserve existing versioning and tag semantics.
- Prefer changing the root `package.json` script over ad-hoc commands when a workflow should be repeatable.
- Preserve cross-platform paths; these scripts run on CI (Linux) and locally (Windows/macOS).

## Verify

- `node --check <script>` or run the narrowest safe command.
- For build changes, run `yarn build:packages` and inspect `git status` for unexpected tracked artifacts.
- For locale changes, run `yarn locales-coverage` and review the diff.

# excalidraw-app/AGENTS.md

## Scope

The full web app that consumes `@excalidraw/excalidraw`: persistence, collaboration wiring, share links, file handling, environment config, analytics/Sentry, and Excalidraw+ integrations.

## Read first

- `index.tsx` and `App.tsx` — mount, routes, initial data, app-level UI.
- `app_constants.ts` — storage keys, room/file limits, cookies.
- `data/LocalData.ts` — local persistence and file storage.
- `data/index.ts` — share links, encryption, room file uploads.
- `collab/` — collaboration; read `collab/AGENTS.md` first.
- `share/` — share dialog and QR/link UI.

## Persistence

- Local state is split across `localStorage` and IndexedDB through `LocalData`. Do not bypass it with ad-hoc storage calls.
- `tabSync` and `Locker` coordinate multiple tabs; preserve their version and lock semantics when changing persistence.
- Keep `STORAGE_KEYS` stable; migrations belong in the data layer.
- Save/restore must respect `clearAppStateForLocalStorage` and existing file retention rules.

## Routes and PWA

- `/` is the editor.
- `/excalidraw-plus-export` serves the hidden iframe export integration.
- Service worker/PWA is configured through Vite; do not break offline/update behavior when changing entry points.

## Environment and builds

- App-specific env vars use `VITE_APP_*`; document new ones in `.env.development` and `vite-env.d.ts`. Never commit secrets.
- `yarn build:app` enables `VITE_APP_ENABLE_TRACKING=true`.
- `yarn build:app:docker` disables Sentry and does not enable event tracking.
- `.env.production` is the production baseline; Vite loads mode-specific files.
- The GitHub Pages build sets `VITE_APP_BASE` from `configure-pages` and `VITE_APP_DISABLE_PWA=true`. Keep app URLs base-aware via `import.meta.env.BASE_URL`.

## Analytics, Sentry, and privacy

- `index.html` injects Simple Analytics in production builds. The `VITE_APP_ENABLE_TRACKING` flag gates `trackEvent`, not that pageview script.
- `trackEvent` only sends the allowlisted categories from `packages/excalidraw/analytics.ts`; do not add scene content or identifiers.
- Sentry is initialized in `sentry.ts` only for configured hostnames and is disabled by `VITE_APP_DISABLE_SENTRY`.
- Excalidraw+ integrations include promo links (UTM), account cookies, `ExportToExcalidrawPlus`, and `ExcalidrawPlusIframeExport`. Treat scene sharing with Plus as explicit user action; do not add silent telemetry.
- Never log room keys, share keys, encryption material, or scene contents.

## App-level UI

- App-only menus/sidebars/promos live in `components/`. They may link to external services; keep privacy implications explicit.
- Reuse library primitives from `@excalidraw/excalidraw` instead of forking UI.
- Do not add app-only imports into `packages/`.

## Tests

- App tests live in `tests/`; Firebase and network layers are mocked there.
- Keep mocks local and deterministic; do not require live services.
- Prefer targeted tests; the full suite is for cross-cutting changes.

## Verify

```sh
yarn test:app --watch=false excalidraw-app/tests/<file>
yarn test:typecheck
yarn test:code
yarn build:app
```

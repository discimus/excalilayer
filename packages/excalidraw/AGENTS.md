# packages/excalidraw/AGENTS.md

## Scope

The React editor library published as `@excalidraw/excalidraw`. It owns `App`, appState, actions/tools, UI, rendering, and the public imperative API.

## Read first

- `components/App.tsx` for lifecycle and orchestration. It is large; prefer the adjacent `App.*` modules over adding more responsibilities to it.
- `appState.ts` and `types.ts` for appState shape, defaults, and persistence flags.
- `actions/` for command metadata, key tests, and panels.
- `scene/` for renderer orchestration and export.
- `tests/` for testing patterns and helpers.

## State ownership

| State | Owner | Notes |
| --- | --- | --- |
| Document content | `Scene` + Store | elements, order, layers |
| Durable appState | React appState + Store | observed subset participates in undo |
| Ephemeral interaction | appState | dragging, selection, newElement |
| Local view preferences | Jotai atoms (`editor-jotai`) | not synced/exported |
| Remote/collab updates | collab layer | apply with `CaptureUpdateAction.NEVER` |

- Do not duplicate state. Derive it from Scene/elementsMap/appState.
- Keep appState serializable and free of DOM nodes, class instances, and React elements.
- Use `useApp`, `useExcalidrawAppState`, and `useUIAppState` according to whether the component needs the App instance or only UI state.

## Update flow

1. An action/tool returns an `ActionResult` with elements and/or appState.
2. `syncActionResult` schedules a capture action and calls `scene.replaceAllElements`.
3. The Store emits a durable or ephemeral increment.
4. `History` records durable element/appState changes.

- Choose `CaptureUpdateAction` deliberately; see element guidance.
- Do not mutate Scene arrays returned by the API.
- When adding a document-level feature, wire it through actions and Scene so collaboration, undo, and export see it.

## Actions and tools

- Keep action metadata (`name`, `label`, `icon`, `keyTest`, `predicate`, `PanelComponent`) declarative; put behavior in `perform`.
- Tools and pointer interactions usually live in `App.*` modules or their own subsystem (`eraser/`, `lasso/`, `wysiwyg/`).
- Gate features consistently with existing capability checks and feature flags.
- Respect view mode and interaction flags; do not attach listeners that bypass `isInteractionEnabled`.

## UI and rendering

- UI guidance: `components/AGENTS.md`.
- Canvas/SVG/export guidance: `renderer/AGENTS.md`.
- Import `ownerDocument`/`ownerWindow` from the App instead of globals.
- Avoid new dependencies in hot render paths without measuring.

## Tests

- App tests live in `tests/`; shared helpers are in `tests/helpers/`.
- Use `render`, `window.h`, `API`, `act`, and `waitFor` from the existing test utilities. Wrap scene/appState updates in `act`.
- Prefer targeted tests; run the full suite for cross-cutting changes.
- Update snapshots only for intentional output changes.

## Verify

```sh
yarn test:app --watch=false packages/excalidraw/tests/<file>
yarn test:typecheck
yarn test:code
```

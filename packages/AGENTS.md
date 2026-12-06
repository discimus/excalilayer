# packages/AGENTS.md

## Scope

Guidance for the published workspace packages. The app (`excalidraw-app`) is a consumer of these packages; packages must never import it.

## Dependency direction

```text
common ─┬─> math ──> element ──> excalidraw
        └─> fractional-indexing ─┘
laser-pointer, utils          (standalone utilities)
```

- `common`, `math`, `fractional-indexing`, `laser-pointer`, and `utils` must stay framework-free. No React, no editor state, no app imports.
- `element` may import `common`, `math`, and `fractional-indexing`. It must not import `@excalidraw/excalidraw` or `excalidraw-app`.
- `excalidraw` may import the packages above. It must not import `excalidraw-app`.
- Add a dependency to the package's `package.json` before using it; do not rely on hoisting.

## Package roles

| Package | Owns |
| --- | --- |
| `common` | constants, utilities, feature flags, events, browser-safe helpers |
| `math` | points, vectors, intersections, geometry primitives |
| `fractional-indexing` | z-order index generation |
| `laser-pointer` | laser pointer trail model |
| `utils` | export/image helpers shared by consumers |
| `element` | element types, mutation, Scene, Store/History, layers, bindings |
| `excalidraw` | React editor, actions, UI, rendering, export |

## Imports and aliases

- Use `@excalidraw/<package>` imports across package boundaries. Avoid relative paths that escape the current package.
- Tests resolve aliases in `vitest.config.mts`; keep new aliases in sync there and in build configs.
- Do not add app-only environment variables or `import.meta.env` reads to a published package unless the value is already part of its public contract.

## Build and verification

- Build order is defined by the root `build:packages` script. Do not reorder it without checking inter-package dependencies.
- `yarn build:packages` generates `dist`/types; treat those as artifacts and do not commit them.
- For cross-package changes, run typecheck, lint, and the affected package/app tests. For a single package, a targeted test is usually enough.

## Where to go deeper

- Element/Scene/Store/layers: `packages/element/AGENTS.md`.
- Editor/App/actions: `packages/excalidraw/AGENTS.md`.
- UI/SCSS/icons: `packages/excalidraw/components/AGENTS.md`.
- Rendering/export: `packages/excalidraw/renderer/AGENTS.md`.

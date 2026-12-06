# AGENTS.md

## Mission

This repository is a maintained Excalidraw fork. Preserve existing behavior, local changes, and document compatibility. Do not assume upstream behavior or "fix" intentional fork-specific features without checking the code and docs.

## Start here

- Read the nearest `AGENTS.md` before editing a subsystem.
- Run `git status --short` first; never overwrite uncommitted user work.
- Keep changes scoped; do not reformat unrelated files.
- Verify behavior with a targeted test before changing shared code.

## Repository map

| Area | Responsibility | Read next |
| --- | --- | --- |
| `packages/common`, `packages/math`, small packages | pure utilities, constants, geometry, feature flags | `packages/AGENTS.md` |
| `packages/element` | element model, Scene, Store/History, layers, bindings | `packages/element/AGENTS.md` |
| `packages/excalidraw` | React editor library, App, actions, tools, editor tests | `packages/excalidraw/AGENTS.md` |
| `packages/excalidraw/components` | React UI, icons, SCSS, accessibility | `packages/excalidraw/components/AGENTS.md` |
| `packages/excalidraw/renderer` | canvas/SVG rendering and export | `packages/excalidraw/renderer/AGENTS.md` |
| `packages/excalidraw/data` | restore, JSON, reconcile, encryption | `packages/excalidraw/data/AGENTS.md` |
| `packages/excalidraw/locales` | translations | `packages/excalidraw/locales/AGENTS.md` |
| `excalidraw-app` | app shell, persistence, env, analytics, Plus | `excalidraw-app/AGENTS.md` |
| `excalidraw-app/collab` | collaboration protocol and encryption | `excalidraw-app/collab/AGENTS.md` |
| `dev-docs` | Docusaurus documentation | `dev-docs/AGENTS.md` |
| `firebase-project` | Firestore/Storage security rules | `firebase-project/AGENTS.md` |
| `.github` | CI workflows | `.github/AGENTS.md` |
| `scripts` | build, release, and locale automation | `scripts/AGENTS.md` |
| `examples` | integration examples | root only |

## Commands

| Intent                   | Command                               |
| ------------------------ | ------------------------------------- |
| Typecheck                | `yarn test:typecheck`                 |
| Lint                     | `yarn test:code`                      |
| Format check             | `yarn test:other`                     |
| Targeted tests           | `yarn test:app --watch=false <paths>` |
| Full test suite          | `yarn test:app --watch=false`         |
| Auto-fix formatting/lint | `yarn fix`                            |
| Start app                | `yarn start`                          |
| Build packages           | `yarn build:packages`                 |
| Build app                | `yarn build:app`                      |
| Docs dev server          | `yarn --cwd dev-docs start`           |
| Docs build               | `yarn --cwd dev-docs build`           |

## Global invariants

- Dependencies flow `common`/`math`/`fractional-indexing` -> `element` -> `excalidraw` -> app. Never import app code from a package.
- Use `app.ownerDocument` / `app.ownerWindow` instead of global `document` / `window`. Without an app, derive them from the mounted node.
- Prefer `Merge<Base, Overrides>` from `@excalidraw/common/utility-types` over `Omit<Base, keyof Overrides> & Overrides`.
- Mutate elements through helpers (`newElementWith`, `mutateElement`); do not edit element objects or Scene arrays in place.
- Hidden layers remain in the Scene. Visibility is a participation filter, not deletion.
- Do not commit generated artifacts (`dist`, `build`, `coverage`, generated types) or secrets.
- Update snapshots only when the change is intentional; never run `test:update` blindly.
- Keep `en.json` as the translation source; do not hand-edit other locales.

## Token economy

- This file is always loaded. Keep it under ~90 lines; put details in the nearest nested `AGENTS.md`.
- Do not duplicate commands, architecture notes, or gotchas between files. Parent files point to the child that owns the detail.
- Prefer file paths, symbols, and invariants over code snippets, line numbers, counts, or volatile versions.
- Nested `AGENTS.md` files load lazily when their area is read, so keep each one focused and under ~100 lines. Split rather than grow.
- When a contract changes, update only the nearest `AGENTS.md`; update parents only when the invariant itself changes.

## Definition of done

- Relevant targeted tests pass.
- `yarn test:typecheck` and `yarn test:code` pass.
- `yarn test:other` passes when CSS/SCSS/JSON/Markdown/HTML changes.
- Diff is scoped, includes a regression test for fixed bugs when feasible, and contains no generated artifacts.

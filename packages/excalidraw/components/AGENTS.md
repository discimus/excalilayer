# packages/excalidraw/components/AGENTS.md

## Scope

React UI for the editor: panels, dialogs, menus, sidebars, toolbars, icons, and their SCSS. Keep components presentational; business logic belongs in `App`, actions, or element helpers.

## Read first

- Nearby component and its `.scss` file.
- `icons.tsx` for icons.
- `Island.tsx`, `Stack.tsx`, `IconButton.tsx`, `Tooltip.tsx`, `dropdownMenu/`, and `Sidebar/` for shared primitives.
- `tests/` for rendering helpers and snapshot conventions.

## Component conventions

- Prefer existing primitives and theme variables over new one-off markup.
- Use `useApp` only when the component needs the editor instance; otherwise prefer props or UI/appState hooks.
- Use `app.ownerDocument` / `app.ownerWindow`; do not touch globals.
- Keep event handlers scoped and stop propagation only when required by the interaction contract.
- Do not import app-only modules or environment variables into the package.
- Add `aria-label`/`title` for icon-only controls and keep them keyboard reachable.

## Icons

- Import icon constants from `icons.tsx`; do not inline duplicate SVGs.
- Create new icons with `createIcon` and Tabler-style props.
- Size icons with CSS, not hard-coded SVG dimensions, unless the icon opts require it.
- Mark decorative icons `aria-hidden` and give the control an accessible name.

## SCSS

- Use theme variables (`--color-*`, `--island-bg-color`, z-index tokens) and existing border-radius/shadow tokens.
- Respect RTL (`inset-inline-*`, `margin-inline-*`) and logical properties.
- Be careful with pointer events on overlays and hover-revealed controls.
- **Sass `&` pitfall:** inside `.excalidraw`, this:

  ```scss
  .panel__actions {
    .row:hover & {
      opacity: 1;
    }
  }
  ```

  compiles to `.row:hover .excalidraw .panel__actions`, which never matches. Put reveal selectors at the `.excalidraw` nesting level or use `@at-root`.

- Do not invent new z-index values; use the `--zIndex-*` scale.

## Accessibility

- Icon-only buttons need `aria-label`; stateful toggles need `aria-pressed` or equivalent.
- Preserve focus visibility and keyboard activation.
- Hover-only affordances need a focus path (`:focus-within`, focus styles).
- Do not hide controls with `display: none` when they must remain tabbable.

## Tests

- Add or update component tests when behavior or accessible names change.
- Snapshot changes must be intentional and reviewed.
- For visual/layout bugs, add a DOM assertion when possible; use a browser test only when the repo already has the harness.

## Verify

```sh
yarn test:app --watch=false packages/excalidraw/tests/<file>
yarn test:typecheck
yarn test:code
yarn test:other
```

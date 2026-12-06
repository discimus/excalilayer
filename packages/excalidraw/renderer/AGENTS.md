# packages/excalidraw/renderer/AGENTS.md

## Scope

Canvas and SVG rendering, static export, interactive scene overlays, and render caches. Rendering must stay deterministic across on-screen canvas, PNG, and SVG.

## Entry points

- `staticScene.ts` — static canvas rendering and layer compositing.
- `staticSvgScene.ts` — SVG export.
- `interactiveScene.ts` — selection, handles, overlays.
- `Renderer.ts` — orchestrates render passes and caches.
- `../scene/export.ts` — export entry, bounds, scale, dark mode, visible layers.

## Invariants

- A visual change must be reflected in both canvas and SVG paths unless the element is intentionally unsupported in one format.
- Layer opacity/blend apply to the whole layer: render the layer into a scratch canvas, then draw it with `globalAlpha` and `globalCompositeOperation`.
- Keep the fast path: opacity `1` + `source-over` can paint directly without a scratch canvas.
- Export includes visible layers only; layer markers themselves never render.
- Dark mode filtering must be applied consistently to canvas and SVG output.
- The minimap has its own simplified renderer; do not assume it matches export fidelity.
- Do not touch global `document`/`window`; use the App/owner node.
- Invalidation should be driven by scene nonce/version changes, not by re-rendering every frame.

## Performance

- Avoid per-element allocations, font loads, or image decoding in hot paths.
- Reuse scratch canvases sized to the target canvas.
- Cache resolved render state where the existing renderer does; invalidate on scene or theme changes.

## Tests

- Rendering/export changes need coverage in the nearest test: `packages/excalidraw/tests/`, `renderer/helpers.test.ts`, or layer export tests.
- For canvas changes, assert the render function behavior or exported pixels where the harness supports it.
- For SVG changes, assert the DOM structure/attributes.

## Verify

```sh
yarn test:app --watch=false packages/excalidraw/tests/<file>
yarn test:typecheck
yarn test:code
```

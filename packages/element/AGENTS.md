# packages/element/AGENTS.md

## Scope

Core element engine: types, mutation, Scene caches, Store/History, layers, bindings, frames, and geometry helpers. No React and no app imports here.

## Read first

- `src/types.ts` for element shapes and branded ids.
- `src/newElement.ts` and `src/mutateElement.ts` for creation/updates.
- `src/Scene.ts` for caches and element ordering.
- `src/store.ts` and `src/delta.ts` for capture/history semantics.
- `src/layer.ts` and `docs/codebase/layers.mdx` for layers.

## Element invariants

- Treat elements as immutable. Use `newElementWith` or `mutateElement`; never assign to an existing element object or to Scene arrays in place.
- Keep `version` / `versionNonce` / `updated` coherent through helpers.
- Respect fractional `index` ordering. Use the provided sort/sync helpers instead of sorting by array position.
- Container and bound-text relationships must stay intact when moving or duplicating elements.
- Update all lookup maps and caches when adding/removing/renaming element ids.

## Scene

- `replaceAllElements` recomputes non-deleted elements, element maps, frames, layers, and the scene nonce. Any new derived cache must be rebuilt there.
- The selection cache is keyed by element array identity and selection ids; invalidate it when either changes.
- `sceneNonce` is a render invalidation signal, not a document version.
- Do not remove non-participating elements from the Scene. Hidden layers, and future inactive boards, must remain available to bindings and restore.

## Store and History

- `CaptureUpdateAction.IMMEDIATELY` records undo; `EVENTUALLY` batches; `NEVER` is for remote/initialization updates and is never undoable.
- Local durable increments feed `History`; remote updates must stay `NEVER`.
- History applies deltas while excluding `version` / `versionNonce`, so undo creates fresh versions instead of restoring stale ones.
- Do not record history from inside undo/redo or inside Store listeners.
- `StoreSnapshot` includes observed appState. When adding durable state, decide explicitly whether it belongs in history.

## Layers

- A layer is a zero-sized `type: "layer"` marker; content references it through `layerId`. `null` resolves to the implicit base layer.
- Children of a layer are contiguous and come immediately before its marker. Use `getLayerBlockRange` / `moveLayer` helpers; do not split a layer block.
- Visibility/lock are participation rules, not deletion: `isElementInVisibleLayer`, `isElementInLockedLayer`, `isElementEffectivelyLocked`, `isElementInteractable`.
- Layer opacity/blend apply to the layer as a whole, not per element.
- When materializing the base layer, preserve element identity and versions.

## Tests

- Unit tests live in `tests/` and `src/__tests__/`.
- Prefer pure helper tests for geometry, layers, and deltas.
- For Scene/Store changes, add a regression test that exercises the cache or history path that broke.

## Verify

```sh
yarn test:app --watch=false packages/element/tests/<file>
yarn test:typecheck
yarn test:code
```

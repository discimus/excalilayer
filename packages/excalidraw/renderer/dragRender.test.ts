import { arrayToMap } from "@excalidraw/common";
import { newElement, newLayerElement } from "@excalidraw/element";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

import { getDefaultAppState } from "../appState";

import { DragRenderCache } from "./dragRender";

import type { RenderableElementsMap } from "../scene/types";

type MutableRect = NonDeletedExcalidrawElement & {
  x: number;
  y: number;
  version: number;
  versionNonce: number;
};

const createRect = (overrides: Record<string, unknown> = {}) =>
  newElement({
    type: "rectangle",
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    ...overrides,
  }) as unknown as MutableRect;

const createInput = (
  elements: readonly ExcalidrawElement[],
  options: {
    selected?: readonly ExcalidrawElement[];
    visible?: readonly ExcalidrawElement[];
    canvasNonce?: string;
  } = {},
) => {
  const map = arrayToMap(elements);
  return {
    dragging: true,
    selectedElements: (options.selected ?? []) as NonDeletedExcalidrawElement[],
    visibleElements: (options.visible ??
      elements) as NonDeletedExcalidrawElement[],
    elementsMap: map as unknown as RenderableElementsMap,
    allElementsMap: map as any,
    canvasNonce: options.canvasNonce ?? "nonce",
    appState: {
      ...getDefaultAppState(),
      width: 1000,
      height: 1000,
      offsetLeft: 0,
      offsetTop: 0,
    },
  };
};

describe("DragRenderCache", () => {
  it("withholds dragged elements from the static scene and reuses the snapshot across drag frames", () => {
    const dragged = createRect({ x: 100, y: 100 });
    const other = createRect({ x: 300, y: 100 });
    const visible = [dragged, other];
    const cache = new DragRenderCache();

    const first = cache.resolve(
      createInput([dragged, other], { selected: [dragged], visible }),
    );

    expect(first.staticVisibleElements).toEqual([other]);
    expect(first.staticElementsMap.has(dragged.id)).toBe(false);
    expect(first.staticAllElementsMap.has(dragged.id)).toBe(false);
    expect(first.draggedElements).toEqual([dragged]);

    // A drag mutates the dragged element in place and bumps its version, but
    // the static scene excludes it entirely.
    dragged.x = 140;
    dragged.version++;
    dragged.versionNonce++;
    const second = cache.resolve(
      createInput([dragged, other], {
        selected: [dragged],
        visible,
        canvasNonce: "next",
      }),
    );

    expect(second).toBe(first);
    expect(second.staticElementsMap).toBe(first.staticElementsMap);
    expect(second.staticVisibleElements).toBe(first.staticVisibleElements);
    expect(second.staticCanvasNonce).toBe("nonce");
  });

  it("rebuilds the static snapshot when another element changes", () => {
    const dragged = createRect({ x: 100, y: 100 });
    const boundArrow = createRect({ x: 300, y: 100 });
    const visible = [dragged, boundArrow];
    const cache = new DragRenderCache();

    const first = cache.resolve(
      createInput([dragged, boundArrow], {
        selected: [dragged],
        visible,
      }),
    );

    boundArrow.x = 350;
    boundArrow.versionNonce++;
    const second = cache.resolve(
      createInput([dragged, boundArrow], {
        selected: [dragged],
        visible,
        canvasNonce: "next",
      }),
    );

    expect(second).not.toBe(first);
    expect(second.staticAllElementsMap.get(boundArrow.id)).toBe(boundArrow);
    expect(second.staticVisibleElements).toEqual([boundArrow]);
    expect(second.staticCanvasNonce).toBe("next");
  });

  it("falls back to the regular static path inside composited layers", () => {
    const layer = newLayerElement({ name: "Layer", opacity: 0.5 });
    const dragged = createRect({
      x: 100,
      y: 100,
      layerId: layer.id,
    });
    const elements = [dragged, layer];
    const cache = new DragRenderCache();

    const frame = cache.resolve(createInput(elements, { selected: [dragged] }));

    expect(frame.draggedElements).toBeNull();
    expect(frame.staticVisibleElements).toContain(dragged);
  });

  it("falls back when the selection contains a frame", () => {
    const frame = createRect({ type: "frame", width: 300, height: 300 });
    const cache = new DragRenderCache();

    const result = cache.resolve(createInput([frame], { selected: [frame] }));

    expect(result.draggedElements).toBeNull();
  });

  it("keeps a large scene snapshot stable for repeated drag frames", () => {
    const dragged = createRect({ x: 100, y: 100 });
    const others = Array.from({ length: 400 }, (_, index) =>
      createRect({ x: (index % 20) * 80, y: Math.floor(index / 20) * 80 }),
    );
    const elements = [dragged, ...others];
    const cache = new DragRenderCache();

    const first = cache.resolve(createInput(elements, { selected: [dragged] }));

    expect(first.staticVisibleElements).toHaveLength(400);
    expect(first.draggedElements).toEqual([dragged]);

    for (let frame = 1; frame < 20; frame++) {
      dragged.x += 3;
      dragged.versionNonce++;
      const next = cache.resolve(
        createInput(elements, {
          selected: [dragged],
          canvasNonce: `nonce-${frame}`,
        }),
      );
      expect(next).toBe(first);
    }
  });
});

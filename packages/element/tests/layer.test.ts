import { arrayToMap } from "@excalidraw/common";

import {
  BASE_LAYER_ID,
  getElementLayerId,
  getLayerBlockRange,
  getLayerChildCounts,
  getLayerChildren,
  getLayers,
  getNextLayerName,
  isElementEffectivelyLocked,
  isElementInVisibleLayer,
  materializeBaseLayer,
  moveElementsToLayer,
  moveLayer,
  normalizeLayerBlendMode,
  normalizeLayerOpacity,
} from "../src/layer";
import { newElement, newLayerElement } from "../src/newElement";

import type { ExcalidrawLayerElement, LayerId } from "../src/types";

const createRectangle = (
  opts: {
    x?: number;
    y?: number;
    layerId?: LayerId | null;
    width?: number;
    height?: number;
  } = {},
) =>
  newElement({
    type: "rectangle",
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    width: opts.width ?? 10,
    height: opts.height ?? 10,
    ...(opts.layerId != null ? { layerId: opts.layerId } : {}),
  });

const createLayer = (name: string): ExcalidrawLayerElement =>
  newLayerElement({ name }) as ExcalidrawLayerElement;

describe("layers", () => {
  it("resolves legacy elements to the implicit base layer", () => {
    const rectangle = createRectangle();
    expect(rectangle.layerId).toBeUndefined();
    expect(getElementLayerId(rectangle)).toBe(BASE_LAYER_ID);
  });

  it("hides content of hidden layers without touching the layer markers", () => {
    const layer = createLayer("Layer 1");
    const visible = createRectangle({ layerId: layer.id as LayerId });
    const hiddenLayer = { ...layer, visible: false };
    const elements = [visible, hiddenLayer] as const;
    const elementsMap = arrayToMap(elements);

    expect(isElementInVisibleLayer(visible, elementsMap)).toBe(false);
    expect(isElementInVisibleLayer(hiddenLayer, elementsMap)).toBe(false);
  });

  it("applies layer lock in addition to element lock", () => {
    const layer = { ...createLayer("Layer 1"), locked: true };
    const rectangle = createRectangle({ layerId: layer.id as LayerId });
    const elementsMap = arrayToMap([rectangle, layer] as const);

    expect(rectangle.locked).toBe(false);
    expect(isElementEffectivelyLocked(rectangle, elementsMap)).toBe(true);
  });

  it("computes the contiguous block of a layer", () => {
    const layerA = createLayer("A");
    const layerB = createLayer("B");
    const a1 = createRectangle({ layerId: layerA.id as LayerId });
    const a2 = createRectangle({ layerId: layerA.id as LayerId });
    const b1 = createRectangle({ layerId: layerB.id as LayerId });

    const elements = [a1, a2, layerA, b1, layerB];
    const range = getLayerBlockRange(elements, layerA.id as LayerId);

    expect(range).toEqual({ start: 0, marker: 2 });
  });

  it("reorders a layer block with its children", () => {
    const layerA = createLayer("A");
    const layerB = createLayer("B");
    const a1 = createRectangle({ layerId: layerA.id as LayerId });
    const b1 = createRectangle({ layerId: layerB.id as LayerId });

    const elements = [a1, layerA, b1, layerB];
    const reordered = moveLayer(elements, layerB.id as LayerId, "down");

    expect(reordered.map((element) => element.id)).toEqual([
      b1.id,
      layerB.id,
      a1.id,
      layerA.id,
    ]);
  });

  it("materializes the base layer without bumping element versions", () => {
    const legacy = createRectangle();
    const { elements, marker } = materializeBaseLayer([legacy]);

    expect(marker).not.toBe(null);
    expect(marker!.id).toBe(BASE_LAYER_ID);
    expect(elements.map((element) => element.id)).toEqual([
      legacy.id,
      BASE_LAYER_ID,
    ]);
    expect(elements[0]).toMatchObject({
      id: legacy.id,
      version: legacy.version,
      layerId: BASE_LAYER_ID,
    });
  });

  it("lists only non-deleted layers and builds the next name", () => {
    const layer1 = createLayer("Layer 1");
    const layer2 = { ...createLayer("Layer 2"), isDeleted: true };
    const elements = [layer1, layer2];

    expect(getLayers(elements).map((layer) => layer.id)).toEqual([layer1.id]);
    expect(getNextLayerName(elements)).toBe("Layer 2");
  });

  it("moves selected elements into the target layer block", () => {
    const layerA = createLayer("A");
    const layerB = createLayer("B");
    const a1 = createRectangle({ layerId: layerA.id as LayerId });
    const b1 = createRectangle({ layerId: layerB.id as LayerId });
    const moving = createRectangle({ layerId: layerA.id as LayerId });

    const elements = [a1, moving, layerA, b1, layerB];
    const moved = moveElementsToLayer(
      elements,
      new Set([moving.id]),
      layerB.id as LayerId,
    );

    expect(moved).not.toBe(null);
    expect(
      getLayerChildren(moved!, layerB.id as LayerId).map((el) => el.id),
    ).toEqual([b1.id, moving.id]);
    expect(
      getLayerChildren(moved!, layerA.id as LayerId).map((el) => el.id),
    ).toEqual([a1.id]);
  });

  it("counts children per layer in one pass", () => {
    const layerA = createLayer("A");
    const layerB = createLayer("B");
    const a1 = createRectangle({ layerId: layerA.id as LayerId });
    const a2 = createRectangle({ layerId: layerA.id as LayerId });
    const deletedA = {
      ...createRectangle({ layerId: layerA.id as LayerId }),
      isDeleted: true,
    };
    const b1 = createRectangle({ layerId: layerB.id as LayerId });
    const legacy = createRectangle();
    const elements = [a1, a2, deletedA, layerA, b1, layerB, legacy];

    const counts = getLayerChildCounts(elements);
    expect(counts.get(layerA.id as LayerId)).toBe(2);
    expect(counts.get(layerB.id as LayerId)).toBe(1);
    expect(counts.get(BASE_LAYER_ID)).toBe(1);

    const countsWithDeleted = getLayerChildCounts(elements, {
      includeDeleted: true,
    });
    expect(countsWithDeleted.get(layerA.id as LayerId)).toBe(3);
  });

  it("normalizes opacity and blend mode", () => {
    expect(normalizeLayerOpacity(0.5)).toBe(0.5);
    expect(normalizeLayerOpacity(2)).toBe(1);
    expect(normalizeLayerOpacity(-1)).toBe(0);
    expect(normalizeLayerOpacity("bad")).toBe(1);

    expect(normalizeLayerBlendMode("multiply")).toBe("multiply");
    expect(normalizeLayerBlendMode("unknown")).toBe("source-over");

    const layer = createLayer("A");
    expect(layer.blendMode).toBe("source-over");
    expect(layer.opacity).toBe(1);
  });
});

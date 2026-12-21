import { arrayToMap } from "@excalidraw/common";
import { newElement, newLayerElement } from "@excalidraw/element";

import { getLayerCompositeRect } from "./layerCompositing";

const createRect = (
  x: number,
  y: number,
  width: number,
  height: number,
  layerId?: any,
) =>
  newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    ...(layerId ? { layerId } : {}),
  });

describe("getLayerCompositeRect", () => {
  it("maps element bounds through scroll, zoom and scale with padding", () => {
    const rect = createRect(100, 50, 200, 100);
    const elementsMap = arrayToMap([rect]);

    const composite = getLayerCompositeRect({
      elements: [rect],
      elementsMap,
      scrollX: -100,
      scrollY: -50,
      zoom: 1,
      scale: 1,
      canvasWidth: 1000,
      canvasHeight: 800,
    });

    expect(composite).toEqual({ x: 0, y: 0, width: 240, height: 140 });
  });

  it("clips the composite region to the canvas and applies zoom/scale", () => {
    const rect = createRect(-10, -10, 100, 100);
    const elementsMap = arrayToMap([rect]);

    const composite = getLayerCompositeRect({
      elements: [rect],
      elementsMap,
      scrollX: 20,
      scrollY: 20,
      zoom: 2,
      scale: 2,
      canvasWidth: 300,
      canvasHeight: 300,
    });

    expect(composite).not.toBeNull();
    expect(composite!.x).toBeGreaterThanOrEqual(0);
    expect(composite!.y).toBeGreaterThanOrEqual(0);
    expect(composite!.x + composite!.width).toBeLessThanOrEqual(300);
    expect(composite!.y + composite!.height).toBeLessThanOrEqual(300);
  });

  it("returns null when the layer is entirely outside the viewport", () => {
    const rect = createRect(0, 0, 10, 10);
    const elementsMap = arrayToMap([rect]);

    expect(
      getLayerCompositeRect({
        elements: [rect],
        elementsMap,
        scrollX: 5000,
        scrollY: 5000,
        zoom: 1,
        scale: 1,
        canvasWidth: 300,
        canvasHeight: 300,
      }),
    ).toBeNull();
  });

  it("covers the union of all elements including rotated bounds", () => {
    const layer = newLayerElement({ name: "Layer 1" });
    const a = createRect(0, 0, 100, 100, layer.id);
    const b = {
      ...createRect(400, 300, 100, 100, layer.id),
      angle: (Math.PI / 4) as any,
    };
    const elementsMap = arrayToMap([a, b, layer]) as any;

    const composite = getLayerCompositeRect({
      elements: [a, b],
      elementsMap,
      scrollX: 0,
      scrollY: 0,
      zoom: 1,
      scale: 1,
      canvasWidth: 2000,
      canvasHeight: 2000,
    });

    expect(composite).not.toBeNull();
    // includes both elements and the rotated bounds of b
    expect(composite!.width).toBeGreaterThan(500);
    expect(composite!.height).toBeGreaterThan(400);
  });
});

import { arrayToMap } from "@excalidraw/common";
import { newElement, newLayerElement } from "@excalidraw/element";
import rough from "roughjs/bin/rough";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

import { getDefaultAppState } from "../appState";

import { renderStaticScene } from "./staticScene";

import type { StaticCanvasRenderConfig } from "../scene/types";

const renderLayer = (
  canvas: HTMLCanvasElement,
  layer: ReturnType<typeof newLayerElement>,
  rectangle: ExcalidrawElement,
) => {
  const elements = [rectangle, layer];
  const elementsMap = arrayToMap(elements);

  renderStaticScene({
    canvas,
    rc: rough.canvas(canvas),
    elementsMap: elementsMap as any,
    allElementsMap: elementsMap as any,
    visibleElements: elements as NonDeletedExcalidrawElement[],
    scale: 1,
    appState: {
      ...getDefaultAppState(),
      width: 100,
      height: 100,
      offsetLeft: 0,
      offsetTop: 0,
      scrollX: 0,
      scrollY: 0,
      viewBackgroundColor: "#ffffff",
    },
    renderConfig: {
      canvasBackgroundColor: "#ffffff",
      imageCache: new Map(),
      renderGrid: false,
      isExporting: false,
      embedsValidationStatus: new Map(),
      elementsPendingErasure: new Set(),
      pendingFlowchartNodes: null,
      theme: "light",
    } as StaticCanvasRenderConfig,
  });
};

describe("static scene layer compositing", () => {
  it("composites only the layer's visible bounds", () => {
    const layer = newLayerElement({ name: "Layer 1", opacity: 0.5 });
    const rectangle = newElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 100,
      height: 100,
      backgroundColor: "#ffffff",
      layerId: layer.id as any,
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 1000;
    const context = canvas.getContext("2d")!;
    const drawImage = vi.spyOn(context, "drawImage");
    const elements = [rectangle, layer];
    const elementsMap = arrayToMap(elements);

    renderStaticScene({
      canvas,
      rc: rough.canvas(canvas),
      elementsMap: elementsMap as any,
      allElementsMap: elementsMap as any,
      visibleElements: elements as NonDeletedExcalidrawElement[],
      scale: 1,
      appState: {
        ...getDefaultAppState(),
        width: 1000,
        height: 1000,
        offsetLeft: 0,
        offsetTop: 0,
        scrollX: 0,
        scrollY: 0,
        viewBackgroundColor: "#ffffff",
        shouldCacheIgnoreZoom: false,
      },
      renderConfig: {
        canvasBackgroundColor: "#ffffff",
        imageCache: new Map(),
        renderGrid: false,
        isExporting: true,
        embedsValidationStatus: new Map(),
        elementsPendingErasure: new Set(),
        pendingFlowchartNodes: null,
        theme: "light",
      } as StaticCanvasRenderConfig,
    });

    // rectangle bounds (100..200) + 20 padding + 20 extra padding
    expect(drawImage).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      60,
      60,
      180,
      180,
      60,
      60,
      180,
      180,
    );
  });

  it("reuses the layer scratch canvas across renders", () => {
    const layer = newLayerElement({ name: "Layer 1", opacity: 0.5 });
    const rectangle = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      backgroundColor: "#ffffff",
      layerId: layer.id as any,
    });
    const canvas = document.createElement("canvas");
    canvas.width = 100;
    canvas.height = 100;

    const createElement = vi.spyOn(document, "createElement");
    const scratchCanvasCount = () =>
      createElement.mock.calls.filter(([tagName]) => tagName === "canvas")
        .length;

    renderLayer(canvas, layer, rectangle);
    const canvasesAfterFirstRender = scratchCanvasCount();
    // scratch canvas + the cached element bitmap
    expect(canvasesAfterFirstRender).toBe(2);

    renderLayer(canvas, layer, rectangle);
    // neither the element bitmap nor the layer scratch is reallocated
    expect(scratchCanvasCount()).toBe(canvasesAfterFirstRender);

    createElement.mockRestore();
  });
});

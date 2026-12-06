import React from "react";

import { reseed } from "@excalidraw/common";
import { LAYERS_SIDEBAR_TAB } from "@excalidraw/common";
import { newElement, newLayerElement } from "@excalidraw/element";

import { Excalidraw } from "../index";
import { getDefaultAppState } from "../appState";
import { editorJotaiStore } from "../editor-jotai";
import { activeLayerIdAtom } from "../layers/activeLayer";
import { exportToCanvas, exportToSvg } from "../scene/export";

import { API } from "./helpers/api";
import { Pointer, UI } from "./helpers/ui";
import { act, render, unmountComponent } from "./test-utils";

const { h } = window;
const mouse = new Pointer("mouse");

describe("layers", () => {
  beforeEach(() => {
    unmountComponent();
    localStorage.clear();
    reseed(7);
  });

  it("excludes content of hidden layers from hit testing", async () => {
    await render(<Excalidraw />);

    const layer = newLayerElement({ name: "Layer 1" });
    const rectangle = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      backgroundColor: "#ffffff",
      layerId: layer.id as any,
    });

    h.app.updateScene({ elements: [rectangle, layer] });

    expect(h.app.getElementsAtPosition(50, 50).map((el) => el.id)).toEqual([
      rectangle.id,
    ]);

    h.app.updateScene({
      elements: [rectangle, { ...layer, visible: false }],
    });

    expect(h.app.getElementsAtPosition(50, 50)).toEqual([]);
  });

  it("assigns new elements to the active layer", async () => {
    await render(<Excalidraw />);

    const layer = newLayerElement({ name: "Layer 1" });
    h.app.updateScene({ elements: [layer] });
    editorJotaiStore.set(activeLayerIdAtom, layer.id as any);

    const rectangle = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });
    (h.app as any).insertNewElements([rectangle]);

    expect(h.app.scene.getElement(rectangle.id)?.layerId).toBe(layer.id);
    // The creation path keeps a reference to `rectangle` and keeps mutating it
    // while drawing. The scene must contain that exact object, not a clone.
    expect(h.app.scene.getElement(rectangle.id)).toBe(rectangle);
  });

  it("draws with an active layer without losing element identity", async () => {
    await render(<Excalidraw />);

    const layer = newLayerElement({ name: "Layer 1" });
    h.app.updateScene({ elements: [layer] });
    editorJotaiStore.set(activeLayerIdAtom, layer.id as any);

    UI.clickTool("rectangle");
    mouse.down(10, -10);
    mouse.up(100, 100);

    const rectangle = h.app.scene
      .getNonDeletedElements()
      .find((element) => element.type === "rectangle");

    expect(rectangle).toBeDefined();
    expect(rectangle!.layerId).toBe(layer.id);
    expect(rectangle!.width).toBeGreaterThan(0);
    expect(rectangle!.height).toBeGreaterThan(0);
    expect(h.app.scene.getElement(rectangle!.id)).toBe(rectangle);
  });

  it("keeps freedraw identity while drawing on an active layer", async () => {
    await render(<Excalidraw />);

    const layer = newLayerElement({ name: "Layer 1" });
    h.app.updateScene({ elements: [layer] });
    editorJotaiStore.set(activeLayerIdAtom, layer.id as any);

    UI.clickTool("freedraw");
    mouse.down(0, 0);
    mouse.move(10, 10);
    mouse.move(10, 10);
    mouse.up(0, 0);

    const freedraw = h.app.scene
      .getNonDeletedElements()
      .find((element) => element.type === "freedraw");

    expect(freedraw).toBeDefined();
    expect(freedraw!.layerId).toBe(layer.id);
    expect(freedraw!.width + freedraw!.height).toBeGreaterThan(0);
    expect(h.app.scene.getElement(freedraw!.id)).toBe(freedraw);
  });

  it("renders the layers panel and creates a layer", async () => {
    await render(<Excalidraw />);

    act(() => {
      h.app.setState({
        openSidebar: { name: "default", tab: LAYERS_SIDEBAR_TAB },
      });
    });

    const panel = document.querySelector(".layers-panel");
    expect(panel).not.toBeNull();

    const addButton = panel!.querySelector<HTMLButtonElement>(
      '[aria-label="Add layer"]',
    );
    expect(addButton).not.toBeNull();

    act(() => {
      addButton!.click();
    });

    expect(h.app.scene.getNonDeletedLayers().length).toBe(1);
    expect(panel!.textContent).toContain("Layer 1");

    const duplicateButton = document.querySelector<HTMLButtonElement>(
      '[aria-label="Duplicate layer"]',
    );
    expect(duplicateButton).not.toBeNull();
    act(() => {
      duplicateButton!.click();
    });
    expect(h.app.scene.getNonDeletedLayers().length).toBe(2);

    const mergeButton = document.querySelector<HTMLButtonElement>(
      '[aria-label="Merge down"]',
    );
    expect(mergeButton).not.toBeNull();
    act(() => {
      mergeButton!.click();
    });
    expect(h.app.scene.getNonDeletedLayers().length).toBe(1);

    const deleteButton = document.querySelector<HTMLButtonElement>(
      '[aria-label="Delete layer"]',
    );
    expect(deleteButton).not.toBeNull();
    expect(deleteButton!.querySelector("svg")).not.toBeNull();

    act(() => {
      deleteButton!.click();
    });

    expect(h.app.scene.getNonDeletedLayers().length).toBe(0);
  });

  it("composites layer opacity and blend mode in SVG export", async () => {
    const layer = {
      ...newLayerElement({
        name: "Layer 1",
        opacity: 0.5,
        blendMode: "multiply",
      }),
    };
    const rectangle = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      backgroundColor: "#ffffff",
      layerId: layer.id as any,
    });

    const svg = await exportToSvg(
      [rectangle, layer],
      { ...getDefaultAppState(), exportBackground: false },
      {},
    );

    const group = svg.querySelector('g[opacity="0.5"]');
    expect(group).not.toBeNull();
    expect(group?.getAttribute("style")).toBe("mix-blend-mode: multiply");
    expect(svg.querySelector(`[data-id="${layer.id}"]`)).toBeNull();
  });

  it("renders layer opacity on canvas export", async () => {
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

    await expect(
      exportToCanvas(
        [rectangle, layer],
        {
          ...getDefaultAppState(),
          width: 100,
          height: 100,
          offsetLeft: 0,
          offsetTop: 0,
          viewBackgroundColor: "#ffffff",
        },
        {},
        {
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
      ),
    ).resolves.toBeInstanceOf(HTMLCanvasElement);
  });
});
